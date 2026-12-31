// Units that become someone else: those with a hero augment, and W.
import { HERO_AUGMENTS } from "./augments/versions.ts";
import type { OwnedUnit, Player } from "./game.ts";
import { copiesForStar, sellValue, TAKEDOWNS } from "./rules.ts";
import { baseOf, evolutionOf, heroOf, unitDef } from "./set.ts";

/** Who comes to a player who gets a copy of a unit: its hero, with the augment for it. */
export function arrivesAs({ augments }: Pick<Player, "augments">, id: string): string {
  return augments.some((one) => HERO_AUGMENTS[one.id] === id) ? (heroOf(id)?.id ?? id) : id;
}

/** Whether it is what takedowns made of a unit. Nothing merges with it, and there is one at a time. */
export const isEvolved = (id: string): boolean => unitDef(id).takenBy === "takedowns";

/** Turns whoever has the stars and the takedowns for it, the fielded first. They wait while someone else has turned, or while a fight has the board. */
export function evolve({ board, bench }: Pick<Player, "board" | "bench">, boardOpen: boolean): OwnedUnit[] {
  const all = [...board, ...bench].flatMap((unit) => unit ?? []);
  return [...(boardOpen ? board : []), ...bench].flatMap((unit) => {
    const next = unit && !isEvolved(unit.id) && unit.star === 3 && (unit.takedowns ?? 0) >= TAKEDOWNS ? evolutionOf(unit.id) : undefined;
    if (!unit || !next || all.some(({ id }) => id === next.id)) return [];
    unit.id = next.id;
    unit.star = 2;
    return [unit];
  });
}

/** What a unit sells for, and the copies that return to the pool with it. An evolved one is worth the three stars it came from. */
export function worthOf({ id, star }: Pick<OwnedUnit, "id" | "star">): { gold: number; copies: number } {
  const stars = isEvolved(id) ? 3 : star;
  return { gold: sellValue(unitDef(isEvolved(id) ? baseOf(id) : id).cost, stars), copies: copiesForStar(stars) };
}

/** What a unit's panel says of its takedowns. Null for one that they do not change. */
export function takedownText({ id, star, takedowns = 0 }: Pick<OwnedUnit, "id" | "star" | "takedowns">, { board, bench }: Pick<Player, "board" | "bench"> = { board: [], bench: [] }): string | null {
  const next = isEvolved(id) ? undefined : evolutionOf(id);
  if (!next) return null;
  const count = `${Math.min(takedowns, TAKEDOWNS)} of ${TAKEDOWNS} takedowns`;
  if ([...board, ...bench].some((unit) => unit?.id === next.id)) return `${count}. There is one ${next.name} at a time.`;
  return star < 3 ? `${count}. At 3 stars she becomes ${next.name}.` : `${count} until she becomes ${next.name}.`;
}
