// Components are Arknights materials. Two of them make a relic, which keeps
// both components' stats and adds a power of its own (see relics.ts).
import { HOLDER_ROLES, RELICS, relicFor, sumPowers, type Power, type Relic } from "./relics.ts";
import type { Role } from "./set.ts";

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
  /** Mana gained every second. */
  mana: number;
};

export type Component = {
  id: string;
  name: string;
  label: string;
  hue: string;
  stats: Partial<Stats>;
};

export const COMPONENTS: Component[] = [
  { id: "steel", name: "Oriron Cluster", label: "Attack", hue: "#e4572e", stats: { attack: 0.12 } },
  { id: "bow", name: "Grindstone", label: "Attack speed", hue: "#e8a13a", stats: { speed: 0.12 } },
  { id: "rod", name: "Originium Shard", label: "Power", hue: "#b06bd6", stats: { power: 15 } },
  { id: "sugar", name: "Sugar Pack", label: "Mana", hue: "#4f9be8", stats: { mana: 1 } },
  { id: "rock", name: "Orirock Cluster", label: "Armor", hue: "#a98a63", stats: { armor: 12 } },
  { id: "polymer", name: "Polyester Pack", label: "Resistance", hue: "#3fb8a5", stats: { resist: 22 } },
  { id: "kohl", name: "Loxic Kohl", label: "Health", hue: "#6bbf59", stats: { hp: 110 } },
  { id: "device", name: "Integrated Device", label: "Critical chance", hue: "#d9d04f", stats: { crit: 0.25 } },
];

export type Item = {
  uid: number;
  parts: [string] | [string, string];
  /** Enemies defeated so far, counted only by items that grow. */
  defeats?: number;
};

export const MAX_DEFEATS = 20;

const BY_ID = new Map(COMPONENTS.map((item) => [item.id, item]));

export function component(id: string): Component {
  const found = BY_ID.get(id);
  if (!found) throw new Error(`Unknown component: ${id}`);
  return found;
}

export const isFinished = (item: Item) => item.parts.length === 2;

/** The relic a finished item is. A single component is not one yet. */
export function relicOf(item: Item): Relic | undefined {
  return item.parts.length === 2 ? relicFor(...item.parts) : undefined;
}

export function itemName(item: Item): string {
  return relicOf(item)?.name ?? component(item.parts[0]).name;
}

export function itemStats(item: Item): Partial<Stats> {
  const total: Partial<Stats> = {};
  for (const id of item.parts)
    for (const [key, value] of Object.entries(component(id).stats) as [keyof Stats, number][])
      total[key] = (total[key] ?? 0) + value;
  return total;
}

/** Everything a unit's relics do together. Growth is already multiplied out. */
export function itemPower(items: Item[]): Power {
  return sumPowers(
    items.flatMap((item) => {
      const power = relicOf(item)?.power;
      if (!power) return [];
      return [power.growth ? { ...power, growth: power.growth * (item.defeats ?? 0) } : power];
    }),
  );
}

/** Whether an item is meant for a role, or could become one that is. */
export function suits(item: Item, role: Role): boolean {
  const finished = relicOf(item);
  if (finished) return HOLDER_ROLES[finished.holder].includes(role);
  return RELICS.some(
    ({ parts, holder }) =>
      holder !== "carry" && parts.includes(item.parts[0]) && HOLDER_ROLES[holder].includes(role),
  );
}
