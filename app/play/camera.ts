// The one view of the board. Everything on screen is placed through it.
import { ROWS } from "../../lib/game/hex.ts";

export type Point = { x: number; y: number };

const NEAR = ROWS - 1;
/** How quickly things shrink with distance. The far row is drawn at 80%. */
const SLOPE = 0.25 / NEAR;
/** Height of a row next to the viewer, in tiles. The lower the camera, the larger the tiles that fit. */
const ROW_STEP = 0.6;
/** Tiles from the near row up to the point where rows would vanish. */
const RISE = ROW_STEP / SLOPE;
export const BENCH_ROW = 8.7;
/** Room kept clear above the board for the stage bar and below it for the shop. */
export const TOP = 52;
const GAP = 4;
/** Room for heads above the far row and for the bench below the near one, in tiles. */
const HEAD = 0.95;
const FOOT = 0.42;
/** How tall the shop is. play.css says the same in --card and --shop. */
export function shopHeight(width: number, height: number): number {
  return 56 + Math.max(124, Math.min(156, height * 0.172, (width - 280) * 0.144));
}
/** Tiles across the board, with room beside it. */
const ACROSS = 8.6;

/** A close look at one place on the board, this many tiles wide. */
export type Focus = Point & { across: number };
/** A place on the board, or the whole board without the bench and the game's panels. */
export type Framing = Focus | "board";
/** Part of the picture enlarged: whatever is at `p` in all of it is drawn at `p * by + (x, y)`. */
export type Closeup = Point & { by: number };

export class Camera {
  width = 0;
  height = 0;
  tile = 90;
  /** How much the picture is enlarged. */
  zoom = 1;
  private centerX = 0;
  /** Screen height of the near row. */
  private near = 0;

  layout(width: number, height: number, framing?: Framing, closeup: Closeup | null = null): void {
    this.frame(width, height, framing);
    const { by, x, y } = closeup ?? { by: 1, x: 0, y: 0 };
    this.zoom = by;
    this.tile *= by;
    this.centerX = this.centerX * by + x;
    this.near = this.near * by + y;
  }

  private frame(width: number, height: number, framing?: Framing): void {
    this.width = width;
    this.height = height;
    if (framing === "board") {
      const above = RISE * (1 - this.depth(0)) + HEAD;
      const tall = above + 2 * FOOT;
      this.tile = Math.min(height / tall, width / ACROSS);
      this.centerX = width / 2;
      this.near = (height - tall * this.tile) / 2 + above * this.tile;
      return;
    }
    if (framing) {
      const focus = framing;
      const depth = this.depth(focus.y);
      this.tile = Math.min(width / focus.across, height / 2.6) / depth;
      this.centerX = width / 2 - focus.x * this.tile * depth;
      // Feet stand low in the picture, which leaves room for effects overhead.
      this.near = height * 0.72 - RISE * this.tile * (depth - 1);
      return;
    }
    this.centerX = width / 2;
    const above = RISE * (1 - this.depth(0)) + HEAD;
    const below = RISE * (this.depth(BENCH_ROW) - 1) + FOOT;
    const space = height - TOP - shopHeight(width, height) - GAP;
    this.tile = Math.max(40, Math.min(space / (above + below), (width - 456) / ACROSS));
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

  /** `project` into a point that is there already, `drop` tiles down the screen. Effects do this for every corner. */
  lay(x: number, y: number, drop: number, out: Point): void {
    const depth = this.depth(y);
    out.x = this.centerX + x * this.tile * depth;
    out.y = this.near + RISE * this.tile * (depth - 1) + drop * this.tile * depth;
  }

  /** The place on the floor under a point. */
  floorAt(x: number, y: number): Point {
    const row = this.rowAt(y);
    return { x: (x - this.centerX) / (this.tile * this.depth(row)), y: row };
  }

  /** The row seen at a screen height. */
  rowAt(screenY: number): number {
    const depth = 1 + (screenY - this.near) / (RISE * this.tile);
    return NEAR - (1 / depth - 1) / SLOPE;
  }
}
