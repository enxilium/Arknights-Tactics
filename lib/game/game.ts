import { cardKey, chooseVersion, drawCard, fieldedEmblems, lowered, rollRarities, slotsAt, stageOf, swornKin, type Card, type Slot } from "./augments/offers.ts";
import { ALONE, type Backing } from "./augments/fight.ts";
import { augment, type Taken } from "./augments/list.ts";
import { discountOf, eachAugment, extraLent, extraShards, extraSlots, extraXp, lessonsOf, limitOf, MATCH_CODE, mercyOf, salvages, shutFor, tollOf, type Giver, type Outcome, type Payday } from "./augments/match.ts";
import { versionsOf } from "./augments/versions.ts";
import { isSuit } from "./blacksteel.ts";
import { pickAugment, playBotAction } from "./bot.ts";
import { Fight, STEP, type Entrant, type Fighter, type Side } from "./combat.ts";
import { guestPlace, homeOf } from "./corners.ts";
import { approach, nearest, newDoctor, onPlatform, ringPlace, sendHome, SHOT, touches, waitingPlace, type Doctor } from "./doctors.ts";
import { DECIDER, GLORY_TO_WIN, gloryAfter } from "./glory.ts";
import { BOARD_SIZE, COLS, placeOf, type Hex, type Place } from "./hex.ts";
import { carried, chargedWith, COMPONENTS, CORE, EMBLEM_TRAITS, emblemOf, emblemParts, isLoose, itemPower, joined, LENT, lentOf, mayHold, partsOf, tierOf, traitsOf, type Item } from "./items.ts";
import { anyMarkTwo, clearAway, earned, JACKPOT, layOut, reprice, type Market, type Pay, type Ware } from "./lungmen.ts";
import { Pool } from "./pool.ts";
import { Rng } from "./rng.ts";
import { FURNACE, tendFurnace } from "./kazdel.ts";
import { newStones, settleStones, stoneFits, tendStones, trade, type Stone } from "./stones.ts";
import { bestForm } from "./forms.ts";
import { npcRound, npcScale, npcTeam, type LootKind } from "./rounds.ts";
import * as R from "./rules.ts";
import { MARK_TWO, moduleById } from "./modules.ts";
import { arrivesAs, evolve, isEvolved, worthOf } from "./heroes.ts";
import { baseOf, evolutionOf, formsOf, rowOf, UNITS, unitDef } from "./set.ts";
import { activeTrait } from "./traits.ts";
import { gainInfamy, SPILL, type Chest } from "./ursus.ts";

/** `id` is the form it has taken, once one is chosen. */
export type OwnedUnit = {
  uid: number;
  id: string;
  star: number;
  items: Item[];
  /** Star levels it counts for besides its own. */
  reunion?: number;
  /** Enemies it has defeated, for a unit that takedowns change. */
  takedowns?: number;
};
export type Spot = { area: "board" | "bench"; index: number };
export type Orb = {
  uid: number;
  tier: "common" | "rare" | "epic";
  hex: Hex;
  loot: { kind: "gold"; gold: number } | { kind: "unit"; id: string } | { kind: "component"; id: string } | { kind: "module"; parts: [string, string] };
};
export type RoundRecord = {
  stage: number;
  round: number;
  outcome: "win" | "loss" | "draw";
  opponent: string;
  damage: number;
};

/** Seconds a Doctor stays at the end of its fight, so that its shot is seen to land. */
const SEEN = 0.5;
/** How often a bot that is about to stroll looks in on someone else instead. */
const VISITS = 0.2;

/** An item that is made, and which one it is made of. */
export type Making = { from: number; made: Item };

/** Something asked of a player. Questions of origins can wait. */
export type Offer =
  | { uid: number; kind: "tool"; options: string[] }
  /** Silver Shards have reached this milestone. The last one can only be cashed out. */
  | { uid: number; kind: "shards"; milestone: number; options: ("cash" | "double")[] }
  /** Augments, which cannot wait: the first is taken when the next fight begins. Options are places in `cards`. */
  | { uid: number; kind: "augment"; options: string[]; cards: Card[] }
  /** One of several things an augment gives. `left` counts the choices still to make, this one included. */
  | { uid: number; kind: "pick"; from: "component" | "module" | "emblem"; options: string[]; left: number; /** Its place among the player's augments. */ by: number };

export type Player = {
  id: number;
  name: string;
  bot: boolean;
  health: number;
  gold: number;
  level: number;
  xp: number;
  streak: number;
  shop: (string | null)[];
  locked: boolean;
  board: (OwnedUnit | null)[];
  /** Wang's white and black stone, wherever they lay last. `Game.stones` tells whether they are in play. */
  stones: Stone[];
  bench: (OwnedUnit | null)[];
  items: Item[];
  /** Item removers left. Each takes everything off one unit. */
  removers: number;
  /** Loot on the ground, on tiles as this player sees them. */
  orbs: Orb[];
  doctor: Doctor;
  offers: Offer[];
  /** Hunter's Tools chosen so far. They come back whenever Abyssal Hunters does. */
  tools: string[];
  augments: Taken[];
  /** Every augment shown so far. None comes back. */
  seen: string[];
  /** Rerolls that cost nothing. They last until used. */
  rerolls: number;
  /** Silver Shards, and the milestone they are on the way to. */
  shards: number;
  milestone: number;
  /** All the Infamy Ursus ever earned, and how many chests it has opened. */
  infamy: number;
  chests: number;
  /** What Kazimierz has collected. */
  glory: number;
  /** Yan's own money, and this round's wares in the Lungmen shop. Both outlast Yan itself. */
  lmd: number;
  market: Market | null;
  alive: boolean;
  /** Final placing, set when the match ends for this player. */
  place: number | null;
  recent: number[];
  record: RoundRecord[];
};

export type Phase = "planning" | "combat" | "aftermath" | "carousel" | "over";

export type Match = {
  home: number;
  /** null when fighting NPCs. */
  away: number | null;
  /** The away side is a copy, so its owner is unaffected. */
  ghost: boolean;
  fight: Fight;
  /** Remaining drops, by NPC fighter id. */
  drops: Map<number, LootKind[]>;
  /** Health the home and the away side lost by it. Null until the fight is over, which settles it at once. */
  damage: [home: number, away: number] | null;
  /** The match's time when that happened. */
  endedAt: number;
};

export type CarouselOption = { uid: number; unitId: string; component: string; takenBy: number | null };
export type Carousel = {
  options: CarouselOption[];
  /** Pick order with the second at which each player may walk. Bots take a moment longer. */
  queue: { player: number; release: number; botPick: number }[];
  /** Seconds the ring has turned. */
  turned: number;
};

/** Copies a unit bought as one star lacks to be two. */
const RAISE = R.copiesForStar(2) - 1;
const BOT_NAMES = ["Doctor Kal", "Penance", "Rosa", "Mountain", "Blaze", "Texas", "Saga"];

export class Game {
  readonly pool = new Pool();
  readonly rng: Rng;
  /** Strolls are for show, so they must not change how a match goes. */
  private strolls: Rng;
  /** Offers too, so that shops and fights do not change them. Boards and rerolls do, for whoever is offered cards later. */
  private luck: Rng;
  /** Of the offers of augments, in order. The same for everyone. */
  readonly rarities: R.Rarity[];
  players: Player[];
  stage = 1;
  round = 1;
  phase: Phase = "planning";
  timeLeft = 0;
  timeTotal = 0;
  matches: Match[] = [];
  carousel: Carousel | null = null;
  /** Keeps the human player from losing health. Debug only. */
  protectHuman = false;
  /** Whose Glory decided the match. */
  champion: number | null = null;
  /** Goes up on every visible change so the interface knows to redraw. */
  version = 0;
  private nextUid = 1;
  private botTimes = new Map<number, number[]>();
  private carry = 0;
  /** Everyone's health as the fights began. */
  entered: ReadonlyMap<number, number> = new Map();
  /** Seconds the match has run. */
  time = 0;

  constructor(seed = Date.now(), options: { human?: boolean } = {}) {
    this.rng = new Rng(seed);
    this.strolls = new Rng(seed + 1);
    this.luck = new Rng(seed + 2);
    this.rarities = rollRarities(this.luck);
    const human = options.human ?? true;
    this.players = Array.from({ length: R.PLAYER_COUNT }, (_, id) => ({
      id,
      name: id === 0 ? (human ? "You" : "Amiya") : BOT_NAMES[id - 1],
      bot: !(human && id === 0),
      health: R.START_HEALTH,
      gold: 2,
      level: 1,
      xp: 0,
      streak: 0,
      shop: Array(R.SHOP_SIZE).fill(null),
      locked: false,
      board: Array(BOARD_SIZE).fill(null),
      bench: Array(R.BENCH_SIZE).fill(null),
      stones: newStones(() => this.uid()),
      items: [],
      removers: 0,
      orbs: [],
      doctor: newDoctor(),
      offers: [],
      tools: [],
      augments: [],
      seen: [],
      rerolls: 0,
      shards: 0,
      milestone: 0,
      infamy: 0,
      chests: 0,
      glory: 0,
      lmd: 0,
      market: null,
      alive: true,
      place: null,
      recent: [],
      record: [],
    }));
    for (const player of this.players) {
      const id = this.pool.drawCost(1, this.rng);
      if (id) player.board[3] = this.makeUnit(id);
      this.fillShop(player);
    }
    this.beginPlanning();
  }

