// Draws what stands in the corners of the platform, and takes each from one form to the next. Every change is a chain of
// blows: something flies in and hits, what it hits takes the blow, and only then is the new form there. A piece has its
// own timeline, which the clock decides and not the drawing, so that a change is right however many frames were seen.
import { artUrl } from "@/lib/art";
import type { PropPart } from "@/lib/prop-art";
import { along, lands, outOf, type Way } from "./flight";
import { countOf, iceOf, restless, stageOf, type Landmark, type Piece, type Site, type Stage } from "./landmarks";
import { COLOR } from "./palette";
import type { Pictures } from "./pictures";
import { clank, fall, jolted, kicking, leap, punch, REST, shudder, slam, stuck, thud, toss, unfurl, WHITE, type Move } from "./poses";
import { between, type Point, type Ribbon, type Sparks } from "./sparks";

/** What a prop is in: the effects that lie over the board, and the board itself, which great blows shake. */
export type World = { sparks: Sparks; pictures: Pictures; quake: () => void };
/** Where what is gathered comes from, and where to it goes when it is spent. In pixels. */
export type Ways = { from: readonly Point[]; to: Point };

type Spot = { x: number; y: number };
/** From this time on a piece is like this, or gone. With `over`, the form before it stays until the move hits. */
type Step = { at: number; piece: Piece | null; move?: Move; over?: boolean };
type Mote = { way: Way; since: number; ribbon: Ribbon | null; adds: number; spin: number; home: boolean };
type Coin = Spot & { vx: number; vy: number; floor: number; spin: number; age: number; life: number; size: number; hops: number };

/** What each origin's gains look like in the air: a light, or a coin. */
const LIGHT: Record<Landmark["kind"], string> = { ursus: "#ffb347", karlan: "#86d6ff", kazimierz: "#ffe6a0" };
const GOLD = ["#fff3b8", "#ffcf4a", "#b9781a"];
const ICE = ["#ffffff", "#bfe6ff", "#5fa9dc", "#2f6ea6"];
const STONE = ["#5a6266", "#2b3034", "#14171a", "#8fe8cf"];
const SNOW = ["#ffffff", "#e6eef6", "#b9c8d6"];
/** What is stirred up from the floor. The clouds add up, so each is dark. */
const DUST = "#77736b";
const FROST = "#6f8296";
const STEEL = ["#ffffff", "#c9d2da", "#7e8a95"];
/** What breaks off each part. */
const CHIPS: Record<PropPart, readonly string[]> = {
  snow: SNOW, snowAjar: SNOW, snowOpen: SNOW, tusk: SNOW, tuskAjar: SNOW, tuskOpen: SNOW,
  goldSmall: GOLD, goldFlat: GOLD, bars: GOLD,
  tear: ICE, ice: ICE,
  lance: STEEL, helm: STEEL, flag: ["#ffffff", "#d8283a", "#35a7c9"], rock: STONE, sword: ["#ffffff", "#ffe6a0", "#8fe8cf"], blade: ["#ffffff", "#ffe6a0", "#8fe8cf"],
};

/** All that each may turn into, so that it is there by then. */
const PARTS: Record<Landmark["kind"], readonly PropPart[]> = {
  ursus: ["snow", "snowAjar", "snowOpen", "tusk", "tuskAjar", "tuskOpen", "goldSmall", "goldFlat", "bars"],
  karlan: ["tear", "ice"],
  kazimierz: ["rock", "sword", "blade", "lance", "flag", "helm"],
};

/** The most that fly at once. Each then stands for more. */
const MOST = 6;
/** Tiles a second, each second. */
const GRAVITY = 15;
/** Seconds that a blow's glow takes to cool, and that the count stays knocked up. */
const COOL = 0.32;
const KNOCK = 0.2;
/** Seconds that a shock runs along the floor. */
const RING = 0.26;
/** The chest: when it bursts open after the kicks inside it, and how long it stays open. */
const CHEST = { bursts: 0.24, open: 0.76 };
/** How much higher it is while it is open. */
const LID = 0.24;
/** Where its gold comes out. */
const MOUTH = { x: 0, y: 0.36 };
/** Seconds that ice is only cracked before it breaks, and that the arms shudder before the sword comes. */
const CRACKED = 0.15;
const HUSH = { shudders: 0.42, still: 0.12 };

const paid = ({ kind, won }: Landmark) => (kind === "ursus" || kind === "karlan" ? won : 0);

export class Prop {
  private pieces = new Map<string, Step[]>();
  stage: Stage;
  /** What is shown, and what it will be once everything in the air has landed. */
  private shown: Landmark;
  private goal: Landmark;
  /** The count as it is written, and how high. */
  private said: { text: string; head: number } | null = null;
  private due: { at: number; run: () => void }[] = [];
  private motes: Mote[] = [];
  private coins: Coin[] = [];
  site: Site = { x: 0, y: 0, size: 1, rim: Infinity };
  private now = 0;
  private jolt = { at: -9, hard: 0, heading: 0 };
  private heat = new Map<string, number>();
  private knocked = -9;
  private kicked = 0;
  private cracks: { until: number; lines: Point[][] } | null = null;
  private rays: { since: number; until: number; lean: number[] } | null = null;
  private pillar = -9;
  private rings: { since: number; at: Spot; reach: number; color: string; gaps: number[] }[] = [];
  /** When its chest last burst open. */
  burst = -Infinity;
  private leaving = 0;

  constructor(landmark: Landmark, private world: World, private readonly seed = Math.random() * 100) {
    this.shown = this.goal = landmark;
    this.stage = stageOf(landmark);
    this.settle(landmark);
  }

  /** Whether every picture that one may ever need has loaded, or cannot be. Asks for them. */
  static ready(kind: Landmark["kind"], pictures: Pictures): boolean {
    return PARTS[kind].map((part) => pictures.get(artUrl("prop", part)).state).every((state) => state !== "loading");
  }

  /** Is like this at once. */
  settle(landmark: Landmark): void {
    this.shown = this.goal = landmark;
    this.stage = stageOf(landmark);
    this.pieces = new Map(this.stage.pieces.map((piece) => [piece.id, [{ at: -Infinity, piece }]]));
    this.said = { text: countOf(landmark), head: this.stage.head };
    this.due = [];
    this.motes = [];
  }

