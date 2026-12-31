// A lobby and the match it plays. It knows nothing about sockets or clocks: whoever runs it passes on
// what people send and how much time went by.
import { Game } from "../game/game.ts";
import { MAX_PEOPLE, readMessage, type Act, type Lobby, type Patch, type Refusal, type ToClient } from "./protocol.ts";
import { Teller } from "./view.ts";

/** Seconds. */
const EMPTY = 120;
const IDLE = 30 * 60;
/** Browsers show that they are there every 20 seconds, or every 60 from a tab that is long hidden. */
const SILENT = 150;
/** How long a match counts someone who left as still playing. */
const AWAY = 120;
const QUIET = 1;
const MESSAGES_A_SECOND = 40;

/** The way to one browser. */
export type Pipe = { send(text: string): void; close(why: Refusal): void };
/** What a browser's connection does to the room. */
export type Line = { receive(text: string): void; gone(): void };

type Person = { name: string; key: string; pipe: Pipe | null; seat: number | null; away: number; silent: number; quiet: number };

export class Room {
  readonly code: string;
  game: Game | null = null;
  closed = false;
  private teller: Teller | null = null;
  private people: Person[] = [];
  private pipes = new Set<Pipe>();
  private seed: () => number;
  private speed: number;
  private empty = 0;
  private idle = 0;
  private matches = 0;
  /** What everyone was last told of the lobby. */
  private told = "";

  /** `speed` makes matches run faster, to test whole ones. */
  constructor(code: string, options: { seed?: () => number; speed?: number } = {}) {
    this.code = code;
    this.speed = options.speed ?? 1;
    this.seed = options.seed ?? (() => Math.floor(Math.random() * 2 ** 31));
  }

  get playing(): boolean {
    const { game } = this;
    return !!game && game.phase !== "over" && this.people.some(({ seat, pipe, away }) => seat !== null && game.players[seat].alive && (pipe || away < AWAY));
  }

  connect(pipe: Pipe): Line {
    let person: Person | null = null;
    let allowance = MESSAGES_A_SECOND;
    let last = this.clock;
    this.pipes.add(pipe);
    return {
      receive: (text) => {
        allowance = Math.min(MESSAGES_A_SECOND, allowance + (this.clock - last) * MESSAGES_A_SECOND);
        last = this.clock;
        if (this.closed || allowance < 1) return;
        allowance--;
        const message = readMessage(text);
        if (!message) return;
        if (message.t === "join") {
          if (!person) person = this.enter(message.name, message.key, pipe);
          return;
        }
        // Someone whose place another tab took has no more say.
        if (person?.pipe !== pipe) return;
        person.silent = 0;
        if (message.t === "start") this.start(person);
        else if (message.t === "act") this.act(person, message.act);
      },
      gone: () => {
        this.pipes.delete(pipe);
        if (person?.pipe === pipe) this.leave(person);
      },
    };
  }

  tick(seconds: number): void {
    if (this.closed) return;
    this.clock += seconds;
    for (const person of this.people) {
      person.away = person.pipe ? 0 : person.away + seconds;
      person.quiet += seconds;
      person.silent += seconds;
      // Its computer may be asleep. It finds the way back once it wakes.
      if (person.pipe && person.silent > SILENT) {
        const { pipe } = person;
        person.pipe = null;
        this.pipes.delete(pipe);
        pipe.close("closed");
      }
    }
    this.game?.tick(seconds * this.speed);
    this.tell();
    this.idle = this.playing ? 0 : this.idle + seconds;
    this.empty = this.people.some(({ pipe }) => pipe) ? 0 : this.empty + seconds;
    if (this.empty >= EMPTY || this.idle >= IDLE) this.close();
  }

  /** Seconds the room has been open. */
  private clock = 0;

  private close(): void {
    this.closed = true;
    for (const pipe of [...this.pipes]) this.shut(pipe, "closed");
  }