  // ---- Reading the match -------------------------------------------------

  get kind(): R.RoundKind {
    return R.roundKind(this.stage, this.round);
  }

  /** The offer of augments this round makes, if any. */
  get augmentRound(): R.AugmentRound | null {
    return R.AUGMENT_ROUNDS.find((round) => round === `${this.stage}-${this.round}`) ?? null;
  }

  /** Boards can only change while planning. */
  get boardOpen(): boolean {
    return this.phase === "planning";
  }

  /** The shop and its money rest only on the carousel. */
  get shopOpen(): boolean {
    return this.phase !== "carousel" && this.phase !== "over";
  }

  /** Rounds of planning until a player's shop opens again. 0 while it is open. Selling and the Lungmen shop go on. */
  closedFor(player: Player): number {
    return shutFor(player);
  }

  /** The round a closed shop opens in again. Null while it is open. */
  reopens(player: Player): string | null {
    const wait = this.closedFor(player);
    if (!wait) return null;
    let at: [number, number] = [this.stage, this.round];
    for (let passed = 0; passed < wait; passed++) at = R.nextPlanning(...at);
    return at.join("-");
  }

  /** Whether a player's fight this round is over, even while others still fight. */
  fought(playerId: number): boolean {
    return this.phase === "aftermath" || (this.phase === "combat" && !!this.matchOf(playerId)?.match.damage);
  }

  living(): Player[] {
    return this.players.filter((player) => player.alive);
  }

  fielded(player: Player): OwnedUnit[] {
    return player.board.filter((unit): unit is OwnedUnit => unit !== null);
  }

  unitAt(player: Player, spot: Spot): OwnedUnit | null {
    return player[spot.area][spot.index] ?? null;
  }

  /** The stones a player can place now. None without Wang. */
  stones(player: Player): Stone[] {
    return this.trait(player, "boardmaster") ? player.stones : [];
  }

  /** What a player can pick up there: a unit, or a stone. */
  pieceAt(player: Player, spot: Spot): OwnedUnit | null {
    return this.unitAt(player, spot) ?? (spot.area === "board" ? this.stones(player).find(({ tile }) => tile === spot.index) : null) ?? null;
  }

  /** What an origin gives a player's fielded team. Null while it is not active. */
  trait(player: Player, code: string) {
    return activeTrait(this.fielded(player), code);
  }

  /** Blacksteel's suit for a player's team, as and where it would begin a fight now. */
  suitOf(player: Player): Fighter | null {
    if (!this.trait(player, "blacksteel")) return null;
    const { fighters } = new Fight(this.team(player), [], 1, 1, [this.backing(player), ALONE]);
    return fighters.find(isSuit) ?? null;
  }

  /** A fielded unit whose form is still to be chosen. */
  unformed(player: Player): OwnedUnit | null {
    return this.fielded(player).find(({ id }) => formsOf(id).length) ?? null;
  }

  /** All a player is asked, most urgent first. Only the offer of augments has an end: the first card is taken with the round. */
  questions(player: Player): (Offer | OwnedUnit)[] {
    const urgent = player.offers.filter(({ kind }) => kind === "augment");
    const unformed = this.phase === "carousel" ? null : this.unformed(player);
    return [...urgent, ...(unformed ? [unformed] : []), ...player.offers.filter(({ kind }) => kind !== "augment")];
  }

  /** Whether a player has this unit and may change its form. In a fight it goes on as it is, and the next one sees the change. */
  canTakeForm(player: Player, uid: number): boolean {
    return player.alive && [...player.board, ...player.bench].some((unit) => unit?.uid === uid);
  }

  /** How many units a player may field. */
  teamSize(player: Player): number {
    return player.level + extraSlots(player);
  }

  interestLimit(player: Player): number {
    return limitOf(player, R.MAX_INTEREST);
  }

  /** Interest a player would earn now. */
  interest(player: Player): number {
    return R.interest(player.gold, this.interestLimit(player));
  }

  /** The Lungmen shop's wares. Null while Yan is not active. */
  wares(player: Player): Ware[] | null {
    return this.trait(player, "yan") && player.market ? player.market.wares : null;
  }

  /** The fight a player is part of, preferring the one that counts for them. */
  matchOf(playerId: number): { match: Match; side: Side } | null {
    const own = this.matches.find(
      (match) => match.home === playerId || (match.away === playerId && !match.ghost),
    );
    return own ? { match: own, side: own.home === playerId ? 0 : 1 } : null;
  }

  // ---- Player actions. Each returns whether it was allowed. ---------------

  /** Buys a unit from the shop. It goes to the bench unless a free place is named. */
  buy(player: Player, slot: number, to?: Spot): boolean {
    const id = player.shop[slot];
    if (!player.alive || !this.shopOpen || this.closedFor(player) || !id) return false;
    const { cost } = unitDef(id);
    if (player.gold < cost) return false;
    if (!this.placeBought(player, this.makeUnit(id), to)) return false;
    player.gold -= cost;
    player.shop[slot] = null;
    return this.touch();
  }

  reroll(player: Player): boolean {
    if (!player.alive || !this.shopOpen || this.closedFor(player) || (!player.rerolls && player.gold < R.REROLL_COST)) return false;
    if (player.rerolls) player.rerolls--;
    else player.gold -= R.REROLL_COST;
    player.locked = false;
    this.fillShop(player);
    return this.touch();
  }

  buyXp(player: Player): boolean {
    if (!player.alive || !this.shopOpen || this.closedFor(player) || player.gold < R.XP_COST || player.level >= R.MAX_LEVEL) return false;
    player.gold -= R.XP_COST;
    this.gainXp(player, R.XP_PER_BUY + extraXp(player));
    return this.touch();
  }

  /** Buys from the Lungmen shop, for LMD. */
  trade(player: Player, wareUid: number): boolean {
    const ware = this.wares(player)?.find(({ uid }) => uid === wareUid);
    if (!player.alive || !this.shopOpen || !ware || ware.sold || player.lmd < ware.price) return false;
    if (ware.kind === "xp" && player.level >= R.MAX_LEVEL) return false;
    if (ware.kind === "unit" && !this.placeBought(player, { ...this.makeUnit(ware.id), star: ware.star })) return false;
    if (ware.kind === "prime") player.gold += ware.amount;
    if (ware.kind === "xp") this.gainXp(player, ware.amount);
    if (ware.kind === "component") this.gainComponent(player, ware.id);
    if (ware.kind === "module") player.items.push({ uid: this.uid(), parts: ware.parts });
    player.lmd -= ware.price;
    ware.sold = true;
    return this.touch();
  }

  toggleLock(player: Player): boolean {
    if (!player.alive || this.closedFor(player)) return false;
    player.locked = !player.locked;
    return this.touch();
  }

  canMove(player: Player, from: Spot, to: Spot): boolean {
    if (!player.alive || !this.pieceAt(player, from)) return false;
    // The only piece that is no unit is a stone, which stays on the board and may also stand on the enemy's half.
    if (!this.unitAt(player, from)) return this.boardOpen && to.area === "board" && stoneFits(player.board, from.index, to.index);
    if (!this.validSpot(to)) return false;
    if (from.area === to.area && from.index === to.index) return false;
    if (!this.boardOpen && (from.area === "board" || to.area === "board")) return false;
    const joining = from.area === "bench" && to.area === "board" && !this.unitAt(player, to);
    return !joining || this.fielded(player).length < this.teamSize(player);
  }

  /** Moves a unit or a stone, swapping with whatever is already there. */
  move(player: Player, from: Spot, to: Spot): boolean {
    if (!this.canMove(player, from, to)) return false;
    trade(player, this.stones(player), from, to);
    this.lend(player);
    return this.touch();
  }

  sell(player: Player, spot: Spot): boolean {
    const unit = this.unitAt(player, spot);
    if (!player.alive || !this.shopOpen || !unit) return false;
    if (!this.boardOpen && spot.area === "board") return false;
    player[spot.area][spot.index] = null;
    this.cashIn(player, unit);
    // Another may have waited for this one to go.
    this.evolve(player);
    return this.touch();
  }

