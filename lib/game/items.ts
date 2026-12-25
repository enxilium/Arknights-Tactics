// Components are named after Arknights materials. A finished item simply adds
// its two components together with a bonus, until item powers are designed.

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
  { id: "steel", name: "Oriron Edge", label: "Attack", hue: "#e4572e", stats: { attack: 0.12 } },
  { id: "bow", name: "Grindstone Bow", label: "Attack speed", hue: "#e8a13a", stats: { speed: 0.12 } },
  { id: "rod", name: "Originium Rod", label: "Power", hue: "#b06bd6", stats: { power: 12 } },
  { id: "sugar", name: "Sugar Vial", label: "Starting mana", hue: "#4f9be8", stats: { mana: 15 } },
  { id: "rock", name: "Orirock Plate", label: "Armor", hue: "#a98a63", stats: { armor: 22 } },
  { id: "polymer", name: "Polyester Cloak", label: "Resistance", hue: "#3fb8a5", stats: { resist: 22 } },
  { id: "kohl", name: "Kohl Belt", label: "Health", hue: "#6bbf59", stats: { hp: 160 } },
  { id: "device", name: "Device Gloves", label: "Critical chance", hue: "#d9d04f", stats: { crit: 0.2 } },
];

export type Item = { uid: number; parts: [string] | [string, string] };

const BY_ID = new Map(COMPONENTS.map((item) => [item.id, item]));

export function component(id: string): Component {
  const found = BY_ID.get(id);
  if (!found) throw new Error(`Unknown component: ${id}`);
  return found;
}

export const isFinished = (item: Item) => item.parts.length === 2;

export function itemName(item: Item): string {
  return item.parts.map((id) => component(id).name).join(" + ");
}

export function itemStats(item: Item): Partial<Stats> {
  const bonus = isFinished(item) ? 1.25 : 1;
  const total: Partial<Stats> = {};
  for (const id of item.parts)
    for (const [key, value] of Object.entries(component(id).stats) as [keyof Stats, number][])
      total[key] = (total[key] ?? 0) + value * bonus;
  return total;
}
