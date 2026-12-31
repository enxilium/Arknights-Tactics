// Wang's stones on the floor: a large go stone for each, and an outline around the tiles that feel it.
import type { Laid } from "@/lib/game/stones";
import { drawStone } from "./finale";
import { COLOR } from "./palette";

type Point = { x: number; y: number };
/** A stone on the board as it is seen, with X in tiles from the centre and Y in rows. */
export type Seen = Omit<Laid, "tile"> & { at: Point };

/** Larger than those that Wang's own ability lays, which are drawn at 1. */
const LARGE = 1.24;
/** How high up a point still means the stone and not a unit that stands on it, in tiles. */
export const STONE_TALL = 0.1;
/** The tiles around one, each past the edge from a corner to the next. */
const CORNERS: readonly [number, number][] = [[-0.5, 1 / 3], [-0.5, -1 / 3], [0, -2 / 3], [0.5, -1 / 3], [0.5, 1 / 3], [0, 2 / 3]];
const AROUND: readonly [number, number][] = [[-1, 0], [-0.5, -1], [0.5, -1], [1, 0], [0.5, 1], [-0.5, 1]];

export function drawLargeStone(context: CanvasRenderingContext2D, at: Point, size: number, age: number, black: boolean, flat: number): void {
  drawStone(context, at, size * LARGE, age, black, flat);
}

/** The tiles that feel a stone, as one shape in the colour of whose it is. They light up while it is `held`. */
export function drawReach(context: CanvasRenderingContext2D, { at, black, enemy }: Seen, held: boolean, onBoard: (at: Point) => boolean, project: (at: Point) => Point): void {
  const tiles = [at, ...AROUND.map(([x, y]) => ({ x: at.x + x, y: at.y + y }))].filter(onBoard);
  const corner = (tile: Point, index: number) => {
    const [x, y] = CORNERS[index % CORNERS.length];
    return project({ x: tile.x + x, y: tile.y + y });
  };
  context.save();
  context.beginPath();
  for (const tile of tiles) {
    CORNERS.forEach((_, index) => {
      const { x, y } = corner(tile, index);
      if (index) context.lineTo(x, y);
      else context.moveTo(x, y);
    });
    context.closePath();
  }
  context.globalAlpha = black ? (held ? 0.62 : 0.3) : held ? 0.5 : 0.14;
  context.fillStyle = black ? "#07090d" : "#ffffff";
  context.fill();
  context.beginPath();
  for (const tile of tiles)
    AROUND.forEach(([x, y], index) => {
      if (tiles.some((other) => Math.abs(other.x - tile.x - x) < 0.1 && Math.abs(other.y - tile.y - y) < 0.1)) return;
      const [from, to] = [corner(tile, index), corner(tile, index + 1)];
      context.moveTo(from.x, from.y);
      context.lineTo(to.x, to.y);
    });
  context.lineCap = "round";
  context.globalAlpha = held ? 1 : 0.75;
  context.strokeStyle = enemy ? COLOR.enemy : COLOR.health;
  context.lineWidth = held ? 3 : 2;
  context.stroke();
  context.restore();
}
