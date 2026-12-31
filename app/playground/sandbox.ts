// The playground without its page: the two teams, what is in hand, and the fight that is shown or simulated.
import type { Closeup, Point } from "../play/camera.ts";
import { landmarksOf, STEPS, type Landmark } from "../play/landmarks.ts";
import type { Drag, Guest, PropSelection, Selection, Show } from "../play/session.ts";
import { isSuit } from "../../lib/game/blacksteel.ts";
import { Fight, STEP, type Fighter, type Side } from "../../lib/game/combat.ts";
import { guestPlace, type Gatherer } from "../../lib/game/corners.ts";
import { newDoctor } from "../../lib/game/doctors.ts";
import type { OwnedUnit } from "../../lib/game/game.ts";
import { itemName, tierOf } from "../../lib/game/items.ts";
import { browserStore, cleanName, readComps, sameName, suggestName, withComp, type Comp, type Store } from "../../lib/comps.ts";
import { ITEMS_PER_UNIT, SHARDS, START_HEALTH } from "../../lib/game/rules.ts";
import { unitDef } from "../../lib/game/set.ts";
import { laid, type Laid } from "../../lib/game/stones.ts";
import { chestAt } from "../../lib/game/ursus.ts";
import { Field, Trial, type Parts, type Purse, type Score, type Seat } from "../../lib/playground.ts";
import { POSE_BY_ID, readPoses, REPEAT, writePoses } from "./poses.ts";

/** How far the pointer goes in pixels before a press is more than a click. */
const SLACK = 5;
/** Milliseconds of each frame that simulated fights may take. */
const SHARE = 10;
/** Milliseconds between two looks at the numbers of a fight. */
const BEAT = 120;
const MOST_UNDONE = 50;
/** How far the arena can be enlarged. */
const CLOSEST = 6;

/** What each origin gathers. */
export const GATHERS: Record<Gatherer, keyof Purse> = { ursus: "infamy", karlan: "shards", kazimierz: "glory" };
/** How much comes at once when a step is shown: about what one good fight brings. */
const GAIN: Record<Gatherer, number> = { ursus: 4, karlan: 7, kazimierz: 14 };

/** Doctors who can come to look at the blue team, as other players do in a match. */
const CROWD = ["Doctor Kal", "Penance", "Rosa", "Mountain", "Blaze", "Texas", "Saga"];
export const MOST_DOCTORS = CROWD.length;

export const SPEEDS = [1, 2, 4] as const;
export type Size = { width: number; height: number };
export type Speed = (typeof SPEEDS)[number];
/** What is taken from the library. */
export type Taken = { kind: "unit"; id: string } | { kind: "item"; parts: Parts };
/** Where something is let go: over a tile, over a unit, or neither. */
export type Target = { seat?: Seat | null; uid?: number | null };

export class Sandbox implements Show {
  plan: Field;
  /** Which side a click adds to. */
  side: Side = 0;
  panel: "teams" | "results" = "teams";
  /** Why something did not work. */
  note: string | null = null;
  problem: string | null = null;
  fight: Fight | null = null;
  paused = false;
  speed: Speed = 1;
  /** Simulated fights still to come. */
  left = 0;
  score: Score | null = null;
  /** How often blue won before the last change. */
  before: number | null = null;
  /** The item in hand. */
  parts: Parts | null = null;
  /** The saved teams, the newest first. */
  comps: Comp[];
  /** The one removed last, and its place among them. */
  dropped: { comp: Comp; index: number } | null = null;

  artMissing = false;
  readonly atHome = true;
  readonly arena = "rhodes";
  private readonly crowd = CROWD.map((name, index) => ({ id: index + 2, name, doctor: newDoctor() }));
  readonly verdict = null;
  readonly me = { items: [], augments: [] };
  readonly focus = "board";
  closeup: Closeup | null = null;
  drag: Drag | null = null;
  selection: Selection | null = null;
  readonly game: Show["game"];

  private trial: Trial | null = null;
  /** What has been put on fielded units by hand, and to whom it is told so that a link can show the same. */
  private readonly poses = new Map<number, Set<string>>();
  private readonly tell: (poses: string) => void;
  /** Seconds since what only flares up was last shown. */
  private flared = 0;
  /** The fight is only there to look at, and nobody in it moves. */
  still = false;
  private inside = false;
  /** What is shown again, as it stood before. */
  private earlier: Landmark[] = [];
  private suited: Fighter[] | null = null;
  private carryOver = 0;
  private past: string[] = [];
  private boards: [(OwnedUnit | null)[], (OwnedUnit | null)[]];
  private revision = 0;
  private beats = 0;
  private beatAt = 0;
  private listeners = new Set<() => void>();
  private readonly save: (link: string) => void;
  private readonly random: () => number;
  private readonly store: Store;
  /** The name each side's team was last saved or loaded under. */
  private names: [string | null, string | null] = [null, null];

