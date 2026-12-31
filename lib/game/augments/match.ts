// What augments do between fights: gold, EXP, items, units and room on the board.
import type { Fight, Side } from "../combat.ts";
import type { Player } from "../game.ts";
import type { Item } from "../items.ts";
import type { RoundKind } from "../rules.ts";
import type { Cost } from "../set.ts";
import { augment, crownPart, termsOf, type Taken } from "./list.ts";
import { companions, HERO_AUGMENTS, kinOf, STARTER_KITS, STOCKPILES } from "./versions.ts";

/** What an augment can do for its player. The match provides it. */
export type Giver = {
  gold(amount: number): void;
  rerolls(count: number): void;
  /** Yan's own money. */
  lmd(amount: number): void;
  xp(amount: number): void;
  /** A random one unless named. */
  component(id?: string): void;
  /** Several of the same random one. */
  pair(count: number): void;
  /** A random one unless named, or a random one made with a component, or the one these two make. */
  module(which?: { id: string } | { with: string } | { parts: [string, string] }): void;
  emblem(trait?: string): void;
  /** Takes the units out of the shop, locked or not. */
  closeShop(): void;
  /** A random unit from the pool. Its price in gold, and null, if none has enough copies left. */
  unit(cost: Cost, star?: number): string | null;
  /** A certain unit, or another of its cost once it has run out. */
  named(id: string): void;
  /** Turns every copy its player has of a unit into the hero. */
  hero(id: string): void;
  /** Asks for 1 of this many, all different and none just shown. Emblems are of fielded traits. */
  pick(from: "component" | "module" | "emblem", many: number, times?: number, shown?: readonly string[]): void;
};

export type Payday = { stage: number; round: number; kind: RoundKind; interest: number };
/** `healthier` is whether the rival had more health as the fight began. Null while unknown. A draw is neither won nor lost. */
export type Outcome = { won: boolean; lost: boolean; healthier: boolean | null };
/** A finished fight, and the Glory its player collected. */
export type Ending = { fight: Fight; side: Side; glory: number };
type Range = readonly [least: number, most: number];

export type MatchCode = {
  taken?(g: Giver, me: Taken, player: Player): void;
  /** Each planning after the one it was taken in. `first` is a stage's first. */
  round?(g: Giver, me: Taken, at: { first: boolean }): void;
  level?(g: Giver, me: Taken, level: number): void;
  /** After a player combat. */
  fought?(g: Giver, me: Taken, result: Outcome): void;
  /** After every fight, against the game's enemies too. What it pays cannot be forecast. */
  ended?(g: Giver, me: Taken, end: Ending): void;
  /** Two components became a module. */
  crafted?(g: Giver, me: Taken, made: Item): void;
  /** The next offer of augments is one rarity lower. Counts 1 once it was. */
  lowers?: true;
  /** The next unit of this cost that is bought becomes 2-star. Counts 1 once one did. */
  raises?: Cost;
  /** Selling a unit breaks its modules into components. */
  salvage?: true;
  /**
   * These only work out amounts, so that the forecast can use them too. Except for `taken` and `ended`,
   * nothing else pays gold. First what a player combat pays, and the EXP it gives.
   */
  spoils?(me: Taken, result: Outcome): Range;
  study?(me: Taken, result: Outcome): number;
  /** Gold for a level gained, and for the start of a round. */
  levelGold?(me: Taken, level: number): number;
  wages?(me: Taken, next: Payday): number;
  /** Rounds of planning until the shop opens again, 0 while it is open, and the EXP that comes with the start of a round. */
  shut?(me: Taken): number;
  lesson?(me: Taken): number;
  /** Counts what a round has just paid. */
  paid?(me: Taken, next: Payday): void;
  /** More places on the board, a new interest limit, more EXP from buying it, and a factor for health lost to players. */
  slots?: number;
  limit?: number;
  xpPerBuy?: number;
  toll?: number;
  /** Less health lost to a player, and more Silver Shards for it. */
  mercy?: number;
  shards?: number;
  /** More of what an origin lends, by item, and "tool" for Hunter's Tools. Only while the origin is active. */
  lends?: Readonly<Record<string, number>>;
  /** Star levels that the first unit of its origin with 3 stars counts for besides its own. Counts 1 once there is one. */
  reunites?: number;
  /** Percent off everything in the Lungmen shop. */
  discount?: number;
};

