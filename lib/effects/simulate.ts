// Plays one imported effect: moves its particles and turns them into triangles.
// It knows nothing about the screen beyond the angle the board is seen from.
import { Rng } from "../game/rng.ts";
import {
  SAMPLES, TRACK_RATE, type Curve, type EffectData, type EffectPack, type Layer, type LineLayer, type Material, type Particles, type Quad,
  type Ramp, type Scroll, type Track, type TrackKind, type TrailLayer, type Triple,
} from "./data.ts";

/**
 * How the board is seen. The floor is X and Y, and up is -Z. TILT is how much of a
 * step along Y shows on screen and LIFT how much of a step up does. They follow
 * from the height of a row in camera.ts.
 */
export const TILT = 0.693;
export const LIFT = 0.721;

/** Receives finished triangles, three vertices at a time, in tiles. */
export type Sink = {
  use(material: Material, look: Look): void;
  vertex(x: number, y: number, z: number, u: number, v: number, r: number, g: number, b: number, a: number, own?: readonly number[]): void;
};
/** Material settings after animation. */
export type Look = { main: Quad; mask: Quad; over: Quad; wave: Quad; amount: number; border: number };

export type Pose = {
  /** Board position: X in tiles, Y in tiles away from the viewer, Z downwards. */
  at: Triple;
  scale?: number;
  /** Lengthens it along the way it is turned. */
  stretch?: number;
  /** -1 mirrors it left to right. */
  mirror?: 1 | -1;
  /** Turn on the floor, in radians. */
  turn?: number;
  /** The point of the effect that sits at `at` and is turned around. */
  pivot?: [number, number];
  /** On its way somewhere, so its body stays until it is stopped, however far that is. */
  flies?: boolean;
};

/** An image shown once, at its own size. */
const WHOLE: Quad = [1, 1, 0, 0];

// ---- Values ---------------------------------------------------------------

const lerp = (a: number, b: number, part: number) => a + (b - a) * part;

function along(list: number[], t: number, width = 1, offset = 0): number {
  const place = Math.max(0, Math.min(1, t)) * (SAMPLES - 1);
  const index = Math.min(SAMPLES - 2, Math.floor(place));
  return lerp(list[index * width + offset], list[(index + 1) * width + offset], place - index);
}

/** `chance` is a number from 0 to 1 that stays the same for one particle. */
export function valueAt(curve: Curve, t: number, chance: number): number {
  if (typeof curve === "number") return curve;
  if ("over" in curve) return along(curve.over, t);
  if ("low" in curve) return lerp(along(curve.low, t), along(curve.high, t), chance);
  return lerp(curve.from, curve.to, chance);
}

export function colorAt(ramp: Ramp, t: number, chance: number): Quad {
  return colorInto([0, 0, 0, 0], ramp, t, chance);
}

function fourAlong(out: Quad, list: number[], t: number): Quad {
  const place = Math.max(0, Math.min(1, t)) * (SAMPLES - 1);
  const index = Math.min(SAMPLES - 2, Math.floor(place));
  const [from, part] = [index * 4, place - index];
  for (let at = 0; at < 4; at++) out[at] = lerp(list[from + at], list[from + 4 + at], part);
  return out;
}

const HIGH: Quad = [0, 0, 0, 0];
/** The same, but into a list that is there already. Thousands of colours are read each frame. */
function colorInto(out: Quad, ramp: Ramp, t: number, chance: number): Quad {
  if ("over" in ramp) return fourAlong(out, ramp.over, t);
  if ("pick" in ramp) return fourAlong(out, ramp.pick, chance);
  if (Array.isArray(ramp)) {
    for (let at = 0; at < 4; at++) out[at] = ramp[at];
    return out;
  }
  const low = "low" in ramp ? fourAlong(out, ramp.low, t) : ramp.from;
  const high = "low" in ramp ? fourAlong(HIGH, ramp.high, t) : ramp.to;
  for (let at = 0; at < 4; at++) out[at] = lerp(low[at], high[at], chance);
  return out;
}

const isThree = (value: Curve | [Curve, Curve, Curve]): value is [Curve, Curve, Curve] => Array.isArray(value);

/** Smooth noise from -1 to 1 along each axis. */
function wobble(x: number, y: number, z: number, axis: number): number {
  const seed = axis * 17.13;
  return (
    Math.sin(x * 2.1 + y * 1.3 + seed) * 0.5 + Math.sin(y * 2.7 - z * 1.9 + seed * 1.7) * 0.3 +
    Math.sin(z * 2.3 + x * 3.1 + seed * 0.6) * 0.2
  );
}

// ---- Turns and places -------------------------------------------------------

