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
/** Everyone gets an item remover as each stage begins, from this one on. */
export const REMOVERS_FROM = 2;
/** Enemies per round that one gold-earning module pays for. */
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
  /** Planning in a round that offers augments. */
  augments: 50,
  planningStageOne: 20,
  aftermath: 3,
  carouselRelease: 2,
  carouselChoice: 8,
  combat: 30,
  /** After `combat`, everyone is faster and deals more damage. A fight that still goes on when this is over is a draw. */
  overtime: 10,
};

/** How fast a player's Doctor walks, in tiles a second, and how close it must come to loot and to a unit on the carousel, in tiles. */
export const WALK_SPEED = 4;
export const LOOT_REACH = 0.75;
export const PICK_REACH = 0.5;

/** Shots from ranged units, in tiles a second and seconds. */
export const SHOT = { speed: 10, least: 0.1 };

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

export function interest(gold: number, limit = MAX_INTEREST): number {
  return Math.min(limit, Math.floor(gold / 10));
}

/** Gold for beating another player. */
export const WIN_GOLD = 1;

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

/** What Karlan's Silver Shards are worth at each milestone. Doubling down passes one up for the next. */
/** Star levels of Sui for each free reroll a round. */
export const SUI_REROLL = 8;
/** Takedowns by the holder of the Supporters' buff for each Originite Prime. */
export const AID_PRICE = 5;
export const SHARDS: { need: number; gold: number; components: number; modules: number }[] = [
  { need: 30, gold: 8, components: 0, modules: 0 },
  { need: 65, gold: 14, components: 1, modules: 0 },
  { need: 110, gold: 22, components: 2, modules: 0 },
  { need: 165, gold: 30, components: 1, modules: 1 },
  { need: 230, gold: 40, components: 0, modules: 3 },
];

/** Where EXP takes a player, and every level it brings on the way. */
export function levelUp(level: number, xp: number, gain: number): { level: number; xp: number; reached: number[] } {
  const reached: number[] = [];
  xp += gain;
  while (level < MAX_LEVEL && xp >= XP_TO_LEVEL[level]) {
    xp -= XP_TO_LEVEL[level];
    reached.push(++level);
  }
  return { level, xp: level >= MAX_LEVEL ? 0 : xp, reached };
}

// ---- Augments ------------------------------------------------------------------

export type Rarity = "silver" | "gold" | "prismatic";
/** The rounds that offer augments, by stage and round. */
export const AUGMENT_ROUNDS = ["2-1", "3-2", "4-2"] as const;
export type AugmentRound = (typeof AUGMENT_ROUNDS)[number];

/** How often each combination of rarities comes up, first round first, as on TFT's 19.2 test server. They need not add up to 100. */
export const RARITIES: Record<string, number> = {
  GGG: 20.2, GSG: 16.5, SGG: 11, GGP: 11, GPG: 9.2, GPS: 5.5, SSG: 4.6, SSP: 4.6, SGP: 4.6,
  PSG: 3.7, GSP: 1.8, PGG: 1.8, PPP: 0.9, PSP: 0.9, SPP: 0.9, GPP: 0.9, PGP: 0.9, PPG: 0.9,
};
/** The letters above. */
export const RARITY: Record<string, Rarity> = { S: "silver", G: "gold", P: "prismatic" };

/** The next round with planning, which is also the next that pays. A carousel has none. */
export function nextPlanning(stage: number, round: number): [stage: number, round: number] {
  const next: [number, number] = round < roundsInStage(stage) ? [stage, round + 1] : [stage + 1, 1];
  return roundKind(...next) === "carousel" ? [next[0], next[1] + 1] : next;
}

/** How a unit's health, attack and power grow with its stars. */
const STAR_HP = [0, 1, 1.8, 3.24];
const STAR_ATTACK = [0, 1, 1.5, 2.25];
const STAR_POWER = [0, 1, 1.5, 2.5];
/** The share of that which normal units of cost 1 and 2 have at three stars, so that their heroes are worth taking and dearer units worth saving for. */
const CHEAP_THIRD_STAR = 0.88;
export function starGrowth({ cost, takenBy }: { cost: Cost; takenBy?: string }, star: number): { hp: number; attack: number; power: number } {
  const part = star >= 3 && cost < 3 && !takenBy ? CHEAP_THIRD_STAR : 1;
  return { hp: STAR_HP[star] * part, attack: STAR_ATTACK[star] * part, power: STAR_POWER[star] * part };
}
/** A unit that fires rounds instead of using SP gains one for this much SP. */
export const SP_PER_ROUND = 5;
/** Enemies W defeats before she becomes Wiš'adel. */
export const TAKEDOWNS = 15;
/** At three stars, the skill of a unit this dear ends fights: what grows with attack or power in it grows this many times over. */
export const SURGE: Partial<Record<Cost, number>> = { 4: 8, 5: 12 };
