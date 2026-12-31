// Paints the arena: a story backdrop, a platform in perspective and the air.
// Everything still is painted once per arena and size, then reused each frame.
import { ARENAS, type AirKind, type Arena, type ArenaId, type FloorKind } from "@/lib/arenas";
import { artUrl } from "@/lib/art";
import { PLATFORM } from "@/lib/game/doctors";
import { Rng } from "@/lib/game/rng";
import { BENCH_SIZE } from "@/lib/game/rules";
import { BENCH_ROW, type Camera, type Closeup, type Point } from "./camera";
import type { Picture, Pictures } from "./pictures";

type Context = CanvasRenderingContext2D;

export const BENCH_GAP = 0.86;
const FADE = 0.8;
const KEEP = 3;
const { side: SIDE, far: FAR, front: FRONT } = PLATFORM;
const GRAIN = 118;
/** Milliseconds a frame spends on an arena that is still being painted. */
const SHARE = 4;

export class Stage {
  private layers = new Map<ArenaId, HTMLCanvasElement>();
  /** The next arena, on its way. */
  private job: { id: ArenaId; work: Generator<void, HTMLCanvasElement> } | null = null;
  /** Canvas pixels in each CSS pixel. */
  private ratio = 1;
  private current: ArenaId | null = null;
  private previous: ArenaId | null = null;
  private changedAt = -FADE;
  private motes: Mote[] = [];
  /** Which part of what is painted is shown, all of it unless told otherwise. */
  closeup: Closeup | null = null;
  /** The playground has no bench. */
  benched = true;
  private calm = window.matchMedia("(prefers-reduced-motion: reduce)");

  constructor(
    private camera: Camera,
    private pictures: Pictures,
  ) {}

  get arena(): Arena {
    return ARENAS[this.current ?? "rhodes"];
  }

  /** Call after the camera or canvas size changes. */
  resize(ratio: number): void {
    this.ratio = ratio;
    this.layers.clear();
    this.job = null;
  }

  /** Asks for an arena. It appears once its pictures have arrived. */
  show(id: ArenaId, now: number): void {
    if (id === this.current) {
      this.job = null;
      return;
    }
    const waiting = [this.picture("arena", id), this.picture("emblem", id)].some(({ state }) => state === "loading");
    if (waiting) return;
    // The first one is wanted at once. Later ones wait until they are done, so that no frame takes long.
    if (this.current && !this.layers.has(id)) {
      if (this.job?.id !== id) this.job = { id, work: this.paint(id) };
      for (const until = performance.now() + SHARE; performance.now() < until; ) {
        const { done, value } = this.job.work.next();
        if (!done) continue;
        this.keep(id, value);
        break;
      }
      if (!this.layers.has(id)) return;
    }
    this.job = null;
    this.previous = this.current;
    this.current = id;
    this.changedAt = this.previous && !this.calm.matches ? now : now - FADE;
    this.motes = makeMotes(ARENAS[id].air);
  }

  draw(context: Context, now: number): void {
    if (!this.current) return;
    const part = Math.min(1, (now - this.changedAt) / FADE);
    if (part < 1 && this.previous) this.paste(context, this.previous, 1);
    this.paste(context, this.current, part);
    if (part >= 1) this.previous = null;
  }

  drawAir(context: Context, now: number): void {
    if (!this.current || this.calm.matches) return;
    const { width, height } = this.camera;
    const look = AIR[ARENAS[this.current].air];
    context.save();
    if (look.glow) context.globalCompositeOperation = "lighter";
    for (const mote of this.motes) {
      const life = now * mote.pace + mote.phase;
      const x = wrap(mote.x + look.drift * life + Math.sin(life * 2 + mote.phase) * look.sway) * (width + 80) - 40;
      const y = wrap(mote.y + look.fall * life) * (height + 80) - 40;
      context.globalAlpha = look.alpha * mote.strength;
      context.fillStyle = context.strokeStyle = mote.color;
      const size = look.size * (0.5 + mote.strength);
      if (look.shape === "streak") {
        context.lineWidth = 1;
        context.beginPath();
        context.moveTo(x, y);
        context.lineTo(x - size * 0.16, y - size);
        context.stroke();
      } else if (look.shape === "ring") {
        context.lineWidth = 1;
        context.beginPath();
        context.arc(x, y, size, 0, Math.PI * 2);
        context.stroke();
      } else if (look.shape === "flake") {
        context.beginPath();
        context.ellipse(x, y, size, size * (0.25 + 0.75 * Math.abs(Math.sin(life * 5))), life * 3, 0, Math.PI * 2);
        context.fill();
      } else {
        context.beginPath();
        context.arc(x, y, size, 0, Math.PI * 2);
        context.fill();
      }
    }
    context.restore();
  }

