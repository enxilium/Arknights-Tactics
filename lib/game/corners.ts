// The corners of the platform where nobody is ever fielded: beside the nearest row on the left, and beside the one
// behind it on the right. What an origin gathers over the match stands in one, and the Doctor waits in another.
import { COLS, ROW_GAP, type Place } from "./hex.ts";
import { TRAIT_BY_ID } from "./set.ts";
import { countTraits, type Fielded } from "./traits.ts";

/** The origins whose gains stand on the board. Yan's LMD shows in the shop that takes it. */
export const GATHERERS = ["ursus", "karlan", "kazimierz"] as const;
export type Gatherer = (typeof GATHERERS)[number];

/** In tiles from the middle, and in rows. The third is for whoever has more than two of them. */
export const CORNERS = { left: { x: -3.78, y: 7 }, right: { x: 3.78, y: 6 }, behind: { x: 3.78, y: 3.7 } };
export type Corner = keyof typeof CORNERS;

/** The corner that each prefers. Karlan and Kazimierz stand across from Ursus. */
const LIKES: Record<Gatherer, Corner> = { ursus: "right", karlan: "left", kazimierz: "left" };

/** Where each origin's things stand that is active on a board. */
export function cornersOf(units: Iterable<Fielded>): { kind: Gatherer; corner: Corner }[] {
  const active = new Set(countTraits(units).flatMap(({ def, tier }) => (tier ? [TRAIT_BY_ID.get(def.id)?.code] : [])));
  const kinds = GATHERERS.filter((kind) => active.has(kind));
  const taken = new Map<Corner, Gatherer>();
  for (const kind of kinds) if (!taken.has(LIKES[kind])) taken.set(LIKES[kind], kind);
  // Whoever finds its corner taken goes to the other one, and a third behind.
  for (const kind of kinds) {
    if ([...taken.values()].includes(kind)) continue;
    const corner = (["right", "left", "behind"] as const).find((one) => !taken.has(one));
    if (corner) taken.set(corner, kind);
  }
  return [...taken].map(([corner, kind]) => ({ kind, corner }));
}

/** A place on the platform as the Doctor counts it. */
export const placeAt = ({ x, y }: { x: number; y: number }): Place => ({ x: x + (COLS - 0.5) / 2, y: y * ROW_GAP });

/** Where the Doctor waits: on the left, unless that is taken. It may walk through whatever stands there. */
export function homeOf(units: Iterable<Fielded>): Place {
  const taken = new Set(cornersOf(units).map(({ corner }) => corner));
  if (!taken.has("left")) return placeAt({ ...CORNERS.left, x: -3.75 });
  return placeAt(taken.has("right") ? { x: -3.75, y: 4.4 } : { ...CORNERS.right, x: 3.75 });
}

const near = (a: Place, b: Place): boolean => Math.hypot(a.x - b.x, a.y - b.y) < 0.55;

/** Where visitors stand, the best first: at the board's sides, three rows apart so that nobody's name hides a face. Only the last two are squeezed in. */
const GUESTS = [CORNERS.right, { x: 3.78, y: 3 }, { x: -3.78, y: 4 }, { x: 3.78, y: 0 }, { x: -3.78, y: 1 }, { x: 3.78, y: 1.5 }, { x: 3.78, y: 4.5 }];

/** Where a visitor arrives on a board: at the first free place, clear of everyone in `taken` and of what the units there have gathered. */
export function guestPlace(units: Iterable<Fielded>, taken: readonly Place[]): Place {
  const things = cornersOf(units).map(({ corner }) => placeAt(CORNERS[corner]));
  const open = GUESTS.map(placeAt).filter((at) => !things.some((thing) => near(at, thing)));
  const room = (at: Place) => Math.min(...taken.map((other) => Math.hypot(at.x - other.x, at.y - other.y)));
  // On a full board it is where the others are furthest away.
  return open.find((at) => room(at) >= 0.7) ?? open.reduce((best, at) => (room(at) > room(best) ? at : best));
}
