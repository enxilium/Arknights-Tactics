// Yan's own trade: LMD earned in player combats, and the Lungmen shop that takes it.
import type { Fight, Side } from "./combat.ts";
import { COMPONENTS } from "./items.ts";
import type { Pool } from "./pool.ts";
import type { Rng } from "./rng.ts";
import { copiesForStar, MAX_LEVEL } from "./rules.ts";
import { unitDef } from "./set.ts";

/** What Yan's text calls LMD, by trait level. */
export type Pay = { lmd: number; kill: number };

export type Good =
  | { kind: "prime" | "xp"; amount: number }
  | { kind: "component"; id: string }
  | { kind: "module"; parts: [string, string] }
  | { kind: "unit"; id: string; star: number };
export type Ware = Good & { uid: number; price: number; sold: boolean };
/** This round's wares, and the level of Yan they were laid out for. */
export type Market = { level: number; wares: Ware[] };

/** LMD for goods worth one Originite Prime. */
const RATE = 3;
/** What an item is worth in Originite Prime. */
const WORTH = { component: 7, module: 15 };

/** Each place in the shop holds one of these, by trait level. */
type Place = "unit" | "supplies" | "component" | "module";
const PLACES: Place[][] = [
  ["unit", "supplies", "component"],
  ["unit", "supplies", "component", "module"],
  ["unit", "supplies", "component", "module", "module"],
];
/** Originite Prime or EXP to a pack, and the stars of units, by trait level. */
const PACK = [4, 8, 16];
const STARS = [1, 1, 2];

/** "Money!": at the highest level every player combat also pays this. */
export const JACKPOT = { level: 4, prime: 50, modules: 2 };

/** `off` is a discount in percent. */
function priceOf(good: Good, off: number): number {
  const worth = good.kind === "unit" ? unitDef(good.id).cost * copiesForStar(good.star)
    : good.kind === "component" || good.kind === "module" ? WORTH[good.kind] : good.amount;
  return Math.max(1, Math.round(RATE * worth * (1 - off / 100)));
}

export const anyMarkTwo = (rng: Rng): [string, string] => [rng.pick(COMPONENTS).id, rng.pick(COMPONENTS).id];

/** Lays out new wares. The units among them leave the pool until the shop is cleared. */
export function layOut(level: number, playerLevel: number, pool: Pool, rng: Rng, uid: () => number, off = 0): Market {
  const grade = Math.min(level, PLACES.length) - 1;
  const goods = PLACES[grade].flatMap((place): Good[] => {
    if (place === "component") return [{ kind: place, id: rng.pick(COMPONENTS).id }];
    if (place === "module") return [{ kind: place, parts: anyMarkTwo(rng) }];
    if (place === "supplies") return [{ kind: playerLevel < MAX_LEVEL && rng.int(2) ? "xp" : "prime", amount: PACK[grade] }];
    // Better shops draw as if for a higher level.
    const id = pool.drawForLevel(Math.min(MAX_LEVEL, playerLevel + grade), rng);
    if (!id) return [];
    const whole = STARS[grade] > 1 && pool.take(id, copiesForStar(STARS[grade]) - 1);
    return [{ kind: "unit", id, star: whole ? STARS[grade] : 1 }];
  });
  return { level, wares: goods.map((good) => ({ ...good, uid: uid(), price: priceOf(good, off), sold: false })) };
}

/** Marks down wares that are already laid out. */
export function reprice(market: Market | null, off: number): void {
  for (const ware of market?.wares ?? []) ware.price = priceOf(ware, off);
}

/** Returns unsold units to the pool. */
export function clearAway(market: Market | null, pool: Pool): void {
  for (const ware of market?.wares ?? [])
    if (ware.kind === "unit" && !ware.sold) pool.give(ware.id, copiesForStar(ware.star));
}

/** LMD a side earned in a player combat. */
export function earned(fight: Fight, side: Side, { lmd, kill }: Pay): number {
  const takedowns = fight.fighters
    .filter((fighter) => fighter.side === side && fighter.traits.includes("yan"))
    .reduce((sum, fighter) => sum + fighter.defeats, 0);
  return lmd + kill * takedowns;
}