  /** Whether it has left. */
  get gone(): boolean {
    return this.leaving > 0 && this.now >= this.leaving;
  }

  get by(): number {
    return this.goal.by;
  }

  get won(): number {
    return this.goal.won;
  }

  get which(): Pick<Landmark, "kind" | "by" | "corner"> {
    const { kind, by, corner } = this.goal;
    return { kind, by, corner };
  }

  /** Whether a point is on it or on its count. */
  covers(x: number, y: number): boolean {
    const { site, stage } = this;
    const up = (site.y - y) / site.size;
    return !this.leaving && Math.abs(x - site.x) < stage.shade * site.size && up > -0.18 && up < stage.head + 0.2;
  }

  // ---- What happens -----------------------------------------------------------

  /** Follows the game. Whatever is new flies in first, and a loss shows at once. */
  follow(landmark: Landmark, ways: () => Ways): void {
    const { goal } = this;
    if (countOf(goal) === countOf(landmark) && paid(goal) === paid(landmark)) return;
    const gained = landmark.tally.have - goal.tally.have;
    this.goal = landmark;
    if (gained > 0) this.gather(gained, ways().from);
    else {
      this.motes = this.motes.filter(({ home }) => !home);
      const from = this.at({ x: 0, y: this.tear() + 0.3 });
      this.become(landmark);
      if (gained < 0) this.spend(-gained, from, ways().to);
    }
  }

  /** It drops onto the platform. */
  arrive(): void {
    const drop = fall(2.6, 0.17, thud);
    for (const [id, [{ piece }]] of this.pieces) this.pieces.set(id, [{ at: this.now, piece, move: drop }]);
    this.said = null;
    this.say(drop.hits);
    this.on(drop.hits, () => {
      const { sparks } = this.kit();
      this.strike(null, 1.1);
      this.ring({ x: 0, y: 0 }, 0.95, "#ffffff");
      sparks.dust(this.at({ x: 0, y: 0 }), 12, 0.6, DUST, 0.4);
      sparks.shards(this.at({ x: 0, y: 0.05 }), 8, 0.06, STONE, 4);
    });
  }

  /** It breaks into pieces. */
  leave(): void {
    if (this.leaving) return;
    this.motes = [];
    this.due = [];
    this.said = null;
    this.heat.clear();
    for (const { piece } of this.current()) this.heat.set(piece.id, this.now);
    this.leaving = this.now + WHITE;
    this.on(WHITE * 0.9, () => {
      for (const { piece } of this.current()) this.shatter(piece, 0.6);
      this.kit().sparks.dust(this.at({ x: 0, y: 0.1 }), 8, 0.6, DUST, 0.6);
    });
  }

  private gather(gained: number, from: readonly Point[]): void {
    const { sparks } = this.kit();
    const many = Math.min(MOST, Math.ceil(gained));
    const color = LIGHT[this.goal.kind];
    const to = this.at(this.goal.kind === "karlan" ? { x: 0, y: this.tear() + 0.3 } : { x: 0, y: 0.34 });
    const sources = from.length ? from : [{ x: to.x, y: to.y - this.site.size * 1.6 }];
    // Those that come from the same place are thrown apart.
    const each = Math.ceil(many / sources.length);
    // More of them may still be in the air.
    const waiting = this.motes.filter(({ home }) => home).reduce((last, { since, way }) => Math.max(last, since + lands(way.turn) - this.now), 0);
    for (let turn = 0; turn < many; turn++) {
      const start = sources[turn % sources.length];
      const out = outOf(start, to, Math.floor(turn / sources.length), each, this.site.size * between(0.45, 0.8));
      const after = Math.max(0, waiting - lands(0) + 0.07);
      this.motes.push({ way: { from: start, to, out: this.astray(out), turn }, since: this.now + after, ribbon: null, adds: Math.round((gained * (turn + 1)) / many) - Math.round((gained * turn) / many), spin: between(9, 16), home: true });
      sparks.sparks(start, 5, 6, ["#ffffff", color], Math.atan2(out.y - start.y, out.x - start.x), 0.8);
    }
    for (const start of sources.slice(0, many)) sparks.nova(start, 0.42, color);
  }

  /** What a Tear held is thrown out and pulled to whoever cashes it in. */
  private spend(lost: number, from: Point, to: Point): void {
    if (this.goal.kind !== "karlan") return;
    const { sparks } = this.kit();
    const many = Math.min(MOST, Math.max(2, Math.ceil(lost / 3)));
    this.on(CRACKED, () => {
      for (let turn = 0; turn < many; turn++)
        this.motes.push({ way: { from, to, out: this.astray(outOf(from, to, turn, many, this.site.size * between(0.5, 0.95))), turn }, since: this.now, ribbon: null, adds: 0, spin: between(9, 16), home: false });
      sparks.sparks(from, 10, 9, ["#ffffff", LIGHT.karlan], -Math.PI / 2, 1);
    });
  }

  /** Close to a place. No two are thrown alike. */
  private astray({ x, y }: Point): Point {
    const far = this.site.size * 0.2;
    return { x: x + between(-far, far), y: y + between(-far, far) };
  }

  /** One of them has landed. */
  private land({ way, adds }: Mote): void {
    const { sparks } = this.kit();
    const { kind } = this.goal;
    const heading = Math.atan2(way.to.y - way.out.y, way.to.x - way.out.x);
    sparks.nova(way.to, 0.4, LIGHT[kind]);
    sparks.sparks(way.to, 7, 8, ["#ffffff", LIGHT[kind]], heading + Math.PI, 0.9);
    sparks.shards(way.to, 3, 0.07, kind === "karlan" ? ICE : GOLD, 3.4);
    this.strike({ ursus: "chest", karlan: "tear", kazimierz: "stone" }[kind], 0.6, heading, false);
    if (this.motes.some(({ home }) => home)) {
      const { shown, goal } = this;
      // The reward comes with the last of them, so it counts no further than to that until then.
      const have = Math.min(goal.tally.have, shown.tally.have + adds, goal.won === shown.won ? Infinity : shown.tally.need ?? Infinity);
      this.become({ ...goal, won: shown.won, tally: { ...goal.tally, have, need: shown.tally.need } });
    } else this.become(this.goal);
  }

  // ---- From one form to the next ------------------------------------------------