const quadTimes = ([ax, ay, az, aw]: Quad, [bx, by, bz, bw]: Quad): Quad => [
  aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx,
  aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz,
];
const spun = ([x, y, z, w]: Quad, [a, b, c]: Triple): Triple => {
  const tx = 2 * (y * c - z * b);
  const ty = 2 * (z * a - x * c);
  const tz = 2 * (x * b - y * a);
  return [a + w * tx + y * tz - z * ty, b + w * ty + z * tx - x * tz, c + w * tz + x * ty - y * tx];
};
const back = ([x, y, z, w]: Quad): Quad => [-x, -y, -z, w];
/** Unity turns around Z first, then X, then Y. */
function turned(x: number, y: number, z: number): Quad {
  const half = (angle: number) => [Math.sin(angle / 2), Math.cos(angle / 2)];
  const [sx, cx] = half(x);
  const [sy, cy] = half(y);
  const [sz, cz] = half(z);
  return quadTimes([0, sy, 0, cy], quadTimes([sx, 0, 0, cx], [0, 0, sz, cz]));
}

/** Where a node ends up: three axes and a position. */
type Placed = { x: Triple; y: Triple; z: Triple; at: Triple; turn: Quad; scale: Triple; shown: boolean };
const through = ({ x, y, z, at }: Placed, [a, b, c]: Triple): Triple => [
  x[0] * a + y[0] * b + z[0] * c + at[0], x[1] * a + y[1] * b + z[1] * c + at[1], x[2] * a + y[2] * b + z[2] * c + at[2],
];
const plus = (a: Triple, b: Triple, times = 1): Triple => [a[0] + b[0] * times, a[1] + b[1] * times, a[2] + b[2] * times];
const times = (a: Triple, b: Triple): Triple => [a[0] * b[0], a[1] * b[1], a[2] * b[2]];
const cross = (a: Triple, b: Triple): Triple => [
  a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0],
];
const unit = (a: Triple): Triple => {
  const size = Math.hypot(...a);
  return size > 1e-9 ? [a[0] / size, a[1] / size, a[2] / size] : [0, 0, 1];
};

/** Where `spin` leaves its answer. */
const SPUN: Triple = [0, 0, 0];
/** `spun` without a new list. */
function spin([x, y, z, w]: Quad, a: number, b: number, c: number): void {
  const tx = 2 * (y * c - z * b);
  const ty = 2 * (z * a - x * c);
  const tz = 2 * (x * b - y * a);
  SPUN[0] = a + w * tx + y * tz - z * ty;
  SPUN[1] = b + w * ty + z * tx - x * tz;
  SPUN[2] = c + w * tz + x * ty - y * tx;
}
/** The four corners of the sprite being drawn, the points of its mesh, and what its colour is multiplied by. */
const CORNERS: number[] = new Array(12).fill(0);
const SPOTS: number[] = [];
const OVER: Quad = [0, 0, 0, 0];
function put(corner: number, x: number, y: number, z: number): void {
  CORNERS[corner * 3] = x;
  CORNERS[corner * 3 + 1] = y;
  CORNERS[corner * 3 + 2] = z;
}

const RIGHT: Triple = [1, 0, 0];
const UP: Triple = [0, TILT, -LIFT];
const INWARD: Triple = [0, LIFT, TILT];

// ---- Particles --------------------------------------------------------------

type Particle = {
  age: number;
  life: number;
  at: Triple;
  by: Triple;
  /** Direction it last moved in, for streaks that have stopped. */
  way: Triple;
  size: Triple;
  turn: Triple;
  color: Quad;
  chance: number;
  other: number;
  row: number;
};

const MOST_PER_LAYER = 400;

class Emitter {
  list: Particle[] = [];
  private age = 0;
  private started = false;
  private owed = 0;
  private wait: number;
  private fired: number[] = [];
  private last: Triple | null = null;
  layer: Particles;
  private rng: Rng;
  /** What the particle being drawn hands to its material. */
  private own: number[] = [];
  stopped = false;

  constructor(layer: Particles, rng: Rng) {
    this.layer = layer;
    this.rng = rng;
    this.wait = valueAt(layer.delay, 0, rng.next());
  }

  get done(): boolean {
    const over = this.stopped || (!this.layer.loop && this.age >= this.layer.time);
    return over && !this.list.length;
  }

  update(delta: number, node: Placed): void {
    const { layer } = this;
    if (!node.shown) return;
    delta *= layer.speedup;
    if (this.wait > 0) {
      this.wait -= delta;
      if (this.wait > 0) return;
      delta = -this.wait;
    }
    if (!this.started) {
      this.started = true;
      if (layer.prewarm) for (let past = 0; past < layer.time; past += 0.1) this.advance(0.1, node);
    }
    this.advance(delta, node);
  }

  private advance(delta: number, node: Placed): void {
    this.move(delta, node);
    if (!this.stopped) this.emit(delta, node);
    this.last = node.at;
  }

