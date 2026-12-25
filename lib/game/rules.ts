// Every tunable number in the match lives here.
import type { Cost } from "./set.ts";

export const PLAYER_COUNT = 8;
export const START_HEALTH = 100;
export const BENCH_SIZE = 9;
export const SHOP_SIZE = 5;
export const MAX_LEVEL = 10;
export const REROLL_COST = 2;
export const XP_COST = 4;
export const XP_PER_BUY = 4;
export const XP_PER_ROUND = 2;
export const MAX_INTEREST = 5;
export const ITEMS_PER_UNIT = 3;
/** Enemies per round that one gold-earning relic pays for. */
export const MAX_BOUNTIES = 3;

/** XP needed to leave each level, indexed by level. */
export const XP_TO_LEVEL = [0, 2, 2, 6, 10, 20, 36, 60, 68, 68];

/** Copies of each unit in the shared pool, indexed by cost. */
export const POOL_SIZE: Record<Cost, number> = { 1: 30, 2: 25, 3: 18, 4: 10, 5: 9 };

/** Chance of each cost appearing in a shop slot, indexed by level. */
export const SHOP_ODDS: number[][] = [
  [],
  [100, 0, 0, 0, 0],
  [100, 0, 0, 0, 0],
  [75, 25, 0, 0, 0],
  [55, 30, 15, 0, 0],
  [45, 33, 20, 2, 0],
  [30, 40, 25, 5, 0],
  [19, 30, 40, 10, 1],
  [17, 24, 32, 24, 3],
  [15, 18, 25, 30, 12],
  [5, 10, 20, 40, 25],
];

/** Seconds. */
export const TIME = {
  planning: 30,
  planningStageOne: 20,
  aftermath: 3,
  carouselRelease: 2,
  carouselChoice: 8,
  combat: 30,
  overtime: 15,
};

export type RoundKind = "npc" | "pvp" | "carousel";

export function roundsInStage(stage: number): number {
  return stage === 1 ? 3 : 7;
}

export function roundKind(stage: number, round: number): RoundKind {
  if (stage === 1 || round === 7) return "npc";
  return round === 4 ? "carousel" : "pvp";
}

/** Gold every living player earns before interest and streaks. */
export function baseIncome(stage: number, round: number): number {
  if (stage === 1) return round === 3 ? 3 : 2;
  return stage === 2 && round === 1 ? 4 : 5;
}

export function interest(gold: number): number {
  return Math.min(MAX_INTEREST, Math.floor(gold / 10));
}

/** Streaks count wins as positive and losses as negative. */
export function streakGold(streak: number): number {
  const length = Math.abs(streak);
  if (length >= 6) return 3;
  if (length === 5) return 2;
  return length >= 3 ? 1 : 0;
}

/** Health lost before counting surviving enemies. */
export function stageDamage(stage: number): number {
  return [0, 0, 2, 6, 7, 10, 12, 17][stage] ?? 30;
}

export function copiesForStar(star: number): number {
  return 3 ** (star - 1);
}

export function sellValue(cost: number, star: number): number {
  const paid = cost * copiesForStar(star);
  return star > 1 && cost > 1 ? paid - 1 : paid;
}