  private shut(pipe: Pipe, why: Refusal): void {
    this.pipes.delete(pipe);
    const person = this.people.find((one) => one.pipe === pipe);
    if (person) person.pipe = null;
    this.send(pipe, { t: "refused", why });
    pipe.close(why);
  }

  private send(pipe: Pipe, message: ToClient): void {
    pipe.send(JSON.stringify(message));
  }

  // ---- People -------------------------------------------------------------

  private get host(): number {
    return this.people.findIndex(({ pipe }) => pipe);
  }

  private enter(name: string, key: string, pipe: Pipe): Person | null {
    let person = this.people.find((one) => one.key === key);
    if (!person) {
      if (this.people.length >= MAX_PEOPLE) {
        const spare = this.people.findIndex((one) => !one.pipe && (one.seat === null || !this.playing));
        if (spare < 0) {
          this.shut(pipe, "full");
          return null;
        }
        this.people.splice(spare, 1);
      }
      person = { name, key, pipe: null, seat: null, away: 0, silent: 0, quiet: 0 };
      this.people.push(person);
    }
    const old = person.pipe;
    Object.assign(person, { pipe, silent: 0 });
    if (old) this.shut(old, "elsewhere");
    // Nobody changes their name in the middle of a match.
    if (person.seat === null || !this.playing) person.name = name;
    this.announce(true);
    this.show(person);
    return person;
  }

  private leave(person: Person): void {
    person.pipe = null;
    this.announce();
  }

  /** Tells everyone who is here, if that changed. */
  private announce(always = false): void {
    const people = this.people.map(({ name, pipe }) => ({ name, here: !!pipe }));
    const lobby: Omit<Lobby, "you"> = { code: this.code, people, host: this.host, playing: this.playing };
    const text = JSON.stringify(lobby);
    if (text === this.told && !always) return;
    this.told = text;
    this.people.forEach(({ pipe }, you) => pipe && this.send(pipe, { t: "lobby", ...lobby, you }));
  }

  // ---- The match ----------------------------------------------------------

  private start(person: Person): void {
    if (this.playing || this.people[this.host] !== person) return;
    this.people = this.people.filter(({ pipe }) => pipe);
    const game = new Game(this.seed(), { human: false });
    this.people.forEach((one, seat) => {
      one.seat = seat;
      Object.assign(game.players[seat], { name: one.name, bot: false });
    });
    this.game = game;
    this.teller = new Teller(game);
    this.matches++;
    this.announce(true);
    for (const one of this.people) this.show(one);
  }

  /** Shows someone the whole match as it is. */
  private show(person: Person): void {
    if (this.teller && person.seat !== null) this.patch(person, { ...this.teller.full(person.seat), game: this.matches });
  }

  private act(person: Person, [name, ...rest]: Act): void {
    const { game, teller } = this;
    if (!game || !teller || person.seat === null) return;
    const player = game.players[person.seat];
    // The names and what follows them were checked as the message was read.
    const done = (game[name] as (...values: unknown[]) => boolean | void).call(game, player, ...rest);
    this.tell();
    if (done === false) this.patch(person, teller.own(person.seat));
  }

  /** Tells everyone what is new. */
  private tell(): void {
    const { game, teller } = this;
    if (game && teller) {
      const { all, own } = teller.changes();
      for (const person of this.people) {
        const { seat } = person;
        if (seat === null) continue;
        const mine = own.get(seat);
        const patch = mine ? { at: game.time, ...all, players: { ...all?.players, [seat]: { ...all?.players?.[seat], ...mine } } } : all;
        if (patch) this.patch(person, patch);
        else if (person.quiet >= QUIET) this.patch(person, { at: game.time });
      }
    }
    this.announce();
  }

  private patch(person: Person, patch: Patch): void {
    if (!person.pipe) return;
    person.quiet = 0;
    this.send(person.pipe, { t: "match", ...patch });
  }
}