  private emit(delta: number, node: Placed): void {
    const { layer, rng } = this;
    const from = this.age;
    this.age += delta;
    const turn = layer.loop ? Math.floor(from / layer.time) : 0;
    const start = from - turn * layer.time;
    if (!layer.loop && start >= layer.time) return;
    const end = Math.min(layer.time, start + delta);
    const part = start / layer.time;
    this.owed += valueAt(layer.rate, part, rng.next()) * (end - start);
    if (this.last) this.owed += valueAt(layer.perTile, part, rng.next()) * Math.hypot(...plus(node.at, this.last, -1));
    let count = Math.floor(this.owed);
    this.owed -= count;
    layer.bursts.forEach((burst, index) => {
      // A burst at time 0 fires on the first step, whatever its length.
      const cycles = burst.cycles || Infinity;
      let shot = (this.fired[index] ?? 0) - turn * 1e4;
      if (shot < 0) shot = 0;
      while (shot < cycles && burst.at + shot * burst.gap <= end + 1e-6 && burst.at + shot * burst.gap <= layer.time) {
        shot++;
        if (burst.chance >= 1 || rng.next() < burst.chance) count += Math.round(valueAt(burst.count, part, rng.next()));
        if (!burst.gap && cycles === Infinity) break;
      }
      this.fired[index] = turn * 1e4 + shot;
    });
    const room = Math.min(layer.max, MOST_PER_LAYER) - this.list.length;
    for (let left = Math.min(count, room); left > 0; left--) this.list.push(this.born(part, node));
  }

  private born(part: number, node: Placed): Particle {
    const { layer, rng } = this;
    const [chance, other] = [rng.next(), rng.next()];
    const roll = (curve: Curve) => valueAt(curve, part, rng.next());
    const three = (value: Curve | [Curve, Curve, Curve], flat: (one: number) => Triple): Triple =>
      isThree(value) ? [roll(value[0]), roll(value[1]), roll(value[2])] : flat(roll(value));
    const [from, way] = this.spot();
    const scaled = layer.scaling === "shape" ? times(from, node.scale) : from;
    let at = scaled;
    let by = plus([0, 0, 0], way, roll(layer.speed));
    if (layer.world) {
      const grown = layer.scaling === "shape" ? at : times(at, node.scale);
      at = plus(node.at, spun(node.turn, grown));
      by = spun(node.turn, layer.scaling === "shape" ? by : times(by, node.scale));
    }
    return {
      age: 0, life: Math.max(0.01, roll(layer.life)), at, by, way: by, chance, other,
      size: three(layer.size, (size) => [size, size, size]), turn: three(layer.turn, (angle) => [0, 0, angle]),
      color: colorAt(layer.color, part, rng.next()), row: Math.floor(rng.next() * 1e6),
    };
  }

  /** A starting point on the emitter's shape, and the direction away from it. */
  private spot(): [Triple, Triple] {
    const { shape } = this.layer;
    const { rng } = this;
    if (!shape) return [[0, 0, 0], [0, 0, 1]];
    const ball = (): Triple => {
      const z = rng.next() * 2 - 1;
      const angle = rng.next() * Math.PI * 2;
      const flat = Math.sqrt(1 - z * z);
      return [flat * Math.cos(angle), flat * Math.sin(angle), z];
    };
    const middle = () => rng.next() - 0.5;
    const angle = rng.next() * shape.arc;
    // Evenly over the area between the rim and the inner edge.
    const inner = 1 - shape.thickness;
    const reach = Math.sqrt(lerp(inner * inner, 1, rng.next()));
    const ring: Triple = [Math.cos(angle), Math.sin(angle), 0];
    let at: Triple;
    let way: Triple;
    switch (shape.kind) {
      case "sphere":
      case "hemisphere":
        way = ball();
        if (shape.kind === "hemisphere") way[2] = Math.abs(way[2]);
        at = plus([0, 0, 0], way, shape.radius * Math.cbrt(lerp(inner ** 3, 1, rng.next())));
        break;
      case "cone": {
        const lean = shape.angle * reach;
        at = plus([0, 0, 0], ring, shape.radius * reach);
        way = [ring[0] * Math.sin(lean), ring[1] * Math.sin(lean), Math.cos(lean)];
        if (shape.length) at = plus(at, way, rng.next() * shape.length);
        break;
      }
      case "circle":
        at = plus([0, 0, 0], ring, shape.radius * reach);
        way = ring;
        break;
      case "edge":
        at = [middle() * 2 * shape.radius, 0, 0];
        way = [0, 1, 0];
        break;
      case "mesh": {
        const points = shape.points!;
        const index = Math.floor(rng.next() * (points.length / 6)) * 6;
        at = [points[index], points[index + 1], points[index + 2]];
        way = [points[index + 3], points[index + 4], points[index + 5]];
        break;
      }
      default:
        at = [middle(), middle(), shape.kind === "box" ? middle() : 0];
        way = [0, 0, 1];
    }
    const turn = turned(...shape.turn);
    at = plus(shape.at, spun(turn, times(at, shape.scale)));
    way = unit(spun(turn, times(way, shape.scale)));
    if (shape.outward) way = unit(plus(way, unit(at), shape.outward));
    if (shape.scatter) way = unit(plus(times(way, [1 - shape.scatter, 1 - shape.scatter, 1 - shape.scatter]), ball(), shape.scatter));
    return [at, way];
  }