  private become(next: Landmark): void {
    // A chest and a Tear go through all of a change on their own. A second one that comes meanwhile starts from its end.
    if (next.kind === "ursus" || next.kind === "karlan") this.finish();
    const was = this.shown;
    const before = this.stage;
    this.shown = next;
    this.stage = stageOf(next);
    const known = new Map(before.pieces.map((piece) => [piece.id, piece]));
    const fresh = this.stage.pieces.filter(({ id }) => !known.has(id));
    const lost = before.pieces.filter(({ id }) => !this.stage.pieces.some((piece) => piece.id === id));
    const change = { was, next, before, fresh, lost };
    const done = { ursus: this.chest, karlan: this.ice, kazimierz: this.arms }[next.kind].call(this, change);
    // Whatever has no part in it is simply there.
    for (const piece of this.stage.pieces) if (!done.has(piece.id) && !same(piece, known.get(piece.id))) this.put(0, piece);
    for (const piece of lost) {
      if (done.has(piece.id)) continue;
      this.heat.set(piece.id, this.now);
      this.take(WHITE, piece.id);
      this.on(WHITE, () => this.shatter(piece, 0.5));
    }
  }

  /** Skips what is still to come of a change. */
  private finish(): void {
    if (!this.due.length) return;
    this.due = [];
    this.pieces = new Map(this.stage.pieces.map((piece) => [piece.id, [{ at: this.now, piece }]]));
  }

  /** Writes the count as it is by then. */
  private say(wait: number, up = 0): void {
    const write = () => {
      this.said = { text: countOf(this.shown), head: this.stage.head + up };
      this.knocked = this.now;
    };
    if (wait) this.on(wait, write);
    else write();
  }

  private find(id: string): Piece {
    return this.stage.pieces.find((piece) => piece.id === id)!;
  }

  /** Something beats against the lid, it bursts open, throws its gold about and falls shut. */
  private chest({ was, next, before, fresh }: Change): Set<string> {
    const chest = this.find("chest");
    const old = before.pieces.find(({ id }) => id === "chest")!;
    if (next.won <= was.won) {
      this.say(0);
      if (chest.part !== old.part) {
        this.put(0, chest, slam);
        if (restless(next)) this.on(0, () => this.gape());
      }
      return new Set(["chest"]);
    }
    const { bursts, open } = CHEST;
    for (const [wait, hard] of [[0, 0.7], [0.1, 1]] as const) this.on(wait, () => this.strike("chest", hard, -Math.PI / 2));
    const wide: Piece = old.high > 0.7 ? { ...old, part: "tuskOpen", high: 0.83 } : { ...old, part: "snowOpen", high: 0.74 };
    this.put(bursts, wide, toss({ x: 0, y: 0 }, 0.2, 0.2, 0, thud));
    this.on(bursts, () => {
      const { sparks } = this.kit();
      const mouth = this.at(MOUTH);
      this.burst = this.now;
      this.rays = { since: this.now, until: this.now + open, lean: Array.from({ length: 6 }, (_, index) => (index - 2.5) * 0.2 + between(-0.08, 0.08)) };
      sparks.nova(mouth, 1.25, "#ffc24a");
      sparks.sparks(mouth, 26, 15, ["#ffffff", ...GOLD], -Math.PI / 2, 0.8);
      sparks.shards(this.at({ x: 0, y: 0.45 }), 16, 0.09, SNOW, 6);
      sparks.dust(this.at({ x: 0, y: 0 }), 8, 0.5, FROST, 0.4);
      this.fling(MOUTH, 16);
      this.strike("chest", 1.5, -Math.PI / 2);
    });
    // Above the open lid, and back down with it.
    this.say(bursts, LID);
    fresh.filter(({ part }) => part !== "bars").forEach((pile, index) => this.pile(pile, MOUTH, bursts + 0.02 + index * 0.08));
    fresh.filter(({ part }) => part === "bars").forEach((bars, index) => this.drop(bars, bursts + 0.5 + index * 0.12));
    const shuts = bursts + open;
    this.on(shuts, () => (this.said = { text: countOf(this.shown), head: this.stage.head }));
    if (chest.high - old.high > 0.1) {
      // A larger one comes down on it.
      const crush = fall(3, 0.13, thud);
      this.put(shuts, chest, crush, true);
      this.on(shuts + crush.hits, () => {
        const { sparks } = this.kit();
        const foot = this.at({ x: 0, y: 0.02 });
        this.strike("chest", 1.6);
        this.ring({ x: 0, y: 0 }, 1.25, "#ffffff");
        sparks.nova(this.at({ x: 0, y: 0.25 }), 1.1, "#dff1ff");
        sparks.shards(this.at({ x: 0, y: 0.3 }), 24, 0.12, SNOW, 7);
        sparks.dust(foot, 11, 0.8, FROST, 0.4);
        this.fling({ x: 0, y: 0.15 }, 8);
      });
    } else {
      this.put(shuts, chest, slam);
      this.on(shuts, () => {
        const { sparks } = this.kit();
        this.strike("chest", 1);
        sparks.shards(this.at({ x: 0, y: 0.45 }), 9, 0.07, SNOW, 4);
        sparks.dust(this.at({ x: 0, y: 0.05 }), 7, 0.5, FROST, 0.4);
      });
    }
    return new Set(["chest", ...fresh.map(({ id }) => id)]);
  }

  /** The lid gives a little. */
  private gape(): void {
    const { sparks } = this.kit();
    const lid = this.at({ x: 0, y: 0.4 });
    this.strike("chest", 0.9, -Math.PI / 2);
    sparks.nova(lid, 0.6, "#ffb347");
    sparks.sparks(lid, 9, 8, ["#ffffff", ...GOLD], -Math.PI / 2, 1.2);
    sparks.shards(lid, 5, 0.06, SNOW, 3.4);
    this.fling({ x: 0, y: 0.4 }, 3);
  }

  /** How high the Tear sits. */
  private tear(): number {
    return this.stage.pieces.find(({ id }) => id === "tear")?.y ?? 0;
  }