  private picture(kind: "arena" | "emblem", id: ArenaId): Picture {
    return this.pictures.get(artUrl(kind, id));
  }

  private keep(id: ArenaId, layer: HTMLCanvasElement): HTMLCanvasElement {
    this.layers.set(id, layer);
    for (const old of this.layers.keys()) {
      if (this.layers.size <= KEEP) break;
      if (old !== id && old !== this.current && old !== this.previous) this.layers.delete(old);
    }
    return layer;
  }

  private paste(context: Context, id: ArenaId, alpha: number): void {
    const layer = this.layers.get(id) ?? this.keep(id, finish(this.paint(id)));
    context.globalAlpha = alpha;
    const { by, x, y } = this.closeup ?? { by: 1, x: 0, y: 0 };
    context.drawImage(layer, x, y, this.camera.width * by, this.camera.height * by);
    context.globalAlpha = 1;
  }

  // ---- Painting -----------------------------------------------------------

  /** Paints an arena, and stops now and then so that the rest can wait for the next frame. */
  private *paint(id: ArenaId): Generator<void, HTMLCanvasElement> {
    const { ratio } = this;
    const { width, height } = this.camera;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const context = canvas.getContext("2d")!;
    context.scale(ratio, ratio);
    const arena = ARENAS[id];
    this.paintBackdrop(context, arena, this.picture("arena", id));
    yield;
    yield* this.paintPlatform(context, arena, this.picture("emblem", id), ratio);
    yield;
    if (this.benched) this.paintBench(context, arena);
    return canvas;
  }

  /**
   * The backdrop is drawn at eye level but the board is seen from above, so the
   * ground below its horizon is stretched towards the viewer, slowly at first.
   */
  private paintBackdrop(context: Context, arena: Arena, { image, state }: Picture): void {
    const { width, height, tile } = this.camera;
    context.fillStyle = arena.shade;
    context.fillRect(0, 0, width, height);
    const horizon = this.camera.project({ x: 0, y: FAR }).y - tile * 0.12;
    if (state === "ready") {
      const scale = Math.max(width / image.width, horizon / (image.height * arena.horizon));
      const left = (width - image.width * scale) / 2;
      const split = image.height * arena.horizon;
      context.imageSmoothingQuality = "high";
      context.drawImage(image, 0, 0, image.width, split, left, horizon - split * scale, image.width * scale, split * scale + 1);
      const ground = image.height - split;
      const start = Math.min(1, (ground * scale) / (height - horizon));
      const at = (part: number) => horizon + (height - horizon) * (start * part + (1 - start) * part * part);
      const strips = 96;
      for (let index = 0; index < strips; index++) {
        const top = at(index / strips);
        context.drawImage(
          image, 0, split + (ground * index) / strips, image.width, ground / strips,
          left, top, image.width * scale, at((index + 1) / strips) - top + 1,
        );
      }
    }
    const fall = context.createLinearGradient(0, horizon, 0, height);
    fall.addColorStop(0, `${arena.shade}00`);
    fall.addColorStop(0.45, `${arena.shade}66`);
    fall.addColorStop(1, `${arena.shade}cc`);
    context.fillStyle = fall;
    context.fillRect(0, horizon, width, height - horizon);
    const edge = context.createRadialGradient(width / 2, height * 0.42, height * 0.4, width / 2, height * 0.42, width * 0.66);
    edge.addColorStop(0, `${arena.shade}00`);
    edge.addColorStop(1, `${arena.shade}99`);
    context.fillStyle = edge;
    context.fillRect(0, 0, width, height);
  }

  private quad(context: Context, points: Point[]): void {
    context.beginPath();
    points.forEach((point, index) => {
      const { x, y } = this.camera.project(point);
      if (index) context.lineTo(x, y);
      else context.moveTo(x, y);
    });
    context.closePath();
  }