  private move(delta: number, node: Placed): void {
    const { velocity, force, limit, noise, gravity, world } = this.layer;
    /** Turns a direction given in one space into the one particles move in. */
    const into = (way: Triple, isWorld?: boolean): Triple =>
      Boolean(isWorld) === Boolean(world) ? way : spun(isWorld ? back(node.turn) : node.turn, way);
    const { list } = this;
    let kept = 0;
    for (const one of list) if ((one.age += delta) < one.life) list[kept++] = one;
    list.length = kept;
    for (const one of list) {
      const t = one.age / one.life;
      const roll = (curve: Curve) => valueAt(curve, t, one.other);
      const pull = roll(gravity) * 9.81;
      if (pull) one.by = plus(one.by, into([0, -1, 0], true), pull * delta);
      if (force) one.by = plus(one.by, into(force.by.map(roll) as Triple, force.world), delta);
      if (limit) {
        const speed = Math.hypot(...one.by);
        const most = roll(limit.speed);
        let kept = speed > most && speed > 0 ? lerp(speed, most, 1 - (1 - limit.damp) ** (delta * 30)) / speed : 1;
        const drag = roll(limit.drag);
        if (drag) kept *= Math.max(0, 1 - drag * delta);
        one.by = [one.by[0] * kept, one.by[1] * kept, one.by[2] * kept];
      }
      let step = one.by;
      if (velocity) {
        step = plus(step, into(velocity.by.map(roll) as Triple, velocity.world));
        const center: Triple = world ? node.at : [0, 0, 0];
        const arm = plus(one.at, center, -1);
        const orbit = velocity.orbit.map(roll) as Triple;
        if (orbit[0] || orbit[1] || orbit[2]) step = plus(step, cross(into(orbit), arm));
        const radial = roll(velocity.radial);
        if (radial) step = plus(step, unit(arm), radial);
        const rate = roll(velocity.times);
        step = [step[0] * rate, step[1] * rate, step[2] * rate];
      }
      if (noise) {
        const scale = Math.max(0.01, noise.frequency);
        const drift = this.age * roll(noise.scroll);
        const strength = roll(noise.strength);
        const [x, y, z] = one.at.map((value) => value * scale + drift + one.chance * 9);
        step = plus(step, [wobble(x, y, z, 0), wobble(x, y, z, 1), wobble(x, y, z, 2)], strength);
      }
      if (step[0] * step[0] + step[1] * step[1] + step[2] * step[2] > 1e-6) one.way = step;
      const { at } = one;
      at[0] += step[0] * delta;
      at[1] += step[1] * delta;
      at[2] += step[2] * delta;
    }
  }