const n = (id: string) => augment(id).numbers;
/** The same for an augment someone has, whose numbers may depend on its stage. */
const own = (me: Taken) => termsOf(me).numbers;
const ofRound = (next: Payday, round: string) => `${next.stage}-${next.round}` === round;
/** When Trust Fund pays, and what its counter says from then on. */
const TRUST_ROUND = "3-3";
const CLOSED = -1;
/** What an emblem or component comes after, in player combats. */
const delayed = (give: (g: Giver, me: Taken) => void): MatchCode["fought"] => (g, me) => {
  const { combats = 0 } = own(me);
  if (me.count < combats && ++me.count === combats) give(g, me);
};
const times = (count: number, run: () => void) => {
  for (let index = 0; index < count; index++) run();
};

const gold: MatchCode = { taken: (g, me) => g.gold(own(me).gold) };
/** Hands over the units that come with the augment of an origin. */
const crew = (id: string): MatchCode => ({ taken: (g) => companions(id).forEach((unit) => g.named(unit)) });
const hero = (id: string): MatchCode => ({
  taken(g) {
    g.hero(HERO_AUGMENTS[id]);
    g.named(HERO_AUGMENTS[id]);
  },
});
const supplies = (id: string): MatchCode => ({
  taken(g) {
    times(n(id).components, () => g.component());
    g.gold(n(id).gold ?? 0);
  },
});