  /** `link` is what `save` was last given. */
  constructor(link: string, save: (link: string) => void, random = Math.random, store = browserStore, tell: (poses: string) => void = () => {}) {
    this.tell = tell;
    this.plan = Field.decode(link) ?? new Field();
    this.boards = [this.plan.lineup(0), this.plan.lineup(1)];
    this.save = save;
    this.random = random;
    this.store = store;
    this.comps = readComps(store.read());
    const phase = () => (!this.fight ? "planning" : this.fight.result ? "aftermath" : "combat");
    this.game = {
      get phase() {
        return phase();
      },
      carousel: null,
      elapsed: 0,
      players: this.crowd,
      tick: (delta) => this.tick(delta),
      matchOf: () => ({ match: { fight: this.fight }, side: 0 }),
    };
  }

  // ---- For React ------------------------------------------------------------

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  snapshot = () => this.revision;
  /** The same for what also follows a running fight. */
  beat = () => this.revision + this.beats;

  notify = () => {
    this.revision++;
    for (const listener of this.listeners) listener();
  };

  fail = (text: string) => {
    this.problem = text;
    this.notify();
  };

  // ---- For the scene --------------------------------------------------------

  get viewed() {
    return { id: 0, board: this.boards[0], bench: [], orbs: [], items: [], augments: this.plan.teams[0].augments };
  }

  get across() {
    return { board: this.boards[1], augments: this.plan.teams[1].augments };
  }

  get stones(): Laid[] {
    return ([0, 1] as const).flatMap((side) => this.plan.stones(side).map((stone) => laid(stone, side === 1)));
  }

  get doctors(): Guest[] {
    return this.crowd.filter(({ doctor }) => doctor.host !== null).map((player) => ({ player, health: START_HEALTH, rival: false, mine: false, visitor: true }));
  }

  /** Has this many Doctors look at the blue team. */
  invite(count: number): void {
    const taken = this.doctors.map(({ player }) => player.doctor.at);
    this.crowd.forEach(({ doctor }, index) => {
      if (index >= count) doctor.host = null;
      else if (doctor.host === null) {
        Object.assign(doctor, { at: guestPlace(this.plan.fielded(0), taken), goal: null, host: this.viewed.id });
        taken.push(doctor.at);
      }
    });
    this.notify();
  }

  /** Both teams' suits, worked out anew only when a team has changed. */
  get suits(): Fighter[] {
    if (this.fight) return [];
    return (this.suited ??= this.plan.fight(1).fighters.filter(isSuit));
  }

  /** What both teams have gathered. All chests that this much opens are open, and every milestone it reaches was passed up. */
  get landmarks(): Landmark[] {
    return ([0, 1] as const).flatMap((side) => this.gathered(side, this.plan.teams[side]));
  }

  private gathered(side: Side, { glory, infamy, shards }: Purse): Landmark[] {
    let chests = 0;
    while (infamy >= chestAt(chests).need) chests++;
    const milestone = Math.min(SHARDS.length - 1, SHARDS.filter(({ need }) => shards >= need).length);
    return landmarksOf({ board: this.boards[side], glory, infamy, chests, shards, milestone, lmd: 0 }, side, side === 1);
  }

  /** Shows how one side's count gets to an amount, as often as it is asked for, and leaves it at that. All is spent for 0. */
  reach(side: Side, kind: Gatherer, to: number): void {
    const key = GATHERS[kind];
    const had = this.plan.teams[side][key];
    // Something has to be there before it can go.
    const from = to ? to - GAIN[kind] : had >= STEPS[kind][2] ? had : STEPS[kind][3];
    this.edit((field) => field.set(side, { [key]: to }));
    this.earlier = this.gathered(side, { ...this.plan.teams[side], [key]: from }).filter((one) => one.kind === kind);
  }

  again = (): Landmark[] => this.earlier.splice(0);

  get rate(): number {
    return this.game.phase !== "combat" ? 1 : this.paused ? 0 : this.speed;
  }

  poll = () => {
    if (this.game.phase !== "combat" || performance.now() - this.beatAt < BEAT) return;
    this.beatAt = performance.now();
    this.beats++;
    for (const listener of this.listeners) listener();
  };

  wears = (uid: number): boolean => this.parts !== null && this.plan.canEquip(uid, this.parts);

