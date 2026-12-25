import { playBotAction } from "./bot.ts";
import { Fight, STEP, type Entrant, type Side } from "./combat.ts";
import { BOARD_SIZE, COLS, type Hex } from "./hex.ts";
import { COMPONENTS, isFinished, itemPower, MAX_DEFEATS, relicOf, type Item } from "./items.ts";
import { Pool } from "./pool.ts";
import { Rng } from "./rng.ts";
import { npcRound, npcScale, npcTeam, type LootKind } from "./rounds.ts";
import * as R from "./rules.ts";
import { unitDef } from "./set.ts";

export type OwnedUnit = { uid: number; id: string; star: number; items: Item[] };
export type Spot = { area: "board" | "bench"; index: number };
export type Orb = {
  uid: number;
  tier: "common" | "rare" | "epic";
  hex: Hex;
  loot: { kind: "gold"; gold: number } | { kind: "unit"; id: string } | { kind: "component"; id: string };
};
export type RoundRecord = {
  stage: number;
  round: number;
  outcome: "win" | "loss" | "draw";
  opponent: string;
  damage: number;
};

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
  bench: (OwnedUnit | null)[];
  items: Item[];
  orbs: Orb[];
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
  drops: Map<number, LootKind>;
};

export type CarouselOption = { uid: number; unitId: string; component: string; takenBy: number | null };
export type Carousel = {
  options: CarouselOption[];
  /** Pick order with the second at which each player may choose. */
  queue: { player: number; release: number; botPick: number }[];
};

const BOT_NAMES = ["Doctor Kal", "Penance", "Rosa", "Mountain", "Blaze", "Texas", "Saga"];

export class Game {
  readonly pool = new Pool();
  readonly rng: Rng;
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
  /** Goes up on every visible change so the interface knows to redraw. */
  version = 0;
  private nextUid = 1;
  private botTimes = new Map<number, number[]>();
  private carry = 0;

