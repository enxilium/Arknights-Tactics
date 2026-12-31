// A browser's copy of a match that runs on the server. It reads like any Game. What the player does goes
// to the server, and what comes back changes the copy. Fights are played here, a moment behind the server.
import { Fight, STEP } from "../game/combat.ts";
import { approach, onPlatform, ringPlace } from "../game/doctors.ts";
import { Game, type Match, type Player, type Spot } from "../game/game.ts";
import type { Place } from "../game/hex.ts";
import { trade } from "../game/stones.ts";
import { LAG, type Act, type Gear, type Patch } from "./protocol.ts";

/** How often a walking player tells the server where to, in seconds. */
const STEER_EVERY = 0.1;
/** How long the player's own Doctor is trusted over the server after being sent somewhere, unless they are this many tiles apart. */
const TRUST = { seconds: 1, tiles: 1.5 };
/** A fight that is this many steps behind jumps to the present. */
const JUMP = 20;

const stepsOf = (fight: Fight) => Math.round(fight.time / STEP);

export class Mirror extends Game {
  seat = 0;
  /** Fights that ended differently here than on the server, whose word counts. It should stay 0. */
  drifted = 0;
  private send: (act: Act) => void;
  private now: () => number;
  /** From this browser's clock to the server's. */
  private offset = -Infinity;
  private waiting: Patch[] = [];
  private ends = 0;
  private began = 0;
  private gear: Gear[] = [];
  private steered = { at: -Infinity, sent: -Infinity, goal: null as Place | { option: number } | null };

  /** `now` is this browser's own clock, in seconds. */
  constructor(send: (act: Act) => void, now: () => number) {
    super(0);
    this.send = send;
    this.now = now;
    for (const player of this.players) player.shop.fill(null);
  }

  get me(): Player {
    return this.players[this.seat];
  }

  // ---- What the server says --------------------------------------------------

  hear(patch: Patch): void {
    const offset = patch.at - this.now();
    const fresh = patch.seat !== undefined;
    // The quickest message is the best measure of the server's clock. Slower ones only pull a little.
    if (fresh || offset > this.offset || this.offset - offset > 1) this.offset = offset;
    else this.offset += (offset - this.offset) * 0.05;
    if (fresh) {
      this.seat = patch.seat!;
      this.waiting = [];
      this.matches = [];
      this.time = patch.at;
      this.apply(patch);
    } else this.waiting.push(patch);
    this.settleWaiting();
  }

  /** Whatever tells how a fight ended waits until that is seen, and everything after it too. */
  private settleWaiting(): void {
    while (this.waiting.length && (!this.waiting[0].endings || this.time - LAG >= this.waiting[0].at - 1e-6)) this.apply(this.waiting.shift()!);
  }

  private apply(patch: Patch): void {
    const { players, doctors, clock, carousel, fights, gear, endings } = patch;
    for (const [id, facts] of Object.entries(players ?? {})) Object.assign(this.players[Number(id)], facts);
    if (carousel !== undefined) this.carousel = carousel && { ...carousel, turned: carousel.turned + this.time - patch.at };
    for (const [id, { at, goal, host }] of Object.entries(doctors ?? {})) {
      const { doctor } = this.players[Number(id)];
      const mine = Number(id) === this.seat && host === doctor.host && this.time - this.steered.at < TRUST.seconds;
      if (mine && Math.hypot(at.x - doctor.at.x, at.y - doctor.at.y) < TRUST.tiles) continue;
      doctor.at = at;
      doctor.goal = goal;
      doctor.host = host;
    }
    if (clock) {
      const { stage, round, phase, total, champion } = clock;
      Object.assign(this, { stage, round, phase, champion, timeTotal: total });
      this.ends = clock.ends;
      this.timeLeft = Math.max(0, this.ends - this.time);
      if (phase !== "combat" && phase !== "aftermath") this.matches = [];
    }
    if (fights) {
      this.began = fights.began;
      this.gear = [];
      this.entered = new Map(fights.entered);
      this.matches = fights.matches.map(({ home, away, ghost, setup }) => ({ home, away, ghost, fight: again(setup), drops: new Map(), damage: null, endedAt: 0 }));
    }
    if (gear) {
      this.gear.push(...gear);
      // One that came too late counts from a moment that has already been played.
      for (const index of new Set(gear.filter(({ match, step }) => stepsOf(this.matches[match].fight) > step).map(({ match }) => match))) this.replay(index);
    }
    for (const { match: index, damage, endedAt, winner } of endings ?? []) {
      const match = this.matches[index];
      this.playTo(index, Infinity);
      const { fight } = match;
      if (fight.result!.winner !== winner) {
        this.drifted++;
        fight.result = { ...fight.result!, winner };
      }
      match.damage = damage;
      match.endedAt = endedAt + LAG;
    }
    // Where Doctors walk is drawn every frame anyway, and it comes many times a second.
    if (players || clock || fights || gear || endings || carousel !== undefined) this.version++;
  }

  // ---- Time ------------------------------------------------------------------