  private tick(delta: number): void {
    if (this.left) this.work();
    const { fight } = this;
    if (!fight || fight.result) return;
    this.keepUp(fight, delta);
    if (this.still) return;
    for (this.carryOver += delta; this.carryOver >= STEP && !fight.result; this.carryOver -= STEP) fight.step();
    if (fight.result) this.notify();
  }

  private work(): void {
    for (const until = performance.now() + SHARE; this.left && performance.now() < until; this.left--) this.trial!.run(1);
    this.score = this.trial!.score;
    this.notify();
  }

  // ---- A closer look --------------------------------------------------------

  /** Enlarges the arena by a factor, where a point stays in place. `size` is the arena's on the page. */
  zoom(factor: number, { x, y }: Point, size: Size): void {
    const was = this.closeup ?? { by: 1, x: 0, y: 0 };
    const by = Math.min(CLOSEST, was.by * factor);
    this.look({ by, x: x - ((x - was.x) * by) / was.by, y: y - ((y - was.y) * by) / was.by }, size);
  }

  pan(x: number, y: number, size: Size): void {
    const { closeup } = this;
    if (closeup) this.look({ by: closeup.by, x: closeup.x + x, y: closeup.y + y }, size);
  }

  /** All of the arena again. */
  unzoom(): void {
    this.letBe();
    this.closeup = null;
    this.notify();
  }

  /** The card of a prop would no longer be beside it. */
  private letBe(): void {
    if (this.selection?.kind === "prop") this.selection = null;
  }

  private look({ by, x, y }: Closeup, { width, height }: Size): void {
    const within = (value: number, size: number) => Math.max(size * (1 - by), Math.min(0, value));
    this.letBe();
    this.closeup = by > 1.001 ? { by, x: within(x, width), y: within(y, height) } : null;
    this.notify();
  }

  // ---- Changes --------------------------------------------------------------

  /** Everything that changes the teams goes through here. It ends the fight, since the teams are no longer those that fight. */
  edit(change: (field: Field) => void): void {
    const was = this.plan.encode();
    change(this.plan);
    this.note = null;
    if (this.plan.encode() !== was) {
      this.past = [...this.past.slice(1 - MOST_UNDONE), was];
      this.changed();
    }
    this.notify();
  }

  get undoable(): boolean {
    return this.past.length > 0;
  }

  undo(): void {
    const was = this.past.pop();
    if (was === undefined) return;
    this.plan = Field.decode(was)!;
    this.changed();
    this.notify();
  }

  /** Both teams of another link. A broken one changes nothing. */
  open(link: string): void {
    const field = Field.decode(link);
    if (!field) return;
    this.past.push(this.plan.encode());
    this.plan = field;
    this.names = [null, null];
    this.changed();
    this.notify();
  }

  private changed(): void {
    this.fight = this.suited = null;
    this.drain();
    this.panel = "teams";
    if (this.score) this.before = this.score.wins[0] / this.score.fights;
    this.trial = this.score = null;
    this.left = 0;
    this.boards = [this.plan.lineup(0), this.plan.lineup(1)];
    if (this.selected === null && this.selection?.kind !== "prop") this.selection = null;
    this.save(this.plan.encode());
  }

  swap(): void {
    this.names.reverse();
    this.edit((field) => field.swap());
  }

  copy(from: Side, to: Side): void {
    this.names[to] = this.names[from];
    this.edit((field) => field.copy(from, to));
  }

  clear(side: Side): void {
    this.names[side] = null;
    this.edit((field) => field.clear(side));
  }

  // ---- Saved teams ----------------------------------------------------------

  /** The name of the saved team that a side fields just as it was saved. */
  savedAs(side: Side): string | null {
    const team = this.plan.pack(side);
    const alike = this.comps.filter((comp) => comp.team === team);
    return (alike.find(({ name }) => name === this.names[side]) ?? alike[0])?.name ?? null;
  }

  /** What to call a side's team when it is saved: as before, or after its traits. */
  nameFor(side: Side): string {
    return this.names[side] ?? suggestName(this.plan.fielded(side));
  }

  /** Whether a team of that name would be replaced. */
  taken(name: string): boolean {
    return this.comps.some((comp) => sameName(comp.name, cleanName(name)));
  }

  /** Saves a side's team. False if it was not. */
  keep(side: Side, called: string): boolean {
    const name = cleanName(called);
    if (!name || !this.plan.fielded(side).length || !this.rewrite((comps) => withComp(comps, { name, team: this.plan.pack(side) }))) return false;
    this.names[side] = name;
    this.dropped = null;
    this.say(null);
    return true;
  }

