// Ground that a skill has shattered: loose pieces, pale in the middle and dark at the rim, with splinters that fly as it breaks.
import type { Point } from "./sparks";

/** The corners of a tile, in tiles across and rows down. */
const CORNERS = [[-0.5, 1 / 3], [-0.5, -1 / 3], [0, -2 / 3], [0.5, -1 / 3], [0.5, 1 / 3], [0, 2 / 3]] as const;
/** How much of its tile it covers, how many cracks run outwards, where the two cracks around the middle lie on the way to the rim, and how much of its place each piece fills. */
const TILE = { size: 0.95, cracks: 8, inner: [0.22, 0.42], outer: [0.5, 0.86], piece: 0.9 } as const;
/** Seconds a tile takes to break and to mend, how much later its neighbour breaks, and how long its flash lasts. It then calms down, so that units stand out. */
const BREAK = { opens: 0.16, mends: 0.45, apart: 0.022, flash: 0.32, settles: 0.5, calm: 0.72 };
/** Splinters of each tile: how many, for how long they fly, how high and how wide in tiles, and their size. */
const SPLINTERS = { count: 6, time: 0.6, high: 1.1, wide: 0.55, size: 0.1 };
const [GAP, DARK, BLUE, HAZE, PALE] = ["#10122a", "#232650", "#3b4180", "#aab0dc", "#eef0fc"];
/** The colours the pieces of each ring can have, from the middle outwards. */
const RINGS = [[PALE, PALE, HAZE], [PALE, HAZE, BLUE, BLUE], [DARK, DARK, BLUE]];

export type Ruin = { row: number; tiles: Point[]; since: number; until: number };

type Shape = { rim: Point[]; pieces: { color: string; points: Point[] }[] };
const shapes = new Map<string, Shape>();

/** Always the same for the same tile. */
function chance(seed: number): () => number {
  let state = Math.imul(seed + 1, 0x9e3779b1) >>> 0;
  return () => {
    state = Math.imul(state ^ (state >>> 15), 0x2c1b3c6d) >>> 0;
    state = (state + 0x6d2b79f5) >>> 0;
    return ((state ^ (state >>> 13)) >>> 0) / 2 ** 32;
  };
}
const seedOf = ({ x, y }: Point) => Math.round(x * 2 + 40) * 97 + Math.round(y) * 13;

function shapeOf(at: Point): Shape {
  const key = `${at.x},${at.y}`;
  const known = shapes.get(key);
  if (known) return known;
  const next = chance(seedOf(at));
  const between = ([low, high]: readonly [number, number]) => low + next() * (high - low);
  /** A place on the rim, from 0 to 6 around it. */
  const rim = (turn: number): Point => {
    const [from, to] = [CORNERS[Math.floor(turn) % 6], CORNERS[(Math.floor(turn) + 1) % 6]];
    const part = turn % 1;
    return { x: (from[0] + (to[0] - from[0]) * part) * TILE.size, y: (from[1] + (to[1] - from[1]) * part) * TILE.size };
  };
  const middle = { x: (next() - 0.5) * 0.16, y: (next() - 0.5) * 0.16 };
  const towards = ({ x, y }: Point, part: number): Point => ({ x: middle.x + (x - middle.x) * part, y: middle.y + (y - middle.y) * part });
  const shape: Shape = { rim: CORNERS.map((_, corner) => rim(corner)), pieces: [] };
  const cracks = Array.from({ length: TILE.cracks }, (_, index) => {
    const turn = ((index + (next() - 0.5) * 0.7 + 1) * 6) / TILE.cracks;
    return { turn, inner: between(TILE.inner), outer: between(TILE.outer) };
  });
  const add = (ring: number, points: Point[]) => {
    const centre = { x: 0, y: 0 };
    for (const { x, y } of points) {
      centre.x += x / points.length;
      centre.y += y / points.length;
    }
    const colors = RINGS[ring];
    shape.pieces.push({
      color: colors[Math.floor(next() * colors.length)],
      points: points.map(({ x, y }) => ({ x: centre.x + (x - centre.x) * TILE.piece, y: centre.y + (y - centre.y) * TILE.piece })),
    });
  };
  cracks.forEach((one, index) => {
    const last = index + 1 === cracks.length;
    const two = cracks[last ? 0 : index + 1];
    const after = two.turn + (last ? 6 : 0);
    const [here, there] = [rim(one.turn), rim(after)];
    // The rim bends at each corner it passes.
    const bends: Point[] = [];
    for (let corner = Math.ceil(one.turn); corner < after; corner++) bends.push(rim(corner));
    add(0, [middle, towards(here, one.inner), towards(there, two.inner)]);
    add(1, [towards(here, one.inner), towards(here, one.outer), towards(there, two.outer), towards(there, two.inner)]);
    add(2, [towards(here, one.outer), here, ...bends, there, towards(there, two.outer)]);
  });
  shapes.set(key, shape);
  return shape;
}

