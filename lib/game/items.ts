// What an item is. Two Mark I modules make a Mark II, which keeps both their stats and adds an ability of its own.
// A Fusion Core charges a Mark I, and that makes a Mark III of a Mark II it fits (see modules.ts).
import { HOLDER_ROLES, MARK_THREE, MARK_TWO, markThreeFor, markTwoFor, moduleById, sumPowers, wholeText, type Module, type Power } from "./modules.ts";
import { ITEMS_PER_UNIT } from "./rules.ts";
import { TRAIT_BY_ID, TRAITS, unitDef, type Role, type TraitDef } from "./set.ts";
import type { Stat } from "./skills.ts";

export type Stats = {
  hp: number;
  /** Fraction of base attack damage. */
  attack: number;
  /** Flat ability power, where 100 is the baseline. */
  power: number;
  /** Fraction of base attack speed. */
  speed: number;
  armor: number;
  resist: number;
  crit: number;
  /** SP gained every second. */
  sp: number;
};

export type Component = {
  id: string;
  name: string;
  label: string;
  hue: string;
  stats: Partial<Stats>;
};

/** The colour of Mark I. */
const BLUE = "#4aa8ff";

/** The eight Mark I modules. */
export const COMPONENTS: Component[] = [
  { id: "attack", name: "Attack", label: "Attack", hue: BLUE, stats: { attack: 0.12 } },
  { id: "arts", name: "Arts", label: "Arts", hue: BLUE, stats: { power: 20 } },
  { id: "sp", name: "SP", label: "SP", hue: BLUE, stats: { sp: 1 } },
  { id: "crit", name: "Crit", label: "Critical chance", hue: BLUE, stats: { crit: 0.25 } },
  { id: "speed", name: "Attack speed", label: "Attack speed", hue: BLUE, stats: { speed: 0.12 } },
  { id: "armor", name: "Armor", label: "Armor", hue: BLUE, stats: { armor: 10 } },
  { id: "resist", name: "Resistance", label: "Resistance", hue: BLUE, stats: { resist: 22 } },
  { id: "health", name: "Health", label: "Health", hue: BLUE, stats: { hp: 90 } },
];

/** Charges a Mark I on the item bench. No unit wears it. */
export const CORE = "core";
/** What a Mark III has of each of its four components' stats, which makes three components in all. */
const THREE_OF_FOUR = 0.75;

/** An item that a trait lends. It works alone, never combines, and goes when its trait does. */
export type Lent = Component & { trait: string;
  /** What it does at each level, the last one also from then on. Braces hold the trait's numbers. */
  text: string[];
  roles: Role[];
  /** The trait's number that says how many it lends. One without it. Tools are chosen instead. */
  many?: string;
  /** Only units with the trait can hold it. */
  own?: true;
};

const DAMAGE: Role[] = ["fighter", "assassin", "marksman", "caster"];

export const LENT: Lent[] = [
  { id: "empathy", name: "Mark of Empathy", label: "Laterano", hue: "#f2cf63", stats: {}, trait: "laterano", roles: [...DAMAGE, "tank"], many: "marks",
    text: ["A tank gains {guard} [armor] and [resist], anyone else {might} [attack] and [power]. All marks double in strength as tanks take damage and the others deal it."] },
  { id: "scourge", name: "Scourge of the Deep", label: "Abyssal Hunters", hue: "#3f8fd6", stats: {}, trait: "abyssal", roles: ["marksman"],
    text: ["The holder deals {harpoon} more damage and gains 1 [range]."] },
  { id: "anchor", name: "Abyssal Anchor", label: "Abyssal Hunters", hue: "#4a78a8", stats: {}, trait: "abyssal", roles: ["assassin", "fighter"],
    text: ["Each enemy the holder defeats heals it for {anchor} of its max [health] and gives it {anchor} [attack] and [power] for the fight."] },
  { id: "saw", name: "Infected Saw", label: "Abyssal Hunters", hue: "#c2465a", stats: {}, trait: "abyssal", roles: ["fighter", "assassin", "tank"],
    text: ["The first time the holder would fall, it fights on for {saw} seconds at 1 health."] },
  { id: "staff", name: "Staff of the Corrupting Heart", label: "Abyssal Hunters", hue: "#8a5fd0", stats: {}, trait: "abyssal", roles: ["caster"],
    text: ["Arts damage the holder deals burns for {staff} of it again over 3 seconds."] },
  { id: "kingpin", name: "Kingpin", label: "Siracusa", hue: "#c9cfd8", stats: {}, trait: "siracusa", roles: [...DAMAGE, "tank"], many: "kingpins", own: true,
    text: [
      "{boss}",
      "{boss} The Mob Boss deals {focus} more damage to an enemy for each ally attacking that enemy.",
      "{boss} The Mob Boss deals {focus} more damage to an enemy for each ally attacking that enemy.",
      "{boss} The Mob Boss deals {focus} more damage to an enemy for each ally attacking that enemy, improved by {percent}.",
    ] },
  { id: "aid", name: "Support Order", label: "Supporter", hue: "#6fcf97", stats: {}, trait: "supporter", roles: DAMAGE,
    text: [
      "The holder gains {percent} [attack] and [power].",
      "The holder gains {percent} [attack] and [power], and starts each fight with {sp} more [sp].",
      "The holder gains {percent} [attack] and [power], and starts each fight with {sp} more [sp]. Every 5 enemies it defeats drop 1 gold.",
      "The holder gains {percent} [attack] and [power], and starts each fight with {sp} more [sp]. Every 5 enemies it defeats drop 1 gold. It executes enemies below 10% [health].",
    ] },
];

