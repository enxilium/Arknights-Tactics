// Whom Ursus has marked: a crown over the health bar, which each level of the trait makes worse for its wearer.
// Also the growth of a Mark of Empathy, which lies around its holder's feet.
import type { Point } from "./camera.ts";
import { LIGHT } from "./emblem.ts";
import { COLOR } from "./palette.ts";

const TAU = Math.PI * 2;
/** Lit and shaded metal at each level of Ursus: iron, iron in the fire, the same drained of light, and gold. */
const METAL = [["#e9b3a6", "#7d2a2c"], ["#ff9a6e", "#a02318"], ["#ff9a6e", "#a02318"], ["#ffe384", "#cf5a14"]] as const;
/** How often the flames change their shape in a second. In steps, since fire does not glide. */
const FLICKER = 13;
/**
 * The crown around (0, 0), 20 wide, on its band: bent iron with teeth of uneven length, so that it looks forced on and not awarded.
 * The last level has two more.
 */
const CROWN = [
  "M-9.4 4 -10.6 -3.4 -6.1 .2 -4.2 -5.4 -1.7 -.6 .4 -8.4 2.6 -.6 5.4 -4.8 6.4 .2 10.4 -4.2 9.2 4z",
  "M-9.8 4 -12.4 -4.2 -7.4 -.2 -6.8 -7 -3.2 -1 -2.4 -8 -.9 -3 .4 -11.4 1.9 -3 3.8 -7.4 4 -1 7.6 -6.2 7.6 -.2 12.2 -5 9.8 4z",
] as const;
/** Where flames stand: on the teeth. */
const TEETH = [
  [[-10.4, -2.6], [-4.2, -4.4], [0.4, -7.2], [5.4, -4], [10.2, -3.4]],
  [[-12, -3.2], [-6.8, -6], [-2.4, -6.6], [0.4, -10], [3.8, -6.4], [7.6, -5.4], [12, -4.2]],
] as const;

/** A number from 0 to 1 that is always the same for one seed. */
const chance = (seed: number): number => {
  const value = Math.sin(seed * 127.1 + 11.7) * 43758.5453;
  return value - Math.floor(value);
};

const paths: Path2D[] = [];

/** The Despot's crown, standing on `at`. `wide` is its width in pixels, and `level` that of Ursus. */
export function drawCrown(context: CanvasRenderingContext2D, at: Point, wide: number, level: number, now: number): void {
  const grand = level >= 4 ? 1 : 0;
  const shape = (paths[grand] ??= new Path2D(CROWN[grand]));
  context.save();
  context.translate(at.x, at.y);
  context.scale(wide / 20, wide / 20);
  context.translate(0, -5.4);
  if (level >= 2) flames(context, TEETH[grand], level >= 4 ? 1.5 : 1, now);
  context.lineJoin = "miter";
  context.strokeStyle = context.fillStyle = "#0d0f12";
  context.lineWidth = 3;
  context.stroke(shape);
  const metal = context.createLinearGradient(0, -9, 0, 4);
  for (const [stop, shade] of LIGHT) metal.addColorStop(stop, METAL[Math.min(level, METAL.length) - 1][shade]);
  context.fillStyle = metal;
  context.fill(shape);
  // The band, and what is set in it: nothing at first, and then the SP that was taken.
  context.fillStyle = "#0d0f12";
  context.fillRect(-9.2, 0.9, 18.4, 0.9);
  if (level >= 3) {
    for (const [x, size] of [[-5.6, 1.5], [0, 2.3], [5.6, 1.5]]) {
      context.fillStyle = "#0d0f12";
      gem(context, x, 1.2, size + 0.9);
      context.fillStyle = COLOR.sp;
      gem(context, x, 1.2, size);
      context.fillStyle = "#f4ffd2";
      gem(context, x - size * 0.2, 1.2 - size * 0.25, size * 0.4);
    }
  }
  context.restore();
}

function gem(context: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  context.beginPath();
  context.moveTo(x - size, y);
  context.lineTo(x, y - size);
  context.lineTo(x + size, y);
  context.lineTo(x, y + size);
  context.fill();
}

/** Ragged tongues of fire, each on its own beat. */
function flames(context: CanvasRenderingContext2D, teeth: readonly (readonly [number, number])[], tall: number, now: number): void {
  for (const [part, color] of [[1, "#ff4a1c"], [0.62, "#ffb02e"], [0.3, "#fff3c4"]] as const) {
    context.fillStyle = color;
    context.beginPath();
    teeth.forEach(([x, y], index) => {
      const beat = Math.floor(now * FLICKER + index * 0.37);
      const high = (5 + chance(beat + index * 17) * 6) * tall * part;
      const wide = (1.9 + chance(beat * 3 + index) * 0.9) * (0.45 + part * 0.55);
      const lean = (chance(beat * 7 + index * 5) - 0.5) * 3.6 * part;
      const foot = y + 2.6;
      context.moveTo(x - wide, foot);
      context.lineTo(x - wide * 0.9 + lean * 0.2, foot - high * 0.45);
      context.lineTo(x + lean, foot - high);
      context.lineTo(x + wide * 0.35 + lean * 0.4, foot - high * 0.55);
      context.lineTo(x + wide, foot - high * 0.4);
      context.lineTo(x + wide * 0.8, foot);
    });
    context.fill();
  }
}

/** How far a Mark of Empathy has grown: a halo of feathers on the floor that fills up, and shines twice as wide once a holder has fallen. */
export function drawEmpathy(context: CanvasRenderingContext2D, at: Point, size: number, { grown, heroic }: { grown: number; heroic: boolean }): void {
  const feathers = 12;
  const full = Math.floor(grown * feathers + 1e-6);
  context.save();
  context.translate(at.x, at.y);
  context.scale(size, size * 0.42);
  for (let index = 0; index < feathers; index++) {
    context.save();
    context.rotate(-Math.PI / 2 + ((index + 0.5) / feathers) * TAU);
    const lit = index < full;
    context.fillStyle = lit ? COLOR.empathy : "#3a3322";
    context.globalAlpha = lit ? 1 : 0.7;
    const far = heroic ? 0.74 : 0.62;
    context.beginPath();
    context.moveTo(0.53, -0.07);
    context.lineTo(far, -0.02);
    context.lineTo(far - 0.03, 0.05);
    context.lineTo(0.53, 0.08);
    context.fill();
    context.restore();
  }
  context.restore();
}