  /** Puts a saved team on the chosen side. */
  load(name: string): void {
    const { side } = this;
    const comp = this.comps.find((one) => one.name === name);
    if (!comp) return;
    this.edit((field) => field.unpack(comp.team, side));
    this.names[side] = name;
    this.select(null);
  }

  forget(name: string): void {
    this.reread();
    const index = this.comps.findIndex((comp) => comp.name === name);
    const comp = this.comps[index];
    if (!comp || !this.rewrite((comps) => comps.filter((one) => one.name !== name))) return;
    this.dropped = { comp, index };
    this.notify();
  }

  putBack(): void {
    const { dropped } = this;
    if (!dropped || !this.rewrite((comps) => comps.filter(({ name }) => !sameName(name, dropped.comp.name)).toSpliced(dropped.index, 0, dropped.comp))) return;
    this.dropped = null;
    this.notify();
  }

  /** Looks what is saved by now. Another tab may have saved something. */
  reread(): void {
    this.comps = readComps(this.store.read());
    this.notify();
  }

  private rewrite(change: (comps: Comp[]) => Comp[]): boolean {
    const comps = change(readComps(this.store.read()));
    const done = this.store.write(JSON.stringify(comps));
    if (done) this.comps = comps;
    else this.say("The browser did not allow saving. Copy the link instead.");
    return done;
  }

  // ---- Clicks ---------------------------------------------------------------

  /** The selected unit's uid. */
  get selected(): number | null {
    const uid = this.selection?.kind === "unit" ? this.selection.uid : null;
    return uid !== null && this.plan.unit(uid) ? uid : null;
  }

  select(uid: number | null): void {
    this.selection = uid === null ? null : { kind: "unit", uid };
    this.note = null;
    this.notify();
  }

  /** Asks what stands in a corner of the platform. */
  inspect(prop: PropSelection): void {
    this.selection = prop;
    this.note = null;
    this.notify();
  }

  ignore = (): void => this.select(null);

  show(panel: Sandbox["panel"]): void {
    this.panel = panel;
    this.select(null);
  }

  choose(side: Side): void {
    this.side = side;
    this.notify();
  }

  /** Adds a unit to the chosen side, on a tile if one is given. */
  put(id: string, seat?: Seat): void {
    let uid: number | null = null;
    this.edit((field) => (uid = field.add(id, seat?.side ?? this.side, seat?.index)));
    if (uid === null) return this.say("That side has no free tile left.");
    this.select(uid);
  }

  /** Gives an item to a unit, the selected one unless told otherwise. */
  give(parts: Parts, uid = this.selected): void {
    if (uid === null) return this.say("Select a unit to give it an item.");
    const unit = this.plan.unit(uid);
    if (!unit) return;
    if (!this.plan.canEquip(uid, parts)) {
      const { name } = unitDef(unit.id);
      if (tierOf({ parts }) === 3 && unit.items.some((item) => tierOf(item) === 3)) return this.say(`${name} holds a Mark III already.`);
      return this.say(unit.items.length >= ITEMS_PER_UNIT ? `${name} holds ${ITEMS_PER_UNIT} items already.` : `${name} cannot hold ${itemName({ parts })}.`);
    }
    this.edit((field) => field.equip(uid, parts));
  }

  private say(text: string | null): void {
    this.note = text;
    this.notify();
  }

  // ---- Dragging -------------------------------------------------------------

  /** Takes up a fielded unit or a stone. In a fight that only selects it. */
  lift(uid: number, x: number, y: number): void {
    const stone = this.stones.find((one) => one.uid === uid);
    this.select(stone ? null : uid);
    if (this.fight) return;
    this.drag = { kind: "unit", uid, spot: { area: "board", index: stone?.tile ?? this.plan.seatOf(uid)!.index }, from: { x, y }, moved: false, x, y };
    this.inside = true;
    this.notify();
  }

  /** Takes up something from the library. */
  hold(what: Taken, x: number, y: number): void {
    this.note = null;
    this.parts = what.kind === "item" ? what.parts : null;
    this.drag = what.kind === "item" ? { kind: "item", itemUid: 0, x, y } : { kind: "card", slot: 0, id: what.id, out: false, x, y };
    this.inside = false;
    this.notify();
  }

  /** `inside` tells whether the pointer is over the arena. */
  carry(x: number, y: number, inside: boolean): void {
    const { drag } = this;
    if (!drag) return;
    Object.assign(drag, { x, y });
    if (drag.kind === "unit" && Math.hypot(x - drag.from.x, y - drag.from.y) > SLACK) drag.moved = true;
    if (drag.kind === "card") drag.out = inside;
    if (inside === this.inside) return;
    this.inside = inside;
    this.notify();
  }