export type Item = {
  uid: number;
  /** A Mark I, a core, a Mark III or a trait's item by its id, the two that a Mark II is made of, or a core and the Mark I it charges. */
  parts: [string] | [string, string];
  /** Enemies defeated so far, counted only by items that pay for them. */
  defeats?: number;
  /** The level of the trait that lends it. */
  level?: number;
};

const CORE_ITEM: Component = { id: CORE, name: "Fusion Core", label: "Fusion Core", hue: "#ff9d1f", stats: {} };
const BY_ID = new Map<string, Component>([...COMPONENTS, ...LENT, CORE_ITEM].map((item) => [item.id, item]));
const MARK_ONES = new Set(COMPONENTS.map(({ id }) => id));
const MARK_THREES = new Set(MARK_THREE.map(({ id }) => id));
const LENT_BY_ID = new Map(LENT.map((item) => [item.id, item]));

/** What a trait's own item is. Undefined for all others. */
export const lentOf = (item: Pick<Item, "parts">): Lent | undefined => LENT_BY_ID.get(item.parts[0]);

const EMBLEM = "emblem-";
/** The traits that have an emblem. Read anew each time, since the set editor can add one. Glory
 * gives each knight a bonus of its own, so no one becomes one by an emblem. */
export const EMBLEM_TRAITS = (): TraitDef[] => TRAITS.filter(({ tiers, code }) => tiers.length > 1 && code !== "kazimierz");
/** An emblem gives its holder one more trait and nothing else. This is what it is made of. */
export const emblemParts = (trait: string): [string] => [EMBLEM + trait];
/** The trait an emblem gives. Undefined for every other item. */
export const emblemOf = ({ parts: [id] }: Pick<Item, "parts">): string | undefined => (id.startsWith(EMBLEM) ? id.slice(EMBLEM.length) : undefined);

/** Every trait a unit has: its own, then those of its emblems. */
export const traitsOf = (id: string, items: readonly Item[] = []): string[] =>
  [...new Set([...unitDef(id).traits, ...items.flatMap((item) => emblemOf(item) ?? [])])];

export function component(id: string): Component {
  const trait = emblemOf({ parts: [id] });
  if (trait) return { id, name: `${TRAIT_BY_ID.get(trait)?.name ?? trait} Emblem`, label: "Emblem", hue: "#e3dccb", stats: {} };
  const found = BY_ID.get(id);
  if (!found) throw new Error(`Unknown component: ${id}`);
  return found;
}

type Made = Pick<Item, "parts">;

export const isCore = ({ parts }: Made): boolean => parts.length === 1 && parts[0] === CORE;
/** The Mark I that a core has charged. */
export const chargedWith = ({ parts }: Made): string | undefined => (parts[0] === CORE ? parts[1] : undefined);
/** The Mark of a module. Null for cores and for what traits lend. */
export function tierOf(item: Made): 1 | 2 | 3 | null {
  const { parts } = item;
  if (parts.length === 2) return parts[0] === CORE ? 1 : 2;
  return MARK_ONES.has(parts[0]) ? 1 : MARK_THREES.has(parts[0]) ? 3 : null;
}

/** Whether it is a plain Mark I, which combines with another. */
export const isLoose = (item: Made): boolean => item.parts.length === 1 && MARK_ONES.has(item.parts[0]);