  /** Plain numbers all the way: a late fight has thousands of particles, and a few small lists for each add up. */
  draw(sink: Sink, node: Placed, pack: EffectPack, fade: number): void {
    const { layer, list, own } = this;
    if (!list.length) return;
    const { draw, sheet, sizeOver, turnOver, colorOver } = layer;
    const shaped = layer.scaling === "shape";
    const [scaleX, scaleY, scaleZ] = node.scale;
    const [growX, growY, growZ] = shaped ? [1, 1, 1] : [Math.abs(scaleX), Math.abs(scaleY), Math.abs(scaleZ)];
    const mine = layer.own ? own : undefined;
    const mesh = draw.as === "mesh" ? pack.meshes[draw.mesh!] : null;

    // Which way a sprite's sides point.
    const local = draw.as !== "flat" && draw.face === "local";
    const [ax, ay, az] = local ? spun(node.turn, RIGHT) : RIGHT;
    const [bx, by, bz] = local ? spun(node.turn, [0, 1, 0]) : draw.as === "flat" || draw.face === "world" ? [0, 1, 0] : UP;

    let [r, g, b, a] = [0, 0, 0, 0];
    let [wide, high, right, up] = [1, 1, 0, 0];
    /** One of the four corners in CORNERS. */
    const corner = (index: number, u: number, v: number) =>
      sink.vertex(CORNERS[index * 3], CORNERS[index * 3 + 1], CORNERS[index * 3 + 2], u * wide + right, v * high + up, r, g, b, a, mine);

    for (const one of list) {
      const t = one.age / one.life;
      const { chance } = one;
      a = one.color[3];
      if (colorOver) {
        colorInto(OVER, colorOver, t, chance);
        a *= OVER[3];
      }
      a *= fade;
      if (a <= 0.002) continue;
      [r, g, b] = one.color;
      if (colorOver) {
        r *= OVER[0];
        g *= OVER[1];
        b *= OVER[2];
      }

      let [sizeX, sizeY, sizeZ] = one.size;
      if (sizeOver) {
        const even = isThree(sizeOver) ? 0 : valueAt(sizeOver, t, chance);
        sizeX *= isThree(sizeOver) ? valueAt(sizeOver[0], t, chance) : even;
        sizeY *= isThree(sizeOver) ? valueAt(sizeOver[1], t, chance) : even;
        sizeZ *= isThree(sizeOver) ? valueAt(sizeOver[2], t, chance) : even;
      }
      sizeX *= growX;
      sizeY *= growY;
      sizeZ *= growZ;

      let [turnX, turnY, turnZ] = one.turn;
      if (turnOver) {
        if (isThree(turnOver)) {
          turnX += sum(turnOver[0], t, chance) * one.life;
          turnY += sum(turnOver[1], t, chance) * one.life;
          turnZ += sum(turnOver[2], t, chance) * one.life;
        } else turnZ += sum(turnOver, t, chance) * one.life;
      }

      let [x, y, z] = one.at;
      if (!layer.world) {
        spin(node.turn, shaped ? x : x * scaleX, shaped ? y : y * scaleY, shaped ? z : z * scaleZ);
        x = node.at[0] + SPUN[0];
        y = node.at[1] + SPUN[1];
        z = node.at[2] + SPUN[2];
      }
      if (layer.own) for (let index = 0; index < layer.own.length; index++) own[index] = valueAt(layer.own[index], t, chance);
      if (sheet) {
        const frames = sheet.row ? sheet.across : sheet.across * sheet.down;
        const moved = valueAt(sheet.start, t, chance) + (valueAt(sheet.frame, t, chance) * sheet.cycles) % 1.00001;
        const frame = Math.min(frames - 1, Math.floor((moved % 1.00001) * frames));
        const row = sheet.row ? (sheet.anyRow ? one.row % sheet.down : sheet.rowIndex) : Math.floor(frame / sheet.across);
        wide = 1 / sheet.across;
        high = 1 / sheet.down;
        right = (frame % sheet.across) / sheet.across;
        up = 1 - (row + 1) / sheet.down;
      }

      if (draw.as === "streak") {
        const way = layer.world ? one.way : spun(node.turn, one.way);
        const ahead = unit(way);
        const long = sizeY * draw.stretch + Math.hypot(way[0], way[1], way[2]) * draw.stretchBySpeed;
        const [sideX, sideY, sideZ] = unit(cross(ahead, INWARD));
        const half = sizeX / 2;
        const [tailX, tailY, tailZ] = [x - ahead[0] * long, y - ahead[1] * long, z - ahead[2] * long];
        put(0, tailX - sideX * half, tailY - sideY * half, tailZ - sideZ * half);
        put(1, x - sideX * half, y - sideY * half, z - sideZ * half);
        put(2, tailX + sideX * half, tailY + sideY * half, tailZ + sideZ * half);
        put(3, x + sideX * half, y + sideY * half, z + sideZ * half);
        corner(3, 1, 1);
        corner(1, 1, 0);
        corner(2, 0, 1);
        corner(2, 0, 1);
        corner(1, 1, 0);
        corner(0, 0, 0);
        continue;
      }
      if (mesh) {
        const turn = turned(turnX, turnY, turnZ);
        const facing = draw.face === "local" || draw.face === "velocity" ? quadTimes(node.turn, turn) : turn;
        const { points, uvs, colors, faces } = mesh;
        for (let index = 0; index < points.length; index += 3) {
          spin(facing, points[index] * sizeX, points[index + 1] * sizeY, points[index + 2] * sizeZ);
          const [px, py, pz] = SPUN;
          const seen = draw.face === "view";
          SPOTS[index] = seen ? x + RIGHT[0] * px + UP[0] * py + INWARD[0] * pz : x + px;
          SPOTS[index + 1] = seen ? y + RIGHT[1] * px + UP[1] * py + INWARD[1] * pz : y + py;
          SPOTS[index + 2] = seen ? z + RIGHT[2] * px + UP[2] * py + INWARD[2] * pz : z + pz;
        }
        for (const index of faces) {
          const [at, tone] = [index * 3, index * 4];
          sink.vertex(
            SPOTS[at], SPOTS[at + 1], SPOTS[at + 2], uvs[index * 2] * wide + right, uvs[index * 2 + 1] * high + up,
            colors ? r * colors[tone] : r, colors ? g * colors[tone + 1] : g, colors ? b * colors[tone + 2] : b, colors ? a * colors[tone + 3] : a, mine,
          );
        }
        continue;
      }
      // Flat sprites turn clockwise.
      const [sin, cos] = [Math.sin(-turnZ), Math.cos(-turnZ)];
      const tilt = draw.face === "local" && (turnX || turnY) ? turned(turnX, turnY, 0) : null;
      for (let index = 0; index < 4; index++) {
        const px = ((index & 1 ? 0.5 : -0.5) + draw.pivot[0]) * sizeX;
        const py = ((index & 2 ? 0.5 : -0.5) + draw.pivot[1]) * sizeY;
        const [across, along] = [px * cos - py * sin, px * sin + py * cos];
        if (tilt) {
          spin(tilt, across, along, 0);
          spin(node.turn, SPUN[0], SPUN[1], SPUN[2]);
          put(index, x + SPUN[0], y + SPUN[1], z + SPUN[2]);
        } else put(index, x + ax * across + bx * along, y + ay * across + by * along, z + az * across + bz * along);
      }
      corner(0, 0, 0);
      corner(2, 0, 1);
      corner(1, 1, 0);
      corner(1, 1, 0);
      corner(2, 0, 1);
      corner(3, 1, 1);
    }
  }
}