  /**
   * What an item would make there. `from` is the one it changes. There is more than one when a charged module fits
   * several of a unit's Mark II.
   */
  outcomes(player: Player, itemUid: number, onto: Spot | { item: number }): Making[] {
    const item = player.items.find((entry) => entry.uid === itemUid);
    if (!player.alive || !item) return [];
    const worn = "area" in onto ? (this.unitAt(player, onto)?.items ?? []) : null;
    if (worn && ((!isLoose(item) && !chargedWith(item)) || (chargedWith(item) && worn.some((one) => tierOf(one) === 3)))) return [];
    const there = worn ?? player.items.filter((entry) => entry !== item && "item" in onto && entry.uid === onto.item);
    const seen = new Set<string>();
    return there.flatMap((from) => {
      const parts = joined(item, from);
      const kind = [...from.parts].sort().join("+");
      if (!parts || seen.has(kind)) return [];
      seen.add(kind);
      return [{ from: from.uid, made: { uid: from.uid, parts } }];
    });
  }

  canEquip(player: Player, itemUid: number, spot: Spot): boolean {
    const item = player.items.find((entry) => entry.uid === itemUid);
    const unit = this.unitAt(player, spot);
    if (!player.alive || !item || !unit) return false;
    if (this.outcomes(player, itemUid, spot).length) return true;
    if (!mayHold(item, traitsOf(unit.id, unit.items)) || (tierOf(item) === 3 && unit.items.some((one) => tierOf(one) === 3))) return false;
    return unit.items.length < R.ITEMS_PER_UNIT;
  }

  /**
   * Gives an item to a unit, even one that is fighting. Two Mark I on one unit combine, and a charged one fuses. `from` tells
   * with which Mark II, which must be told if several fit.
   */
  equip(player: Player, itemUid: number, spot: Spot, from?: number): boolean {
    if (!this.canEquip(player, itemUid, spot)) return false;
    const item = player.items.find((entry) => entry.uid === itemUid)!;
    const unit = this.unitAt(player, spot)!;
    const outcomes = this.outcomes(player, itemUid, spot);
    const chosen = from === undefined && outcomes.length < 2 ? outcomes[0] : outcomes.find((one) => one.from === from);
    if (!chosen && (outcomes.length || from !== undefined)) return false;
    const made = chosen?.made;
    if (made) unit.items = unit.items.map((entry) => (entry.uid === made.uid ? made : entry));
    else unit.items.push(item);
    player.items = player.items.filter((entry) => entry !== item);
    if (made) this.crafted(player, made);
    this.regear(player, unit);
    // An emblem may wake an origin that lends something, and makes its holder one of the family.
    if (emblemOf(item)) {
      this.lend(player);
      this.reunite(player);
    }
    return this.touch();
  }

  /** Gives a unit that is fighting what it now holds. Traits were counted as the fight began, so an emblem's waits for the next one. */
  private regear(player: Player, unit: OwnedUnit): void {
    const seat = this.phase === "combat" ? this.matchOf(player.id) : null;
    const fighter = seat?.match.fight.fighters.find(({ side, uid }) => side === seat.side && uid === unit.uid);
    if (fighter) seat!.match.fight.regear(fighter, carried(fighter.defId, unit.items).map((item) => ({ ...item })));
  }

  /** Whether a remover would do something for the unit in a place now. A unit that fights keeps what it wears. */
  canStrip(player: Player, spot: Spot): boolean {
    return player.alive && player.removers > 0 && (spot.area === "bench" || this.boardOpen) && !!this.unitAt(player, spot)?.items.length;
  }

  /** Uses a remover: all of a unit's items go back to the item bench. */
  strip(player: Player, spot: Spot): boolean {
    if (!this.canStrip(player, spot)) return false;
    const unit = this.unitAt(player, spot)!;
    player.items.push(...unit.items);
    unit.items = [];
    player.removers--;
    return this.touch();
  }

  /** Combines, charges or fuses two items on the item bench, where the second one lies. */
  join(player: Player, itemUid: number, ontoUid: number): boolean {
    const made = this.outcomes(player, itemUid, { item: ontoUid })[0]?.made;
    if (!made) return false;
    player.items = player.items.flatMap((entry) => (entry.uid === itemUid ? [] : entry.uid === ontoUid ? [made] : [entry]));
    this.crafted(player, made);
    return this.touch();
  }

  /** Gives a unit one of its forms, as often as its owner likes. */
  takeForm(player: Player, uid: number, form: string): boolean {
    const unit = [...player.board, ...player.bench].find((owned) => owned?.uid === uid);
    if (!unit || !this.canTakeForm(player, uid) || unit.id === form) return false;
    if (!formsOf(baseOf(unit.id)).some(({ id }) => id === form)) return false;
    unit.id = form;
    this.tidy(player, unit);
    this.lend(player);
    return this.touch();
  }

  /** Answers something that was asked. */
  choose(player: Player, offerUid: number, option: string): boolean {
    const offer = player.offers.find((entry) => entry.uid === offerUid);
    if (!player.alive || !offer || !(offer.options as string[]).includes(option)) return false;
    player.offers = player.offers.filter((entry) => entry !== offer);
    if (offer.kind === "augment") this.receive(player, offer.cards[Number(option)].take);
    else if (offer.kind === "pick") {
      const { from, left, options } = offer;
      const g = this.giver(player, player.augments[offer.by]);
      if (from === "component") g.component(option);
      else if (from === "module") g.module({ id: option });
      else g.emblem(option);
      if (left > 1) g.pick(from, options.length, left - 1, options);
    } else if (offer.kind === "tool") {
      player.tools.push(option);
      this.lend(player);
    } else if (option === "cash") {
      const { gold, components, modules } = R.SHARDS[offer.milestone];
      player.gold += gold;
      for (let index = 0; index < components; index++) this.gainComponent(player, this.rng.pick(COMPONENTS).id);
      for (let index = 0; index < modules; index++)
        player.items.push({ uid: this.uid(), parts: [this.rng.pick(COMPONENTS).id, this.rng.pick(COMPONENTS).id] });
      player.shards = player.milestone = 0;
    } else {
      player.milestone++;
      this.countShards(player);
    }
    return this.touch();
  }

  /** Swaps one of the offered augments for another. Each card allows it once. */
  rerollCard(player: Player, offerUid: number, index: number): boolean {
    const offer = player.offers.find((entry) => entry.uid === offerUid);
    const round = this.augmentRound;
    if (!player.alive || !round || offer?.kind !== "augment") return false;
    const { rarity } = augment(offer.cards[0].take.id);
    const card = offer.cards[index];
    if (!card || card.rerolled) return false;
    card.rerolled = true;
    card.take = this.drawAugment(player, round, rarity, card.slot, offer.cards);
    return this.touch();
  }

  /** Sends a player's Doctor to a place as that player sees it, or after a unit on the carousel. */
  steer(player: Player, goal: Place | { option: number }): void {
    if (player.alive) player.doctor.goal = "option" in goal ? goal : onPlatform(goal);
  }

  /** Whether a player's Doctor may go to someone's board now, or back to its own. */
  canVisit(player: Player, hostId: number): boolean {
    if (!player.alive || !this.players[hostId]?.alive || this.phase === "carousel" || this.phase === "over") return false;
    const own = this.matchOf(player.id)?.match;
    // Whom it fights is on the same board already.
    if (own && !own.ghost && hostId !== player.id && (own.home === hostId || own.away === hostId)) return false;
    // At the end of its own fight it shoots, or is hit.
    const ended = this.fought(player.id) ? own?.endedAt : undefined;
    return hostId === player.id || ended === undefined || this.time - ended >= SHOT.lands + SEEN;
  }

  /** Takes a player's Doctor to someone's board, or back to its own. */
  visit(player: Player, hostId: number): boolean {
    if (!this.canVisit(player, hostId)) return false;
    const { doctor } = player;
    const host = this.players[hostId];
    if ((doctor.host ?? player.id) === hostId) return true;
    if (host === player) sendHome(doctor, homeOf(this.fielded(player)));
    else Object.assign(doctor, { at: this.roomFor(player, host), goal: null, host: hostId });
    return true;
  }

  /** Where a visitor can stand on someone's board, clear of who is there or on the way, and of where its owner comes back to. */
  private roomFor(player: Player, host: Player): Place {
    const units = this.fielded(host);
    const there = this.living().filter((other) => other !== player && (other.doctor.host ?? other.id) === host.id);
    const stands = there.map(({ doctor: { at, goal } }) => (goal && !("option" in goal) ? goal : at));
    return guestPlace(units, [homeOf(units), ...stands]);
  }

  /** Has a Doctor stand on its own board again. */
  private recall(player: Player): void {
    if (player.doctor.host !== null) sendHome(player.doctor, homeOf(this.fielded(player)));
  }

  openOrb(player: Player, orbUid: number): boolean {
    const orb = player.orbs.find((entry) => entry.uid === orbUid);
    if (!orb) return false;
    player.orbs = player.orbs.filter((entry) => entry !== orb);
    if (orb.loot.kind === "gold") player.gold += orb.loot.gold;
    else if (orb.loot.kind === "component") this.gainComponent(player, orb.loot.id);
    else if (orb.loot.kind === "module") player.items.push({ uid: this.uid(), parts: orb.loot.parts });
    else this.gainUnit(player, this.makeUnit(orb.loot.id));
    return this.touch();
  }

