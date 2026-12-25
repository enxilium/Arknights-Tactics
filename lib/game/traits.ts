import { TRAITS, unitDef, type TraitDef } from "./set.ts";

export type ActiveTrait = {
  def: TraitDef;
  count: number;
  /** How many tiers are reached. 0 means not active yet. */
  tier: number;
};

/** Counts each different unit once, however many copies are fielded. */
export function countTraits(unitIds: Iterable<string>): ActiveTrait[] {
  const counts = new Map<string, number>();
  for (const id of new Set(unitIds))
    for (const trait of unitDef(id).traits) counts.set(trait, (counts.get(trait) ?? 0) + 1);
  return TRAITS.filter((def) => counts.has(def.id))
    .map((def) => {
      const count = counts.get(def.id)!;
      return { def, count, tier: def.tiers.filter((need) => count >= need).length };
    })
    .sort((a, b) => b.tier - a.tier || b.count - a.count);
}

export function traitTier(unitIds: Iterable<string>, trait: string): number {
  return countTraits(unitIds).find((entry) => entry.def.id === trait)?.tier ?? 0;
}