  constructor(seed = Date.now(), options: { human?: boolean } = {}) {
    this.rng = new Rng(seed);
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
      items: [],
      orbs: [],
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

  /** Boards can only change while planning. */
  get boardOpen(): boolean {
    return this.phase === "planning";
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

  /** The fight a player is part of, preferring the one that counts for them. */
  matchOf(playerId: number): { match: Match; side: Side } | null {
    const own = this.matches.find(
      (match) => match.home === playerId || (match.away === playerId && !match.ghost),
    );
    return own ? { match: own, side: own.home === playerId ? 0 : 1 } : null;
  }

  // ---- Player actions. Each returns whether it was allowed. ---------------

  buy(player: Player, slot: number): boolean {
    const id = player.shop[slot];
    if (!player.alive || !id) return false;
    const { cost } = unitDef(id);
    if (player.gold < cost) return false;
    if (!this.placeNewUnit(player, this.makeUnit(id))) return false;
    player.gold -= cost;
    player.shop[slot] = null;
    return this.touch();
  }

  reroll(player: Player): boolean {
    if (!player.alive || player.gold < R.REROLL_COST) return false;
    player.gold -= R.REROLL_COST;
    player.locked = false;
    this.fillShop(player);
    return this.touch();
  }

  buyXp(player: Player): boolean {
    if (!player.alive || player.gold < R.XP_COST || player.level >= R.MAX_LEVEL) return false;
    player.gold -= R.XP_COST;
    this.gainXp(player, R.XP_PER_BUY);
    return this.touch();
  }

  toggleLock(player: Player): boolean {
    if (!player.alive) return false;
    player.locked = !player.locked;
    return this.touch();
  }

  /** Moves a unit, swapping with whatever is already there. */
  move(player: Player, from: Spot, to: Spot): boolean {
    const unit = this.unitAt(player, from);
    if (!player.alive || !unit || !this.validSpot(to)) return false;
    if (from.area === to.area && from.index === to.index) return false;
    if (!this.boardOpen && (from.area === "board" || to.area === "board")) return false;
    const other = this.unitAt(player, to);
    const joining = from.area === "bench" && to.area === "board" && !other;
    if (joining && this.fielded(player).length >= player.level) return false;
    player[to.area][to.index] = unit;
    player[from.area][from.index] = other;
    return this.touch();
  }

  sell(player: Player, spot: Spot): boolean {
    const unit = this.unitAt(player, spot);
    if (!player.alive || !unit) return false;
    if (!this.boardOpen && spot.area === "board") return false;
    player[spot.area][spot.index] = null;
    player.gold += R.sellValue(unitDef(unit.id).cost, unit.star);
    player.items.push(...unit.items);
    this.pool.give(unit.id, R.copiesForStar(unit.star));
    return this.touch();
  }

  /** Gives an item to a unit. Two components on one unit combine. */
  equip(player: Player, itemUid: number, spot: Spot): boolean {
    const item = player.items.find((entry) => entry.uid === itemUid);
    const unit = this.unitAt(player, spot);
    if (!player.alive || !item || !unit) return false;
    if (!this.boardOpen && spot.area === "board") return false;
    const half = isFinished(item) ? undefined : unit.items.find((entry) => !isFinished(entry));
    if (half) half.parts = [half.parts[0], item.parts[0]];
    else if (unit.items.length < R.ITEMS_PER_UNIT) unit.items.push(item);
    else return false;
    player.items = player.items.filter((entry) => entry !== item);
    return this.touch();
  }

  openOrb(player: Player, orbUid: number): boolean {
    const orb = player.orbs.find((entry) => entry.uid === orbUid);
    if (!orb) return false;
    player.orbs = player.orbs.filter((entry) => entry !== orb);
    if (orb.loot.kind === "gold") player.gold += orb.loot.gold;
    else if (orb.loot.kind === "component") this.gainComponent(player, orb.loot.id);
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
    if (this.phase === "over") return;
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
    if (this.phase === "carousel") this.runCarousel();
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

  /** Debug. */
  setProtection(on: boolean): void {
    this.protectHuman = on;
    this.touch();
  }

  private advance(): void {
    if (this.phase === "planning") {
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
    this.matches = [];
    if (this.living().length <= 1) return this.endMatch();
    if (this.round < R.roundsInStage(this.stage)) this.round++;
    else {
      this.stage++;
      this.round = 1;
    }
    if (this.kind === "carousel") return this.beginCarousel();
    for (const player of this.living()) {
      player.gold +=
        R.baseIncome(this.stage, this.round) + R.interest(player.gold) + R.streakGold(player.streak);
      this.gainXp(player, R.XP_PER_ROUND);
      if (player.locked) player.locked = false;
      else this.fillShop(player);
    }
    this.beginPlanning();
  }

  private beginPlanning(): void {
    const seconds = this.stage === 1 ? R.TIME.planningStageOne : R.TIME.planning;
    this.setPhase("planning", seconds);
    for (const player of this.living()) {
      this.combineAll(player);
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
    for (const player of this.living()) {
      for (const orb of [...player.orbs]) this.openOrb(player, orb.uid);
      this.fillBoard(player);
    }
    if (this.kind === "npc") {
      const { loot } = npcRound(this.stage, this.round);
      this.matches = this.living().map((player) => {
        const fight = new Fight(
          this.team(player),
          npcTeam(this.stage, this.round),
          this.seed(),
          npcScale(this.stage),
        );
        const enemies = fight.fighters.filter((fighter) => fighter.npc);
        const drops = new Map(loot.map((kind, index) => [enemies[index % enemies.length].id, kind]));
        return { home: player.id, away: null, ghost: false, fight, drops };
      });
    } else this.matches = this.pair();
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
        fight: new Fight(this.team(home), this.team(away), this.seed()),
        drops: new Map(),
      });
    }
    return matches;
  }

  private team(player: Player): Entrant[] {
    return player.board.flatMap((unit, tile) =>
      unit
        ? [
            {
              uid: unit.uid,
              defId: unit.id,
              star: unit.star,
              tile,
              items: unit.items.map((item) => ({ ...item })),
              gold: player.gold,
            },
          ]
        : [],
    );
  }

  private stepFights(): void {
    this.timeLeft = Math.max(0, this.timeLeft - STEP);
    let running = false;
    for (const match of this.matches) {
      match.fight.step();
      this.dropLoot(match);
      if (!match.fight.result) running = true;
    }
    if (!running) this.finishCombat();
  }

  private dropLoot(match: Match): void {
    for (const [id, kind] of match.drops) {
      const enemy = match.fight.fighters[id];
      if (enemy.alive) continue;
      match.drops.delete(id);
      const player = this.players[match.home];
      const orb = this.makeOrb(kind, player.bot ? { col: 0, row: 0 } : enemy.hex);
      player.orbs.push(orb);
      if (player.bot) this.openOrb(player, orb.uid);
      this.touch();
    }
  }

  private makeOrb(kind: LootKind, hex: Hex): Orb {
    const uid = this.uid();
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

  private finishCombat(): void {
    const before = new Map(this.players.map((player) => [player.id, player.health]));
    for (const match of this.matches) {
      const { winner, survivors } = match.fight.result!;
      const home = this.players[match.home];
      const away = match.away === null ? null : this.players[match.away];
      const opponent = away?.name ?? npcRound(this.stage, this.round).title;
      this.settle(home, 0, winner, survivors[1], opponent, away !== null);
      this.reward(home, match.fight, 0);
      if (away && !match.ghost) {
        this.settle(away, 1, winner, survivors[0], home.name, true);
        this.reward(away, match.fight, 1);
      }
    }
    const fallen = this.players
      .filter((player) => player.alive && player.health <= 0)
      .sort((a, b) => before.get(a.id)! - before.get(b.id)! || a.health - b.health);
    for (const player of fallen) this.eliminate(player);
    this.setPhase("aftermath", R.TIME.aftermath);
  }

  private settle(
    player: Player,
    side: Side,
    winner: Side | null,
    enemies: number,
    opponent: string,
    pvp: boolean,
  ): void {
    const won = winner === side;
    let damage = won ? 0 : R.stageDamage(this.stage) + enemies;
    if (this.protectHuman && !player.bot) damage = 0;
    player.health = Math.max(0, player.health - damage);
    if (pvp) {
      if (won) {
        player.gold += 1;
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
  }

  /** Pays out relics that earn something for each enemy defeated. */
  private reward(player: Player, fight: Fight, side: Side): void {
    const owned = [...player.items, ...[...player.board, ...player.bench].flatMap((unit) => unit?.items ?? [])];
    for (const fighter of fight.fighters) {
      if (fighter.side !== side || !fighter.defeats) continue;
      player.gold += itemPower(fighter.items).bounty * Math.min(R.MAX_BOUNTIES, fighter.defeats);
      for (const worn of fighter.items) {
        if (!relicOf(worn)?.power.growth) continue;
        const item = owned.find((entry) => entry.uid === worn.uid);
        if (item) item.defeats = Math.min(MAX_DEFEATS, (item.defeats ?? 0) + fighter.defeats);
      }
    }
  }

  private eliminate(player: Player): void {
    player.place = this.living().length;
    player.alive = false;
    for (const unit of [...player.board, ...player.bench])
      if (unit) this.pool.give(unit.id, R.copiesForStar(unit.star));
    for (const orb of player.orbs) if (orb.loot.kind === "unit") this.pool.give(orb.loot.id);
    this.clearShop(player);
    player.board.fill(null);
    player.bench.fill(null);
    player.items = [];
    player.orbs = [];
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
      return { player: player.id, release, botPick: release + 0.5 + this.rng.next() * 2.5 };
    });
    this.carousel = { options, queue };
    this.setPhase("carousel", queue[queue.length - 1].release + R.TIME.carouselChoice);
  }

  private runCarousel(): void {
    const { queue } = this.carousel!;
    for (const entry of queue) {
      const player = this.players[entry.player];
      if (!player.bot || this.elapsed < entry.botPick || this.hasPicked(player.id)) continue;
      this.pickRandomOption(player);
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
    const unit = this.makeUnit(option.unitId);
    unit.items.push({ uid: this.uid(), parts: [option.component] });
    this.gainUnit(player, unit);
  }

  private finishCarousel(): void {
    for (const entry of this.carousel!.queue)
      if (!this.hasPicked(entry.player)) this.pickRandomOption(this.players[entry.player]);
    for (const option of this.carousel!.options)
      if (option.takenBy === null) this.pool.give(option.unitId);
    this.carousel = null;
    this.nextRound();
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
    player.xp += amount;
    while (player.level < R.MAX_LEVEL && player.xp >= R.XP_TO_LEVEL[player.level]) {
      player.xp -= R.XP_TO_LEVEL[player.level];
      player.level++;
    }
    if (player.level >= R.MAX_LEVEL) player.xp = 0;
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

  /** Copies that may combine now. Fielded units wait while a fight is on. */
  private copies(player: Player, id: string, star: number): Spot[] {
    const areas: Spot["area"][] = this.boardOpen ? ["board", "bench"] : ["bench"];
    return areas.flatMap((area) =>
      player[area].flatMap((unit, index) =>
        unit?.id === id && unit.star === star ? [{ area, index }] : [],
      ),
    );
  }

  /** Puts a new unit on the bench, or straight into an upgrade if it is full. */
  private placeNewUnit(player: Player, unit: OwnedUnit): boolean {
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

  /** Adds a unit that must not be lost. With no room it is sold instead. */
  private gainUnit(player: Player, unit: OwnedUnit): void {
    if (this.placeNewUnit(player, unit)) return;
    player.gold += R.sellValue(unitDef(unit.id).cost, unit.star);
    player.items.push(...unit.items);
    this.pool.give(unit.id, R.copiesForStar(unit.star));
  }

  private combine(player: Player, spots: Spot[], extraItems: Item[] = []): void {
    const [keep, ...rest] = spots;
    const kept = this.unitAt(player, keep)!;
    const items = [...kept.items, ...extraItems];
    for (const spot of rest) {
      items.push(...this.unitAt(player, spot)!.items);
      player[spot.area][spot.index] = null;
    }
    kept.star++;
    kept.items = items.slice(0, R.ITEMS_PER_UNIT);
    player.items.push(...items.slice(R.ITEMS_PER_UNIT));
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
  }

  /** Fields benched units when a player leaves room on the board. */
  private fillBoard(player: Player): void {
    for (let index = 0; index < player.bench.length; index++) {
      const unit = player.bench[index];
      if (!unit || this.fielded(player).length >= player.level) continue;
      const rows = unitDef(unit.id).range > 1 ? [3, 2, 1, 0] : [0, 1, 2, 3];
      const tile = rows
        .flatMap((row) => [3, 2, 4, 1, 5, 0, 6].map((col) => row * COLS + col))
        .find((spot) => !player.board[spot])!;
      player.board[tile] = unit;
      player.bench[index] = null;
    }
  }
}