  /** Doubling down drives the ice up under the Tear. Cashing out breaks all of it. */
  private ice({ was, next, before, fresh, lost }: Change): Set<string> {
    const tear = this.find("tear");
    const from = before.pieces.find(({ id }) => id === "tear")!.y - tear.y;
    if (iceOf(next) > iceOf(was)) {
      const jump = leap({ x: 0, y: from }, 0.42, stuck(0.05));
      this.put(0, tear, jump);
      this.strike("tear", 0.8, -Math.PI / 2);
      // Out of the way of the Tear, which hangs in the air.
      if (this.said) this.said.head = tear.y + 1.2;
      const rises = this.stage.pieces.filter(({ part, id }) => part === "ice" && (id === "ice-1" || fresh.some((one) => one.id === id)));
      rises.forEach((spike, index) => {
        const wait = 0.05 + index * 0.065;
        this.put(wait, spike, punch);
        this.on(wait, () => {
          const { sparks } = this.kit();
          const foot = this.at({ x: spike.x, y: spike.y + 0.04 });
          this.strike(spike.id, 0.7, -Math.PI / 2);
          sparks.shards(foot, 9, 0.09, ICE, 5);
          sparks.sparks(foot, 8, 9, ["#ffffff", ICE[1]], -Math.PI / 2, 0.8);
          sparks.dust(foot, 5, 0.42, ICE[1], 0.45);
        });
      });
      this.say(jump.hits);
      this.on(jump.hits, () => {
        const { sparks } = this.kit();
        const seat = this.at({ x: 0, y: tear.y + 0.08 });
        this.strike("tear", 1.3);
        sparks.nova(this.at({ x: 0, y: tear.y + 0.3 }), 1, LIGHT.karlan);
        sparks.shards(seat, 14, 0.1, ICE, 5.5);
        sparks.sparks(seat, 12, 11, ["#ffffff", ICE[1]], -Math.PI / 2, 1.4);
        sparks.stars(this.at({ x: 0, y: tear.y + 0.3 }), 6, 0.45, ICE[1]);
        this.ring({ x: 0, y: 0 }, 0.8, ICE[1]);
      });
      return new Set(["tear", ...rises.map(({ id }) => id)]);
    }
    if (next.tally.have >= was.tally.have && iceOf(next) === iceOf(was)) {
      this.say(0);
      return new Set();
    }
    // It is white with cracks for a moment, and nothing moves.
    const all = before.pieces.filter(({ part }) => part === "ice");
    this.cracks = { until: this.now + CRACKED, lines: before.pieces.flatMap((piece) => this.crack(piece)) };
    for (const { id } of before.pieces) this.heat.set(id, this.now);
    for (const { id } of lost) this.take(CRACKED, id);
    const high = Math.max(0, from);
    const drop = fall(high, Math.max(0.05, Math.sqrt((2 * high) / GRAVITY)), clank(0.09, 0.2));
    this.put(CRACKED, tear, drop);
    this.say(CRACKED);
    this.on(CRACKED, () => {
      const { sparks } = this.kit();
      for (const piece of all) this.shatter(piece, 1);
      sparks.nova(this.at({ x: 0, y: high * 0.6 + 0.3 }), 1.1 + high, LIGHT.karlan);
      sparks.dust(this.at({ x: 0, y: 0.05 }), 10, 0.6, ICE[1], 0.5);
      if (!all.length) sparks.shards(this.at({ x: 0, y: 0.3 }), 14, 0.09, ICE, 5);
      this.strike("tear", 1.4, -Math.PI / 2);
    });
    if (high)
      this.on(CRACKED + drop.hits, () => {
        const { sparks } = this.kit();
        this.strike("tear", 1);
        this.ring({ x: 0, y: 0 }, 0.7, ICE[1]);
        sparks.dust(this.at({ x: 0, y: 0 }), 4, 0.6, FROST, 0.4);
        sparks.sparks(this.at({ x: 0, y: 0.02 }), 9, 7, ["#ffffff", ICE[1]], -Math.PI / 2, 1.3);
      });
    return new Set(["tear", ...lost.map(({ id }) => id)]);
  }

  /** Each arm comes down from the sky and sticks in the stone. The last one is the sword. */
  private arms({ was, next, before, fresh }: Change): Set<string> {
    const done = new Set<string>();
    if (next.tally.have < was.tally.have) {
      this.say(0);
      return done;
    }
    const last = this.stage.pieces.some(({ part }) => part === "sword") && !before.pieces.some(({ part }) => part === "sword");
    if (!last && !fresh.length) this.say(0);
    const waits: Record<string, number> = { "lance-left": 0, "flag-left": 0.2, "lance-right": 0.1, "flag-right": 0.3, helm: 0.24 };
    const held = fresh.some(({ id }) => id === "lance-left");
    for (const piece of fresh) {
      if (last && piece.id === "helm") continue;
      done.add(piece.id);
      const wait = held ? waits[piece.id] : Math.max(0, waits[piece.id] - (piece.id.endsWith("right") ? 0.1 : waits[piece.id]));
      if (piece.part === "lance") this.spear(piece, wait);
      else if (piece.part === "flag") {
        this.put(wait, piece, unfurl);
        this.on(wait, () => {
          const { sparks } = this.kit();
          const top = this.at({ x: piece.x, y: piece.y + piece.high * 0.9 });
          this.strike(piece.id, 0.6, Math.PI / 2);
          sparks.sparks(top, 10, 8, ["#ffffff", ...CHIPS.flag], Math.PI / 2, 1.2);
          sparks.shards(top, 5, 0.06, CHIPS.flag, 3.5);
        });
      } else this.drop(piece, wait, clank(0.13, 0.35));
    }
    if (!last) {
      if (fresh.length) this.say(held ? 0.1 : fresh[0].part === "flag" ? 0 : 0.14);
      return done;
    }
    const begins = fresh.length ? 0.55 : 0;
    const arms = before.pieces.filter(({ id }) => id !== "stone");
    this.on(begins, () => {
      for (const arm of arms) this.put(0, arm, shudder(HUSH.shudders));
      this.put(0, before.pieces.find(({ id }) => id === "stone")!, shudder(HUSH.shudders));
    });
    // Its light rises out of the stone while they shudder.
    for (let step = 0; step < 8; step++)
      this.on(begins + (step * HUSH.shudders) / 8, () => {
        const { sparks } = this.kit();
        sparks.sparks(this.at({ x: between(-0.2, 0.2), y: 0.15 }), 2 + step, 5 + step, ["#ffffff", LIGHT.kazimierz], -Math.PI / 2, 0.35);
      });
    const comes = begins + HUSH.shudders + HUSH.still;
    const sword = this.find("stone");
    const plunge = fall(7, 0.09, stuck());
    this.put(comes, { ...sword, part: "blade", y: sword.y + 0.14, high: sword.high * 0.88 }, plunge, true);
    this.put(comes + plunge.hits, sword, { hits: 0, pose: stuck(0.035) });
    done.add("stone");
    this.say(comes + plunge.hits);
    this.on(comes + plunge.hits, () => {
      const { sparks, quake } = this.kit();
      const heart = this.at({ x: 0, y: 0.3 });
      quake();
      this.pillar = this.now;
      this.strike("stone", 2);
      this.ring({ x: 0, y: 0 }, 2.3, "#fff3c4");
      this.ring({ x: 0, y: 0 }, 1.2, "#ffffff");
      sparks.nova(heart, 1.7, LIGHT.kazimierz);
      sparks.shards(heart, 26, 0.13, STONE, 8);
      sparks.sparks(heart, 40, 19, ["#ffffff", LIGHT.kazimierz], -Math.PI / 2, 1.3);
      sparks.dust(this.at({ x: 0, y: 0 }), 7, 1, "#5c5236", 0.4);
      sparks.stars(this.at({ x: 0, y: 0.8 }), 14, 0.8, LIGHT.kazimierz);
      // The blow throws the arms up, and they fall back in.
      for (const arm of this.stage.pieces) {
        if (arm.id === "stone") continue;
        const aside = arm.id === "helm" ? { x: -arm.x, y: 0.19 } : { x: 0, y: 0 };
        const up = arm.id === "helm" ? toss(aside, 0.7, 0.46, 1, clank(0.12, 0.4)) : toss(aside, between(0.16, 0.24), between(0.24, 0.32), 0, stuck(0.12));
        this.put(0, arm, up);
        this.on(up.hits, () => {
          this.strike(arm.id, 0.5);
          if (arm.id === "helm" || arm.part === "lance") this.kit().sparks.sparks(this.at({ x: arm.x, y: arm.y + 0.05 }), 7, 7, ["#ffffff", LIGHT.kazimierz], -Math.PI / 2, 1.2);
        });
      }
    });
    for (const { id } of this.stage.pieces) done.add(id);
    return done;
  }