export const MATCH_CODE: Record<string, MatchCode> = {
  ...Object.fromEntries(Object.keys(HERO_AUGMENTS).map((id) => [id, hero(id)])),
  "emergency-funds": gold,
  "emergency-funds-2": gold,
  "open-recruitment": { taken: (g) => g.rerolls(n("open-recruitment").rerolls) },
  "trust-fund": {
    ...gold,
    wages: (me, next) => (me.count !== CLOSED && ofRound(next, TRUST_ROUND) ? me.count + next.interest : 0),
    paid(me, next) {
      if (me.count !== CLOSED) me.count = ofRound(next, TRUST_ROUND) ? CLOSED : me.count + next.interest;
    },
  },
  "hot-streak": {
    taken(g, _, player) {
      player.streak = Math.max(player.streak, n("hot-streak").streak);
      g.gold(n("hot-streak").gold);
    },
  },
  "giant-killer": {
    spoils(_, { won, healthier }) {
      const { gold: least, more } = n("giant-killer");
      if (!won) return [0, 0];
      return healthier === null ? [least, more] : healthier ? [more, more] : [least, least];
    },
  },
  "field-training": { taken: (g, me) => g.xp(own(me).xp) },
  "long-contract": {
    taken: (g, _, { level }) => level >= n("long-contract").level && g.gold(n("long-contract").gold),
    levelGold: (_, level) => (level === n("long-contract").level ? n("long-contract").gold : 0),
  },
  "new-arrivals": {
    taken(g) {
      ([1, 1, 2, 2, 3] as const).forEach((cost) => g.unit(cost));
      g.gold(n("new-arrivals").gold);
    },
  },
  "familiar-face": {
    taken: (g, me) => void (me.unit = g.unit(2) ?? undefined),
    level(g, me) {
      if (me.unit) g.named(me.unit);
      else me.unit = g.unit(2) ?? undefined;
    },
  },
  "supply-drop": supplies("supply-drop"),
  "supply-drop-2": supplies("supply-drop-2"),
  "full-warehouse": supplies("full-warehouse"),
  "finished-goods": { taken: (g) => g.module() },
  quartermaster: {
    taken(g, me) {
      g.gold(own(me).gold);
      g.pick("component", own(me).options);
    },
  },
  "transfer-papers": {
    taken(g, me) {
      g.emblem();
      g.gold(own(me).gold ?? 0);
    },
  },
  "starter-kit": {
    taken: (g, me) => g.component(STARTER_KITS[me.version!].parts[0]),
    fought: delayed((g, me) => g.component(STARTER_KITS[me.version!].parts[1])),
  },
  stockpile: {
    taken: (g, me) => g.component(me.version),
    ended(g, me, { fight, side }) {
      const { stat, need } = STOCKPILES[me.version!];
      if (me.count >= need) return;
      const did = fight.fighters.reduce((sum, one) => sum + (one.side === side && !one.npc ? one[stat] : 0), 0);
      me.count = Math.min(need, me.count + Math.round(did));
      if (me.count === need) times(n("stockpile").more, () => g.component(me.version));
    },
  },
  "workshop-habit": { crafted: (g) => g.rerolls(n("workshop-habit").rerolls) },

  "loss-leader": {
    spoils: (_, { lost }) => (lost ? [n("loss-leader").gold, n("loss-leader").gold] : [0, 0]),
    fought: (g, _, { lost }) => lost && g.rerolls(1),
  },
  "savings-account": {
    limit: n("savings-account").limit,
    wages(me, { interest }) {
      const { need, gold: reward } = n("savings-account");
      return me.count < need && me.count + interest >= need ? reward : 0;
    },
    paid: (me, { interest }) => void (me.count += interest),
  },
  "cash-in-hand": { ...gold, limit: 0, wages: (_, { kind }) => (kind === "pvp" ? n("cash-in-hand").gold : 0) },
  "daily-recruitment": { ...gold, round: (g) => g.rerolls(1) },
  "combat-records": { study: (_, { won, lost }) => (won ? n("combat-records").won : lost ? n("combat-records").lost : 0) },
  "headhunting-spree": {
    taken: (g, _, { level }) => level >= n("headhunting-spree").level && g.rerolls(n("headhunting-spree").rerolls),
    level: (g, _, level) => level === n("headhunting-spree").level && g.rerolls(n("headhunting-spree").rerolls),
  },
  "borrowed-time": { ...gold, lowers: true },
  // The rest of the round it is taken in is shut too, or it would be best taken at the last moment.
  "closed-for-training": {
    taken: (g) => g.closeShop(),
    shut: (me) => Math.max(0, n("closed-for-training").rounds + 1 - me.count),
    lesson: (me) => (me.count === n("closed-for-training").rounds ? n("closed-for-training").xp : 0),
    paid: (me) => void me.count++,
  },
  "elite-induction": { ...gold, raises: 4 },
  "blood-debt": crew("blood-debt"),
  "regular-customer": {
    taken(g, me, player) {
      g.lmd(n("regular-customer").lmd);
      crew(me.id).taken!(g, me, player);
    },
    discount: n("regular-customer").off,
  },
  "title-sponsor": {
    ...crew("title-sponsor"),
    ended(g, me, { glory }) {
      const { need, gold: each } = n("title-sponsor");
      me.count += glory;
      g.gold(each * Math.floor(me.count / need));
      me.count %= need;
    },
  },
  "patient-investor": { ...crew("patient-investor"), mercy: n("patient-investor").health, shards: n("patient-investor").shards },
  "eternal-flame": {
    ...crew("eternal-flame"),
    ended(_, me, { fight, side }) {
      if (fight.fighters.some((one) => one.side === side && one.sacrificed)) me.count++;
    },
  },
  "landship-crew": crew("landship-crew"),
  "family-reunion": { ...crew("family-reunion"), reunites: n("family-reunion").stars },
  "third-halo": { ...crew("third-halo"), lends: { empathy: n("third-halo").marks } },
  "made-man": { ...crew("made-man"), lends: { kingpin: n("made-man").bosses } },
  "field-trial": crew("field-trial"),
  "deeper-waters": { ...crew("deeper-waters"), lends: { tool: n("deeper-waters").tools } },
  "star-hires": {
    taken(g) {
      times(n("star-hires").units, () => g.unit(5));
      g.pair(n("star-hires").components);
    },
  },
  crest: {
    taken(g, me) {
      const { unit } = kinOf(me.version!, false);
      g.emblem(me.version);
      if (unit) g.named(unit);
    },
  },
  "open-dossier": { taken: (g) => g.pick("emblem", n("open-dossier").options) },
  "foreign-postings": {
    taken(g, me) {
      times(own(me).emblems ?? 1, () => g.emblem());
      g.gold(own(me).gold ?? 0);
    },
    fought: delayed((g) => g.emblem()),
  },
  "made-to-order": {
    taken(g) {
      g.gold(n("made-to-order").gold);
      g.pick("module", n("made-to-order").options);
    },
  },
  "specialist-workshop": {
    taken(g, me) {
      g.component(me.version);
      g.module({ with: me.version! });
    },
  },
  "production-line": {
    ...gold,
    crafted(g, me, { parts }) {
      if (me.count++ === 0) g.module({ parts: [parts[0], parts[1]!] });
    },
  },
  "salvage-yard": { taken: (g) => g.module(), fought: delayed((g) => g.component()), salvage: true },
  "new-colours": { taken: (g) => g.emblem() },
  "field-generator": { taken: (g) => g.component("sp") },
  "field-armament": { taken: (g) => g.component("attack") },

  "lungmen-investor": { ...gold, limit: n("lungmen-investor").limit },
  "monthly-card": { ...gold, wages: () => n("monthly-card").gold },
  "fast-track": { taken: (g) => g.xp(n("fast-track").xp), xpPerBuy: n("fast-track").more },
  "endless-headhunting": { taken: (g) => g.rerolls(n("endless-headhunting").rerolls), round: (g) => g.rerolls(n("endless-headhunting").each) },
  "welcome-party": {
    level: (g, _, level) => void g.unit(Math.min(5, Math.max(1, level - n("welcome-party").minus)) as Cost, 2),
    levelGold: () => n("welcome-party").gold,
  },
  "full-potential": {
    taken(g) {
      g.unit(1, 3);
      g.gold(n("full-potential").gold);
    },
  },
  "premium-contract": {
    taken(g) {
      g.unit(5);
      g.unit(1, 2);
      g.gold(n("premium-contract").gold);
    },
    wages: (me, { round }) => (round === 1 && me.count < n("premium-contract").stages ? n("premium-contract").gold : 0),
    round(g, me, { first }) {
      if (!first || me.count >= n("premium-contract").stages) return;
      me.count++;
      g.unit(5);
      g.unit(1, 2);
    },
  },
  "supply-line": {
    taken: (g) => g.component(),
    round(g, me) {
      if (me.count >= n("supply-line").rounds) return;
      me.count++;
      g.component();
    },
  },
  "masterwork-order": {
    taken(g) {
      g.gold(n("masterwork-order").gold);
      g.pick("module", n("masterwork-order").options, 2);
    },
  },
  crown: {
    taken(g, me) {
      const { unit, module } = kinOf(me.version!, true);
      g.emblem(me.version);
      const part = crownPart(me);
      if (part) g.component(part);
      else g.module({ id: module! });
      if (unit) g.named(unit);
    },
  },
  "sworn-kin": { taken: (g, me) => times(n("sworn-kin").emblems, () => g.emblem(me.version)) },
  "citizen-of-terra": { taken: (g) => g.emblem(), round: (g, _, { first }) => first && g.emblem() },
  "extra-dormitory": { taken: (g) => void g.unit(4), slots: n("extra-dormitory").units },
  "all-hands": { slots: n("all-hands").units, toll: 2 },
  // Its strength grows with the rounds it has been held for: see fight.ts.
  "rising-tempo": { round: (_, me) => void me.count++ },
};