  private *paintPlatform(context: Context, arena: Arena, emblem: Picture, ratio: number): Generator<void> {
    const { camera } = this;
    const { tile } = camera;
    const corners = [
      { x: -SIDE, y: FAR }, { x: SIDE, y: FAR }, { x: SIDE, y: FRONT }, { x: -SIDE, y: FRONT },
    ];
    // The ground it stands on is darkened first.
    context.save();
    context.shadowColor = "#000000d9";
    context.shadowBlur = tile * 0.6;
    context.shadowOffsetY = tile * 0.4 * ratio;
    context.fillStyle = arena.seam;
    this.quad(context, corners);
    context.fill();
    context.restore();

    this.paintLip(context, arena, SIDE, FRONT, tile * 0.3);

    // The floor is painted flat, then laid down one screen line at a time.
    const floor = yield* paintFloor(arena, emblem.state === "ready" ? emblem.image : null);
    const top = camera.project(corners[0]).y;
    const bottom = camera.project(corners[3]).y;
    const step = 1 / ratio;
    for (let y = top, line = 1; y < bottom; y += step, line++) {
      if (line % 48 === 0) yield;
      const row = camera.rowAt(y);
      const left = camera.project({ x: -SIDE, y: row }).x;
      const source = Math.min(floor.height - 1, Math.max(0, (row - FAR) * GRAIN));
      context.drawImage(floor, 0, source, floor.width, 1, left, y, camera.width - left * 2, step * 1.6);
    }
    context.save();
    this.quad(context, corners);
    context.clip();
    const light = context.createLinearGradient(0, top, 0, bottom);
    light.addColorStop(0, `${arena.shade}8c`);
    light.addColorStop(0.35, `${arena.shade}26`);
    light.addColorStop(1, `${arena.light}14`);
    context.fillStyle = light;
    context.fillRect(0, top, camera.width, bottom - top);
    context.restore();
    context.strokeStyle = `${arena.light}99`;
    context.lineWidth = 1.5;
    this.quad(context, corners);
    context.stroke();
  }

  /** The front face of a platform, with ribs and a lit upper edge. */
  private paintLip(context: Context, arena: Arena, side: number, row: number, tall: number): void {
    const left = this.camera.project({ x: -side, y: row });
    const right = this.camera.project({ x: side, y: row });
    const cut = tall * 0.7;
    context.save();
    context.beginPath();
    context.moveTo(left.x, left.y - 1);
    context.lineTo(right.x, right.y - 1);
    context.lineTo(right.x - cut, right.y + tall);
    context.lineTo(left.x + cut, left.y + tall);
    context.closePath();
    const face = context.createLinearGradient(0, left.y, 0, left.y + tall);
    face.addColorStop(0, arena.ground);
    face.addColorStop(0.3, arena.seam);
    face.addColorStop(1, arena.shade);
    context.fillStyle = face;
    context.fill();
    context.clip();
    context.fillStyle = "#00000059";
    const gap = this.camera.tile * 0.5;
    for (let x = this.camera.width / 2 % gap; x < right.x; x += gap) context.fillRect(x, left.y, 2, tall);
    context.fillStyle = arena.light;
    context.fillRect(left.x, left.y, right.x - left.x, 2);
    context.restore();
  }

  /** A slot on the bench, narrower at the back like everything else. */
  benchSlot(context: Context, index: number, inset = 0.05): void {
    const x = (index - (BENCH_SIZE - 1) / 2) * BENCH_GAP;
    const half = BENCH_GAP / 2 - inset;
    const back = BENCH_ROW - 0.42 + inset;
    const front = BENCH_ROW + 0.36 - inset;
    this.quad(context, [
      { x: x - half, y: back }, { x: x + half, y: back }, { x: x + half, y: front }, { x: x - half, y: front },
    ]);
  }

  private paintBench(context: Context, arena: Arena): void {
    const side = (BENCH_SIZE * BENCH_GAP) / 2 + 0.08;
    const back = BENCH_ROW - 0.5;
    const front = BENCH_ROW + 0.44;
    this.paintLip(context, arena, side, front, this.camera.tile * 0.14);
    this.quad(context, [{ x: -side, y: back }, { x: side, y: back }, { x: side, y: front }, { x: -side, y: front }]);
    context.fillStyle = arena.seam;
    context.fill();
    context.fillStyle = `${arena.shade}80`;
    context.fill();
    for (let index = 0; index < BENCH_SIZE; index++) {
      this.benchSlot(context, index);
      context.fillStyle = `${arena.ground}8c`;
      context.fill();
      context.strokeStyle = `${arena.light}40`;
      context.lineWidth = 1;
      context.stroke();
    }
  }
}

