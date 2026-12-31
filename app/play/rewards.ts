// What a chest or a cashed-in Tear hands over, in words and with a sign for each kind, straight from the tables that pay it.
import { SHARDS } from "../../lib/game/rules.ts";
import { chestAt } from "../../lib/game/ursus.ts";
import type { Landmark } from "./landmarks.ts";

export type Reward = { sign: "gold" | "unit" | "one" | "two" | "match"; text: string };
type Loot = { gold: number; units?: number; components: number; modules: number };

const some = (sign: Reward["sign"], count: number, what: string): Reward[] => (count ? [{ sign, text: `${count} ${what}${count > 1 ? "s" : ""}` }] : []);

/** All but the gold. */
export const goodsOf = ({ units = 0, components, modules }: Loot): Reward[] =>
  [...some("unit", units, "unit"), ...some("one", components, "Mark I module"), ...some("two", modules, "Mark II module")];
const lootOf = (loot: Loot): Reward[] => [{ sign: "gold", text: `${loot.gold} gold` }, ...goodsOf(loot)];

/** What comes at the count that is written on a prop. Nothing if it has none. */
export function nextReward({ kind, won, tally: { need } }: Pick<Landmark, "kind" | "won" | "tally">): Reward[] {
  if (need === undefined) return [];
  if (kind === "kazimierz") return [{ sign: "match", text: "Win the match" }];
  return lootOf(kind === "ursus" ? chestAt(won) : SHARDS[won]);
}
