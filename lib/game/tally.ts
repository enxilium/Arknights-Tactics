// What a player's traits have gathered so far, shown beside each of them.
import type { Player } from "./game.ts";
import { DECIDER, GLORY_TO_WIN } from "./glory.ts";
import { SHARDS } from "./rules.ts";
import type { Stat } from "./skills.ts";
import { chestAt } from "./ursus.ts";
import { activeTrait } from "./traits.ts";

/** What they are kept in. The playground has no player around it. */
export type Gathered = Pick<Player, "board" | "shards" | "milestone" | "infamy" | "chests" | "glory" | "lmd">;

/** `need` is what the next reward takes, where there is one. */
export type Tally = { name: string; have: number; need?: number; /** Its symbol, where it has one. */ stat?: Stat };

const TALLIES: Record<string, (player: Gathered) => Tally> = {
  karlan: ({ shards, milestone }) => ({ name: "Silver Shards", have: shards, need: SHARDS[milestone].need }),
  ursus: ({ infamy, chests }) => ({ name: "Infamy", have: infamy, need: chestAt(chests).need }),
  kazimierz: ({ glory, board }) => {
    const level = activeTrait(board.flatMap((unit) => unit ?? []), "kazimierz")?.level ?? 0;
    return { name: "Glory", stat: "glory", have: glory, need: level >= DECIDER ? GLORY_TO_WIN : undefined };
  },
  yan: ({ lmd }) => ({ name: "LMD", have: lmd }),
};

export const tallyOf = (player: Gathered, code: string | undefined): Tally | null =>
  code !== undefined && Object.hasOwn(TALLIES, code) ? TALLIES[code](player) : null;
