// Finds whom the pointer means. Units stand close together and those in front cover those behind.
import type { Point } from "./camera.ts";

/** Where someone's feet are on screen, and how large a tile is there. */
export type Body = Point & { size: number; /** From its foot up, in tiles. A unit's height unless given. */ tall?: number };

/** From the feet up to the chin, in tiles. */
const TALL = 0.75;
/** How far beside that still counts: a little for a click, since the floor there can be meant too, and more for an item. */
export const REACH = { click: 0.4, item: 0.55 };

/** The one whose body is nearest. A point on a tile means whoever stands there, even behind someone's head. Of two on one tile, the lower one is meant at its foot. */
export function nearestBody<One extends Body>({ x, y }: Point, bodies: readonly One[], reach = REACH.item): One | null {
  let best: One | null = null;
  let least = reach;
  const tallOf = (body: Body) => body.tall ?? TALL;
  for (const body of bodies) {
    const above = (body.y - y) / body.size;
    const gap = Math.hypot((x - body.x) / body.size, above - Math.min(tallOf(body), Math.max(0, above)));
    const lower = best !== null && Math.abs(gap - least) < 1e-6 && tallOf(body) < tallOf(best);
    if (gap >= least && !lower) continue;
    least = gap;
    best = body;
  }
  return best;
}