/** Draws every row that is broken. `project` turns a place on the board into pixels, and `tile` is a tile in pixels. */
export function drawRuins(context: CanvasRenderingContext2D, ruins: Ruin[], now: number, tile: number, project: (at: Point) => Point): void {
  const late = (index: number, count: number) => Math.abs(index - (count - 1) / 2) * BREAK.apart;
  context.save();
  for (const ruin of ruins) {
    // A row that broke twice lies there once, for as long as either lasts.
    if (ruins.some((other) => other !== ruin && other.row === ruin.row && (other.until > ruin.until || (other.until === ruin.until && other.since > ruin.since)))) continue;
    const trace = (at: Point, points: Point[], scale: number) => {
      points.forEach((point, index) => {
        const { x, y } = project({ x: at.x + point.x * scale, y: at.y + point.y * scale });
        if (index) context.lineTo(x, y);
        else context.moveTo(x, y);
      });
      context.closePath();
    };
    const parts = ruin.tiles.map((at, index) => {
      const age = now - ruin.since - late(index, ruin.tiles.length);
      return { at, shape: shapeOf(at), open: 1 - (1 - Math.min(1, Math.max(0, age) / BREAK.opens)) ** 3 };
    }).filter(({ open }) => open > 0);
    const settled = Math.min(1, Math.max(0, now - ruin.since - BREAK.flash) / BREAK.settles);
    context.globalAlpha = Math.min(1, Math.max(0, (ruin.until - now) / BREAK.mends)) * (1 + (BREAK.calm - 1) * settled);
    const fill = (color: string, pointsOf: (shape: Shape) => Point[][]) => {
      context.fillStyle = color;
      context.beginPath();
      for (const { at, shape, open } of parts) for (const points of pointsOf(shape)) trace(at, points, open);
      context.fill();
    };
    fill(GAP, ({ rim }) => [rim]);
    for (const color of [DARK, BLUE, HAZE, PALE]) fill(color, ({ pieces }) => pieces.filter((piece) => piece.color === color).map(({ points }) => points));
  }
  for (const { tiles, since } of ruins) {
    if (now - since > SPLINTERS.time + tiles.length * BREAK.apart) continue;
    tiles.forEach((at, index) => {
      const age = now - since - late(index, tiles.length);
      if (age < 0) return;
      const middle = project(at);
      if (age < BREAK.flash) {
        const light = context.createRadialGradient(middle.x, middle.y, 0, middle.x, middle.y, tile * 0.7);
        light.addColorStop(0, "#ffffff");
        light.addColorStop(1, "#ffffff00");
        context.globalAlpha = (1 - age / BREAK.flash) ** 2;
        context.fillStyle = light;
        context.fillRect(middle.x - tile * 0.7, middle.y - tile * 0.7, tile * 1.4, tile * 1.4);
      }
      if (age > SPLINTERS.time) return;
      const next = chance(seedOf(at) + 7);
      const part = age / SPLINTERS.time;
      context.globalAlpha = 1 - part ** 3;
      for (let one = 0; one < SPLINTERS.count; one++) {
        const angle = next() * Math.PI * 2;
        const far = SPLINTERS.wide * (0.4 + next() * 0.6) * part * tile;
        const lift = SPLINTERS.high * (0.4 + next() * 0.6) * 4 * part * (1 - part * 0.9) * 0.5 * tile;
        const [x, y] = [middle.x + Math.cos(angle) * far, middle.y + Math.sin(angle) * far * 0.5 - lift];
        const size = SPLINTERS.size * (0.5 + next()) * tile;
        const spin = next() * 6 + part * (4 + next() * 6);
        context.fillStyle = one % 2 ? PALE : BLUE;
        context.beginPath();
        for (const [turn, reach] of [[0, 1], [2.3, 0.6], [3.7, 0.8]]) context.lineTo(x + Math.cos(spin + turn) * size * reach, y + Math.sin(spin + turn) * size * reach);
        context.closePath();
        context.fill();
      }
    });
  }
  context.restore();
}

/** Lets a row mend from now on. */
export const mend = (ruin: Ruin, now: number): void => {
  ruin.until = Math.min(ruin.until, now + BREAK.mends);
};