  /** Takes a unit from the carousel once the player has been released. */
  pickCarousel(player: Player, optionUid: number): boolean {
    const carousel = this.carousel;
    if (this.phase !== "carousel" || !carousel) return false;
    const entry = carousel.queue.find((item) => item.player === player.id);
    const option = carousel.options.find((item) => item.uid === optionUid);
    if (!entry || !option || option.takenBy !== null) return false;
    if (this.elapsed < entry.release || this.hasPicked(player.id)) return false;
    this.takeOption(player, option);
    return this.touch();
  }

  hasPicked(playerId: number): boolean {
    return this.carousel?.options.some((option) => option.takenBy === playerId) ?? false;
  }

  get elapsed(): number {
    return this.timeTotal - this.timeLeft;
  }

  // ---- Time ---------------------------------------------------------------

  /** Moves the match on by real seconds. */
  tick(seconds: number): void {
    this.time += seconds;
    if (this.phase === "over") return;
    if (this.phase !== "carousel") this.walk(seconds);
    if (this.phase === "combat") {
      this.carry += seconds;
      while (this.carry >= STEP && this.phase === "combat") {
        this.carry -= STEP;
        this.stepFights();
      }
      return;
    }
    this.timeLeft = Math.max(0, this.timeLeft - seconds);
    if (this.phase === "planning") this.runBots();
    if (this.phase === "carousel") this.runCarousel(seconds);
    if (this.timeLeft <= 0) this.advance();
  }

  /** Debug: finishes whatever is happening and goes to the next phase. */
  skipPhase(): void {
    if (this.phase === "over") return;
    if (this.phase === "combat") {
      while (this.phase === "combat") this.stepFights();
      return;
    }
    this.timeLeft = 0;
    if (this.phase === "carousel") this.finishCarousel();
    else this.advance();
  }

  /** Debug: plays everything out until planning opens in the next round. */
  skipRound(): void {
    const { stage, round } = this;
    while (
      (this.phase as Phase) !== "over" &&
      (this.stage === stage && this.round === round || this.phase !== "planning" && this.phase !== "carousel")
    )
      this.skipPhase();
  }

  /** Debug: plays everything out until the next stage opens. */
  skipStage(): void {
    const { stage } = this;
    while ((this.phase as Phase) !== "over" && this.stage === stage) this.skipRound();
  }

  /** Debug. */
  grantGold(player: Player, gold: number): void {
    player.gold += gold;
    this.touch();
  }

  /** Debug: fields units until Yan is active, and opens its shop with this much more LMD. */
  grantYan(player: Player, lmd: number): void {
    for (const { id } of UNITS.filter(({ traits }) => traits.includes("yan"))) {
      const tile = player.board.indexOf(null);
      if (this.trait(player, "yan") || !this.boardOpen || tile < 0) break;
      if (player.board.some((unit) => unit?.id === id)) continue;
      this.pool.lend(id, 1);
      player.board[tile] = { uid: this.uid(), id, star: 1, items: [] };
    }
    player.level = Math.max(player.level, Math.min(R.MAX_LEVEL, this.fielded(player).length));
    player.lmd += lmd;
    this.openMarket(player);
    this.touch();
  }

  /** Whether a player's unit can be raised to a star level now. Fielded units wait while a fight is on. */
  canSetStar(player: Player, uid: number, star: number): boolean {
    const has = (units: (OwnedUnit | null)[]) => units.some((unit) => unit?.uid === uid && unit.star < star && !isEvolved(unit.id));
    return player.alive && (has(player.bench) || (this.boardOpen && has(player.board)));
  }

  /** Debug: raises a unit to a star level, taking the missing copies from the pool. */
  setStar(player: Player, uid: number, star: number): boolean {
    if (!this.canSetStar(player, uid, star)) return false;
    const unit = [...player.board, ...player.bench].find((owned) => owned?.uid === uid)!;
    this.pool.lend(unit.id, R.copiesForStar(star) - R.copiesForStar(unit.star));
    unit.star = star;
    this.combineAll(player);
    return this.touch();
  }

  /** Debug. */
  setProtection(on: boolean): void {
    this.protectHuman = on;
    this.touch();
  }

  private advance(): void {
    if (this.phase === "planning") {
      for (const player of this.living()) if (player.bot) this.openOrbs(player);
      this.runBots(true);
      this.beginCombat();
    } else if (this.phase === "carousel") this.finishCarousel();
    else if (this.phase === "aftermath") this.nextRound();
  }

  private setPhase(phase: Phase, seconds: number): void {
    this.phase = phase;
    this.timeLeft = this.timeTotal = seconds;
    this.touch();
  }

  private touch(): true {
    this.version++;
    return true;
  }

  // ---- Rounds -------------------------------------------------------------

  private nextRound(): void {
    // An augment that was never chosen is, before the round it belongs to is gone.
    for (const player of this.living()) {
      const open = player.offers.find(({ kind }) => kind === "augment");
      if (open) this.choose(player, open.uid, open.options[0]);
    }
    this.matches = [];
    if (this.living().length <= 1) return this.endMatch();
    if (this.round < R.roundsInStage(this.stage)) this.round++;
    else {
      this.stage++;
      this.round = 1;
    }
    if (this.kind === "carousel") return this.beginCarousel();
    for (const player of this.living()) {
      const interest = this.interest(player);
      player.gold += R.baseIncome(this.stage, this.round) + interest + R.streakGold(player.streak);
      const next: Payday = { stage: this.stage, round: this.round, kind: this.kind, interest };
      const xp = R.XP_PER_ROUND + lessonsOf(player);
      eachAugment(player, (code, me) => {
        player.gold += code.wages?.(me, next) ?? 0;
        code.paid?.(me, next);
      });
      this.gainXp(player, xp);
      if (player.locked) player.locked = false;
      else if (!this.closedFor(player)) this.fillShop(player);
    }
    this.beginPlanning();
  }

  private beginPlanning(): void {
    const round = this.augmentRound;
    const seconds = round ? R.TIME.augments : this.stage === 1 ? R.TIME.planningStageOne : R.TIME.planning;
    this.setPhase("planning", seconds);
    for (const player of this.living()) {
      if (this.round === 1 && this.stage >= R.REMOVERS_FROM) player.removers++;
      this.combineAll(player);
      this.closeMarket(player);
      this.lend(player);
      player.rerolls += Math.floor((this.trait(player, "sui")?.count ?? 0) / R.SUI_REROLL);
      eachAugment(player, (code, me) => code.round?.(this.giver(player, me), me, { first: this.round === 1 }));
      if (round) this.offerAugments(player, round);
      if (!player.bot) continue;
      const times = Array.from(
        { length: 5 + this.rng.int(8) },
        () => 0.5 + this.rng.next() * (seconds - 3),
      );
      this.botTimes.set(player.id, times.sort((a, b) => a - b));
    }
  }

  private runBots(all = false): void {
    // Interleaved, so no bot always reaches the shared pool first.
    for (const player of this.rng.shuffle(this.living().filter((entry) => entry.bot))) {
      const times = this.botTimes.get(player.id) ?? [];
      while (times.length && (all || times[0] <= this.elapsed)) {
        times.shift();
        playBotAction(this, player, this.rng);
      }
    }
  }

  private beginCombat(): void {
    this.entered = new Map(this.players.map((player) => [player.id, player.health]));
    for (const player of this.living()) {
      this.openOrbs(player);
      this.fillBoard(player);
      if (player.bot) tendFurnace(this, player);
      this.lend(player);
      if (player.bot) tendStones(this, player);
      this.reclaim(player);
    }
    if (this.kind === "npc") {
      const { loot } = npcRound(this.stage, this.round);
      this.matches = this.living().map((player) => {
        const fight = new Fight(
          this.team(player),
          npcTeam(this.stage, this.round),
          this.seed(),
          npcScale(this.stage),
          [this.backing(player), ALONE],
        );
        const enemies = fight.fighters.filter((fighter) => fighter.side === 1);
        const drops = new Map<number, LootKind[]>();
        for (const [index, kind] of loot.entries()) {
          const { id } = enemies[index % enemies.length];
          drops.set(id, [...(drops.get(id) ?? []), kind]);
        }
        return { home: player.id, away: null, ghost: false, fight, drops, damage: null, endedAt: 0 };
      });
    } else this.matches = this.pair();
    for (const { home, away, ghost } of this.matches)
      for (const [id, other] of away === null || ghost ? [] : [[home, away], [away, home]])
        if (this.players[id].doctor.host === other) this.recall(this.players[id]);
    this.carry = 0;
    this.setPhase("combat", R.TIME.combat + R.TIME.overtime);
  }

