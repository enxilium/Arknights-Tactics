// Ursus's Infamy. Felled Despots earn it, and chests of loot open as it grows.
import type { Player } from "./game.ts";
import type { Hex } from "./hex.ts";

/** What a chest holds. Its units come from the shop odds of one level above the player. */
export type Chest = { need: number; gold: number; components: number; modules: number; units: number };

/** `need` is all the Infamy ever earned. Chests never take any away. */
export const CHESTS: Chest[] = [
  { need: 10, gold: 3, components: 0, modules: 0, units: 1 },
  { need: 25, gold: 3, components: 1, modules: 0, units: 0 },
  { need: 50, gold: 5, components: 1, modules: 0, units: 1 },
  { need: 80, gold: 8, components: 0, modules: 1, units: 0 },
  { need: 120, gold: 15, components: 0, modules: 2, units: 0 },
];
/** After the last of them, the same chest opens again each time this much more is earned. */
const AGAIN = 40;

export const chestAt = (index: number): Chest => {
  const last = CHESTS.length - 1;
  return index <= last ? CHESTS[index] : { ...CHESTS[last], need: CHESTS[last].need + AGAIN * (index - last) };
};

/** Adds Infamy, and returns the chests that it opens. */
export function gainInfamy(player: Player, amount: number): Chest[] {
  player.infamy += amount;
  const opened: Chest[] = [];
  for (let next = chestAt(player.chests); player.infamy >= next.need; next = chestAt(++player.chests)) opened.push(next);
  return opened;
}

/** Where a chest's loot lands: across the enemy's half, from the middle out. */
export const SPILL: Hex[] = [2, 1, 3, 0].flatMap((row) => [3, 2, 4, 1, 5, 0, 6].map((col) => ({ col, row })));