/** Area under a curve from 0 to t, for speeds that change. */
function sum(curve: Curve, t: number, chance: number): number {
  if (typeof curve === "number") return curve * t;
  if (!("over" in curve) && !("low" in curve)) return valueAt(curve, 0, chance) * t;
  let total = 0;
  const steps = Math.max(1, Math.ceil(t * 8));
  for (let step = 0; step < steps; step++) total += valueAt(curve, ((step + 0.5) / steps) * t, chance);
  return (total / steps) * t;
}

// ---- Trails -----------------------------------------------------------------

/** Both edges of a strip at each of its points, how far along it is, and its colour there. */
const STRIP: number[] = [];
const STRIDES = 11;

/** A strip through some points that always faces the viewer. */
function ribbon(points: readonly Triple[], layer: TrailLayer | LineLayer, sink: Sink, fade: number): void {
  if (points.length < 2) return;
  LENGTHS[0] = 0;
  for (let index = 1; index < points.length; index++) {
    const [a, b] = [points[index], points[index - 1]];
    LENGTHS[index] = LENGTHS[index - 1] + Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  }
  const whole = LENGTHS[points.length - 1];
  if (whole < 1e-4) return;
  points.forEach((at, index) => {
    const next = points[Math.min(points.length - 1, index + 1)];
    const past = points[Math.max(0, index - 1)];
    const t = LENGTHS[index] / whole;
    const side = unit(cross(unit(plus(past, next, -1)), INWARD));
    const half = along(layer.width, t) / 2;
    const from = index * STRIDES;
    for (let axis = 0; axis < 3; axis++) {
      STRIP[from + axis] = at[axis] + side[axis] * half;
      STRIP[from + 3 + axis] = at[axis] - side[axis] * half;
    }
    STRIP[from + 6] = t;
    fourAlong(OVER, layer.colors, t);
    for (let part = 0; part < 4; part++) STRIP[from + 7 + part] = OVER[part];
  });
  const corner = (from: number, top: boolean) => {
    const at = top ? from : from + 3;
    const t = STRIP[from + 6];
    sink.vertex(
      STRIP[at], STRIP[at + 1], STRIP[at + 2], layer.tiled ? t * whole : t, top ? 1 : 0,
      STRIP[from + 7], STRIP[from + 8], STRIP[from + 9], STRIP[from + 10] * fade,
    );
  };
  for (let index = 1; index < points.length; index++) {
    const [a, b] = [(index - 1) * STRIDES, index * STRIDES];
    corner(a, true);
    corner(a, false);
    corner(b, true);
    corner(b, true);
    corner(a, false);
    corner(b, false);
  }
}
const LENGTHS: number[] = [];

class Ribbon {
  points: { at: Triple; born: number }[] = [];
  layer: TrailLayer;

  constructor(layer: TrailLayer) {
    this.layer = layer;
  }

  update(now: number, node: Placed, stopped: boolean): void {
    const { time, step } = this.layer;
    this.points = this.points.filter(({ born }) => now - born < time);
    if (stopped || !node.shown) return;
    // The newest point rides along until it is far enough from the one before.
    const [head, second] = this.points;
    if (head && second && Math.hypot(...plus(node.at, second.at, -1)) < step) {
      head.at = node.at;
      head.born = now;
    } else this.points.unshift({ at: node.at, born: now });
  }

  draw(sink: Sink, fade: number): void {
    ribbon(this.points.map(({ at }) => at), this.layer, sink, fade);
  }
}

// ---- The whole effect ---------------------------------------------------------

/** Seconds a stopped effect takes to fade. */
const FADE = 0.35;
/** Pieces a line is drawn in, so its width and colours can change along it. */
const LINE_PIECES = 16;
const LONGEST = 12;
/** Longest step. Effects catch up in pieces so quick bursts are not skipped. */
const STRIDE = 1 / 30;
const MOVES: TrackKind[] = ["at", "turn", "scale", "euler", "shown"];

export class Playing {
  readonly effect: EffectData;
  readonly pack: EffectPack;
  private pose: Required<Pose>;
  private home: Triple;
  private age = 0;
  private stoppedAt: number | null = null;
  /** Plays faster or slower, to keep time with a sprite. */
  rate = 1;
  private placed: Placed[] = [];
  /** Where its nodes are while the effect is at home. Something that only travels needs no more than these. */
  private rest: Triple[] = [];
  /** Nodes whose particles follow every scale above them, and not only their own. */
  private chained: boolean[];
  private emitters = new Map<Layer, Emitter>();
  private ribbons = new Map<Layer, Ribbon>();
  private tracks: Track[][];
  private moving: boolean;
  private moved = true;
  /** What its lines reach for. */
  private end: Triple | null = null;