  private spear(piece: Piece, wait: number): void {
    const move = fall(4.2, 0.1, stuck(0.13));
    this.put(wait, piece, move);
    this.on(wait + move.hits, () => {
      const { sparks } = this.kit();
      const at = this.at({ x: piece.x * 0.5, y: 0.22 });
      this.strike("stone", 1.2);
      this.heat.set(piece.id, this.now);
      this.ring({ x: 0, y: 0 }, 0.75, LIGHT.kazimierz);
      sparks.nova(at, 0.95, LIGHT.kazimierz);
      sparks.shards(at, 13, 0.1, STONE, 5.5);
      sparks.sparks(at, 18, 13, ["#ffffff", LIGHT.kazimierz], -Math.PI / 2, 0.9);
      sparks.dust(this.at({ x: 0, y: 0 }), 6, 0.45, DUST, 0.4);
    });
  }

  /** Something heavy lands beside it. */
  private drop(piece: Piece, wait: number, settling = thud): void {
    const move = fall(2.4, 0.14, settling);
    this.put(wait, piece, move);
    this.on(wait + move.hits, () => {
      const { sparks } = this.kit();
      const at = this.at({ x: piece.x, y: piece.y + 0.04 });
      this.strike(piece.id, 0.9);
      sparks.nova(at, 0.6, "#ffffff");
      sparks.sparks(at, 11, 9, ["#ffffff", ...CHIPS[piece.part]], -Math.PI / 2, 1.4);
      sparks.shards(at, 5, 0.06, CHIPS[piece.part], 4);
      sparks.dust(at, 6, 0.4, DUST, 0.4);
    });
  }

  /** Coins fly to one place, and lie there as a heap from when they land. */
  private pile(piece: Piece, from: Spot, wait: number): void {
    const time = between(0.34, 0.42);
    this.on(wait, () => {
      for (let index = 0; index < 5; index++) {
        const to = { x: piece.x + between(-0.08, 0.08), y: piece.y + 0.05 };
        const left = time + (index - 4) * 0.018;
        this.coins.push({ ...from, vx: (to.x - from.x) / left, vy: (to.y - from.y) / left + (GRAVITY * left) / 2, floor: -9, spin: between(0, 6), age: 0, life: left, size: between(0.045, 0.06), hops: 0 });
      }
    });
    this.put(wait + time, piece, slam);
    this.on(wait + time, () => {
      const { sparks } = this.kit();
      const at = this.at({ x: piece.x, y: piece.y + 0.06 });
      this.strike(piece.id, 0.45);
      sparks.sparks(at, 8, 7, ["#ffffff", ...GOLD], -Math.PI / 2, 1.1);
      sparks.shards(at, 5, 0.05, GOLD, 3.2);
    });
  }

  // ---- What it is made of ---------------------------------------------------------

  private at({ x, y }: Spot): Point {
    const { site } = this;
    return { x: site.x + x * site.size, y: site.y - y * site.size };
  }

  /** The effects, sized for where it stands. */
  private kit(): World {
    this.world.sparks.unit = this.site.size;
    return this.world;
  }

  private on(wait: number, run: () => void): void {
    this.due.push({ at: this.now + wait, run });
  }

  private step(id: string, step: Step): void {
    // What comes later was planned earlier now and then.
    this.pieces.set(id, [...(this.pieces.get(id) ?? []), step].sort((a, b) => a.at - b.at));
  }

  /** Gives a piece a new form after some time. */
  private put(wait: number, piece: Piece, move?: Move, over = false): void {
    this.step(piece.id, { at: this.now + wait, piece, move, over });
  }

  private take(wait: number, id: string): void {
    this.step(id, { at: this.now + wait, piece: null });
  }

  /** The whole takes a blow, and one piece glows from it. Only a great one turns it `white` first: many small ones would make it flicker. */
  private strike(id: string | null, hard: number, heading = Math.PI / 2, white = true): void {
    this.jolt = { at: this.now, hard, heading };
    if (id) this.heat.set(id, white ? this.now : this.now - WHITE);
  }

