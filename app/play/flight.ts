// How an item gets from where it is found to its slot. Seconds.
import type { Point } from "./sparks.ts";

/** It is thrown out, hangs for a moment, and is then pulled in. Several are thrown out together and pulled in one by one. */
export const PULL = { thrown: 0.15, next: 0.07, fly: 0.34 };

export type Way = { from: Point; to: Point; /** Where it is thrown to. */ out: Point; turn: number };

export const leaves = (turn: number): number => PULL.thrown + turn * PULL.next;
export const lands = (turn: number): number => leaves(turn) + PULL.fly;

/** Where to throw one of several, in `reach` pixels: up in a fan, or a single one away from where it will go. */
export function outOf(from: Point, to: Point, index: number, of: number, reach: number): Point {
  if (of > 1) {
    const angle = -Math.PI * (0.92 - (0.84 * index) / (of - 1));
    return { x: from.x + Math.cos(angle) * reach * 1.5, y: from.y + Math.sin(angle) * reach };
  }
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  return { x: from.x - ((to.x - from.x) / length) * reach * 0.45, y: from.y - ((to.y - from.y) / length) * reach * 0.45 - reach * 0.35 };
}

/** Its place after some time, and how far it has been pulled in, from 0 to 1. */
export function along({ from, to, out, turn }: Way, time: number): Point & { pulled: number } {
  // Thrown hard, so it is almost there at once.
  const share = 1 - (1 - Math.min(1, Math.max(0, time / PULL.thrown))) ** 3;
  const at = { x: from.x + (out.x - from.x) * share, y: from.y + (out.y - from.y) * share };
  const pulled = Math.min(1, Math.max(0, (time - leaves(turn)) / PULL.fly));
  const near = pulled ** 2.4;
  return { x: at.x + (to.x - at.x) * near, y: at.y + (to.y - at.y) * near, pulled };
}