  /** Random pairs that avoid each player's most recent opponents. */
  private pair(): Match[] {
    const living = this.living();
    const memory = Math.max(0, Math.min(3, living.length - 2));
    let best: Player[] = [];
    let bestRepeats = Infinity;
    for (let attempt = 0; attempt < 40 && bestRepeats > 0; attempt++) {
      const order = this.rng.shuffle(living);
      let repeats = 0;
      for (let index = 0; index + 1 < order.length; index += 2)
        if (order[index].recent.slice(0, memory).includes(order[index + 1].id)) repeats++;
      if (repeats < bestRepeats) {
        best = order;
        bestRepeats = repeats;
      }
    }
    const matches: Match[] = [];
    for (let index = 0; index < best.length; index += 2) {
      const home = best[index];
      const ghost = index + 1 >= best.length;
      const away = ghost
        ? this.rng.pick(living.filter((player) => player !== home))
        : best[index + 1];
      home.recent.unshift(away.id);
      if (!ghost) away.recent.unshift(home.id);
      matches.push({
        home: home.id,
        away: away.id,
        ghost,
        fight: new Fight(this.team(home), this.team(away), this.seed(), 1, [this.backing(home), this.backing(away)]),
        drops: new Map(),
        damage: null,
        endedAt: 0,
      });
    }
    return matches;
  }

  /** What a player brings to a fight besides units: what augments need to know, and Wang's stones. */
  private backing(player: Player): Backing {
    const [white, black] = this.stones(player);
    return {
      augments: player.augments.map(({ id, count }) => ({ id, count })),
      lost: Math.max(0, R.START_HEALTH - player.health),
      ...(white && black ? { stones: { white: white.tile, black: black.tile } } : {}),
    };
  }

  /** Whoever has not been given a form yet fights in the one that suits the team, and the question stays open. */
  private team(player: Player): Entrant[] {
    const fielded = this.fielded(player);
    return player.board.flatMap((unit, tile) => {
      if (!unit) return [];
      const defId = formsOf(unit.id).length ? bestForm(fielded.filter((other) => other !== unit), unit.id, unit.items) : unit.id;
      const items = carried(defId, unit.items).map((item) => ({ ...item }));
      return [{ uid: unit.uid, defId, star: unit.star, tile, items, glory: player.glory, reunion: unit.reunion }];
    });
  }

  private stepFights(): void {
    this.timeLeft = Math.max(0, this.timeLeft - STEP);
    for (const match of this.matches) {
      if (match.damage) continue;
      match.fight.step();
      this.dropLoot(match);
      if (match.fight.result) this.settleMatch(match);
    }
    if (this.matches.every(({ damage }) => damage)) this.finishCombat();
  }

  private dropLoot(match: Match): void {
    for (const [id, kinds] of match.drops) {
      const enemy = match.fight.fighters[id];
      if (enemy.alive) continue;
      match.drops.delete(id);
      const player = this.players[match.home];
      for (const kind of kinds) player.orbs.push(this.makeOrb(kind, enemy.hex));
      this.touch();
    }
  }

  private makeOrb(kind: LootKind, hex: Hex): Orb {
    const uid = this.uid();
    if (kind === "core") return { uid, tier: "epic", hex, loot: { kind: "component", id: CORE } };
    if (kind === "component")
      return { uid, tier: "rare", hex, loot: { kind, id: this.rng.pick(COMPONENTS).id } };
    if (kind === "unit") {
      const id = this.pool.drawForLevel(Math.min(R.MAX_LEVEL, this.stage + 2), this.rng);
      if (id) {
        const tier = unitDef(id).cost >= 3 ? "epic" : "common";
        return { uid, tier, hex, loot: { kind, id } };
      }
    }
    return {
      uid,
      tier: this.stage >= 3 ? "epic" : "common",
      hex,
      loot: { kind: "gold", gold: this.stage + 1 + this.rng.int(3) },
    };
  }

  /** Pays the winner of a fight and hurts the loser, whoever else is still fighting. */
  private settleMatch(match: Match): void {
    const { entered: before } = this;
    const { winner, survivors } = match.fight.result!;
    const home = this.players[match.home];
    const away = match.away === null ? null : this.players[match.away];
    const opponent = away?.name ?? npcRound(this.stage, this.round).title;
    match.endedAt = this.time;
    this.recall(home);
    if (away && !match.ghost) this.recall(away);
    // Everyone gets their core, also those who lose.
    for (const [id, kinds] of match.drops)
      if (kinds.includes("core")) {
        match.drops.delete(id);
        home.orbs.push(this.makeOrb("core", match.fight.fighters[id].hex));
      }
    match.damage = [this.settle(home, 0, winner, survivors[1], opponent, away !== null), 0];
    this.reward(home, match.fight, 0);
    if (away) this.study(home, 0, winner, before.get(away.id)! > before.get(home.id)!);
    if (away && !match.ghost) {
      match.damage[1] = this.settle(away, 1, winner, survivors[0], home.name, true);
      this.reward(away, match.fight, 1);
      this.study(away, 1, winner, before.get(home.id)! > before.get(away.id)!);
    }
    this.touch();
  }

  /** Once every fight is over. Players fall together, so that those who began the round healthier place higher. */
  private finishCombat(): void {
    const { entered: before } = this;
    const fallen = this.players
      .filter((player) => player.alive && player.health <= 0)
      .sort((a, b) => before.get(a.id)! - before.get(b.id)! || a.health - b.health);
    for (const player of fallen) this.eliminate(player);
    this.crown();
    this.setPhase("aftermath", R.TIME.aftermath);
  }

  /** Returns the health lost. */
  private settle(
    player: Player,
    side: Side,
    winner: Side | null,
    enemies: number,
    opponent: string,
    pvp: boolean,
  ): number {
    const won = winner === side;
    let damage = won ? 0 : R.stageDamage(this.stage) + enemies;
    if (pvp && !won && winner !== null) damage = Math.max(0, damage * tollOf(player) - mercyOf(player));
    if (this.protectHuman && !player.bot) damage = 0;
    player.health = Math.max(0, player.health - damage);
    if (pvp) {
      if (won) {
        player.gold += R.WIN_GOLD;
        player.streak = Math.max(0, player.streak) + 1;
      } else if (winner === null) player.streak = 0;
      else player.streak = Math.min(0, player.streak) - 1;
    }
    player.record.push({
      stage: this.stage,
      round: this.round,
      outcome: won ? "win" : winner === null ? "draw" : "loss",
      opponent,
      damage,
    });
    return damage;
  }

  /** Pays out what traits earned, modules that earn something for each enemy defeated, and augments that count fights. */
  private reward(player: Player, fight: Fight, side: Side): void {
    const { glory } = player;
    const { gold, modules } = fight.found[side];
    player.gold += fight.gold[side] + gold;
    for (let count = 0; count < modules; count++) this.gainComponent(player, this.rng.pick(COMPONENTS).id);
    this.collect(player, fight, side);
    if (player.health > 0) for (const chest of gainInfamy(player, fight.infamy[side])) this.spill(player, chest);
    const knights = this.trait(player, "kazimierz");
    if (knights && this.kind === "pvp") player.glory = gloryAfter(player.glory, knights, fight, side);
    this.earnLmd(player, fight, side);
    const owned = this.itemsOf(player);
    for (const fighter of fight.fighters) {
      if (fighter.side !== side || !fighter.defeats) continue;
      const unit = [...player.board, ...player.bench].find((one) => one?.uid === fighter.uid);
      if (unit && evolutionOf(unit.id) && !isEvolved(unit.id)) unit.takedowns = (unit.takedowns ?? 0) + fighter.defeats;
      player.gold += itemPower(fighter.items).bounty * Math.min(R.MAX_BOUNTIES, fighter.defeats);
      for (const worn of fighter.items) {
        if (worn.parts[0] !== "aid") continue;
        const item = owned.find((entry) => entry.uid === worn.uid);
        if (!item) continue;
        item.defeats = ((item.defeats ?? 0) + fighter.defeats) % R.AID_PRICE;
      }
    }
    eachAugment(player, (code, me) => code.ended?.(this.giver(player, me), me, { fight, side, glory: player.glory - glory }));
  }

  // ---- Augments ----------------------------------------------------------------

  /** Debug: gives an augment at once, whatever the round, with the numbers of the stage the match is at unless told. */
  grantAugment(player: Player, id: string, version?: string, at = stageOf(id, this.stage)): boolean {
    if (!player.alive) return false;
    const kin = () => (swornKin(player).length ? undefined : EMBLEM_TRAITS().find(({ kind }) => kind === "origin")?.id);
    const named = version ?? chooseVersion(player, id, this.luck) ?? (id === "sworn-kin" ? kin() : undefined);
    if (named === undefined && versionsOf(id).length) return false;
    this.receive(player, named === undefined ? { id, at, count: 0 } : { id, version: named, at, count: 0 });
    return this.touch();
  }

  private receive(player: Player, take: Taken): void {
    const { taken } = MATCH_CODE[take.id] ?? {};
    player.augments.push(take);
    taken?.(this.giver(player, take), take, player);
    reprice(player.market, discountOf(player));
    this.reunite(player);
    if (MATCH_CODE[take.id]?.lends) this.lend(player);
  }

