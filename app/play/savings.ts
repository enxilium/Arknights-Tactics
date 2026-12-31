// The coins beside the platform, one on a stand for each ten gold that would earn interest: the watched player's along
// its left edge and the opponent's along its right one. Everything is told in the size of a stand, so that the
// proportions are the same on every screen and for every interest limit.
import type { Camera, Point } from "./camera.ts";
import { FLAT } from "./signs.ts";

/** The first stand lies nearest the viewer and the last one below the projectors. */
const COLUMN = { x: 4.4, from: 7.3, to: 4.65 };
/** In tiles: a stand with room for five, and what it keeps from other things. */
const WIDE = 0.34;
const GAP = 0.03;
/** Pixels that the list of traits takes from the left of the window. */
const TRAITS = 212;
/** Stands get smaller only when more than this many have to fit. */
const ROOMY = 5;

/** In sizes of a stand: half its width, how thick it is, and how far down it reaches. */
export const STAND = { half: 0.5, thick: 0.14, foot: 0.5 * FLAT + 0.14 };
/** How wide a coin's picture is, how far above the middle of the stand it floats, and where the coin itself ends in it. */
export const COIN = { wide: 1.02, up: 0.2, top: 0.2 + 0.39 };

export type Stand = Point & { size: number };

type View = Pick<Camera, "project" | "depth" | "tile" | "width">;

/** Tiles from the middle to the stands. Where the window is narrow they stand closer to it, on the platform. */
const across = (camera: View): number => Math.min(COLUMN.x, (camera.width / 2 - TRAITS) / (camera.tile * camera.depth(COLUMN.from)) - WIDE / 2);

/** How far from the middle something may reach that must not cover them. */
export const inside = (camera: View): number => across(camera) - WIDE / 2 - GAP;

export function standsFor(camera: View, rival: boolean, most: number): Stand[] {
  const places = Math.max(ROOMY, most);
  const step = (COLUMN.from - COLUMN.to) / (ROOMY - 1);
  const scale = (ROOMY - 1) / (places - 1);
  const x = across(camera);
  return Array.from({ length: most }, (_, index) => {
    const y = COLUMN.from - index * step * scale;
    return { ...camera.project({ x: rival ? x : -x, y }), size: WIDE * scale * camera.tile * camera.depth(y) };
  });
}

/** `light` is the color of the arena, and `held` the ring round a stand with a coin on it. */
export function drawStand(context: CanvasRenderingContext2D, { x, y, size }: Stand, coin: CanvasImageSource | null, { light, seam, shade, held }: Record<"light" | "seam" | "shade" | "held", string>): void {
  context.save();
  context.translate(x, y);
  context.scale(size, size);
  const disc = (drop: number) => {
    context.beginPath();
    context.ellipse(0, drop, STAND.half, STAND.half * FLAT, 0, 0, Math.PI * 2);
  };
  context.fillStyle = shade;
  disc(STAND.thick);
  context.fill();
  context.fillStyle = seam;
  disc(0);
  context.fill();
  context.globalAlpha = coin ? 1 : 0.35;
  context.strokeStyle = coin ? held : light;
  context.lineWidth = 0.05;
  context.stroke();
  if (coin) context.drawImage(coin, -COIN.wide / 2, -COIN.up - COIN.wide / 2, COIN.wide, COIN.wide);
  context.restore();
}