/** Does all of a job at once. */
function finish<Result>(work: Generator<void, Result>): Result {
  for (;;) {
    const { done, value } = work.next();
    if (done) return value;
  }
}

const wrap = (value: number) => value - Math.floor(value);

// ---- Floors -----------------------------------------------------------------

/** Slab width and height in board units, and how far each row is shifted. */
const SLABS: Record<FloorKind, { width: number; height: number; shift: number; bevel: number; cracks: number; wear: number }> = {
  deck: { width: 2.15, height: 1.45, shift: 0, bevel: 0.5, cracks: 0, wear: 0.5 },
  asphalt: { width: 8.6, height: 4.35, shift: 0, bevel: 0.2, cracks: 26, wear: 1 },
  slabs: { width: 1.72, height: 1.09, shift: 0.5, bevel: 0.45, cracks: 14, wear: 0.9 },
  marble: { width: 2.15, height: 1.45, shift: 0.5, bevel: 0.35, cracks: 5, wear: 0.3 },
  stone: { width: 1.08, height: 0.73, shift: 0.5, bevel: 0.4, cracks: 8, wear: 0.7 },
  ice: { width: 8.6, height: 8.7, shift: 0, bevel: 0, cracks: 22, wear: 0.6 },
};

/** The floor seen straight from above. */
function* paintFloor(arena: Arena, emblem: HTMLImageElement | null): Generator<void, HTMLCanvasElement> {
  const canvas = document.createElement("canvas");
  const width = (canvas.width = Math.round(SIDE * 2 * GRAIN));
  const height = (canvas.height = Math.round((FRONT - FAR) * GRAIN));
  const context = canvas.getContext("2d")!;
  // The same arena must look the same every time.
  const rng = new Rng(arena.name.length * 7919 + arena.horizon * 1000);
  const random = () => rng.next();
  const look = SLABS[arena.floor];
  context.fillStyle = arena.ground;
  context.fillRect(0, 0, width, height);

  const slabWidth = look.width * GRAIN;
  const slabHeight = look.height * GRAIN;
  for (let y = 0, row = 0; y < height; y += slabHeight, row++)
    for (let x = row % 2 ? -slabWidth * look.shift : 0; x < width; x += slabWidth) {
      context.fillStyle = random() > 0.5 ? arena.light : arena.seam;
      context.globalAlpha = random() * 0.13;
      context.fillRect(x, y, slabWidth, slabHeight);
      if (!look.bevel) continue;
      context.globalAlpha = look.bevel;
      context.fillStyle = arena.seam;
      context.fillRect(x, y + slabHeight - 3, slabWidth, 3);
      context.fillRect(x + slabWidth - 3, y, 3, slabHeight);
      context.globalAlpha = look.bevel * 0.3;
      context.fillStyle = arena.light;
      context.fillRect(x, y, slabWidth, 1.5);
      context.fillRect(x, y, 1.5, slabHeight);
    }

  for (let index = 0; index < 60 * look.wear; index++) {
    if (index % 8 === 0) yield;
    const radius = (0.3 + random() * 1.3) * GRAIN;
    const x = random() * width;
    const y = random() * height;
    const stain = context.createRadialGradient(x, y, 0, x, y, radius);
    stain.addColorStop(0, random() > 0.35 ? arena.seam : arena.light);
    stain.addColorStop(1, "transparent");
    context.globalAlpha = random() * 0.16;
    context.fillStyle = stain;
    context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  yield;
  const pale = arena.floor === "ice";
  context.strokeStyle = pale ? arena.light : arena.seam;
  for (let index = 0; index < look.cracks; index++) {
    let x = random() * width;
    let y = random() * height;
    let angle = random() * Math.PI * 2;
    context.globalAlpha = pale ? 0.2 + random() * 0.35 : 0.35 + random() * 0.3;
    context.lineWidth = 0.8 + random() * 1.6;
    context.beginPath();
    context.moveTo(x, y);
    for (let bend = 0; bend < (pale ? 9 : 6); bend++) {
      angle += (random() - 0.5) * (pale ? 0.5 : 1.3);
      const length = (0.12 + random() * (pale ? 0.6 : 0.25)) * GRAIN;
      x += Math.cos(angle) * length;
      y += Math.sin(angle) * length;
      context.lineTo(x, y);
    }
    context.stroke();
  }

  if (arena.floor === "deck") {
    // Landing marks inside the edge, as on the game's decks.
    context.globalAlpha = 0.5;
    context.strokeStyle = "#ffd21f";
    context.lineWidth = 5;
    context.strokeRect(GRAIN * 0.2, GRAIN * 0.2, width - GRAIN * 0.4, height - GRAIN * 0.4);
  }
  if (emblem) {
    const size = 5.2 * GRAIN;
    const mark = document.createElement("canvas");
    mark.width = mark.height = size;
    const ink = mark.getContext("2d")!;
    ink.drawImage(emblem, 0, 0, size, size);
    ink.globalCompositeOperation = "source-in";
    ink.fillStyle = arena.floor === "marble" ? arena.seam : arena.light;
    ink.fillRect(0, 0, size, size);
    context.globalAlpha = arena.floor === "marble" ? 0.32 : 0.2;
    context.drawImage(mark, (width - size) / 2, (3.5 - FAR) * GRAIN - size / 2);
  }

  context.globalAlpha = 1;
  yield;
  const { data } = context.getImageData(0, 0, width, height);
  const across = width * 4;
  for (let index = 0; index < data.length; index += 4) {
    if (index % (across * 48) === 0) yield;
    const grain = (random() - 0.5) * 16 * look.wear;
    data[index] += grain;
    data[index + 1] += grain;
    data[index + 2] += grain;
  }
  context.putImageData(new ImageData(data, width, height), 0, 0);
  yield;
  return canvas;
}

// ---- Air ----------------------------------------------------------------------

type Mote = { x: number; y: number; pace: number; phase: number; strength: number; color: string };
type AirLook = {
  count: number;
  /** Screen widths and heights crossed per second. */
  drift: number;
  fall: number;
  sway: number;
  size: number;
  alpha: number;
  colors: string[];
  shape: "dot" | "flake" | "ring" | "streak";
  glow?: boolean;
};

const AIR: Record<AirKind, AirLook> = {
  dust: { count: 26, drift: 0.02, fall: 0.006, sway: 0.01, size: 1.3, alpha: 0.35, colors: ["#ffffff"], shape: "dot" },
  ash: { count: 46, drift: -0.018, fall: 0.035, sway: 0.012, size: 1.8, alpha: 0.5, colors: ["#b9b2ad", "#77716d"], shape: "flake" },
  embers: { count: 44, drift: 0.015, fall: -0.05, sway: 0.012, size: 1.5, alpha: 0.85, colors: ["#ff7a3d", "#ffb15c"], shape: "dot", glow: true },
  motes: { count: 30, drift: 0.008, fall: -0.012, sway: 0.01, size: 1.8, alpha: 0.5, colors: ["#fff3cf"], shape: "dot", glow: true },
  petals: { count: 24, drift: 0.03, fall: 0.04, sway: 0.02, size: 3.2, alpha: 0.6, colors: ["#e9b6a6", "#d98f86"], shape: "flake" },
  rain: { count: 90, drift: 0.06, fall: 1.1, sway: 0, size: 20, alpha: 0.24, colors: ["#c5ccff"], shape: "streak" },
  bubbles: { count: 26, drift: 0.003, fall: -0.035, sway: 0.008, size: 2.6, alpha: 0.4, colors: ["#b8fff0"], shape: "ring" },
  snow: { count: 80, drift: 0.022, fall: 0.055, sway: 0.012, size: 1.8, alpha: 0.75, colors: ["#ffffff"], shape: "dot" },
  confetti: { count: 40, drift: 0.01, fall: 0.05, sway: 0.02, size: 3, alpha: 0.75, colors: ["#ffb52e", "#27b4f2", "#ff5b38", "#ffffff"], shape: "flake" },
};

function makeMotes(kind: AirKind): Mote[] {
  const { count, colors } = AIR[kind];
  return Array.from({ length: count }, (_, index) => ({
    x: Math.random(),
    y: Math.random(),
    pace: 0.6 + Math.random() * 0.8,
    phase: Math.random() * 10,
    strength: 0.35 + Math.random() * 0.65,
    color: colors[index % colors.length],
  }));
}