  /** What a player combat brings for augments, once it has paid everything else. */
  private study(player: Player, side: Side, winner: Side | null, healthier: boolean): void {
    const result: Outcome = { won: winner === side, lost: winner !== null && winner !== side, healthier };
    eachAugment(player, (code, me) => {
      player.gold += code.spoils?.(me, result)[0] ?? 0;
      code.fought?.(this.giver(player, me), me, result);
      const xp = code.study?.(me, result) ?? 0;
      if (xp) this.gainXp(player, xp);
    });
  }

  private crafted(player: Player, made: Item): void {
    if (tierOf(made) === 2) eachAugment(player, (code, me) => code.crafted?.(this.giver(player, me), me, made));
  }

  private giver(player: Player, me: Taken): Giver {
    const add = (parts: Item["parts"]) => {
      const uid = this.uid();
      player.items.push({ uid, parts });
      (me.gave ??= []).push(uid);
    };
    const some = <T>(list: readonly T[], many: number) => this.rng.shuffle(list).slice(0, many);
    /** Hands over copies that have left the pool. */
    const hand = (id: string, star: number) => this.gainUnit(player, { ...this.makeUnit(id), star });
    const giver: Giver = {
      gold: (amount) => void (player.gold += amount),
      rerolls: (count) => void (player.rerolls += count),
      lmd: (amount) => void (player.lmd += amount),
      xp: (amount) => this.gainXp(player, amount),
      component: (id = this.rng.pick(COMPONENTS).id) => add([id]),
      pair: (count) => {
        const { id } = this.rng.pick(COMPONENTS);
        for (let index = 0; index < count; index++) add([id]);
      },
      module: (which) => {
        if (!which) add(anyMarkTwo(this.rng));
        else if ("parts" in which) add([...which.parts]);
        else if ("with" in which) add([which.with, this.rng.pick(COMPONENTS).id]);
        else add(partsOf(moduleById(which.id)));
      },
      closeShop: () => {
        player.locked = false;
        this.clearShop(player);
      },
      emblem: (trait = this.rng.pick(EMBLEM_TRAITS()).id) => add(emblemParts(trait)),
      unit: (cost, star = 1) => {
        const copies = R.copiesForStar(star);
        const units = UNITS.filter((unit) => unit.cost === cost && this.pool.left(unit.id) >= copies);
        if (!units.length) {
          player.gold += cost * copies;
          return null;
        }
        const { id } = units[this.rng.weighted(units.map((unit) => this.pool.left(unit.id)))];
        this.pool.take(id, copies);
        hand(id, star);
        return id;
      },
      named: (id) => {
        if (this.pool.take(id)) hand(id, 1);
        else giver.unit(unitDef(id).cost);
      },
      hero: (id) => {
        for (const unit of [...player.board, ...player.bench])
          if (unit && unit.id === id) {
            unit.id = arrivesAs(player, id);
            this.tidy(player, unit);
          }
      },
      pick: (from, many, times = 1, shown = []) => {
        const fielded = from === "emblem" ? fieldedEmblems(player) : [];
        // Someone who has cleared their board since the card came up still gets a choice.
        const emblems = fielded.length ? fielded : EMBLEM_TRAITS().map(({ id }) => id);
        const all = { component: COMPONENTS.map(({ id }) => id), module: MARK_TWO.map(({ id }) => id), emblem: emblems }[from];
        const options = some(all.filter((id) => !shown.includes(id)), many);
        if (options.length) this.offer(player, { uid: this.uid(), kind: "pick", from, options, left: times, by: player.augments.indexOf(me) });
      },
    };
    return giver;
  }

  // ---- Origins between fights --------------------------------------------------

  /** Bots always take the form that suits the team. */
  private settleForms(player: Player): void {
    const team = this.fielded(player);
    for (const unit of team)
      if (formsOf(baseOf(unit.id)).length) {
        unit.id = bestForm(team.filter((other) => other !== unit), unit.id, unit.items);
        this.tidy(player, unit);
      }
  }

  /** Hands over the items of active origins, and asks what they ask. */
  private lend(player: Player): void {
    if (player.bot) this.settleForms(player);
    if (this.stones(player).length) settleStones(player);
    this.openMarket(player);
    const lent = () => this.itemsOf(player).filter((item) => lentOf(item));
    const give = (id: string, wanted: number) => {
      for (let had = lent().filter(({ parts }) => parts[0] === id).length; had < wanted; had++) player.items.push({ uid: this.uid(), parts: [id] });
    };
    for (const { id, trait } of LENT) if (trait !== "abyssal") give(id, this.lends(player, id));
    const tools = this.toolsFor(player);
    for (const id of player.tools.slice(0, tools)) give(id, 1);
    for (const item of lent()) item.level = this.trait(player, lentOf(item)!.trait)?.level ?? item.level;
    if (player.tools.length < tools && !player.offers.some(({ kind }) => kind === "tool"))
      this.offer(player, { uid: this.uid(), kind: "tool", options: LENT.filter(({ id, trait }) => trait === "abyssal" && !player.tools.includes(id)).map(({ id }) => id) });
  }

  /** How many of its own item a trait lends a player now. */
  private lends(player: Player, id: string): number {
    const { trait, many } = lentOf({ parts: [id] })!;
    const active = this.trait(player, trait);
    return active ? (many ? active.numbers[many] : 1) + extraLent(player, id) : 0;
  }

  /** How many Hunter's Tools a player may have now. */
  private toolsFor(player: Player): number {
    const abyssal = this.trait(player, "abyssal");
    const all = LENT.filter(({ trait }) => trait === "abyssal").length;
    return abyssal ? Math.min(all, abyssal.numbers.tools + extraLent(player, "tool")) : 0;
  }

  /**
   * Takes back what no longer belongs to the team, once its line-up is final. Doing it
   * sooner would strip a unit whenever two others trade places.
   */
  private reclaim(player: Player): void {
    const tools = this.toolsFor(player);
    const kept = new Set(player.tools.slice(0, tools));
    const left = new Map(LENT.map(({ id, trait }) => [id, trait === "abyssal" ? (kept.has(id) ? Infinity : 0) : this.lends(player, id)]));
    const keep = ({ parts: [id] }: Item) => {
      const more = left.get(id);
      if (more) left.set(id, more - 1);
      return more !== 0;
    };
    // Those in use stay before those that lie about.
    for (const unit of [...player.board, ...player.bench]) if (unit) unit.items = unit.items.filter(keep);
    player.items = player.items.filter(keep);
    if (player.tools.length >= tools) player.offers = player.offers.filter(({ kind }) => kind !== "tool");
  }

  private itemsOf(player: Player): Item[] {
    return [...player.items, ...[...player.board, ...player.bench].flatMap((unit) => unit?.items ?? [])];
  }

  /** Bots answer at once. */
  private offer(player: Player, offer: Offer): void {
    player.offers.push(offer);
    if (player.bot) this.choose(player, offer.uid, this.rng.pick(offer.options as string[]));
  }

  private drawAugment(player: Player, round: R.AugmentRound, rarity: R.Rarity, slot: Slot, others: readonly Card[]): Taken {
    const take = drawCard(player, rarity, round, slot, others.map((card) => card.take.id), this.luck);
    player.seen.push(cardKey(take));
    return take;
  }

  /** Three cards, ahead of whatever else is asked, since these cannot wait. */
  private offerAugments(player: Player, round: R.AugmentRound): void {
    const cards: Card[] = [];
    let owed = 0;
    eachAugment(player, (code, me) => {
      if (!code.lowers || me.count) return;
      me.count = 1;
      owed++;
    });
    const rarity = lowered(this.rarities[R.AUGMENT_ROUNDS.indexOf(round)], owed);
    for (const slot of slotsAt(round)) cards.push({ slot, rerolled: false, take: this.drawAugment(player, round, rarity, slot, cards) });
    const offer = { uid: this.uid(), kind: "augment" as const, options: cards.map((_, index) => String(index)), cards: this.luck.shuffle(cards) };
    player.offers.unshift(offer);
    if (player.bot) this.choose(player, offer.uid, String(pickAugment(player, offer.cards, this.luck)));
  }

  /** Scatters a chest's loot over the board. Whatever is left lying is collected as the next fight begins. */
  private spill(player: Player, { gold, components, modules, units }: Chest): void {
    const drop = (tier: Orb["tier"], loot: Orb["loot"]) => {
      const hex = SPILL.find(({ col, row }) => !player.orbs.some((orb) => orb.hex.col === col && orb.hex.row === row)) ?? SPILL[0];
      player.orbs.push({ uid: this.uid(), tier, hex, loot });
    };
    const material = () => this.rng.pick(COMPONENTS).id;
    drop("common", { kind: "gold", gold });
    for (let count = 0; count < components; count++) drop("rare", { kind: "component", id: material() });
    for (let count = 0; count < modules; count++) drop("epic", { kind: "module", parts: [material(), material()] });
    for (let count = 0; count < units; count++) {
      const id = this.pool.drawForLevel(Math.min(R.MAX_LEVEL, player.level + 1), this.rng);
      if (id) drop(unitDef(id).cost >= 3 ? "epic" : "common", { kind: "unit", id });
    }
  }