  private ring(at: Spot, reach: number, color: string): void {
    this.rings.push({ since: this.now, at, reach, color, gaps: Array.from({ length: 14 }, () => Math.random()) });
  }

  /** Coins that jump out, bounce on the platform and blink out. */
  private fling(from: Spot, many: number): void {
    for (let index = 0; index < many; index++)
      this.coins.push({
        ...from, vx: between(-1.6, 1.6) * (0.4 + Math.random()), vy: between(2.4, 5.6), floor: between(-0.16, 0.08), spin: between(0, 6), age: 0,
        life: between(0.8, 1.7), size: between(0.04, 0.062), hops: 0,
      });
  }

  private shatter({ part, x, y, high }: Piece, hard: number): void {
    const { sparks } = this.kit();
    for (const share of [0.2, 0.5, 0.8]) sparks.shards(this.at({ x: x + between(-0.12, 0.12) * high, y: y + high * share }), Math.round((4 + high * 9) * hard), 0.08 + high * 0.1, CHIPS[part], 5.5 * hard + 1);
    sparks.sparks(this.at({ x, y: y + high / 2 }), Math.round(9 * hard), 10, ["#ffffff", CHIPS[part][1]]);
  }

  /** Jagged lines from the middle of a piece outwards. */
  private crack({ x, y, high }: Piece): Point[][] {
    return Array.from({ length: 4 }, (_, index) => {
      let angle = (index / 4) * Math.PI * 2 + between(-0.5, 0.5);
      const at = { x, y: y + high * 0.45 };
      return Array.from({ length: 5 }, (_, step) => {
        if (step) {
          angle += between(-0.8, 0.8);
          at.x += Math.cos(angle) * high * 0.11;
          at.y += Math.sin(angle) * high * 0.12;
        }
        return { ...at };
      });
    });
  }

  // ---- Every frame ------------------------------------------------------------------

  /** Moves on to a time, wherever it stands now. */
  update(now: number, delta: number, site: Site): void {
    this.site = site;
    // What was due is done at its own time, so that what follows from it is not late as well.
    for (let next = this.next(now); next; next = this.next(now)) {
      this.now = Math.max(this.now, next.at);
      next.run();
    }
    this.now = now;
    for (const [id, steps] of this.pieces) {
      while (steps.length > 1 && steps[1].at + (steps[1].over ? steps[1].move!.hits : 0) <= now) steps.shift();
      if (!steps[0].piece && steps.length === 1) this.pieces.delete(id);
    }
    this.coins = this.coins.filter((coin) => this.roll(coin, delta));
    this.rings = this.rings.filter(({ since }) => now < since + RING);
    if (this.rays && now > this.rays.until) this.rays = null;
    if (this.cracks && now > this.cracks.until) this.cracks = null;
  }

  /** The earliest of what is due: something that lands, or something that follows from it. */
  private next(now: number): { at: number; run: () => void } | null {
    let first: { at: number; run: () => void } | null = null;
    for (const one of this.due) if (one.at <= now && (!first || one.at < first.at)) first = one;
    for (const mote of this.motes) {
      const at = mote.since + lands(mote.way.turn);
      if (at > now || (first && first.at <= at)) continue;
      first = { at, run: () => {
        this.motes = this.motes.filter((one) => one !== mote);
        mote.ribbon?.lay(mote.way.to);
        if (mote.home) this.land(mote);
        else {
          const { sparks } = this.kit();
          sparks.nova(mote.way.to, 0.5, LIGHT[this.goal.kind]);
          sparks.sparks(mote.way.to, 6, 7, ["#ffffff", LIGHT[this.goal.kind]]);
        }
      } };
    }
    if (first) this.due = this.due.filter((one) => one !== first);
    return first;
  }

  private roll(coin: Coin, delta: number): boolean {
    coin.age += delta;
    if (coin.age >= coin.life) {
      if (coin.floor > -9) this.kit().sparks.stars(this.at(coin), 1, 0.02, GOLD[0]);
      return false;
    }
    if (coin.hops > 2) return true;
    coin.vy -= GRAVITY * delta;
    coin.x += coin.vx * delta;
    coin.y += coin.vy * delta;
    coin.spin += delta * 19;
    if (coin.y < coin.floor && coin.vy < 0) {
      coin.y = coin.floor;
      coin.vy *= -0.38;
      coin.vx *= 0.45;
      coin.hops++;
    }
    return true;
  }

  /** What there is of each piece now, and since when. */
  private current(): { piece: Piece; step: Step }[] {
    const { now } = this;
    return [...this.pieces.values()].flatMap((steps) => {
      const begun = steps.filter(({ at }) => at <= now);
      // The last one, and the one before it while that has not been hit.
      return begun.slice(begun.at(-1)?.over && begun.length > 1 ? -2 : -1).flatMap((step) => (step.piece ? [{ piece: step.piece, step }] : []));
    });
  }

  /** On the floor, behind everyone. */
  draw(context: CanvasRenderingContext2D): void {
    const { site: { x, y, size }, now, stage } = this;
    const landing = [...this.pieces.values()].every(([{ at, move }]) => move && now < at + move.hits);
    context.save();
    context.globalAlpha = landing ? 0.3 : 0.55;
    context.fillStyle = COLOR.ink;
    context.beginPath();
    context.ellipse(x, y - 0.025 * size, stage.shade * size, stage.shade * size * 0.36, 0, 0, Math.PI * 2);
    context.fill();
    context.globalAlpha = 1;
    for (const ring of this.rings) this.drawRing(context, ring);
    const { at, hard, heading } = this.jolt;
    const push = jolted(now - at) * hard * size;
    context.translate(x + Math.cos(heading) * push, y + Math.sin(heading) * push);
    context.imageSmoothingQuality = "high";
    const order = new Map(stage.pieces.map(({ id }, index) => [id, index]));
    for (const one of this.current().sort((a, b) => (order.get(a.piece.id) ?? -1) - (order.get(b.piece.id) ?? -1))) this.drawPiece(context, one.piece, one.step, size);
    if (this.rays) this.drawRays(context, this.rays, size);
    if (this.cracks) this.drawCracks(context, this.cracks.lines, size);
    for (const coin of this.coins) drawCoin(context, coin.x * size, -coin.y * size, coin.size * size, coin.hops > 2 ? 1.2 : coin.spin);
    context.restore();
  }

