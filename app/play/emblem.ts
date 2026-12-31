import { METAL } from "./palette";

/** How far each emblem and its outline reach left, and how far over the bar its right side reaches. */
export const EMBLEM_REACH: Record<number, readonly [left: number, right: number]> = {
  1: [7, 2.5],
  2: [7.5, 10],
  3: [11.5, 10],
};

/** The right half of a larger diamond, open where the inner diamond sits. */
const RIGHT = "M.9-6.9 2-8 10 0 2 8 .9 6.9 7.8 0z";
const LEFT = "M-.9 6.9-2 8-10 0-2-8-.9-6.9-7.8 0z";

/**
 * The emblem of each star level, one richer than the last, as SVG paths around (0, 0).
 * The health bar it sits on runs from y = -5 to y = 5 and carries on to the right.
 * Slanted edges are at 45 degrees and neighbouring pieces run parallel, so they read as one cut shape.
 * Every outline runs clockwise, so holes stay open in the metal but not in its backing.
 */
const EMBLEM: Record<number, string> = {
  // One chevron, exactly as tall as the bar, which runs into its notch.
  1: "M-5.5 0-1.9-3.6H1.6L-2 0 1.6 3.6H-1.9z",
  2: `M-6 0 0-6 6 0 0 6zM-2.6 0 0-2.6 2.6 0 0 2.6z${RIGHT}`,
  // Silver's outer edge on both sides, and a stone in the middle.
  3: `M-6 0 0-6 6 0 0 6zM-3.2 0 0-3.2 3.2 0 0 3.2zM-1.5 0 0-1.5 1.5 0 0 1.5z${RIGHT}${LEFT}`,
};

/** Where the metal catches the light: bright above a hard line, shaded below it. */
export const LIGHT = [[0, 0], [0.5, 0], [0.5, 1], [1, 1]] as const;

/** Emblems away from a health bar, cropped to their own width. The chevron stands upright there, or it reads as "back". */
export const EMBLEM_ALONE: Record<number, { path: string; box: string }> = {
  1: { path: "M0-3.6 4-.4V3.6L0 .4-4 3.6V-.4z", box: "-4 -4.5 8 8.5" },
  2: { path: EMBLEM[2], box: "-6 -9 16 18" },
  3: { path: EMBLEM[3], box: "-10 -9 20 18" },
};

const shapes = new Map<number, Path2D>();

/** Paints an emblem around (0, 0) on a dark backing that follows its outline. */
export function drawEmblem(context: CanvasRenderingContext2D, star: number, backing: string): void {
  let shape = shapes.get(star);
  if (!shape) shapes.set(star, (shape = new Path2D(EMBLEM[star])));
  context.strokeStyle = backing;
  context.lineWidth = 3;
  context.lineJoin = "round";
  context.stroke(shape);
  context.fillStyle = backing;
  context.fill(shape);
  const metal = context.createLinearGradient(0, -9, 0, 9);
  for (const [at, shade] of LIGHT) metal.addColorStop(at, METAL[star][shade]);
  context.fillStyle = metal;
  context.fill(shape, "evenodd");
}