  /** Goes on to the present, whatever time the caller thinks has passed. */
  override tick(): void {
    const before = this.time;
    this.time = Math.max(before, this.now() + this.offset);
    const seconds = this.time - before;
    if (this.carousel) this.carousel.turned += seconds;
    this.timeLeft = Math.max(0, this.ends - this.time);
    this.settleWaiting();
    if (this.phase === "combat" || this.phase === "aftermath") {
      const step = Math.floor((this.time - LAG - this.began) / STEP + 1e-6);
      this.matches.forEach((match, index) => {
        if (match.fight.result) return;
        if (step - stepsOf(match.fight) > JUMP) this.replay(index);
        else this.playTo(index, step);
      });
    }
    this.pace(seconds);
    this.passSteering();
  }

  private playTo(index: number, step: number): void {
    const { fight } = this.matches[index];
    const gear = this.gear.filter(({ match }) => match === index);
    for (let done = stepsOf(fight); !fight.result && done < step; done++) {
      for (const { fighter, items } of gear.filter((one) => one.step === done)) fight.regear(fight.fighters[fighter], items);
      fight.step();
    }
  }

  /** Plays a fight up to now out of sight. The scene joins a new fight as it is. */
  private replay(index: number): void {
    const { fight } = this.matches[index];
    this.matches = this.matches.with(index, { ...this.matches[index], fight: again(fight.setup) } satisfies Match);
    this.playTo(index, Math.max(stepsOf(fight), Math.floor((this.time - LAG - this.began) / STEP + 1e-6)));
  }

  /** Walks everyone's Doctor as the server does. */
  private pace(seconds: number): void {
    const { carousel } = this;
    for (const { id, doctor, bot } of this.living()) {
      const { goal } = doctor;
      if (!goal) continue;
      const entry = carousel?.queue.find(({ player }) => player === id);
      if (entry && this.elapsed < (bot ? entry.botPick : entry.release)) continue;
      if (!("option" in goal)) {
        if (approach(doctor, goal, seconds)) doctor.goal = null;
      } else if (carousel) {
        const index = carousel.options.findIndex(({ uid }) => uid === goal.option);
        if (index >= 0) approach(doctor, onPlatform(ringPlace(index, carousel.options.length, carousel.turned)), seconds);
      }
    }
  }

  // ---- What the player does. The server decides, so all of these are only requests. ------

  private ask(player: Player, act: Act): boolean {
    if (player.id !== this.seat || !player.alive) return false;
    this.send(act);
    return true;
  }

  override buy(player: Player, slot: number, to?: Spot): boolean {
    return this.ask(player, to ? ["buy", slot, to] : ["buy", slot]);
  }
  override reroll(player: Player): boolean {
    return this.ask(player, ["reroll"]);
  }
  override buyXp(player: Player): boolean {
    return this.ask(player, ["buyXp"]);
  }
  override trade(player: Player, wareUid: number): boolean {
    return this.ask(player, ["trade", wareUid]);
  }
  override toggleLock(player: Player): boolean {
    return this.ask(player, ["toggleLock"]);
  }
  override sell(player: Player, spot: Spot): boolean {
    return this.ask(player, ["sell", spot]);
  }
  override equip(player: Player, itemUid: number, spot: Spot, from?: number): boolean {
    return this.ask(player, from === undefined ? ["equip", itemUid, spot] : ["equip", itemUid, spot, from]);
  }
  override strip(player: Player, spot: Spot): boolean {
    return this.canStrip(player, spot) && this.ask(player, ["strip", spot]);
  }
  override join(player: Player, itemUid: number, ontoUid: number): boolean {
    return this.ask(player, ["join", itemUid, ontoUid]);
  }
  override takeForm(player: Player, uid: number, form: string): boolean {
    return this.ask(player, ["takeForm", uid, form]);
  }
  override choose(player: Player, offerUid: number, option: string): boolean {
    return this.ask(player, ["choose", offerUid, option]);
  }
  override rerollCard(player: Player, offerUid: number, index: number): boolean {
    return this.ask(player, ["rerollCard", offerUid, index]);
  }

  /** A unit that is let go of stands in its new place at once. If the server refuses, it tells where everyone is. */
  override move(player: Player, from: Spot, to: Spot): boolean {
    if (!this.canMove(player, from, to) || !this.ask(player, ["move", from, to])) return false;
    const { board, bench, stones } = player;
    Object.assign(player, { board: [...board], bench: [...bench], stones: stones.map((stone) => ({ ...stone })) });
    trade(player, this.stones(player), from, to);
    this.version++;
    return true;
  }

  override steer(player: Player, goal: Place | { option: number }): void {
    if (player.id !== this.seat || !player.alive) return;
    super.steer(player, goal);
    this.steered.at = this.time;
    this.steered.goal = goal;
    this.passSteering();
  }

  /** Its Doctor is there at once. If the server refuses, it tells where it is. */
  override visit(player: Player, hostId: number): boolean {
    if (player.id === this.seat && (player.doctor.host ?? player.id) === hostId) return true;
    if (player.id !== this.seat || !super.visit(player, hostId)) return false;
    // It goes nowhere on the board it has left.
    this.steered.goal = null;
    return this.ask(player, ["visit", hostId]);
  }

  /** Holding the button changes the goal with every frame, which the server need not hear. */
  private passSteering(): void {
    const { goal, sent } = this.steered;
    if (!goal || this.time - sent < STEER_EVERY) return;
    this.steered.goal = null;
    this.steered.sent = this.time;
    this.send(["steer", goal]);
  }
}

const again = ({ home, away, seed, npcScale, backing }: Fight["setup"]) => new Fight(home, away, seed, npcScale, backing);