  constructor(pack: EffectPack, effect: EffectData, pose: Pose, seed: number) {
    this.pack = pack;
    this.effect = effect;
    this.pose = { at: pose.at, scale: pose.scale ?? 1, stretch: pose.stretch ?? 1, mirror: pose.mirror ?? 1, turn: pose.turn ?? 0, pivot: pose.pivot ?? [0, 0], flies: pose.flies ?? false };
    this.home = pose.at;
    const rng = new Rng(seed);
    for (const layer of effect.layers) {
      if (layer.kind === "particles") this.emitters.set(layer, new Emitter(layer, rng));
      if (layer.kind === "trail") this.ribbons.set(layer, new Ribbon(layer));
    }
    this.tracks = effect.nodes.map((_, node) => effect.tracks.filter((track) => track.node === node));
    this.chained = effect.nodes.map((_, node) => effect.layers.some((layer) => layer.kind === "particles" && layer.node === node && layer.scaling === "chain"));
    this.moving = effect.tracks.some(({ kind, values }) => MOVES.includes(kind) && values.length > 1);
    this.place();
  }

  /** Moves the effect. Particles already loose in the air stay behind. */
  moveTo(at: Triple): void {
    this.pose.at = at;
    this.moved = true;
  }

  /** Sets the far end of its lines. */
  reach(to: Triple): void {
    this.end = to;
  }

  /** Ends a looping effect, or cuts one short. */
  stop(): void {
    if (this.stoppedAt !== null) return;
    this.stoppedAt = this.age;
    for (const emitter of this.emitters.values()) emitter.stopped = true;
  }

  /** How far away it is on the board. */
  get y(): number {
    return this.pose.at[1];
  }

  get particles(): number {
    let count = 0;
    for (const emitter of this.emitters.values()) count += emitter.list.length;
    return count;
  }

  get done(): boolean {
    if (this.age > LONGEST && !this.effect.loop) return true;
    if (this.stoppedAt !== null) return this.age - this.stoppedAt >= FADE;
    if (this.effect.limit !== undefined && this.age >= this.effect.limit) return true;
    if (this.effect.loop) return false;
    if ([...this.emitters.values()].some((emitter) => !emitter.done)) return false;
    return !this.effect.layers.some((layer) => layer.kind === "trail" || (layer.kind === "line" && this.end) || (layer.kind === "mesh" && this.visible(layer)));
  }

  update(delta: number): void {
    for (let left = delta * this.rate; left > 1e-9; left -= STRIDE) this.step(Math.min(left, STRIDE));
  }

  private step(delta: number): void {
    this.age += delta;
    if (this.moving || this.moved) this.place();
    for (const [layer, emitter] of this.emitters) emitter.update(delta, this.placed[layer.node]);
    for (const [layer, ribbon] of this.ribbons) ribbon.update(this.age, this.placed[layer.node], this.stoppedAt !== null);
  }

  private track(node: number, kind: TrackKind, part: number): number | undefined {
    const track = this.tracks[node].find((one) => one.kind === kind && one.part === part);
    if (!track) return undefined;
    const { values } = track;
    if (values.length === 1) return values[0];
    const length = this.effect.clip;
    const time = this.effect.loop && length ? this.age % length : Math.min(this.age, length);
    const place = Math.min(values.length - 1, time * TRACK_RATE);
    const index = Math.floor(place);
    // On and off never passes through the middle.
    if (kind === "shown" || kind === "visible") return values[index];
    return lerp(values[index], values[Math.min(values.length - 1, index + 1)], place - index);
  }

  /** Works out where every node is now. */
  private place(): void {
    this.moved = false;
    const { at, scale, mirror, turn, pivot } = this.pose;
    const moved: Triple = [
      ((at[0] - this.home[0]) * mirror) / scale, (at[1] - this.home[1]) / scale, (at[2] - this.home[2]) / scale,
    ];
    const shift = plus(moved, spun(turned(0, 0, turn), [pivot[0], pivot[1], 0]), -1);
    if (!this.moving && this.rest.length) {
      this.placed.forEach((one, index) => (one.at = plus(this.rest[index], shift)));
      return;
    }
    this.effect.nodes.forEach((node, index) => {
      const still = !this.tracks[index].length;
      const read = (kind: TrackKind, usual: number[]) => (still ? usual : usual.map((value, part) => this.track(index, kind, part) ?? value));
      const root = node.parent < 0;
      const spot = root ? shift : (read("at", node.at) as Triple);
      let own = root ? turned(0, 0, turn) : (read("turn", node.turn) as Quad);
      if (!root && this.tracks[index].some(({ kind }) => kind === "euler")) {
        const [x, y, z] = [0, 1, 2].map((part) => ((this.track(index, "euler", part) ?? 0) * Math.PI) / 180);
        own = turned(x, y, z);
      }
      const size = read("scale", node.scale) as Triple;
      const shown = (this.track(index, "shown", 0) ?? (node.hidden ? 0 : 1)) > 0.5;
      const above = root ? null : this.placed[node.parent];
      const [x, y, z] = ([[size[0], 0, 0], [0, size[1], 0], [0, 0, size[2]]] as Triple[]).map((axis) => spun(own, axis));
      if (!above) {
        this.placed[index] = { x, y, z, at: spot, turn: own, scale: size, shown };
        return;
      }
      const center = through(above, spot);
      const across = (axis: Triple) => plus(through(above, axis), above.at, -1);
      this.placed[index] = {
        x: across(x), y: across(y), z: across(z), at: center, turn: quadTimes(above.turn, own),
        scale: this.chained[index] ? times(above.scale, size) : size, shown: shown && above.shown,
      };
    });
    if (!this.moving) this.rest = this.placed.map((one) => plus(one.at, shift, -1));
  }