  /** Lays out this round's Lungmen wares, and better ones if Yan grows during it. */
  private openMarket(player: Player): void {
    const level = this.trait(player, "yan")?.level ?? 0;
    if (level <= (player.market?.level ?? 0)) return;
    this.closeMarket(player);
    player.market = layOut(level, player.level, this.pool, this.rng, () => this.uid(), discountOf(player));
  }

  private closeMarket(player: Player): void {
    clearAway(player.market, this.pool);
    player.market = null;
  }

  /** Yan's LMD after a player combat, and the jackpot at its highest level. */
  private earnLmd(player: Player, fight: Fight, side: Side): void {
    const yan = this.kind === "pvp" ? fight.trait(side, "yan") : null;
    if (!yan) return;
    player.lmd += earned(fight, side, yan.numbers as Pay);
    if (yan.level < JACKPOT.level) return;
    player.gold += JACKPOT.prime;
    for (let index = 0; index < JACKPOT.modules; index++) player.items.push({ uid: this.uid(), parts: anyMarkTwo(this.rng) });
  }

  /** Karlan's Silver Shards after a fight. */
  private collect(player: Player, fight: Fight, side: Side): void {
    const karlan = fight.trait(side, "karlan");
    if (!karlan) return;
    const { winner } = fight.result!;
    const lost = this.kind === "pvp" && winner !== null && winner !== side;
    const defeats = fight.fighters
      .filter((fighter) => fighter.side === side && fighter.traits.includes("karlan"))
      .reduce((sum, fighter) => sum + fighter.defeats, 0);
    player.shards += (lost ? karlan.numbers.loss + extraShards(player) : 0) + karlan.numbers.takedown * defeats;
    this.countShards(player);
  }

  private countShards(player: Player): void {
    const { milestone } = player;
    if (player.shards < R.SHARDS[milestone].need || player.offers.some(({ kind }) => kind === "shards")) return;
    const last = milestone === R.SHARDS.length - 1;
    this.offer(player, { uid: this.uid(), kind: "shards", milestone, options: last ? ["cash"] : ["cash", "double"] });
  }

  private eliminate(player: Player): void {
    player.place = this.living().length;
    player.alive = false;
    for (const guest of this.living()) if (guest.doctor.host === player.id) this.recall(guest);
    for (const unit of [...player.board, ...player.bench])
      if (unit) this.pool.give(unit.id, worthOf(unit).copies);
    for (const orb of player.orbs) if (orb.loot.kind === "unit") this.pool.give(orb.loot.id);
    this.clearShop(player);
    this.closeMarket(player);
    player.board.fill(null);
    player.bench.fill(null);
    player.items = [];
    player.removers = 0;
    player.orbs = [];
    player.offers = [];
  }

  /** Enough Glory wins the match with the fight that brought it. The others place by health. */
  private crown(): void {
    if (this.kind !== "pvp") return;
    const [champion] = this.living()
      .filter((player) => player.glory >= GLORY_TO_WIN && player.record.at(-1)?.outcome === "win" && (this.trait(player, "kazimierz")?.level ?? 0) >= DECIDER)
      .sort((a, b) => b.glory - a.glory || b.health - a.health);
    if (!champion) return;
    this.champion = champion.id;
    for (const player of this.living().sort((a, b) => a.health - b.health)) if (player !== champion) this.eliminate(player);
  }

  private endMatch(): void {
    for (const player of this.living()) player.place = 1;
    this.setPhase("over", 0);
  }

  // ---- Carousel -----------------------------------------------------------

  private beginCarousel(): void {
    const order = this.rng.shuffle(this.living()).sort((a, b) => a.health - b.health);
    const options: CarouselOption[] = [];
    for (let index = 0; index < order.length + 1; index++) {
      const unitId = this.pool.drawForLevel(Math.min(R.MAX_LEVEL, this.stage + 3), this.rng);
      if (unitId)
        options.push({
          uid: this.uid(),
          unitId,
          component: COMPONENTS[index % COMPONENTS.length].id,
          takenBy: null,
        });
    }
    const queue = order.map((player, index) => {
      const release = Math.floor(index / 2) * R.TIME.carouselRelease + 1;
      return { player: player.id, release, botPick: release + 0.2 + this.rng.next() * 1.5 };
    });
    this.carousel = { options, queue, turned: 0 };
    this.living().forEach(({ doctor }, index, { length }) => {
      sendHome(doctor, waitingPlace(index, length));
    });
    this.setPhase("carousel", queue[queue.length - 1].release + R.TIME.carouselChoice);
  }

  /** Once let go, a Doctor takes the first unit it touches. */
  private runCarousel(seconds: number): void {
    const { queue, options } = this.carousel!;
    const turned = (this.carousel!.turned += seconds);
    const placeOfOption = (option: CarouselOption) => ringPlace(options.indexOf(option), options.length, turned);
    for (const { player: id, release, botPick } of queue) {
      const player = this.players[id];
      const { doctor } = player;
      if (this.elapsed < (player.bot ? botPick : release)) continue;
      const open = options.filter((option) => option.takenBy === null);
      const chased = doctor.goal && "option" in doctor.goal ? doctor.goal.option : null;
      let target = open.find(({ uid }) => uid === chased) ?? null;
      const done = this.hasPicked(id);
      // Someone else was faster, or it already has one.
      if (chased !== null && (!target || done)) doctor.goal = target = null;
      if (player.bot && !done && !target && open.length) {
        target = this.rng.pick(open);
        doctor.goal = { option: target.uid };
      }
      const to = target ? placeOfOption(target) : (doctor.goal as Place | null);
      if (to && approach(doctor, onPlatform(to), seconds) && !target) doctor.goal = null;
      if (done) continue;
      const met = open.find((option) => touches(doctor, placeOfOption(option), R.PICK_REACH));
      if (!met || !this.pickCarousel(player, met.uid)) continue;
      // Out of the way of whoever comes next.
      const living = this.living();
      doctor.goal = player.bot ? waitingPlace(living.indexOf(player), living.length) : null;
    }
    // Leave a moment to see the last pick.
    if (queue.every((entry) => this.hasPicked(entry.player)))
      this.timeLeft = Math.min(this.timeLeft, 1);
  }

  private pickRandomOption(player: Player): void {
    const open = this.carousel!.options.filter((option) => option.takenBy === null);
    if (open.length) this.takeOption(player, this.rng.pick(open));
    this.touch();
  }

  private takeOption(player: Player, option: CarouselOption): void {
    option.takenBy = player.id;
    this.gainComponent(player, option.component);
    this.gainUnit(player, this.makeUnit(option.unitId));
  }

  private finishCarousel(): void {
    for (const entry of this.carousel!.queue)
      if (!this.hasPicked(entry.player)) this.pickRandomOption(this.players[entry.player]);
    for (const option of this.carousel!.options)
      if (option.takenBy === null) this.pool.give(option.unitId);
    this.carousel = null;
    for (const player of this.living()) sendHome(player.doctor, homeOf(this.fielded(player)));
    this.nextRound();
  }

  // ---- Doctors ------------------------------------------------------------

  /** Everyone's Doctor walks, and opens the loot it comes to. */
  private walk(seconds: number): void {
    for (const player of this.living()) {
      const { doctor } = player;
      if (player.bot) this.guide(player, seconds);
      if (doctor.goal && !("option" in doctor.goal) && approach(doctor, doctor.goal, seconds)) doctor.goal = null;
      if (doctor.host !== null) continue;
      for (const orb of player.orbs) if (touches(doctor, placeOf(orb.hex), R.LOOT_REACH)) this.openOrb(player, orb.uid);
    }
  }

  /** Bots go for loot. When there is none they stroll about, and look in on others now and then. */
  private guide(player: Player, seconds: number): void {
    const { doctor, orbs } = player;
    const orb = nearest(doctor, orbs);
    if (orb) {
      this.recall(player);
      doctor.goal = placeOf(orb.hex);
      return;
    }
    doctor.rest -= seconds;
    if (doctor.goal || doctor.rest > 0) return;
    const { strolls } = this;
    doctor.rest = 4 + strolls.next() * 8;
    if (doctor.host !== null) this.recall(player);
    else if (strolls.next() < VISITS) {
      this.visit(player, strolls.pick(this.living()).id);
      if (doctor.host !== null) return;
    }
    // Around their own half, mostly at its near side.
    doctor.goal = onPlatform({ x: strolls.next() * (COLS + 1) - 1, y: 3.5 + strolls.next() * 3.5 });
  }

  /** Whatever is left lying is not lost. */
  private openOrbs(player: Player): void {
    for (const { uid } of [...player.orbs]) this.openOrb(player, uid);
  }

  // ---- Units, shop and experience -----------------------------------------

  private uid(): number {
    return this.nextUid++;
  }

  private seed(): number {
    return this.rng.int(2 ** 31);
  }

  private makeUnit(id: string): OwnedUnit {
    return { uid: this.uid(), id, star: 1, items: [] };
  }