  /** In front of everyone: what is in the air, and the count. That gives way to a Doctor, unless it has just changed. */
  drawOver(context: CanvasRenderingContext2D, font: string, covered: (at: Point) => boolean): void {
    const { site: { size }, now } = this;
    const { sparks } = this.kit();
    if (now < this.pillar + 0.42) this.drawPillar(context);
    for (const mote of this.motes) {
      const age = now - mote.since;
      if (age < 0) continue;
      const head = along(mote.way, age);
      const color = LIGHT[this.goal.kind];
      mote.ribbon ??= sparks.ribbon(0.09, color, 0.24);
      mote.ribbon.lay(head);
      if (Math.random() < 0.4 * head.pulled) sparks.stars(head, 1, 0.08, color);
      if (this.goal.kind === "ursus") drawCoin(context, head.x, head.y, size * 0.085, age * mote.spin, age < WHITE);
      else sparks.crackle(context, head, size * 0.14, color);
    }
    if (!this.said) return;
    const { text, head } = this.said;
    const blow = Math.max(0, 1 - (now - this.knocked) / KNOCK);
    const high = size * 0.18;
    const place = this.at({ x: 0, y: head });
    if (!blow && covered(place)) return;
    context.save();
    context.font = `600 ${high}px ${font}`;
    // Beside the coins rather than over them.
    const { x, rim } = this.site;
    const half = context.measureText(text).width / 2 + high * 0.13;
    context.translate(place.x + (rim < x ? Math.max(0, rim + half - x) : Math.min(0, rim - half - x)), place.y - high * 0.5 * blow ** 2);
    context.scale(1 + 0.55 * blow ** 2, 1 + 0.55 * blow ** 2);
    context.textAlign = "center";
    context.textBaseline = "alphabetic";
    context.lineJoin = "round";
    context.strokeStyle = "#000000d0";
    context.lineWidth = high * 0.26;
    context.strokeText(text, 0, 0);
    context.fillStyle = blow > 0.25 ? LIGHT[this.goal.kind] : "#ffffff";
    context.fillText(text, 0, 0);
    context.restore();
  }

  private drawPiece(context: CanvasRenderingContext2D, piece: Piece, { at, move }: Step, size: number): void {
    const { now, world: { pictures } } = this;
    const url = artUrl("prop", piece.part);
    const { image, state } = pictures.get(url);
    if (state !== "ready") return;
    const age = now - at;
    const pose = { ...REST, ...move?.pose(age) };
    if (!this.leaving && (!move || age > move.hits + 0.5) && (piece.id === "chest" || piece.id === "tear") && restless(this.shown)) this.fret(pose);
    const high = piece.high * size;
    const wide = (high * image.naturalWidth) / image.naturalHeight;
    context.save();
    const falling = move && move.hits < 0.2 && age < move.hits && pose.tall > 1;
    if (falling) this.drawStreak(context, piece.x * size, -(piece.y + pose.y) * size - high * 0.6, wide * 0.5, size * 1.9, LIGHT[this.goal.kind]);
    context.translate((piece.x + pose.x) * size, -(piece.y + pose.y) * size);
    context.rotate((piece.turn ?? 0) + pose.turn);
    // What was thrown turns round its middle.
    context.scale((piece.flip ? -1 : 1) * pose.wide, pose.tall);
    const place = [-wide / 2, -high, wide, high * pose.drop] as const;
    if (piece.glow) [context.shadowColor, context.shadowBlur] = [`${piece.glow}90`, size * (0.42 + 0.08 * Math.sin(now * 2.3))];
    context.drawImage(image, ...place);
    context.shadowBlur = 0;
    const struck = now - (this.heat.get(piece.id) ?? -9);
    if (pose.white || struck < WHITE) {
      const white = pictures.shape(url, "#ffffff");
      if (white) context.drawImage(white, ...place);
    } else if (struck < COOL) {
      const glow = pictures.shape(url, LIGHT[this.goal.kind]);
      context.globalAlpha = 0.5 * (1 - struck / COOL) ** 2;
      context.globalCompositeOperation = "lighter";
      if (glow) context.drawImage(glow, ...place);
    }
    context.restore();
  }

  /** It will not keep still, since a reward is near. */
  private fret(pose: { turn: number; y: number }): void {
    const { turn, y, kick } = kicking(this.now, this.seed);
    pose.turn += turn;
    pose.y += y;
    if (!kick || kick === this.kicked) return;
    this.kicked = kick;
    const { sparks } = this.kit();
    if (this.goal.kind === "ursus") {
      sparks.sparks(this.at({ x: between(-0.2, 0.2), y: 0.4 }), 4, 6, ["#ffffff", ...GOLD], -Math.PI / 2, 0.9);
      sparks.shards(this.at({ x: between(-0.2, 0.2), y: 0.45 }), 2, 0.05, SNOW, 2.6);
      if (Math.random() < 0.3) this.fling({ x: 0, y: 0.4 }, 1);
    } else {
      sparks.sparks(this.at({ x: 0, y: this.tear() + 0.3 }), 4, 6, ["#ffffff", ICE[1]]);
      sparks.shards(this.at({ x: 0, y: this.tear() + 0.1 }), 3, 0.05, ICE, 2.6);
    }
    this.heat.set(this.goal.kind === "ursus" ? "chest" : "tear", this.now - WHITE);
  }

  /** The light that something drags behind it as it falls. */
  private drawStreak(context: CanvasRenderingContext2D, x: number, y: number, wide: number, long: number, color: string): void {
    const light = context.createLinearGradient(0, y, 0, y - long);
    light.addColorStop(0, "#ffffff");
    light.addColorStop(0.25, `${color}b0`);
    light.addColorStop(1, `${color}00`);
    context.save();
    context.globalCompositeOperation = "lighter";
    context.fillStyle = light;
    context.beginPath();
    context.moveTo(x - wide / 2, y);
    context.lineTo(x + wide / 2, y);
    context.lineTo(x + wide * 0.12, y - long * between(0.8, 1));
    context.lineTo(x - wide * 0.1, y - long * between(0.7, 0.95));
    context.fill();
    context.restore();
  }