const codes = ({ augments }: Pick<Player, "augments">) => augments.map((me) => ({ me, code: (Object.hasOwn(MATCH_CODE, me.id) ? MATCH_CODE[me.id] : {}) as MatchCode }));

/** Runs one kind of effect for each augment that has it, in the order they were taken. */
export function eachAugment(player: Pick<Player, "augments">, run: (code: MatchCode, me: Taken) => void): void {
  for (const { me, code } of codes(player)) run(code, me);
}

const total = (key: "slots" | "xpPerBuy" | "mercy" | "shards" | "discount") => (player: Pick<Player, "augments">): number =>
  codes(player).reduce((sum, { code }) => sum + (code[key] ?? 0), 0);
export const extraSlots = total("slots");
export const extraXp = total("xpPerBuy");
export const mercyOf = total("mercy");
export const extraShards = total("shards");
export const discountOf = total("discount");
/** EXP the next round starts with. */
export const lessonsOf = (player: Pick<Player, "augments">): number => codes(player).reduce((sum, { me, code }) => sum + (code.lesson?.(me) ?? 0), 0);
/** Rounds of planning until a player's shop opens again. 0 while it is open. */
export const shutFor = (player: Pick<Player, "augments">): number => Math.max(0, ...codes(player).map(({ me, code }) => code.shut?.(me) ?? 0));
/** The unit that the augment made count for more star levels. Null before there is one, and once it is sold. */
export const reunitedOf = ({ board, bench }: Pick<Player, "board" | "bench">, { id }: Pick<Taken, "id" | "count">) =>
  (MATCH_CODE[id]?.reunites ? [...board, ...bench].find((unit) => unit?.reunion) : null) ?? null;
/** How many more of an item its origin lends. */
export const extraLent = (player: Pick<Player, "augments">, item: string): number => codes(player).reduce((sum, { code }) => sum + (code.lends?.[item] ?? 0), 0);
export const salvages = (player: Pick<Player, "augments">): boolean => codes(player).some(({ code }) => code.salvage);
export const tollOf = (player: Pick<Player, "augments">): number => codes(player).reduce((toll, { code }) => toll * (code.toll ?? 1), 1);

/** The most interest a player can earn: the highest of all limits, unless one of them allows none. */
export function limitOf(player: Pick<Player, "augments">, usual: number): number {
  const limits = codes(player).flatMap(({ code }) => code.limit ?? []);
  return limits.includes(0) ? 0 : Math.max(usual, ...limits);
}