/** What a Mark II or III does. Undefined for everything else. */
export function moduleOf(item: Made): Module | undefined {
  const tier = tierOf(item);
  return tier === 3 ? moduleById(item.parts[0]) : tier === 2 ? markTwoFor(item.parts[0], item.parts[1]!) : undefined;
}

/** What an item of a module is made of. */
export const partsOf = ({ id, tier, parts }: Module): Item["parts"] => (tier === 3 ? [id] : [parts[0], parts[1]]);

/** What two items make together, whichever is held. Undefined if they do nothing for each other. */
export function joined(a: Made, b: Made): Item["parts"] | undefined {
  if (isLoose(a) && isLoose(b)) return [b.parts[0], a.parts[0]];
  if (isCore(a) && isLoose(b)) return [CORE, b.parts[0]];
  if (isCore(b) && isLoose(a)) return [CORE, a.parts[0]];
  for (const [charged, other] of [[a, b], [b, a]]) {
    const added = chargedWith(charged);
    const made = added && tierOf(other) === 2 && markThreeFor([added, ...other.parts]);
    if (made) return [made.id];
  }
}

export function itemName(item: Made): string {
  const charge = chargedWith(item);
  return charge ? `Charged ${component(charge).name}` : (moduleOf(item)?.name ?? component(item.parts[0]).name);
}

export function itemStats(item: Made): Partial<Stats> {
  const total: Partial<Stats> = {};
  const [ids, share] = tierOf(item) === 3 ? [moduleOf(item)!.parts, THREE_OF_FOUR] : [item.parts, 1];
  for (const id of ids)
    for (const [key, value] of Object.entries(component(id).stats) as [keyof Stats, number][])
      total[key] = (total[key] ?? 0) + value * share;
  return total;
}

const SHARES: (keyof Stats)[] = ["attack", "speed", "crit"];

/** What an item adds to its holder, each amount with its stat. */
export const itemGains = (item: Made): { amount: string; stat: Stat; per?: string }[] =>
  (Object.entries(itemStats(item)) as [keyof Stats, number][]).map(([key, value]) => ({
    // A part of 1 SP is worth telling.
    amount: SHARES.includes(key) ? `+${Math.round(value * 100)}%` : `+${key === "sp" ? +value.toFixed(2) : Math.round(value)}`,
    stat: key === "hp" ? "health" : key,
    ...(key === "sp" ? { per: " per second" } : {}),
  }));

/** Everything that a unit's modules always do, together. */
export const itemPower = (items: readonly Item[]): Power => sumPowers(items.flatMap((item) => moduleOf(item)?.power ?? []));

/** Whether someone with these traits may hold an item at all. */
export function mayHold(item: Item, traits: readonly string[]): boolean {
  if (item.parts[0] === CORE) return false;
  const trait = emblemOf(item);
  if (trait) return !traits.includes(trait);
  const lent = lentOf(item);
  return !lent?.own || traits.includes(lent.trait);
}

/** Those of the items that a unit can keep. Of plain Mark I it is one, since two on a unit would make a Mark II, and of Mark III it is one too. */
export function carried(id: string, items: Item[]): Item[] {
  const known = new Set(unitDef(id).traits);
  const loose = items.find(isLoose);
  const third = items.find((item) => tierOf(item) === 3);
  const useful = items.filter((item) => {
    if (item.parts[0] === CORE) return false;
    if (isLoose(item)) return item === loose;
    if (tierOf(item) === 3) return item === third;
    const trait = emblemOf(item);
    return !trait || (!known.has(trait) && known.add(trait));
  });
  const held = useful.slice(0, ITEMS_PER_UNIT);
  return held.filter((item) => emblemOf(item) || mayHold(item, traitsOf(id, held)));
}

/** Whether an item is meant for a role, or could become one that is. */
export function suits(item: Item, role: Role): boolean {
  if (emblemOf(item)) return true;
  const lent = lentOf(item);
  if (lent) return lent.roles.includes(role);
  const finished = moduleOf(item);
  if (finished) return HOLDER_ROLES[finished.holder].includes(role);
  if (isCore(item)) return false;
  const [id, list] = chargedWith(item) ? [chargedWith(item)!, MARK_THREE] : [item.parts[0], MARK_TWO];
  return list.some(({ parts, holder }) => holder !== "carry" && (parts as readonly string[]).includes(id) && HOLDER_ROLES[holder].includes(role));
}

/** What a module does besides its stats. */
export const itemEffect = (item: Made): string | undefined => {
  const found = moduleOf(item);
  return found && wholeText(found);
};