  gainComponent(player: Player, id: string): void {
    player.items.push({ uid: this.uid(), parts: [id] });
    this.touch();
  }

  gainXp(player: Player, amount: number): void {
    if (player.level >= R.MAX_LEVEL) return;
    const { level, xp, reached } = R.levelUp(player.level, player.xp, amount);
    Object.assign(player, { level, xp });
    for (const now of reached)
      eachAugment(player, (code, me) => {
        player.gold += code.levelGold?.(me, now) ?? 0;
        code.level?.(this.giver(player, me), me, now);
      });
    this.touch();
  }

  private clearShop(player: Player): void {
    for (const id of player.shop) if (id) this.pool.give(id);
    player.shop.fill(null);
  }

  private fillShop(player: Player): void {
    this.clearShop(player);
    for (let slot = 0; slot < R.SHOP_SIZE; slot++)
      player.shop[slot] = this.pool.drawForLevel(player.level, this.rng);
  }

  private validSpot({ area, index }: Spot): boolean {
    return Number.isInteger(index) && index >= 0 && index < (area === "board" ? BOARD_SIZE : R.BENCH_SIZE);
  }

  /** Copies that may combine now, whatever form they are in. Fielded units wait while a fight is on. */
  private copies(player: Player, id: string, star: number): Spot[] {
    const areas: Spot["area"][] = this.boardOpen ? ["board", "bench"] : ["bench"];
    return areas.flatMap((area) =>
      player[area].flatMap((unit, index) =>
        unit && !isEvolved(unit.id) && baseOf(unit.id) === baseOf(id) && unit.star === star ? [{ area, index }] : [],
      ),
    );
  }

  /** Whether a new unit could go straight there. */
  hasRoom(player: Player, to: Spot): boolean {
    if (!this.validSpot(to) || this.unitAt(player, to)) return false;
    return to.area === "bench" || (this.boardOpen && this.fielded(player).length < this.teamSize(player));
  }

  /** Puts a new unit where it was asked for if that is free, then on the bench, or straight into an upgrade if it is full. */
  private placeNewUnit(player: Player, unit: OwnedUnit, to?: Spot): boolean {
    unit.id = arrivesAs(player, unit.id);
    if (to && this.hasRoom(player, to)) {
      player[to.area][to.index] = unit;
      this.combineAll(player);
      this.lend(player);
      return true;
    }
    const free = player.bench.indexOf(null);
    if (free >= 0) {
      player.bench[free] = unit;
      this.combineAll(player);
      return true;
    }
    const matching = this.copies(player, unit.id, unit.star);
    if (matching.length < 2) return false;
    this.combine(player, matching.slice(0, 2), unit.items);
    this.combineAll(player);
    return true;
  }

  /** The augment that would raise a unit as it is bought, if the pool has the copies for it. */
  private raiseFor(player: Player, id: string, star: number): Taken | undefined {
    if (star !== 1 || this.pool.left(id) < RAISE) return undefined;
    return player.augments.find((one) => !one.count && MATCH_CODE[one.id]?.raises === unitDef(id).cost);
  }

  /** The stars a unit in a shop comes with once it is bought. */
  arrives(player: Player, id: string, star: number): number {
    return this.raiseFor(player, id, star) ? 2 : star;
  }

  /** Stars of the best copy a player has of a unit, in whatever form. 0 without one. */
  owned(player: Player, id: string): number {
    return Math.max(0, ...[...player.board, ...player.bench].map((unit) => (unit && !isEvolved(unit.id) && baseOf(unit.id) === id ? unit.star : 0)));
  }

  /** The stars that buying a unit from the shop would make, with the copies already there. Null for a plain copy. */
  makes(player: Player, id: string): number | null {
    const own = [...player.board, ...player.bench].flatMap((unit) => (unit && !isEvolved(unit.id) && baseOf(unit.id) === id && unit.star < 3 ? [unit.star] : []));
    const pairs = own.filter((star) => star === 2).length === 2;
    if (this.arrives(player, id, 1) === 2) return pairs ? 3 : 2;
    // Two of a kind wait for a third.
    if (own.filter((star) => star === 1).length % 3 !== 2) return null;
    return pairs ? 3 : 2;
  }

  /** Places a unit that was paid for, as a 2-star if an augment raises it. That waits while copies or room are missing. */
  private placeBought(player: Player, unit: OwnedUnit, to?: Spot): boolean {
    const raise = this.raiseFor(player, unit.id, unit.star);
    if (raise && this.pool.take(unit.id, RAISE)) {
      if (this.placeNewUnit(player, { ...unit, star: 2 }, to)) {
        raise.count++;
        return true;
      }
      this.pool.give(unit.id, RAISE);
    }
    return this.placeNewUnit(player, unit, to);
  }

  /** Adds a unit that must not be lost. With no room it is sold instead. */
  private gainUnit(player: Player, unit: OwnedUnit): void {
    if (!this.placeNewUnit(player, unit)) this.cashIn(player, unit);
  }

  /** Pays for a unit that has left the player, and returns its items and copies. */
  private cashIn(player: Player, unit: OwnedUnit): void {
    const { gold, copies } = worthOf(unit);
    player.gold += gold;
    const breaks = salvages(player);
    player.items.push(...unit.items.flatMap((item): Item[] => (breaks && tierOf(item) === 2 ? item.parts.map((id) => ({ uid: this.uid(), parts: [id] })) : [item])));
    this.pool.give(unit.id, copies);
  }

  private combine(player: Player, spots: Spot[], extraItems: Item[] = []): void {
    const [keep, ...rest] = spots;
    const kept = this.unitAt(player, keep)!;
    const items = [...kept.items, ...extraItems];
    for (const spot of rest) {
      const copy = this.unitAt(player, spot)!;
      items.push(...copy.items);
      if (copy.takedowns) kept.takedowns = (kept.takedowns ?? 0) + copy.takedowns;
      // A chosen form is never lost to a copy that has none.
      if (formsOf(kept.id).length) kept.id = copy.id;
      player[spot.area][spot.index] = null;
    }
    kept.star++;
    kept.items = this.chosen(kept.id, items);
    player.items.push(...items.filter((item) => !kept.items.includes(item)));
  }

  /** As many of its copies' items as a merged unit can hold, picked by chance. Mark I count like the others and never join here. */
  private chosen(id: string, items: Item[]): Item[] {
    let picked: Item[] = [];
    const waiting = this.rng.shuffle(items);
    // An item that needs a trait can be held once the emblem for it has been picked, so each pick starts from the first again.
    for (let next: Item | undefined; ; picked = [...picked, next]) {
      next = waiting.find((item) => !picked.includes(item) && carried(id, [...picked, item]).length > picked.length);
      if (!next) return items.filter((item) => picked.includes(item));
    }
  }

  /** Returns what a unit cannot keep to the item bench: emblems that add nothing, a second component, more than it can carry, and whatever only others may hold. */
  private tidy(player: Player, unit: OwnedUnit): void {
    const kept = carried(unit.id, unit.items);
    player.items.push(...unit.items.filter((item) => !kept.includes(item)));
    unit.items = kept;
  }

  private combineAll(player: Player): void {
    for (let changed = true; changed; ) {
      changed = false;
      for (const unit of [...player.board, ...player.bench]) {
        if (!unit || unit.star >= 3) continue;
        const spots = this.copies(player, unit.id, unit.star);
        if (spots.length < 3) continue;
        this.combine(player, spots.slice(0, 3));
        this.touch();
        changed = true;
        break;
      }
    }
    this.evolve(player);
    this.reunite(player);
  }

  private evolve(player: Player): void {
    for (const unit of evolve(player, this.boardOpen)) this.tidy(player, unit);
  }

  /** Marks the first unit of an origin that has 3 stars, for the augment that lets it count for more. The dearest, if there are several. */
  private reunite(player: Player): void {
    eachAugment(player, ({ reunites }, me) => {
      const { origin } = augment(me.id);
      if (!reunites || !origin || me.count) return;
      const [first] = [...player.board, ...player.bench]
        .filter((unit): unit is OwnedUnit => unit?.star === 3 && traitsOf(unit.id, unit.items).includes(origin))
        .sort((a, b) => unitDef(b.id).cost - unitDef(a.id).cost);
      if (!first) return;
      first.reunion = reunites;
      me.count = 1;
    });
  }

  /** Fields benched units when a player leaves room on the board. */
  private fillBoard(player: Player): void {
    for (let index = 0; index < player.bench.length; index++) {
      const unit = player.bench[index];
      if (!unit || this.fielded(player).length >= this.teamSize(player)) continue;
      const rows = [[0, 1, 2, 3], [1, 0, 2, 3], [], [3, 2, 1, 0]][rowOf(unitDef(unit.id))];
      const tile = rows
        .flatMap((row) => [3, 2, 4, 1, 5, 0, 6].map((col) => row * COLS + col))
        // No one is sacrificed without being asked.
        .find((spot) => !player.board[spot] && spot !== FURNACE)!;
      player.board[tile] = unit;
      player.bench[index] = null;
    }
  }
}
