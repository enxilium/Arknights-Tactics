// What marks a finale: the floor darkens around its user, and the board shakes. Also a blade, a field and go stones, which some finales need.
import { PLATFORM } from "@/lib/game/doctors";
import type { Point } from "./sparks";

/** Seconds the dark takes to fall, how long it stays whole, and how long it takes to ease and to lift. */
const DARK = { falls: 0.18, whole: 1.5, eases: 0.8, lifts: 0.6 };
/** How dark the floor is at first, and for as long as the finale goes on. */
const DEPTH = { whole: 0.78, after: 0.5 };
/** Seconds a shake lasts, how far it goes in tiles, and how many times a second it turns. */
const SHAKE = { time: 0.5, far: 0.09, rate: 17 };
/** Seconds a stone falls, from how many tiles up, and its size in tiles. */
const STONE = { falls: 0.14, high: 0.9, wide: 0.36, thick: 0.1 };

/** The light around its user, in tiles: at first, and once it is about to strike. */
const POOL = { first: 1.6, full: 4.2 };
/** A blade as tall as the board: how far its middle runs ahead of its ends and how thick it is, in tiles, how many layers its light has, and the glow it leaves behind. */
const BLADE = { bow: 2.4, thick: 1.5, layers: 26, ghosts: 44, apart: 0.075, fades: 0.35 };
/** A field on the floor: seconds until it is open, seconds between the rings that run outwards, and the points of its rim. */
const FIELD = { opens: 0.45, beat: 1, points: 72 };

export type Dark = { since: number; lifted: number | null; /** When its user has gathered all it needs. */ ready: number };

/** How far the light reaches, in tiles. */
export const reachOf = ({ since, ready }: Dark, now: number): number =>
  POOL.first + (POOL.full - POOL.first) * Math.min(1, (now - since) / Math.max(0.1, ready - since)) ** 1.6;

/** How dark the floor is, from 0 to 1. */
export function darkness({ since, lifted }: Dark, now: number): number {
  const age = now - since;
  const eased = Math.min(1, Math.max(0, age - DARK.whole) / DARK.eases);
  const deep = Math.min(1, age / DARK.falls) * (DEPTH.whole + (DEPTH.after - DEPTH.whole) * eased);
  return lifted === null ? deep : deep * Math.max(0, 1 - (now - lifted) / DARK.lifts);
}

/** Lays the dark over the floor, with light left around `at`. `size` is a tile there. */
export function drawDark(context: CanvasRenderingContext2D, at: Point, size: number, reach: number, depth: number, color: string): void {
  if (depth <= 0) return;
  const { width, height } = context.canvas;
  context.save();
  const far = size * (3.4 + reach);
  const pool = context.createRadialGradient(at.x, at.y, size * 0.4, at.x, at.y, far);
  pool.addColorStop(0, "#05070c00");
  pool.addColorStop(0.35, "#05070cb0");
  pool.addColorStop(1, "#05070c");
  context.globalAlpha = depth;
  context.fillStyle = pool;
  context.fillRect(0, 0, width, height);
  context.globalCompositeOperation = "lighter";
  context.translate(at.x, at.y);
  context.scale(1, 0.5);
  const light = context.createRadialGradient(0, 0, 0, 0, 0, size * reach);
  light.addColorStop(0, color);
  light.addColorStop(1, `${color}00`);
  context.globalAlpha = depth * 0.45;
  context.fillStyle = light;
  context.fillRect(-size * reach, -size * reach, size * reach * 2, size * reach * 2);
  context.restore();
}

/** Where the board is for now, in tiles from its place. It settles down as `age` goes on. */
export function shaking(age: number): Point {
  if (age < 0 || age >= SHAKE.time) return { x: 0, y: 0 };
  const left = (1 - age / SHAKE.time) ** 2 * SHAKE.far;
  return { x: Math.sin(age * SHAKE.rate * Math.PI * 2) * left, y: Math.cos(age * SHAKE.rate * 1.3 * Math.PI * 2) * left * 0.7 };
}

export type Blade = { from: Point; to: Point; since: number; time: number; color: string };

