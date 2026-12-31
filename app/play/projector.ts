// The projectors that show augments on the board: a lamp on the floor, and the augments in a row in its light, the first
// one on the left. Without any there is no projector. The scene draws them, and the interface lays the augments in the light.
import type { Point } from "./camera";
import { FLAT } from "./signs";

/** Tiles from the middle and row of the lamp. A rival's stands across the board. */
export const PROJECTOR = { own: { x: -4.02, y: 3.9 }, rival: { x: 3.88, y: 2.9 } };
/** In tiles: an augment, the room between two of them, and the height of the row. play.css has the first two in `.holder`. */
const ROW = { size: 0.33, gap: 0.06, foot: 0.95 };
/** Pixels an augment has at least, so that it can be told in a small window. */
const LEAST = 26;

/** How large a projector is drawn where a tile is so many pixels wide. */
export const projectorSize = (tile: number): number => Math.max(tile, LEAST / ROW.size);
/** Where the row ends, above the lamp. */
export const rowFrom = (size: number): number => ROW.foot * size;

const BLACK = "#0d0f12";
const STEEL = ["#7d8995", "#3d4751", "#1b2026"];
/** The lamp's rings from the floor up: how wide, how low and in what color. */
const RINGS = [
  [0.33, 0.06, BLACK],
  [0.33, 0, STEEL[1]],
  [0.27, -0.015, STEEL[2]],
  [0.21, -0.03, BLACK],
  [0.21, -0.07, STEEL[0]],
  [0.15, -0.075, BLACK],
] as const;
/** Where the light leaves the lamp, and half its width there. */
const LENS = { y: -0.075, half: 0.12 };

/** `light` is the color of its side. */
export function drawProjector(context: CanvasRenderingContext2D, at: Point, size: number, light: string, augments: number): void {
  const low = -ROW.foot;
  const top = low - ROW.size;
  /** From the middle of the row to its end. */
  const end = (augments * ROW.size + (augments - 1) * ROW.gap) / 2;

  const trace = (points: readonly (readonly [number, number])[]) => {
    context.beginPath();
    for (const [x, y] of points) context.lineTo(x, y);
  };
  /** Shades from one height to another. */
  const shades = (from: number, to: number, ...colors: string[]) => {
    const made = context.createLinearGradient(0, from, 0, to);
    colors.forEach((color, index) => made.addColorStop(index / (colors.length - 1), color));
    return made;
  };
  const beam = (fill: CanvasGradient, points: readonly (readonly [number, number])[]) => {
    trace(points);
    context.closePath();
    context.fillStyle = fill;
    context.fill();
  };
  const disc = (fill: string, across: number, y: number) => {
    context.beginPath();
    context.ellipse(0, y, across, across * FLAT, 0, 0, Math.PI * 2);
    context.fillStyle = fill;
    context.fill();
  };
  /** Shadow or light on the floor, which fades outward. */
  const pool = (color: string, strength: number, across: number, x: number, y: number) => {
    context.save();
    context.translate(x, y);
    context.scale(across, across * FLAT);
    const made = context.createRadialGradient(0, 0, 0, 0, 0, 1);
    made.addColorStop(0, color);
    made.addColorStop(0.4, `${color}b0`);
    made.addColorStop(1, `${color}00`);
    context.globalAlpha = strength;
    context.fillStyle = made;
    context.fillRect(-1, -1, 2, 2);
    context.restore();
  };

  context.save();
  context.translate(at.x, at.y);
  context.scale(size, size);
  context.lineJoin = "miter";

  pool("#000000", 0.62, 0.5, 0.03, 0.05);
  pool(light, 0.5, 0.75, 0, 0);
  for (const [across, y, fill] of RINGS) disc(fill, across, y);
  context.fillStyle = light;
  for (const turn of [0.15, 0.5, 0.85]) {
    const angle = turn * Math.PI;
    context.fillRect(Math.cos(angle) * 0.3 - 0.03, Math.sin(angle) * 0.3 * FLAT - 0.012, 0.06, 0.024);
  }

  // Its light spreads to the ends of the row and fades above it, brightest in the middle and along both edges.
  const reach = end + 0.03;
  const over = top - 0.08;
  context.save();
  context.globalCompositeOperation = "lighter";
  beam(shades(LENS.y, over, `${light}a0`, `${light}48`, `${light}30`, `${light}00`), [[-LENS.half, LENS.y], [-reach, low], [-reach, over], [reach, over], [reach, low], [LENS.half, LENS.y]]);
  beam(shades(LENS.y, low, "#ffffff60", `${light}00`), [[-0.05, LENS.y], [-0.09, low], [0.09, low], [0.05, LENS.y]]);
  context.strokeStyle = shades(LENS.y, low, light, `${light}60`);
  context.lineWidth = 0.012;
  for (const side of [-1, 1]) {
    trace([[side * LENS.half, LENS.y], [side * reach, low]]);
    context.stroke();
  }
  context.restore();
  disc("#dff0ff", 0.06, LENS.y);

  // Corners round the row
  context.strokeStyle = light;
  context.lineWidth = 0.02;
  const corner = end + 0.045;
  for (const side of [-1, 1]) {
    for (const [y, way] of [[top - 0.045, 1], [low + 0.045, -1]]) {
      trace([[side * (corner - 0.12), y], [side * corner, y], [side * corner, y + way * 0.12]]);
      context.stroke();
    }
  }
  context.restore();
}