  drop({ seat, uid }: Target): void {
    const { drag, parts, inside } = this;
    this.letGo();
    if (drag?.kind === "card" && seat) this.put(drag.id, seat);
    if (drag?.kind === "item" && parts && uid != null) this.give(parts, uid);
    if (drag?.kind !== "unit" || !drag.moved) return;
    if (this.plan.stone(drag.uid)) {
      if (seat) this.edit((field) => field.moveStone(drag.uid, seat));
    } else if (seat) this.edit((field) => field.move(drag.uid, seat));
    else if (!inside) this.edit((field) => field.remove(drag.uid));
  }

  letGo(): void {
    this.drag = this.parts = null;
    this.notify();
  }

  // ---- Fights ---------------------------------------------------------------

  /** Whether both sides have someone. */
  get ready(): boolean {
    return this.plan.fielded(0).length > 0 && this.plan.fielded(1).length > 0;
  }

  private seed = () => Math.floor(this.random() * 2 ** 31);

  /** Starts a fight from its beginning, a new one unless given the number of one that was. */
  begin(seed?: number): void {
    if (!this.ready) return;
    this.drain();
    this.left = 0;
    this.fight = this.plan.fight(seed ?? this.seed());
    this.carryOver = 0;
    this.paused = false;
    this.selection = this.note = null;
    this.panel = "results";
    this.notify();
  }

  replay(): void {
    if (this.fight) this.begin(this.fight.setup.seed);
  }

  /** Back to the teams as they were before the fight. */
  stop(): void {
    this.fight = null;
    this.drain();
    this.paused = false;
    this.panel = "teams";
    this.notify();
  }

  // ---- Poses ----------------------------------------------------------------

  /** Everyone on the board, the red side first, as an address counts them. */
  private get lined(): number[] {
    return ([1, 0] as const).flatMap((side) => this.plan.lineup(side).flatMap((unit) => unit?.uid ?? []));
  }

  posed(uid: number): ReadonlySet<string> {
    return this.poses.get(uid) ?? new Set();
  }

  /** Puts something on a unit, or takes it off again. Without a fight, one begins in which everyone stands still. */
  pose(uid: number, id: string, tells = true): void {
    const pose = POSE_BY_ID.get(id);
    if (!pose || !this.plan.unit(uid)) return;
    if (!this.fight || this.fight.result) this.stage();
    const has = this.poses.get(uid) ?? new Set();
    this.poses.set(uid, has);
    const one = this.fight!.fighters.find((fighter) => fighter.uid === uid);
    if (!has.delete(id)) {
      has.add(id);
      this.flared = Infinity;
    } else if (one) pose.lift(this.fight!, one);
    if (tells) this.tell(writePoses(this.lined.map((other) => [...this.posed(other)])));
    if (this.still && [...this.poses.values()].every(({ size }) => !size)) this.stop();
    else this.notify();
  }

  /** The poses of an address, which stays as it is. */
  strike(text: string | null): void {
    const wanted = readPoses(text);
    const lined = this.lined;
    wanted.forEach((ids, index) => ids.forEach((id) => index in lined && this.pose(lined[index], id, false)));
  }

  private stage(): void {
    this.left = 0;
    this.fight = this.plan.fight(1);
    // A fight that one side has no one for would be over at once.
    if (this.ready) this.fight.step();
    this.still = true;
    this.paused = false;
    this.flared = Infinity;
  }

  private keepUp(fight: Fight, delta: number): void {
    if (!this.poses.size) return;
    this.flared += delta;
    const fresh = this.flared >= REPEAT;
    if (fresh) this.flared = 0;
    for (const [uid, ids] of this.poses) {
      const one = fight.fighters.find((fighter) => fighter.uid === uid);
      if (one?.alive) for (const id of ids) POSE_BY_ID.get(id)!.put(fight, one, fresh);
    }
  }

  private drain(): void {
    if (this.poses.size) this.tell("");
    this.poses.clear();
    this.still = false;
  }

  togglePause(): void {
    this.paused = !this.paused;
    this.notify();
  }

  setSpeed(speed: Speed): void {
    this.speed = speed;
    this.notify();
  }

  /** Works out this many fights unseen, on top of those the same teams have had. */
  simulate(fights: number): void {
    if (!this.ready) return;
    this.fight = null;
    this.trial ??= new Trial(this.plan, this.seed());
    this.left += fights;
    this.panel = "results";
    this.selection = this.note = null;
    this.notify();
  }
}
