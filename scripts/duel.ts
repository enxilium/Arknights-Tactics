// Two teams of six that differ in one unit: what the balance scripts measure units with.
import type { Backing } from "../lib/game/augments/fight.ts";
import { Fight, type Entrant } from "../lib/game/combat.ts";
import { BOARD_SIZE, COLS } from "../lib/game/hex.ts";
import type { OwnedUnit } from "../lib/game/game.ts";
import type { Item } from "../lib/game/items.ts";
import { recommended } from "../lib/game/modules.ts";
import { Rng } from "../lib/game/rng.ts";
import { ALL_UNITS, baseOf, formsOf, rowOf, unitDef } from "../lib/game/set.ts";
import { crowdedTile, newStones, settleStones } from "../lib/game/stones.ts";

/** Whoever can stand in a fight. A unit with forms always takes one first, and heroes and Wiš'adel join no team here. */
export const UNITS = ALL_UNITS.filter(({ id, takenBy }) => !takenBy && !formsOf(id).length);

/** Wang's stones, where a bot would lay them. */
export function backingOf(team: Entrant[]): Backing {
  const none = { augments: [], lost: 0 };
  if (!team.some(({ defId }) => unitDef(defId).traits.includes("boardmaster"))) return none;
  const board: (OwnedUnit | null)[] = Array(BOARD_SIZE).fill(null);
  for (const { uid, defId, star, tile } of team) board[tile] = { uid, id: defId, star, items: [] };
  const ground = { board, bench: [], stones: newStones(() => -1) };
  settleStones(ground);
  const [white, black] = ground.stones;
  return { ...none, stones: { white: crowdedTile(ground, white), black: black.tile } };
}

/** The three modules that suit a unit's job best. */
export const bestModules = (id: string): Item[] => recommended(unitDef(id).job).slice(0, 3).map(({ parts }, index) => ({ uid: index, parts: [parts[0], parts[1]!] }));

export type Contender = { id: string; star: number };
export type Outcome = { rate: number; casts: number; damage: number };

/** How often a team with `one` beats the same team with a rival in its place, each rival as often as the others. `geared` gives both of them, and no one else, three modules. */
export function duel(one: Contender, rivals: readonly Contender[], fights: number, geared = false): Outcome {
  const rng = new Rng(9);
  let [wins, decided, casts, damage] = [0, 0, 0, 0];
  for (let seed = 0; seed < fights; seed++) {
    const rival = rivals[seed % rivals.length];
    const out = [one.id, rival.id, baseOf(one.id)];
    const friends = rng.shuffle(UNITS.filter(({ id }) => !out.includes(id))).slice(0, 5);
    const rows = [0, 1, 2, 3].map((row) => rng.shuffle([0, 1, 2, 3, 4, 5, 6].map((column) => row * COLS + column)));
    const spots = friends.map((other) => rows[rowOf(other)].pop()!);
    const free = rows.map((row) => row.pop()!);
    const team = (own: Contender): Entrant[] =>
      [own, ...friends.map(({ id }) => ({ id, star: 2 }))].map(({ id, star }, index) => ({
        uid: index, defId: id, star, items: geared && !index ? bestModules(id) : [], gold: 30, tile: index ? spots[index - 1] : free[rowOf(unitDef(own.id))],
      }));
    const side = seed % 2;
    const [home, away] = [team(side ? rival : one), team(side ? one : rival)];
    const fight = new Fight(home, away, seed, 1, [backingOf(home), backingOf(away)]);
    const { winner } = fight.finish();
    const mine = fight.fighters[side * 6];
    casts += mine.casts;
    damage += mine.damageDealt;
    if (winner === null) continue;
    decided++;
    if (winner === side) wins++;
  }
  return { rate: (100 * wins) / decided, casts: casts / fights, damage: damage / fights };
}
