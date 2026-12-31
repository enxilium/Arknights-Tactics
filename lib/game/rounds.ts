import type { Entrant } from "./combat.ts";

export type LootKind = "gold" | "unit" | "component" | "core";

type NpcRound = {
  title: string;
  /** NPC id and the tile it stands on. Row 0 is its front line. */
  lineup: [npc: string, tile: number][];
  loot: LootKind[];
};

const ROUNDS: Record<string, NpcRound> = {
  "1-1": { title: "Originium Slugs", lineup: [["slug", 2], ["slug", 4]], loot: ["component"] },
  "1-2": {
    title: "Slug nest",
    lineup: [["slug-alpha", 2], ["slug-alpha", 4], ["hound", 10]],
    loot: ["unit", "component"],
  },
  "1-3": {
    title: "Reunion patrol",
    lineup: [["soldier", 2], ["soldier", 4], ["crossbowman", 17]],
    loot: ["gold", "component", "unit"],
  },
  "2-7": {
    title: "Shield wall",
    lineup: [["shieldguard", 1], ["shieldguard", 3], ["shieldguard", 5]],
    loot: ["component", "component", "gold"],
  },
  "3-7": {
    title: "Hound pack",
    lineup: [["hound-pro", 1], ["hound-pro", 3], ["hound-pro", 5], ["wizard", 16], ["wizard", 18]],
    loot: ["component", "unit", "component", "gold"],
  },
  "4-7": {
    title: "Siege team",
    lineup: [["crusher", 2], ["crusher", 4], ["senior-caster", 16], ["senior-caster", 18]],
    loot: ["component", "component", "unit", "gold", "core"],
  },
  "5-7": {
    title: "Mudrock Colossus",
    lineup: [["colossus", 3], ["sarkaz-caster", 15], ["sarkaz-caster", 19]],
    loot: ["component", "component", "unit"],
  },
  "6-7": {
    title: "Crusher vanguard",
    lineup: [
      ["crusher-leader", 1],
      ["crusher-leader", 3],
      ["crusher-leader", 5],
      ["sarkaz-caster", 16],
      ["sarkaz-caster", 18],
    ],
    loot: ["component", "component", "unit", "gold", "core"],
  },
  "7-7": {
    title: "Winter's Scar",
    lineup: [["winters-scar", 10]],
    loot: ["component"],
  },
};

export function npcRound(stage: number, round: number): NpcRound {
  return ROUNDS[`${Math.min(stage, 7)}-${stage === 1 ? round : 7}`];
}

export function npcTeam(stage: number, round: number): Entrant[] {
  return npcRound(stage, round).lineup.map(([defId, tile], index) => ({
    uid: -1 - index,
    defId,
    npc: true,
    star: 1,
    tile,
    items: [],
  }));
}

/** Stages past the last written one reuse it with stronger enemies. */
export const npcScale = (stage: number) => (stage > 7 ? 1 + (stage - 7) * 0.4 : 1);
