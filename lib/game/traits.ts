import type { Fighter } from "./combat.ts";
import { lentOf, traitsOf, type Item } from "./items.ts";
import { describeBoss } from "./mob-boss.ts";
import { baseOf, formsOf, TRAIT_BY_ID, TRAITS, UNITS, type TraitDef, type UnitDef } from "./set.ts";
import type { Numbers } from "./skills.ts";
import { TRAIT_CODE } from "./trait-code.ts";
import type { TraitCode, TraitField, TraitHooks } from "./trait-kit.ts";

/** A unit on the board. An id alone is a unit of one star without items. */
export type Fielded = string | { id: string; star: number; items?: readonly Item[]; /** Star levels it counts for besides its own. */ reunion?: number };

/** Someone in a fight, or about to enter one, as the traits count it. */
export const asFielded = ({ defId: id, star, items, reunion }: { defId: string; star: number; items: Item[]; reunion?: number }) => ({ id, star, items, reunion });

export type ActiveTrait = {
  def: TraitDef;
  /** Units, or their star levels for a trait that counts those. */
  count: number;
  /** How many tiers are reached. 0 means not active yet. */
  tier: number;
  /** The most stars among its units. */
  star: number;
};

/** How many values each of a trait's numbers has: one for each breakpoint, or for 1, 2 and 3 stars. */
export const valuesOf = ({ code, tiers }: Pick<TraitDef, "code" | "tiers">): number => (TRAIT_CODE[code ?? ""]?.byStar ? 3 : tiers.length);

/** Whether a trait's breakpoints count star levels. */
export const countsStars = ({ code }: Pick<TraitDef, "code">) => !!TRAIT_CODE[code ?? ""]?.stars;

/**
 * Counts each different unit once, however many copies are fielded. The best copy gives its stars.
 * Two forms of one unit are the same unit to the traits they share.
 */
export function countTraits(units: Iterable<Fielded>): ActiveTrait[] {
  const members = new Map<string, Map<string, number>>();
  for (const unit of units) {
    const { id, star, items, reunion = 0 } = typeof unit === "string" ? { id: unit, star: 1 } : unit;
    for (const trait of traitsOf(id, items)) {
      const stars = members.get(trait) ?? new Map<string, number>();
      members.set(trait, stars.set(baseOf(id), Math.max(star + reunion, stars.get(baseOf(id)) ?? 0)));
    }
  }
  return TRAITS.filter((def) => members.has(def.id))
    .map((def) => {
      const stars = members.get(def.id)!;
      const count = countsStars(def) ? [...stars.values()].reduce((sum, star) => sum + star, 0) : stars.size;
      return { def, count, tier: def.tiers.filter((need) => count >= need).length, star: Math.max(...stars.values()) };
    })
    .sort((a, b) => b.tier - a.tier || b.count - a.count);
}

/**
 * Every unit that has a trait, one of its forms included, or that wears its emblem. The cheapest come first. Each comes
 * with all its traits: as it stands on the board, emblems included, or else in the form that has this one.
 */
export function membersOf(trait: string, team: Iterable<Fielded>): { unit: UnitDef; fielded: boolean; traits: string[] }[] {
  const having = new Map<string, string[]>();
  for (const unit of team) {
    const { id, items } = typeof unit === "string" ? { id: unit } : unit;
    const traits = traitsOf(id, items);
    if (traits.includes(trait)) having.set(baseOf(id), [...new Set([...(having.get(baseOf(id)) ?? []), ...traits])]);
  }
  return UNITS.flatMap((unit) => {
    const traits = having.get(unit.id) ?? [unit, ...formsOf(unit.id)].find((one) => one.traits.includes(trait))?.traits;
    return traits ? [{ unit, fielded: having.has(unit.id), traits }] : [];
  }).sort((a, b) => a.unit.cost - b.unit.cost);
}

/** A trait's numbers at one level, counted from 1, or at the stars its unit has if they follow those. */
export function traitNumbers(def: TraitDef, tier: number, star = 1): Numbers {
  const { numbers, byStar }: Pick<TraitCode, "numbers" | "byStar"> = TRAIT_CODE[def.code ?? ""] ?? { numbers: {} };
  const at = Math.min(byStar ? star : tier, valuesOf(def)) - 1;
  return Object.fromEntries(Object.entries(numbers).map(([key, { value }]) => [key, def.numbers?.[key]?.[at] ?? value]));
}

function fill(text: string, def: TraitDef, tier: number): string {
  const { numbers: known, byStar }: Pick<TraitCode, "numbers" | "byStar"> = TRAIT_CODE[def.code ?? ""] ?? { numbers: {} };
  const each = (byStar ? [1, 2, 3] : [1]).map((star) => traitNumbers(def, tier, star));
  return text.replace(/\{(\w+)\}/g, (gap, key) => {
    if (!known[key]) return gap;
    const { as, noun } = known[key];
    const values = [...new Set(each.map((numbers) => numbers[key]))];
    return `${values.join("/")}${as === "percent" ? "%" : noun ? ` ${noun[values.at(-1) === 1 ? 0 : 1]}` : ""}`;
  });
}

/** What a trait does at one level, with its numbers filled in. */
export const describeTrait = (def: TraitDef, tier: number): string => fill(def.effects[tier - 1] ?? "", def, tier);

/** What an item that a trait lends does at the trait's level. A Kingpin does something else for each unit that holds it. */
export function describeLent(item: Item, holder?: string): string | null {
  const lent = lentOf(item);
  const def = lent && TRAIT_BY_ID.get(lent.trait);
  const boss = holder === undefined ? null : describeBoss(holder, item.level);
  const { text = "The Siracusa unit holding this is the Mob Boss, and its ability gains a power of its own." } = boss ?? {};
  return def ? fill(lent.text[Math.min(item.level ?? 1, lent.text.length) - 1], def, item.level ?? 1).replace("{boss}", text) : null;
}

/** The numbers of a trait that runs this code for a team. Null while it is not active. */
export function activeTrait(units: Iterable<Fielded>, code: string): { level: number; count: number; numbers: Numbers } | null {
  const found = countTraits(units).find(({ def, tier }) => tier && def.code === code);
  return found ? { level: found.tier, count: found.count, numbers: traitNumbers(found.def, found.tier, found.star) } : null;
}

/** The traits of one side that do something in a fight, each with its numbers. */
function working(team: Fighter[]) {
  return countTraits(team.map(asFielded)).flatMap(({ def, tier, star }) => {
    const code = TRAIT_CODE[def.code ?? ""];
    const has = (unit: Fighter) => traitsOf(unit.defId, unit.items).includes(def.id);
    return tier && code ? [{ code, tier, has, numbers: traitNumbers(def, tier, star) }] : [];
  });
}

/** Gives one side's units the stats their traits earn. */
export function applyTraits(team: Fighter[]): void {
  for (const { code, has, numbers } of working(team)) for (const unit of team) code.apply?.(unit, has(unit), numbers);
}

/** Starts whatever one side's traits do during the fight. */
export function beginTraits(team: Fighter[], field: (members: Fighter[], level: number) => TraitField): TraitHooks[] {
  const turn = ({ code }: { code: TraitCode }) => (code.turn === "first" ? 0 : code.turn === "last" ? 2 : 1);
  const order = working(team).sort((a, b) => turn(a) - turn(b));
  return order.flatMap(({ code, tier, has, numbers }) => code.begin?.(field(team.filter((unit) => unit.alive && has(unit)), tier), numbers) ?? []);
}
