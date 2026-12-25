// The one view of the board. Everything on screen is placed through it.
import { ROWS } from "../../lib/game/hex.ts";

export type Point = { x: number; y: number };

const NEAR = ROWS - 1;
/** How quickly things shrink with distance. The far row is drawn at 80%. */
const SLOPE = 0.25 / NEAR;
/** Height of a row next to the viewer, in tiles. */
const ROW_STEP = 0.76;
/** Tiles from the near row up to the point where rows would vanish. */
const RISE = ROW_STEP / SLOPE;
export const BENCH_ROW = 8.8;
/** Room kept clear above the board for the stage bar and below it for the shop. */
const TOP = 60;
const BOTTOM = 192;
/** Room for heads above the far row and for the bench below the near one, in tiles. */
const HEAD = 1.15;
const FOOT = 0.42;

export class Camera {
  width = 0;
  height = 0;
  tile = 90;
  private centerX = 0;
  /** Screen height of the near row. */
  private near = 0;

  layout(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.centerX = width / 2;
    const above = RISE * (1 - this.depth(0)) + HEAD;
    const below = RISE * (this.depth(BENCH_ROW) - 1) + FOOT;
    const space = height - TOP - BOTTOM;
    this.tile = Math.max(40, Math.min(space / (above + below), (width - 456) / 8.6));
    const spare = space - (above + below) * this.tile;
    this.near = TOP + spare / 2 + above * this.tile;
  }

  /** Size of things in a row, where the near row is 1. */
  depth(row: number): number {
    return 1 / (1 + SLOPE * (NEAR - row));
  }

  /** Board position (tiles from the centre, rows) to CSS pixels. */
  project({ x, y }: Point): Point {
    const depth = this.depth(y);
    return { x: this.centerX + x * this.tile * depth, y: this.near + RISE * this.tile * (depth - 1) };
  }

  /** The row seen at a screen height. */
  rowAt(screenY: number): number {
    const depth = 1 + (screenY - this.near) / (RISE * this.tile);
    return NEAR - (1 / depth - 1) / SLOPE;
  }
}
