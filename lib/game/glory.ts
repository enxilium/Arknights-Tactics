// Glory: what Kazimierz collects from fights between players. Its knights' skills say what they do with it.
import type { Fight, Side } from "./combat.ts";
import { TRAIT_BY_ID, unitDef } from "./set.ts";
import type { Numbers } from "./skills.ts";

/** With six knights, a win at this much Glory decides the match, and every win before that adds this share. */
export const GLORY_TO_WIN = 1000;
const GROWTH = 0.05;
/** The level that decides matches. */
export const DECIDER = 3;

export const isKnight = (id: string, npc = false) => !npc && unitDef(id).traits.some((trait) => TRAIT_BY_ID.get(trait)?.code === "kazimierz");

/** A player's Glory after a fight against another player, with Kazimierz at this level. */
export function gloryAfter(glory: number, { level, numbers: n }: { level: number; numbers: Numbers }, fight: Fight, side: Side): number {
  const won = fight.result!.winner === side;
  if (level >= DECIDER) return won ? Math.ceil(glory * (1 + GROWTH)) : glory;
  const left = fight.fighters.filter((one) => one.alive && one.side === side);
  const alone = won && left.every((one) => !one.npc && isKnight(one.defId));
  return glory + n.glory * fight.fighters.filter(({ alive, sacrificed }) => !alive && !sacrificed).length + (alone ? n.additional : 0);
}
