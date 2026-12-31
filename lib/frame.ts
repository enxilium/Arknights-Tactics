import type { Crop } from "./png.ts";

/** How far a card's art reaches left of its frame, as a share of the frame's width. The traits lie over it. */
export const REACH = 5 / 8;

/** How far it reaches above the frame, and how tall it is, as shares of the frame's width. */
export const ABOVE = 1 / 16;
export const TALL = 15 / 16;

/** The part of the painting a card shows: the frame around the face, more of the figure below, and room for the traits to its left. */
export function cardCut([x, y, wide]: Crop): { left: number; top: number; width: number; height: number } {
  const reach = Math.round(wide * REACH);
  return { left: x - reach, top: y - Math.round(wide * ABOVE), width: wide + reach, height: Math.round(wide * TALL) };
}

/** The nearest frame that can be cut: a sensible width in whole pixels, centred somewhere on the painting. */
export function fitFrame([across, down]: readonly [width: number, height: number], [x, y, wide]: Crop): Crop {
  const width = Math.round(Math.min(Math.max(wide, 64), across * 1.25));
  const within = (value: number, half: number, size: number) =>
    Math.min(Math.max(Math.round(value), Math.ceil(-half)), Math.floor(size - half));
  return [within(x, width / 2, across), within(y, width * 0.375, down), width];
}