  /** Light out of the open chest, in blades of uneven length that jump about. */
  private drawRays(context: CanvasRenderingContext2D, { since, until, lean }: { since: number; until: number; lean: number[] }, size: number): void {
    const { now } = this;
    const age = now - since;
    const thin = Math.max(0, 1 - age / (until - since)) ** 1.4;
    context.save();
    context.translate(MOUTH.x * size, -MOUTH.y * size);
    context.globalCompositeOperation = "lighter";
    lean.forEach((angle, index) => {
      const jump = Math.sin(Math.floor(now * 24) * 12.9 + index * 78.2) * 43758.5453;
      const long = size * (0.75 + 0.6 * (jump - Math.floor(jump))) * (age < 0.09 ? 1.7 : 1);
      const half = size * (0.03 + 0.035 * ((index * 5) % 3)) * thin * (age < 0.09 ? 1.8 : 1);
      const light = context.createLinearGradient(0, 0, 0, -long);
      light.addColorStop(0, "#fff6cfd0");
      light.addColorStop(0.3, "#ffc24a90");
      light.addColorStop(1, "#ffc24a00");
      context.save();
      context.rotate(angle);
      context.fillStyle = light;
      context.beginPath();
      context.moveTo(-half * 0.5, 0);
      context.lineTo(half * 0.5, 0);
      context.lineTo(half * 2, -long);
      context.lineTo(-half * 2, -long);
      context.fill();
      context.restore();
    });
    context.restore();
  }

  private drawCracks(context: CanvasRenderingContext2D, lines: Point[][], size: number): void {
    context.strokeStyle = "#ffffff";
    context.lineJoin = "miter";
    for (const line of lines) {
      line.forEach((point, index) => {
        if (!index) return;
        context.beginPath();
        context.moveTo(line[index - 1].x * size, -line[index - 1].y * size);
        context.lineTo(point.x * size, -point.y * size);
        context.lineWidth = Math.max(0.8, size * 0.022 * (1 - index / line.length));
        context.stroke();
      });
    }
  }

  /** A shock along the floor. It is in pieces from the start and thins out as it runs. */
  private drawRing(context: CanvasRenderingContext2D, { since, at, reach, color, gaps }: (typeof this.rings)[number]): void {
    const part = (this.now - since) / RING;
    const { x, y } = this.at(at);
    const radius = this.site.size * reach * (0.25 + 0.75 * (1 - (1 - part) ** 3));
    context.save();
    context.globalCompositeOperation = "lighter";
    context.fillStyle = part < 0.18 ? "#ffffff" : color;
    gaps.forEach((rough, index) => {
      if (rough < part) return;
      // A splinter that is thickest in its middle, and no two are as far out.
      const from = ((index + rough * 0.6) / gaps.length) * Math.PI * 2;
      const wide = ((0.35 + rough * 0.75) / gaps.length) * Math.PI * 2;
      const far = radius * (0.86 + 0.24 * ((rough * 7.3) % 1));
      const thick = this.site.size * 0.13 * (1 - part) * (0.4 + rough);
      context.beginPath();
      context.ellipse(x, y, far, far * 0.4, 0, from, from + wide);
      context.quadraticCurveTo(x + Math.cos(from + wide / 2) * (far - thick), y + Math.sin(from + wide / 2) * (far - thick) * 0.4, x + Math.cos(from) * far, y + Math.sin(from) * far * 0.4);
      context.fill();
    });
    context.restore();
  }

  /** The way the sword came, as light that breaks into threads. */
  private drawPillar(context: CanvasRenderingContext2D): void {
    const { size } = this.site;
    const { x, y } = this.at({ x: 0, y: 0.1 });
    const part = (this.now - this.pillar) / 0.42;
    context.save();
    context.globalCompositeOperation = "lighter";
    const long = size * 7;
    const light = context.createLinearGradient(0, y, 0, y - long);
    light.addColorStop(0, "#ffffff");
    light.addColorStop(0.2, "#ffe6a0");
    light.addColorStop(1, "#ffe6a000");
    context.fillStyle = light;
    if (part < 0.4) {
      // Widest where it struck, with edges that never keep still.
      const half = size * 0.2 * (1 - part * 2.2);
      const edge = [0, 0.06, 0.16, 0.3, 0.5, 0.72, 1].map((far) => ({ far, wide: half * (1 - far * 0.85) * between(0.55, 1.25) }));
      context.beginPath();
      context.moveTo(x, y + size * 0.12);
      for (const { far, wide } of edge) context.lineTo(x + wide, y - long * far);
      for (const { far, wide } of edge.reverse()) context.lineTo(x - wide * between(0.8, 1.1), y - long * far);
      context.fill();
    }
    for (const thread of [-0.16, -0.09, -0.02, 0.05, 0.11, 0.18]) {
      const thick = size * 0.024 * (1 - part) * between(0.5, 1.4);
      if (Math.random() > part * 0.8) context.fillRect(x + thread * size * (1 + part * 0.7), y - long * between(0.5, 1), thick, long * between(0.3, 0.6) * (1 - part * 0.5));
    }
    context.restore();
  }
}

type Change = { was: Landmark; next: Landmark; before: Stage; fresh: Piece[]; lost: Piece[] };

const same = (a: Piece, b?: Piece): boolean => b !== undefined && (Object.keys({ ...a, ...b }) as (keyof Piece)[]).every((key) => a[key] === b[key]);

/** A coin that turns over as it flies. */
function drawCoin(context: CanvasRenderingContext2D, x: number, y: number, radius: number, spin: number, white = false): void {
  const facing = Math.cos(spin);
  const tall = Math.max(0.2, Math.abs(facing));
  context.save();
  context.translate(x, y);
  context.rotate(spin * 0.23);
  const disc = (color: string, size: number, drop: number) => {
    context.fillStyle = color;
    context.beginPath();
    context.ellipse(0, drop, radius * size, radius * size * tall, 0, 0, Math.PI * 2);
    context.fill();
  };
  disc(white ? "#ffffff" : "#5a3408", 1.16, radius * 0.16);
  disc(white ? "#ffffff" : facing > 0.6 ? "#ffe98a" : "#f2b52e", 1, 0);
  if (!white) disc(facing > 0.6 ? "#fffbe0" : "#ffd65c", 0.55, -radius * 0.08);
  context.restore();
}