/** One blade of light crosses the whole board. `project` turns a place on it into pixels. False once it is gone. */
export function drawBlade(context: CanvasRenderingContext2D, { from, to, since, time, color }: Blade, now: number, tile: number, rows: number, project: (at: Point) => Point): boolean {
  const age = now - since;
  if (age > time + BLADE.fades) return false;
  const way = to.x > from.x ? 1 : -1;
  const left = Math.min(1, (time + BLADE.fades - age) / BLADE.fades);
  const moon = (x: number, thick: number) => {
    const [top, bottom] = [project({ x: x - way * BLADE.bow, y: -1 }), project({ x: x - way * BLADE.bow, y: rows - 0.2 })];
    const middle = project({ x, y: rows / 2 - 0.6 });
    // The curve passes through the middle, so its handle lies twice as far out.
    const handle = { x: 2 * middle.x - (top.x + bottom.x) / 2, y: 2 * middle.y - (top.y + bottom.y) / 2 };
    context.beginPath();
    context.moveTo(top.x, top.y - tile * 0.7);
    context.quadraticCurveTo(handle.x, handle.y, bottom.x, bottom.y);
    context.quadraticCurveTo(handle.x - way * 2 * thick * tile, handle.y, top.x, top.y - tile * 0.7);
    context.closePath();
  };
  const at = from.x + ((to.x - from.x) * age) / time;
  context.save();
  context.globalCompositeOperation = "lighter";
  for (let ghost = BLADE.ghosts; ghost > 0; ghost--) {
    context.globalAlpha = left * 0.03 * (1 - ghost / (BLADE.ghosts + 1));
    context.fillStyle = color;
    moon(at - way * ghost * BLADE.apart, BLADE.thick);
    context.fill();
  }
  // Thin layers on top of each other, so that its light grows softly towards the edge.
  for (let layer = 0; layer < BLADE.layers; layer++) {
    context.globalAlpha = left * 0.05;
    context.fillStyle = color;
    moon(at, BLADE.thick * (1 - layer / BLADE.layers));
    context.fill();
  }
  context.globalAlpha = left;
  context.shadowColor = color;
  context.shadowBlur = tile * 0.35;
  context.fillStyle = "#fffdf2";
  moon(at, BLADE.thick * 0.1);
  context.fill();
  context.restore();
  return true;
}

/** A field on the floor around `at`, `reach` tiles wide each way, with rings that run outwards. It ends where the platform does. */
export function drawField(context: CanvasRenderingContext2D, at: Point, reach: number, age: number, color: string, tile: number, project: (at: Point) => Point): void {
  const open = 1 - (1 - Math.min(1, age / FIELD.opens)) ** 3;
  const ring = (radius: number) => {
    context.beginPath();
    for (let point = 0; point <= FIELD.points; point++) {
      const angle = (point / FIELD.points) * Math.PI * 2;
      const { x, y } = project({ x: at.x + Math.cos(angle) * radius, y: at.y + Math.sin(angle) * radius });
      context.lineTo(x, y);
    }
    context.closePath();
  };
  const { side, far, front } = PLATFORM;
  context.save();
  context.beginPath();
  for (const corner of [{ x: -side, y: far }, { x: side, y: far }, { x: side, y: front }, { x: -side, y: front }]) {
    const { x, y } = project(corner);
    context.lineTo(x, y);
  }
  context.clip();
  context.globalCompositeOperation = "lighter";
  context.strokeStyle = context.fillStyle = color;
  context.globalAlpha = open * 0.12;
  ring(reach * open);
  context.fill();
  for (const [width, alpha] of [[0.3, 0.12], [0.14, 0.25], [0.035, 0.95]]) {
    context.globalAlpha = open * alpha;
    context.lineWidth = tile * width;
    context.stroke();
  }
  const run = (age / FIELD.beat) % 1;
  context.globalAlpha = open * 0.5 * (1 - run);
  context.lineWidth = tile * 0.05;
  ring(reach * run);
  context.stroke();
  context.restore();
}

/** A go stone on a tile, which falls into place. `size` is a tile there. */
export function drawStone(context: CanvasRenderingContext2D, at: Point, size: number, age: number, black: boolean, flat: number): void {
  const part = Math.min(1, age / STONE.falls);
  const wide = size * STONE.wide;
  const lift = (1 - part * part) * size * STONE.high;
  const thick = size * STONE.thick;
  const [light, middle, edge] = black ? ["#6d7689", "#232833", "#0a0c11"] : ["#ffffff", "#e6e4dc", "#a9a598"];
  context.save();
  context.globalAlpha = 0.5 * part;
  context.fillStyle = "#000";
  context.beginPath();
  context.ellipse(at.x, at.y + thick * 0.5, wide * 1.12, wide * flat * 1.15, 0, 0, Math.PI * 2);
  context.fill();
  context.globalAlpha = Math.min(1, part * 2);
  const y = at.y - lift;
  context.fillStyle = edge;
  context.beginPath();
  context.ellipse(at.x, y, wide, wide * flat, 0, 0, Math.PI * 2);
  context.fill();
  const shine = context.createRadialGradient(at.x - wide * 0.35, y - thick - wide * flat * 0.4, 0, at.x, y - thick, wide * 1.05);
  shine.addColorStop(0, light);
  shine.addColorStop(0.4, middle);
  shine.addColorStop(1, black ? "#12151c" : "#cfccc1");
  context.fillStyle = shine;
  context.beginPath();
  context.ellipse(at.x, y - thick, wide, wide * flat, 0, 0, Math.PI * 2);
  context.fill();
  // It rings the tile as it lands.
  const rung = (age - STONE.falls) / 0.25;
  if (rung > 0 && rung < 1) {
    context.globalAlpha = (1 - rung) * 0.7;
    context.strokeStyle = black ? "#9aa4ba" : "#ffffff";
    context.lineWidth = 2;
    context.beginPath();
    context.ellipse(at.x, at.y, wide * (1 + rung * 0.5), wide * flat * (1 + rung * 0.5), 0, 0, Math.PI * 2);
    context.stroke();
  }
  context.restore();
}