  private visible(layer: Layer): boolean {
    if (!this.placed[layer.node].shown || (this.track(layer.node, "visible", 0) ?? 1) < 0.5) return false;
    return layer.kind !== "mesh" || Boolean(this.effect.loop) || this.pose.flies || this.age < Math.max(this.effect.clip, 0.3);
  }

  /** Sends the triangles of layers that belong under units, or of those over them. */
  draw(sink: Sink, under: boolean): void {
    const fade = this.stoppedAt === null ? 1 : Math.max(0, 1 - (this.age - this.stoppedAt) / FADE);
    const { scale, mirror, turn, stretch } = this.pose;
    const [ahead, aside] = [Math.cos(turn), Math.sin(turn)];
    const [x0, y0, z0] = this.home;
    const placed: Sink = {
      use: (material, look) => sink.use(material, look),
      vertex: (x, y, z, u, v, r, g, b, a, own) => {
        const more = (x * ahead + y * aside) * (stretch - 1);
        sink.vertex(x0 + (x + more * ahead) * scale * mirror, y0 + (y + more * aside) * scale, z0 + z * scale, u, v, r, g, b, a, own);
      },
    };
    for (const layer of this.effect.layers) {
      if (layer.order < 0 !== under || !this.visible(layer)) continue;
      const { material, node } = layer;
      const still = !this.tracks[node].length;
      const read = (kind: TrackKind, usual: Quad) => (still ? usual : (usual.map((value, part) => this.track(node, kind, part) ?? value) as Quad));
      const tint = read("tint", material.tint);
      if (tint[3] <= 0.002) continue;
      const { mask, over, wave } = material;
      /** Slides wrap once the image has gone by, which only shows on images that do not repeat. */
      const slid = (place: Quad, scroll?: Scroll): Quad => {
        if (!scroll) return place;
        const [x, y, u, v] = place;
        const gone = (speed: number) => speed * this.age - Math.floor(speed * this.age);
        return [x, y, u + gone(scroll[0]), v + gone(scroll[1])];
      };
      placed.use(
        still ? material : { ...material, tint },
        {
          main: slid(read("main", material.main), material.scroll), mask: slid(mask ? read("mask", mask.place) : WHOLE, mask?.scroll),
          over: over?.place ?? wave?.weight?.place ?? WHOLE, wave: slid(wave?.place ?? WHOLE, wave?.scroll),
          amount: this.track(node, "amount", 0) ?? mask?.amount ?? 0, border: Math.max(0.001, this.track(node, "border", 0) ?? mask?.border ?? 1),
        },
      );
      if (layer.kind === "particles") this.emitters.get(layer)!.draw(placed, this.placed[node], this.pack, fade);
      else if (layer.kind === "trail") this.ribbons.get(layer)!.draw(placed, fade);
      else if (layer.kind === "line") {
        if (!this.end) continue;
        const from = this.placed[node].at;
        const to: Triple = [((this.end[0] - x0) * mirror) / scale, (this.end[1] - y0) / scale, (this.end[2] - z0) / scale];
        const between = Array.from({ length: LINE_PIECES + 1 }, (_, index) => plus(from, plus(to, from, -1), index / LINE_PIECES));
        ribbon(between, layer, placed, fade);
      } else {
        const mesh = this.pack.meshes[layer.mesh];
        const spot = this.placed[node];
        const { points, uvs, colors, faces } = mesh;
        for (let index = 0; index < points.length; index += 3) {
          const [px, py, pz] = [points[index], points[index + 1], points[index + 2]];
          for (let axis = 0; axis < 3; axis++) SPOTS[index + axis] = spot.x[axis] * px + spot.y[axis] * py + spot.z[axis] * pz + spot.at[axis];
        }
        for (const index of faces) {
          const [at, tone] = [index * 3, index * 4];
          placed.vertex(
            SPOTS[at], SPOTS[at + 1], SPOTS[at + 2], uvs[index * 2], uvs[index * 2 + 1],
            colors ? colors[tone] : 1, colors ? colors[tone + 1] : 1, colors ? colors[tone + 2] : 1, (colors ? colors[tone + 3] : 1) * fade,
          );
        }
      }
    }
  }
}
