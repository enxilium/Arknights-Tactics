// What the server tells each player of a match, and what it keeps to itself.
import { STEP, type Fight, type Fighter } from "../game/combat.ts";
import type { Game, Match, Player } from "../game/game.ts";
import type { Item } from "../game/items.ts";
import type { Gear, Patch } from "./protocol.ts";

/** Told to nobody: only the engine needs these. A Doctor is told on its own. */
const SECRET = ["seen", "recent", "doctor"] as const;
/** Told to the player alone. */
const OWN: ReadonlySet<string> = new Set(["shop", "locked", "rerolls", "removers", "offers", "market", "lmd"] satisfies (keyof Player)[]);
/** The furthest a Doctor walks between two looks at it, in tiles. Anything more is a jump. */
const STRIDE = 1;

type Facts = Partial<Player>;

export class Teller {
  private game: Game;
  /** Everything last told of each player, by its name, as text. */
  private told: Map<string, string>[];
  private doctors: { goal: string; x: number; y: number }[];
  private clock = "";
  private ends = 0;
  private carousel = "";
  private matches: Match[] = [];
  private fights: Patch["fights"];
  private worn = new Map<Fighter, Item[]>();
  private gear: Gear[] = [];
  private ended = new Set<Match>();

  constructor(game: Game) {
    this.game = game;
    this.told = game.players.map(() => new Map());
    this.doctors = game.players.map(() => ({ goal: "", x: 0, y: 0 }));
    this.changes();
  }

  /** All that a player may know. */
  full(seat: number): Patch {
    const { game } = this;
    const players = Object.fromEntries(
      game.players.map((player) => [player.id, Object.fromEntries(Object.entries(player).filter(([key]) => !this.hidden(key, player.id === seat)))]),
    );
    return {
      at: game.time,
      seat,
      clock: this.now(),
      players,
      doctors: Object.fromEntries(game.players.map(({ id, doctor: { at, goal, host } }) => [id, { at, goal, host }])),
      carousel: game.carousel,
      ...(this.matches.length && { fights: this.fights, gear: this.gear, endings: this.endings(this.matches) }),
    };
  }

  /** Everything of one player's own again, for a browser that expected something else. */
  own(seat: number): Patch {
    const { players, doctors } = this.full(seat);
    return { at: this.game.time, players: { [seat]: players![seat] }, doctors: { [seat]: doctors![seat] } };
  }

  /** What changed since the last time, for everyone and for each player alone. Null when nothing did. */
  changes(): { all: Patch | null; own: Map<number, Facts> } {
    const { game } = this;
    const own = new Map<number, Facts>();
    const news: Omit<Patch, "at"> = {};
    for (const player of game.players) {
      const told = this.told[player.id];
      for (const [key, value] of Object.entries(player)) {
        if (this.hidden(key, true)) continue;
        const text = JSON.stringify(value);
        if (told.get(key) === text) continue;
        told.set(key, text);
        if (OWN.has(key)) own.set(player.id, { ...own.get(player.id), [key]: value });
        else (news.players ??= {})[player.id] = { ...news.players![player.id], [key]: value };
      }
      const { at, goal, host } = player.doctor;
      const last = this.doctors[player.id];
      const going = JSON.stringify([goal, host]);
      if (going !== last.goal || Math.hypot(at.x - last.x, at.y - last.y) > STRIDE) (news.doctors ??= {})[player.id] = { at, goal, host };
      this.doctors[player.id] = { goal: going, ...at };
    }

    const now = this.now();
    const clock = JSON.stringify({ ...now, ends: 0 });
    if (clock !== this.clock || Math.abs(now.ends - this.ends) > STEP * 4) {
      this.clock = clock;
      this.ends = now.ends;
      news.clock = now;
    }
    const ring = JSON.stringify(game.carousel && { ...game.carousel, turned: 0 });
    if (ring !== this.carousel) {
      this.carousel = ring;
      news.carousel = game.carousel;
    }

    if (game.matches !== this.matches) this.begin(news);
    const gear = game.matches.flatMap((match, index) => match.fight.fighters.flatMap((fighter) => this.regeared(match.fight, fighter, index)));
    if (gear.length) this.gear.push(...(news.gear = gear));
    const over = game.matches.filter((match) => match.damage && !this.ended.has(match));
    if (over.length) {
      news.endings = this.endings(over);
      for (const match of over) this.ended.add(match);
    }
    return { all: Object.keys(news).length ? { at: game.time, ...news } : null, own };
  }

  private hidden(key: string, mine: boolean): boolean {
    return (SECRET as readonly string[]).includes(key) || (!mine && OWN.has(key));
  }

  private now(): NonNullable<Patch["clock"]> {
    const { stage, round, phase, time, timeLeft, timeTotal: total, champion } = this.game;
    return { stage, round, phase, ends: time + timeLeft, total, champion };
  }

  private begin(news: Omit<Patch, "at">): void {
    const { matches, time, entered } = this.game;
    this.matches = matches;
    this.gear = [];
    this.ended.clear();
    this.worn.clear();
    if (!matches.length) return;
    this.fights = news.fights = {
      began: time,
      matches: matches.map(({ home, away, ghost, fight }) => ({ home, away, ghost, setup: fight.setup })),
      entered: [...entered],
    };
    for (const { fight } of matches) for (const fighter of fight.fighters) this.worn.set(fighter, fighter.items);
  }

  private regeared(fight: Fight, fighter: Fighter, match: number): Gear[] {
    if (this.worn.get(fighter) === fighter.items) return [];
    // Someone called into the fight brings what they have.
    const known = this.worn.has(fighter);
    this.worn.set(fighter, fighter.items);
    return known ? [{ match, step: Math.round(fight.time / STEP), fighter: fighter.id, items: fighter.items }] : [];
  }

  private endings(matches: Match[]): NonNullable<Patch["endings"]> {
    return matches.flatMap((match) =>
      match.damage ? [{ match: this.matches.indexOf(match), damage: match.damage, endedAt: match.endedAt, winner: match.fight.result!.winner }] : [],
    );
  }
}
