// Draws the board. Three stacked canvases: the floor, the sprites and the bars.
import { sizeOf } from "@/lib/game/augments/fight";
import { BUILTIN, BY_ROLE } from "@/lib/effects/builtin";
import type { Quad } from "@/lib/effects/data";
import { FLARES, LASTING, STATUS_PACK, type Flare, type Lasting } from "@/lib/effects/status";
import { recipeOf, type Moves } from "@/lib/effects/recipes";
import { LIFT, TILT, type Playing, type Pose } from "@/lib/effects/simulate";
import type { Cue, Fight, Fighter, Move, Side } from "@/lib/game/combat";
import { PLAIN, type SkillClips, type Step } from "@/lib/game/timing";
import { isSuit } from "@/lib/game/blacksteel";
import { MOVE_TIME, unitStats } from "@/lib/game/combat";
import type { CarouselOption, Orb, OwnedUnit, Spot } from "@/lib/game/game";
import { arenaAt, BOARD_SIZE, COLS, HALF_ROWS, hexAt, placeOf, ROW_GAP, ROWS, toArena, type Hex, type Place } from "@/lib/game/hex";
import type { Laid } from "@/lib/game/stones";
import type { Boon } from "@/lib/game/trait-kit";
import type { Stir } from "@/lib/game/status";
import { lookOf } from "@/lib/game/choices";
import { traitsOf, type Item } from "@/lib/game/items";
import { BENCH_SIZE, START_HEALTH } from "@/lib/game/rules";
import { FURNACE } from "@/lib/game/kazdel";
import { noteRoom } from "@/lib/game/echoes";
import { across, HOME, RING, ringPlace, SHOT } from "@/lib/game/doctors";
import { plot } from "@/lib/game/origins";
import { arrivesAs, isEvolved } from "@/lib/game/heroes";
import { baseOf, evolutionOf, formsOf, TRAIT_BY_ID, UNIT_BY_ID, unitDef } from "@/lib/game/set";
import { finaleOf } from "@/lib/game/skills";
import { countTraits } from "@/lib/game/traits";
import { traitIcon } from "@/lib/art";
import { nearestBody, REACH, type Body } from "./aim";
import { BENCH_ROW, Camera, shopHeight, TOP, type Closeup, type Framing, type Point } from "./camera";
import { EffectRenderer, type Lens } from "./effects";
import { drawCrown, drawEmpathy } from "./despot";
import { drawEmblem, EMBLEM_REACH } from "./emblem";
import { drawRuins, mend, type Ruin } from "./ruin";
import { darkness, drawBlade, drawDark, drawField, drawStone, reachOf, shaking, type Blade, type Dark } from "./finale";
import { drawFurnace, furnaces } from "./furnace";
import { sitesFor, type Landmark } from "./landmarks";
import { covers, Gait, LANDS, LEAPS, PICTURE, TALL } from "./doctor";
import { caught, holdingsOf, raised, stripped, turned, type Catch, type Holdings, type Raise } from "./haul";
import { Pace } from "./pace";
import { BAR, COLOR, COST_COLOR, METAL, ORB_COLOR } from "./palette";
import { Pictures } from "./pictures";
import { drawPillar, drawRings, drawStars, GATHER, lastOf, swelling, whiteness } from "./rise";
import { takeStep } from "./run";
import { drawStand, inside, standsFor } from "./savings";
import type { Anchor, Guest, PropSelection, Show } from "./session";
import { Prop, type Ways } from "./props";
import { drawProjector, PROJECTOR, projectorSize, rowFrom } from "./projector";
import { between, Sparks, type Ribbon } from "./sparks";
import { drawSign, FLAT, risen, SIGN, signOf, type Sign } from "./signs";
import { SpriteRenderer, STANDARD_HEIGHT, type SpriteModel, type View } from "./spine";
import { BENCH_GAP, Stage } from "./stage";
import { drawLargeStone, drawReach, STONE_TALL, type Seen } from "./stones";
import { glowOf } from "./tiles";

/** How far health bars lean, in width for each unit of height. */
const SLANT = 0.35;
/** Seconds a unit takes to turn round. */
const TURN = 0.26;
/** Rows of the floor are this many tiles deep. */
const ROW = 0.866;
/** A target closer than this stands beside whoever shoots, and how far a weapon then reaches, in tiles. */
const BESIDE = 1.3;
const SHORT = 0.3;
/** What helps someone flares up when it grows by this share at once, and then not again for this many seconds. */
const FLARING = { least: 0.1, rest: 3 };
/** How far apart symbols on the floor stand, in tiles, and how far in front of the feet, in rows. */
const MARKS = { apart: 0.36, before: 0.16 };
/** Seconds between two pulses of our own ring, which stands in for a lasting effect that was not imported. */
const PULSE = 0.8;
/** Seconds after someone is crowned that its SP breaks out, and how wide the crown is at each level of Ursus, in tiles. */
const REAVES = 0.35;
const CROWN = [0.36, 0.4, 0.42, 0.47];
/** Seconds that the strength of someone who fell takes to reach an heir. */
const LEGACY = 0.45;
/** How long a repeating effect lasts when it stands for one blow, in seconds. */
const BRIEF = 0.8;
/** Seconds a unit holds its last pose. A fight may start its next action a step later, and it should not relax in between. */
const HOLD = 0.1;
/**
 * Units cross tiles in fights with their walking sprite, which is seen from the front and mostly comes without
 * the weapon. Its clip is a stroll, so it plays faster, though the ground still passes quicker than the feet.
 * `turn` is the seconds it takes to swap.
 */
const JOG = { rate: 3, turn: 0.12 };
/** How long a line to a target stays once the blow has landed. */
const LINGER = 0.35;
/** Where someone called by a skill stands, in tiles, and the seconds they take to come and go. */
const SUMMON = { beside: 0.55, behind: 0.18, fade: 0.3 };
/** The game's own band between two places: its length in tiles, how far it reaches past them here, and its size. */
const LINK = { length: 7, past: 0.8, scale: 0.7 };
/** Heights effects aim for, in tiles up the screen. */
const CHEST = 0.42;
/** How high a Doctor's shot flies over the board, in tiles. */
const ARC = 0.9;
/** What lights up a Doctor who is hit. */
const HURT = [1, 0.45, 0.3];
/** How far beside its victim someone is seen, in tiles, and the seconds one who is out of sight stays seen. */
const DASH = { beside: 0.6, seen: 0.22 };
/** The stones of a full board go off from its middle outwards, over this many seconds, and this large each. */
const BLAST = { over: 0.35, scale: 0.6 };
/** A whirlpool fades and swells, so a second one swells this many seconds later and it never closes. */
const SWELL = 1.25;
/** Seconds a unit takes to grow in its finale. */
const GROW = 0.8;
const FROZEN = [0.45, 0.58, 0.85];
/** Whoever fell and may stand up again. */
const BROKEN = [0.34, 0.4, 0.38];
/** The beast Sui is drawn for a whole screen. Its bar floats above its head, below the tail. */
const GIANT = { sprite: "npc-sui-beast", scale: 0.52, head: 0.78, bar: 1.8 };
/** The feet of a unit in hand are this far below the pointer, in tiles, and it catches up with it this fast. */
const HAND = { below: 0.15, rise: 0.3, speed: 28 };
/** How fast the places for a unit in hand light up. */
const LIGHTING = 9;
/** Seconds that loot takes to its place, between two pieces, and until a unit has come out of the light. */
const HAUL = { time: 0.5, next: 0.07, out: 0.12 };
/** Loot from a chest: seconds in the air and between two of them, how high they go, and how long they wait for it to open. */
const TOSSED = { time: 0.44, next: 0.06, high: 1.5, patience: 3 };
/** Gold strikes the Doctor: seconds until it is at full height, starts to thin and is gone, and its height in tiles. */
const BEAM = { up: 0.034, thins: 0.12, time: 0.32, whip: 0.62, high: 3 };
/** A unit without a deploy clip drops onto its tile: from how high, and for how long. The clips take as long to land. */
const FALL = { high: 1.7, time: 0.3 };
/** Seconds until a trait's sign shows, which lets the unit that made it land, between two traits, and between two units. */
const WAKE = { after: 0.45, next: 0.35, unit: 0.05 };
/** Numbers over a fight stay in the background: how long they last, in seconds, and how far they rise, in tiles. */
const COUNT = { time: 0.65, rise: 0.26 };
const NOTICE = { time: 0.9, rise: 0.42 };
/** Colours for our own effects. */
const TINT: Record<"physical" | "arts" | "heal" | "guard" | "rise", Quad> = {
  physical: [1, 0.62, 0.2, 1],
  arts: [0.55, 0.32, 1, 1],
  heal: [0.25, 1, 0.42, 1],
  guard: [0.25, 0.62, 1, 1],
  rise: [1, 0.34, 0.16, 1],
};

const quadOf = (color: string): Quad => {
  const value = parseInt(color.slice(1), 16);
  return [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255, 1];
};

/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
type Puppet = { model: SpriteModel; skeleton: any; state: any; clip: string; /** The end of its weapon. */ muzzle: any };

/** Where in a clip an action begins, and how fast it plays. */
type Beat = Pick<Step, "from" | "rate">;
/** Goes after a unit, or straight to a place on the board. */
type Flight = { playing: Playing; from: Point; height: number; target: Actor | null; to: Point; start: number; time: number };

type Actor = {
  key: string;
  sprite: string;
  color: string;
  enemy: boolean;
  star: number;
  /** What its owner's augments make of its size. */
  size: number;
  /** Time stands still for it until then. */
  frozenUntil: number;
  /** Walks until then although it is using its skill. */
  stridesUntil: number;
  /** Whom it is seen beside, away from its tile, and since when. */
  dashed: { to: Actor; since: number } | null;
  /** Board position: X in tiles from the centre, Y in rows. */
  at: Point;
  walk: { from: Point; to: Point; start: number; time: number } | null;
  facing: 1 | -1;
  puppets: Partial<Record<View, Puppet>>;
  /** The side being shown, and the turn towards another one. */
  view: "battle" | "back";
  /** What it was last posed as. */
  posed: Puppet | null;
  turn: { to: "battle" | "back"; start: number } | null;
  walkingUntil: number;
  /** How fast its legs go: twice as fast in overtime. */
  tempo: number;
  /** Whether it is on its way somewhere, and since when. */
  jog: { on: boolean; since: number };
  stunnedUntil: number;
  /** Clips of a skill that are still to come, and when the skill began and ends. */
  script: { steps: Step[]; start: number; end: number } | null;
  /** The clips of the stance it is in. */
  stance: SkillClips | null;
  /** When it ran out of things to do. */
  restingSince: number | null;
  /** Faces the viewer until then, for a clip that its back view lacks. */
  frontUntil: number;
  diedAt: number | null;
  /** Since when its finale has made it larger, and how many times. */
  grown: { since: number; times: number } | null;
  /** Until when someone who fell lies there and may stand up again. */
  liesUntil: number;
  alpha: number;
  items: Item[];
  /** What is seen to be on it: a running effect, or when our own ring last pulsed in its place. */
  under: Map<Lasting, { playing: Playing | null; pulsed: number }>;
  /** How strong each thing that helps it was, and when that last flared up. */
  helped: Map<Flare, { amount: number; at: number }>;
  /** The share by which it needs more SP than it would. */
  reaved: number;
  bars: Record<"hp" | "maxHp" | "shield" | "sp" | "maxSp" | "rounds" | "magazine" | "notes" | "room", number> | null;
  spot: Spot | null;
  fighterId: number | null;
  /** Counts blows, for skills whose blows look different. */
  cuts: number;
  /** Whether its attack fires what a magazine holds. */
  loaded: boolean;
  uid: number;
  option: CarouselOption | null;
  /** Has just been fielded, and has yet to show it. */
  arriving: boolean;
  /** When it was fielded, whether it has to be dropped onto its tile, and when it came out of loot. */
  arrivedAt: number;
  drops: boolean;
  hatchedAt: number;
  seen: boolean;
};

/** The shots of a finished fight on their way to the losers' Doctors. */
type Volley = { fight: Fight; left: boolean; landed: boolean; flights: { playing: Playing; from: Point; to: number }[] };

type Popup = { at: Point; lift: number; text: string; color: string; size: number; born: number; /** A number of a fight, of which there are many. */ minor?: boolean; /** What loot gave. */ gold?: number };

/** `bend` is how far it strays from the straight way, as a share of it. */
type Going = { from: Point; since: number; bend: number; ribbon: Ribbon | null };
/** A light in the colour of a unit's cost, on its way to where the unit belongs. */
type UnitTrip = Going & { to: Spot; uid: number; was: number; color: string };
/** The same, or an item for the Doctor of someone being watched. */
type Trip = UnitTrip | (Going & { to: "doctor"; item: Item });
/** A unit starring up. Until the strike it looks as it did before. */
type Rising = Pick<Raise, "uid" | "spot" | "was" | "star"> & { /** Who it still is until it is struck. */ form?: string; since: number; strikes: number; struck: boolean; copies: Going[] };
type Waking = { sign: Sign; trait: string; since: number; uids: number[]; lit: boolean };

export class Scene {
  private renderer: SpriteRenderer;
  private ground: CanvasRenderingContext2D;
  private overlay: CanvasRenderingContext2D;
  private camera = new Camera();
  private pictures = new Pictures();
  /** The same view, never enlarged. The arena is painted once with it, and enlarged as a picture. */
  private whole = new Camera();
  private closeup: Closeup | null = null;
  private stage = new Stage(this.whole, this.pictures);
  private font: string;
  private ratio = 1;
  private pace = new Pace();
  private frames = 0;
  private sharpness = 1;
  /** Milliseconds the last frame took to work out. */
  private worked = 0;
  private now = 0;
  private last = 0;
  private frame = 0;
  private actors = new Map<string, Actor>();
  private popups: Popup[] = [];
  /** How each player's Doctor moves, by player. */
  private gaits = new Map<number, Gait>();
  /** Whose board each Doctor was on, when those here landed, and those that are just leaping off with where they stood. */
  private hosts = new Map<number, number | null>();
  private landed = new Map<number, number>();
  private leaving = new Map<number, { guest: Guest; since: number }>();
  private seated: Guest[] = [];
  /** What each origin in sight has gathered, by whose it is, and the players whose things those are. */
  private props = new Map<string, Prop>();
  /** Those whose pictures were still loading when their owner came into view. */
  private late = new Set<string>();
  private owners = new Set<number>();
  /** Loot that a chest threw out: whose it is, and its turn. It lies still once it has landed. */
  private thrown = new Map<number, { from: Prop; place: Point; turn: number; since: number }>();
  /** The viewed player's loot as last drawn, and what else they had then. */
  private loot: Orb[] = [];
  /** Loot that has come since the last frame. */
  private fresh: number[] = [];
  private held: Holdings | null = null;
  private trips: Trip[] = [];
  private rising: Rising[] = [];
  private beams: { at: Point; since: number; turn: number }[] = [];
  private sparks = new Sparks();
  /** Who was on the viewed player's board, and the breakpoints they reached. Null until it has been seen. */
  private fielded: Set<number> | null = null;
  private tiers: Map<string, number> | null = null;
  private lineup = "";
  private waking: Waking[] = [];
  /** The place the Doctor was last sent to. */
  private flag: { at: Point; born: number } | null = null;
  private volley: Volley | null = null;
  /** Where the feet of the unit in hand are drawn. */
  private hand: (Point & { uid: number }) | null = null;
  /** How far the places for a unit in hand are lit, and how clearly the count of units shows, from 0 to 1. */
  private lit = 0;
  /** How far the tiles show. A fight hides them, since nobody is placed then. */
  private tiled = 0;
  private counted = 0;
  private count: { fielded: number; most: number } | null = null;
  private effects: EffectRenderer;
  /** Effects waiting for their moment, by time. */
  private due: { at: number; run: () => void }[] = [];
  /** Shots in the air, by the fight's number for them. */
  private shots = new Map<number, Flight>();
  /** Who stands beside a unit that called them, until when, and since. */
  private summoned = new Map<number, { sprite: string; pair?: boolean; since: number; until: number }>();
  /** Lines between two units. */
  private lines: { playing: Playing; owner: Actor; from: Actor; target: Actor; until: number }[] = [];
  /** Whom traits have marked, by fighter. */
  private marked = new Map<number, number>();
  /** Effects that stay with a unit. */
  private carried: { playing: Playing; actor: Actor; until: number; held?: boolean; /** Stays where it is. */ fixed?: boolean; /** How far above the floor it stays, in tiles. */ height?: number; /** Stands in the row of symbols in front of someone's feet. */ marks?: boolean }[] = [];
  /** Signs of traits over units in a fight. */
  private shining: { sign: Sign; actor: Actor; since: number }[] = [];
  /** Counts what flies without having been shot, below all shots. */
  private flights = 0;
  /** The dark of the last finale, when the board was last shaken, and the stones that lie on it. */
  private dark: (Dark & { by: Actor }) | null = null;
  private shaken = -9;
  private blade: Blade | null = null;
  private fields: { by: Actor; reach: number; since: number }[] = [];
  /** Rows of the board that lie broken, and who broke them. */
  private ruins: (Ruin & { by: Actor })[] = [];
  private stones: { at: Point; black: boolean; since: number; until: number; by: Actor }[] = [];
  /** Where each of the stones that players place was seen last, and since when. */
  private lain = new Map<string, { at: Point; since: number }>();
  private calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  private stageKey = "";
  private fight: Fight | null = null;
  private cursor = 0;
  private side: Side = 0;
  private resize: ResizeObserver;
  private closed = false;
  private focus: Framing | undefined;

  constructor(
    private session: Show,
    private host: HTMLElement,
    canvases: { ground: HTMLCanvasElement; units: HTMLCanvasElement; overlay: HTMLCanvasElement },
  ) {
    this.stage.benched = !session.across;
    this.ground = canvases.ground.getContext("2d")!;
    this.overlay = canvases.overlay.getContext("2d")!;
    this.renderer = new SpriteRenderer(canvases.units);
    this.effects = new EffectRenderer(this.renderer.gl);
    this.font = getComputedStyle(host).getPropertyValue("--figure") || "sans-serif";
    this.resize = new ResizeObserver(() => this.layout());
    this.resize.observe(host);
    this.layout();
    this.renderer
      .start()
      .then((found) => {
        if (this.closed) return;
        session.artMissing = !found;
        session.notify();
      })
      .catch((error: Error) => {
        if (this.closed) return;
        session.fail(error.message);
      });
    this.frame = requestAnimationFrame(this.loop);
  }

  dispose(): void {
    this.closed = true;
    cancelAnimationFrame(this.frame);
    this.resize.disconnect();
    this.renderer.dispose();
  }

  // ---- Layout -------------------------------------------------------------

  private layout(): void {
    const { width, height } = this.host.getBoundingClientRect();
    if (!width || !height) return;
    const full = Math.min(2, window.devicePixelRatio || 1);
    this.focus = this.session.focus;
    this.whole.layout(width, height, this.focus);
    this.approach();
    this.stage.resize(full);
    this.sharpen();
    // The interface lays the augments in the light.
    const interfaces = this.host.parentElement!.style;
    for (const [side, place] of Object.entries(PROJECTOR)) {
      const { x, y } = this.project(place);
      const size = projectorSize(this.tile * this.depth(place.y));
      for (const [name, value] of [["x", x], ["y", y - rowFrom(size)], ["size", size]] as const) interfaces.setProperty(`--${side}-${name}`, `${value}px`);
    }
  }

  /** Points the camera at the part of the picture that is looked at. */
  private approach(): void {
    this.closeup = this.stage.closeup = this.session.closeup ?? null;
    this.camera.layout(this.whole.width, this.whole.height, this.focus, this.closeup);
  }

  /** Sizes the canvases for how sharp the computer can draw them. */
  private sharpen(): void {
    const { width, height } = this.camera;
    this.sharpness = this.pace.sharp;
    this.ratio = Math.min(2, window.devicePixelRatio || 1) * this.sharpness;
    for (const canvas of [this.ground.canvas, this.renderer.canvas, this.overlay.canvas]) {
      canvas.width = Math.round(width * this.ratio);
      canvas.height = Math.round(height * this.ratio);
    }
  }

  private get tile(): number {
    return this.camera.tile;
  }

  private depth(row: number): number {
    return this.camera.depth(row);
  }

  private project(point: Point): Point {
    return this.camera.project(point);
  }

  /** Tile centre as seen by the viewer, whose own half is always at the bottom. */
  private place(hex: Hex): Point {
    const x = hex.col + (hex.row & 1 ? 0.5 : 0) - (COLS - 0.5) / 2;
    return this.side === 0 ? { x, y: hex.row } : { x: -x, y: ROWS - 1 - hex.row };
  }

  /** The same for a place between tiles. */
  private between(at: Place): Point {
    const [x, y] = [at.x - (COLS - 0.5) / 2, at.y / ROW_GAP];
    return this.side === 0 ? { x, y } : { x: -x, y: ROWS - 1 - y };
  }

  /** A place as its own player sees it, whichever side of a fight they are on. */
  private own({ x, y }: Place): Point {
    return { x: x - (COLS - 0.5) / 2, y: y / ROW_GAP };
  }

  private standing({ player, rival }: Guest): Point {
    const { at } = player.doctor;
    return this.own(rival ? across(at) : at);
  }

  private benchPlace(index: number): Point {
    return { x: (index - (BENCH_SIZE - 1) / 2) * BENCH_GAP, y: BENCH_ROW };
  }

  private spotPlace(spot: Spot): Point {
    if (spot.area === "bench") return this.benchPlace(spot.index);
    const { col, row } = arenaAt(spot.index, 0);
    return { x: col + (row & 1 ? 0.5 : 0) - (COLS - 0.5) / 2, y: row };
  }

  // ---- Pointer ------------------------------------------------------------

  /** Where a card about the unit on a spot belongs. In a fight it may have walked off. */
  anchor(spot: Spot): Anchor {
    const unit = this.session.viewed[spot.area][spot.index];
    const at = this.project(this.actors.get(`unit:${unit?.uid}`)?.at ?? this.spotPlace(spot));
    return { ...at, right: at.x > this.project({ x: 0, y: 0 }).x };
  }

  /** The viewer's own tile or bench slot under a point. A stone in hand can go to either half, but not to the bench. */
  spotAt(x: number, y: number): Spot | null {
    let best: Spot | null = null;
    let nearest = this.tile * 0.56;
    const consider = (spot: Spot) => {
      const at = this.project(this.spotPlace(spot));
      const gap = Math.hypot(at.x - x, (at.y - y) / 0.72);
      if (gap < nearest) {
        nearest = gap;
        best = spot;
      }
    };
    const stone = this.stoneInHand();
    for (let index = 0; index < BOARD_SIZE * (stone ? 2 : 1); index++) consider({ area: "board", index });
    if (!stone) for (let index = 0; index < BENCH_SIZE; index++) consider({ area: "bench", index });
    return best;
  }

  private actorAt(x: number, y: number, among: (actor: Actor) => boolean = () => true, reach = REACH.click): Actor | null {
    const bodies = [...this.actors.values()]
      .filter((actor) => actor.diedAt === null && !actor.key.startsWith("summon:") && actor.key !== "card" && among(actor))
      .map((actor) => ({ actor, ...this.project(actor.at), size: this.tile * this.depth(actor.at.y) }));
    return nearestBody({ x, y }, bodies, reach)?.actor ?? null;
  }

  /** The unit under a point. */
  unitAt(x: number, y: number): { spot: Spot | null; uid: number; fighterId: number | null; enemy: boolean } | null {
    return this.actorAt(x, y, ({ option }) => !option);
  }

  /** What an origin has gathered, under a point. The nearest one comes first. */
  propAt(x: number, y: number): PropSelection | null {
    const prop = [...this.props.values()].reverse().find((one) => one.covers(x, y));
    if (!prop) return null;
    const { site: { x: foot, y: floor, size }, stage: { shade, head } } = prop;
    const right = foot > this.project({ x: 0, y: 0 }).x;
    return { kind: "prop", of: prop.which, at: { x: foot + shade * size * (right ? -1 : 1), y: floor - head * size, right } };
  }

  /** What can be picked up at a point: a unit, or else a stone if the point is nearer to it. */
  pieceAt(x: number, y: number): { spot: Spot | null; uid: number; enemy: boolean } | null {
    const unit = this.actorAt(x, y, ({ option }) => !option);
    if (this.fight) return unit;
    const stones = (this.session.stones ?? []).map(({ uid, tile, enemy }) => {
      const spot: Spot = { area: "board", index: tile };
      const at = this.spotPlace(spot);
      return { uid, spot, enemy, tall: STONE_TALL, ...this.project(at), size: this.tile * this.depth(at.y) };
    });
    const body = unit && { ...this.project(unit.at), size: this.tile * this.depth(unit.at.y), piece: unit };
    const nearest = nearestBody<Body & { piece: { spot: Spot | null; uid: number; enemy: boolean } }>(
      { x, y }, [...(body ? [body] : []), ...stones.map((stone) => ({ ...stone, piece: stone }))], REACH.click);
    return nearest?.piece ?? null;
  }

  /** The stone in hand, as it lay before. */
  private stoneInHand(): Laid | null {
    const { drag, stones } = this.session;
    return (drag?.kind === "unit" && stones?.find(({ uid }) => uid === drag.uid)) || null;
  }

  /** The player's own unit that would take an item here, by its place. One that is fighting keeps its tile, wherever it is now. */
  holderAt(x: number, y: number): Spot | null {
    const unit = this.actorAt(x, y, ({ key, enemy }) => key.startsWith("unit:") && !enemy, REACH.item);
    if (!unit || unit.spot) return unit?.spot ?? null;
    const index = this.session.viewed.board.findIndex((one) => one?.uid === unit.uid);
    return index < 0 ? null : { area: "board", index };
  }

  /** The tile under a point, on either half. */
  hexUnder(x: number, y: number): Hex | null {
    const tiles = Array.from({ length: ROWS * COLS }, (_, index) => hexAt(index)).map((hex) => {
      const at = this.project(this.place(hex));
      return { hex, gap: Math.hypot(at.x - x, (at.y - y) / 0.72) };
    });
    const nearest = tiles.reduce((best, one) => (one.gap < best.gap ? one : best));
    return nearest.gap < this.tile * 0.56 ? nearest.hex : null;
  }

  /** The unit of either side that would take an item here. */
  wearerAt(x: number, y: number): number | null {
    return this.actorAt(x, y, ({ key }) => key.startsWith("unit:"), REACH.item)?.uid ?? null;
  }

  /** Where the unit in hand would go now. */
  target(): Spot | null {
    const { drag, atHome } = this.session;
    if (!atHome || (drag?.kind !== "unit" && drag?.kind !== "card")) return null;
    return drag.kind === "unit" && !drag.moved ? drag.spot : this.spotAt(drag.x, drag.y);
  }

  /** The place on the floor under a point, for sending a Doctor to. */
  floorAt(x: number, y: number): Place {
    const at = this.camera.floorAt(x, y);
    return { x: at.x + (COLS - 0.5) / 2, y: at.y * ROW_GAP };
  }

  /** Marks where the Doctor has been sent. */
  plant(place: Place): void {
    this.flag = { at: this.own(place), born: this.now };
  }

  orbAt(x: number, y: number): Orb | null {
    if (!this.session.atHome || this.session.game.phase === "carousel") return null;
    return (
      this.session.viewed.orbs.find((orb) => {
        const at = this.project(this.own(placeOf(orb.hex)));
        return Math.hypot(at.x - x, at.y - this.tile * 0.2 - y) < this.tile * 0.36;
      }) ?? null
    );
  }

  optionAt(x: number, y: number): CarouselOption | null {
    const option = this.actorAt(x, y)?.option;
    return option?.takenBy === null ? option : null;
  }

  // ---- Loot ---------------------------------------------------------------

  /** A crystal bursts and sends on what was in it. An item goes to the interface, which is in front of the board. `turn` counts those opened at once. */
  private send(orb: Orb, found: Catch, turn: number): void {
    const from = this.own(placeOf(orb.hex));
    const colors = ORB_COLOR[orb.tier];
    const { sparks } = this;
    const at = this.above(from, 0.3);
    sparks.unit = this.tile;
    sparks.nova(at, 0.85, colors[1]);
    sparks.shards(at, 13, 0.13, colors, 4.6);
    sparks.sparks(at, 10, 8, ["#ffffff", colors[1], colors[0]]);
    sparks.dust(this.above(from, 0), 5, 0.4, colors[1], 0.45);
    sparks.stars(at, 4, 0.4, colors[0]);
    const { atHome, deliver } = this.session;
    const going = { from, since: this.now + turn * HAUL.next, bend: between(-0.09, 0.09), ribbon: null };
    if (found.kind === "unit") {
      const { spot: to, uid, was } = found;
      const color = orb.loot.kind === "unit" ? COST_COLOR[unitDef(orb.loot.id).cost] : COLOR.text;
      this.trips.push({ ...going, to, uid, was, color });
    } else if (found.kind === "item") {
      if (atHome && deliver) deliver(found.item, at, turn);
      else this.trips.push({ ...going, to: "doctor", item: found.item });
    }
  }

  /** The point on the screen that is so many tiles above a place. */
  private above(place: Point, height: number): Point {
    const { x, y } = this.project(place);
    return { x, y: y - this.tile * height };
  }

  /** Gold comes down on the Doctor. */
  private pay(place: Point): void {
    const { sparks } = this;
    const at = this.above(place, 0);
    sparks.unit = this.tile;
    this.beams.push({ at: place, since: this.now, turn: between(0, 6) });
    sparks.dust(at, 9, 0.5, COLOR.star, 0.4);
    sparks.sparks(at, 14, 9, ["#ffffff", COLOR.star], -Math.PI / 2, 1.2);
    sparks.shards(at, 7, 0.08, [COLOR.star, METAL[3][1]], 5);
    sparks.stars(this.above(place, 0.5), 6, 0.45, COLOR.star);
  }

  /** The trip a unit is still on. It is not on the bench before that ends. */
  private tripOf(uid: number): UnitTrip | undefined {
    return this.trips.find((trip): trip is UnitTrip => "uid" in trip && trip.uid === uid);
  }

  /** Lets units out of the crystals that have arrived. */
  private syncTrips(): void {
    this.trips = this.trips.filter((trip) => {
      if (this.now < trip.since + HAUL.time) return true;
      if (trip.to === "doctor") return false;
      const actor = this.actors.get(`unit:${trip.uid}`);
      if (actor) actor.hatchedAt = this.now;
      const at = actor?.at ?? this.spotPlace(trip.to);
      const { sparks } = this;
      sparks.unit = this.tile;
      sparks.nova(this.above(at, CHEST), 0.95, trip.color);
      sparks.sparks(this.above(at, 0.1), 12, 8, ["#ffffff", trip.color], -Math.PI / 2, 1.1);
      sparks.dust(this.above(at, 0), 6, 0.45, trip.color, 0.4);
      this.effects.play(BUILTIN, BUILTIN.effects.burst, { at: this.spot(at, CHEST) }, { tint: quadOf(trip.color) });
      return false;
    });
  }

  /** A point on the screen part of the way from one place to someone's chest at another. `bend` is how far it strays. */
  private pulled(from: Point, to: Point, height: number, near: number, bend: number): Point {
    const [start, end] = [this.above(from, height), this.above(to, CHEST)];
    const stray = Math.sin(Math.PI * near) * bend;
    const [wide, tall] = [end.x - start.x, end.y - start.y];
    return { x: start.x + wide * near - tall * stray, y: start.y + tall * near + wide * stray };
  }

  /** To its place and ever faster, with a trail that stays where it was laid. */
  private drawTrips(context: CanvasRenderingContext2D): void {
    const { sparks, tile } = this;
    sparks.unit = tile;
    for (const trip of this.trips) {
      const part = Math.min(1, (this.now - trip.since) / HAUL.time);
      if (part < 0) continue;
      const goal = trip.to === "doctor" ? this.doctorPlace() ?? trip.from : this.actors.get(`unit:${trip.uid}`)?.at ?? this.spotPlace(trip.to);
      const head = this.pulled(trip.from, goal, 0.3, part ** 2.2, trip.bend);
      const color = trip.to === "doctor" ? glowOf(trip.item.parts) : trip.color;
      trip.ribbon ??= sparks.ribbon(0.075, color, 0.26);
      trip.ribbon.lay(head);
      if (Math.random() < 0.35 * part) sparks.stars(head, 1, 0.1, color);
      if (trip.to !== "doctor") sparks.crackle(context, head, tile * 0.17, color);
      else {
        const art = this.pictures.object(trip.item);
        const size = tile * 0.46;
        if (art) context.drawImage(part < 0.1 ? art.white : art.image, head.x - size / 2, head.y - size / 2, size, size);
      }
    }
  }

  /** A unit that is starring up, before or after the strike. */
  private risingOf(uid: number, struck: boolean): Rising | undefined {
    return this.rising.find((one) => one.uid === uid && one.struck === struck);
  }

  /** Strikes the units whose copies have arrived. */
  private syncRising(): void {
    this.rising = this.rising.filter((one) => {
      const actor = this.actors.get(`unit:${one.uid}`);
      // One that came out of a crystal is there a moment after that lands.
      if (!actor) return this.now < one.strikes + GATHER;
      if (one.struck || this.now < one.strikes) return this.now < one.strikes + lastOf(one.star);
      one.struck = true;
      actor.star = one.star;
      const { sparks } = this;
      const [light] = METAL[one.star];
      const [at, foot, grand] = [this.above(actor.at, CHEST), this.above(actor.at, 0.05), one.star > 2];
      sparks.unit = this.tile * this.depth(actor.at.y);
      sparks.nova(at, grand ? 1.1 : 0.8, light);
      sparks.shards(at, grand ? 20 : 11, 0.12, [light, "#ffffff"], grand ? 6 : 4.8);
      sparks.sparks(foot, grand ? 30 : 16, grand ? 13 : 10, ["#ffffff", light], -Math.PI / 2, 0.9);
      sparks.dust(this.above(actor.at, 0), grand ? 12 : 7, 0.55, light, 0.4);
      sparks.stars(at, grand ? 14 : 7, 0.6, light);
      this.effects.play(BUILTIN, BUILTIN.effects[grand ? "blast" : "burst"], { at: this.spot(actor.at, CHEST) }, { tint: quadOf(light) });
      return true;
    });
  }

  /** The copies stream into the unit, and the light that they set off in it. */
  private drawRising(context: CanvasRenderingContext2D): void {
    for (const { uid, spot, star, since, strikes, struck, copies } of this.rising) {
      const actor = this.actors.get(`unit:${uid}`);
      if (actor && this.inHand(actor)) continue;
      const place = actor?.at ?? this.spotPlace(spot);
      const [light] = METAL[star];
      if (struck) {
        if (!actor) continue;
        const size = this.tile * this.depth(place.y);
        const age = this.now - strikes;
        drawPillar(context, this.project(actor.at), size, star, age);
        const { x, y } = this.project(actor.at);
        // Clear of its bar and the items it wears.
        drawStars(context, { x, y: y - this.headroom(actor) - size * (actor.items.length ? 0.55 : 0.28) }, size, star, age);
        continue;
      }
      const { sparks } = this;
      sparks.unit = this.tile;
      for (const copy of copies) {
        const part = Math.min(1, (this.now - since) / (strikes - since));
        const head = this.pulled(copy.from, place, CHEST, part ** 1.7, copy.bend);
        copy.ribbon ??= sparks.ribbon(0.11, light, 0.24);
        copy.ribbon.lay(head);
        sparks.crackle(context, head, this.tile * 0.17, light);
      }
    }
  }

  private drawBeams(context: CanvasRenderingContext2D): void {
    this.beams = this.beams.filter(({ since }) => this.now < since + BEAM.whip);
    context.save();
    context.globalCompositeOperation = "lighter";
    for (const { at, since, turn } of this.beams) {
      const { x, y } = this.project(at);
      const { tile } = this;
      const age = this.now - since;
      if (age < BEAM.time) {
        const rising = age < BEAM.up;
        const thin = Math.max(0, (age - BEAM.thins) / (BEAM.time - BEAM.thins));
        // It trembles while it is at its widest.
        const half = tile * 0.15 * (1 - thin) ** 1.5 * between(0.85, 1.15);
        const top = y - tile * (rising ? 0.9 : BEAM.high);
        const blade = context.createLinearGradient(0, y, 0, top);
        blade.addColorStop(0, "#ffffff");
        blade.addColorStop(0.12, COLOR.star);
        blade.addColorStop(0.6, `${COLOR.star}c0`);
        blade.addColorStop(1, `${COLOR.star}00`);
        context.fillStyle = blade;
        // The foot splashes outwards.
        const foot = tile * (rising ? 0.4 : 0.3 * (1 - thin));
        context.beginPath();
        context.moveTo(x - half * 0.25, top);
        context.lineTo(x + half * 0.25, top);
        context.quadraticCurveTo(x + half, y - tile * 0.45, x + half, y - tile * 0.28);
        context.lineTo(x + foot, y + tile * 0.02);
        context.quadraticCurveTo(x, y + tile * 0.12, x - foot, y + tile * 0.02);
        context.lineTo(x - half, y - tile * 0.28);
        context.quadraticCurveTo(x - half, y - tile * 0.45, x - half * 0.25, top);
        context.fill();
      }
      // Threads of light whip round the Doctor as it goes out.
      const whip = (age - BEAM.thins) / (BEAM.whip - BEAM.thins);
      if (whip <= 0) continue;
      context.strokeStyle = COLOR.star;
      for (let thread = 0; thread < 3; thread++) {
        const begun = whip - thread * 0.12;
        if (begun <= 0 || begun >= 0.76) continue;
        const [head, tail] = [Math.min(1, begun * 1.9), Math.max(0, begun * 1.9 - 0.45)];
        const spot = (share: number): Point => {
          const angle = turn + thread * 2.2 + share * 4.4;
          const reach = tile * (0.12 + 0.42 * share);
          return { x: x + Math.cos(angle) * reach, y: y + Math.sin(angle) * reach * 0.42 - tile * 1.1 * (1 - share) ** 2 };
        };
        for (let step = 0; step < 10; step++) {
          const [from, to] = [spot(tail + ((head - tail) * step) / 10), spot(tail + ((head - tail) * (step + 1)) / 10)];
          context.lineWidth = tile * 0.035 * ((step + 1) / 10) * (1 - begun);
          context.beginPath();
          context.moveTo(from.x, from.y);
          context.lineTo(to.x, to.y);
          context.stroke();
        }
      }
    }
    context.restore();
  }

  private doctorPlace(): Point | null {
    const guest = this.session.doctors.find(({ player }) => player.id === this.session.viewed.id);
    return guest ? this.standing(guest) : null;
  }

  // ---- Traits waking up -----------------------------------------------------

  /** Notices who has been fielded and which traits that has woken. */
  private syncLineup(): void {
    const { viewed, flare } = this.session;
    const units = viewed.board.flatMap((unit) => unit ?? []);
    const lineup = units.map(({ uid, id, star, items, reunion }) => `${uid}/${id}/${star}/${reunion ?? 0}/${items.map(({ parts }) => parts.join("+"))}`).join();
    if (this.tiers && lineup === this.lineup) return;
    this.lineup = lineup;
    const active = countTraits(units);
    if (this.tiers) {
      let since = Math.max(this.now + WAKE.after, ...this.waking.map((one) => one.since + WAKE.next));
      for (const trait of risen(this.tiers, active)) {
        const uids = units.filter(({ id, items }) => traitsOf(id, items).includes(trait)).map(({ uid }) => uid);
        this.waking.push({ sign: signOf(TRAIT_BY_ID.get(trait)!), trait, since, uids, lit: !flare });
        since += WAKE.next;
      }
    }
    this.tiers = new Map(active.map(({ def, tier }) => [def.id, tier]));
  }

  private syncWaking(): void {
    this.waking = this.waking.filter((one) => {
      // Its last unit may have left again before anything showed.
      if (!this.tiers?.get(one.trait)) return false;
      if (!one.lit && this.now >= one.since) {
        one.lit = true;
        this.session.flare?.(one.trait);
      }
      return this.now < one.since + SIGN + one.uids.length * WAKE.unit;
    });
  }

  private drawSigns(context: CanvasRenderingContext2D, side: "floor" | "air"): void {
    for (const { sign, trait, since, uids } of this.waking) {
      const symbol = side === "floor" ? this.pictures.symbol(traitIcon(trait), sign.color) : null;
      uids.forEach((uid, index) => {
        const actor = this.actors.get(`unit:${uid}`);
        const age = this.now - since - index * WAKE.unit;
        if (!actor || actor.diedAt !== null || age < 0 || age >= SIGN) return;
        const at = this.project(actor.at);
        const size = this.tile * this.depth(actor.at.y);
        if (side === "floor") {
          const shown = Math.min(1, age / 0.15, (SIGN - age) / 0.45);
          this.hexPath(context, actor.at, 0.93);
          context.globalAlpha = shown * 0.42;
          context.fillStyle = sign.color;
          context.fill();
          context.globalAlpha = shown;
          context.strokeStyle = sign.color;
          context.lineWidth = 3;
          context.stroke();
          if (symbol) {
            const fit = (size * 0.86) / Math.max(symbol.width, symbol.height);
            context.drawImage(symbol, at.x - (symbol.width * fit) / 2, at.y - (symbol.height * fit * FLAT) / 2, symbol.width * fit, symbol.height * fit * FLAT);
          }
          context.globalAlpha = 1;
        }
        drawSign(context, sign, side, at, size, age);
      });
    }
  }

  // ---- Loop ---------------------------------------------------------------

  private loop = (time: number) => {
    if (this.closed) return;
    this.frame = requestAnimationFrame(this.loop);
    const began = performance.now();
    const passed = this.last ? Math.min(0.1, (time - this.last) / 1000) : 0;
    const delta = passed * (this.session.rate ?? 1);
    if (this.last) this.pace.note(time - this.last, this.worked);
    this.frames++;
    this.last = time;
    this.now += delta;
    this.sparks.update(delta);
    this.session.game.tick(delta);
    this.session.poll();
    if (this.session.focus !== this.focus) this.layout();
    else if ((this.session.closeup ?? null) !== this.closeup) this.approach();
    if (this.pace.sharp !== this.sharpness) this.sharpen();
    this.renderer.hurried = this.pace.heavy;
    this.sync();
    this.syncDoctors(delta);
    this.syncTrips();
    this.syncRising();
    this.syncWaking();
    this.syncHand(passed);
    this.syncProps(delta);
    this.shake();
    this.drawGround();
    this.drawUnits(delta);
    this.drawOverlay();
    this.foresee();
    this.worked = performance.now() - began;
  };

  /** Shakes all three canvases at once, a little enlarged so that no edge shows. */
  private shake(): void {
    const { x, y } = this.calm.matches ? { x: 0, y: 0 } : shaking(this.now - this.shaken);
    const move = x || y ? `translate(${(x * this.tile).toFixed(1)}px, ${(y * this.tile).toFixed(1)}px) scale(1.02)` : "";
    for (const { canvas } of [this.ground, this.renderer, this.overlay]) if (canvas.style.transform !== move) canvas.style.transform = move;
  }

  /** The colour of a unit's skill, for the canvases. */
  private hue(actor: Actor): string {
    return `#${this.tint(actor, "ability").slice(0, 3).map((part) => Math.round(Math.min(1, part) * 255).toString(16).padStart(2, "0")).join("")}`;
  }

  /** Broken ground, which mends when whoever broke it falls and once the fight is over. What never mends is there until everyone leaves. */
  private drawRuins(context: CanvasRenderingContext2D): void {
    if (!this.ruins.length) return;
    for (const ruin of this.ruins) if (ruin.by.diedAt !== null || !this.fight || (this.fight.result && ruin.until !== Infinity)) mend(ruin, this.now);
    this.ruins = this.ruins.filter(({ until }) => until > this.now);
    drawRuins(context, this.ruins, this.now, this.tile, (at) => this.project(at));
  }

  /** The dark of a finale, for as long as its user stands and the fight goes on, and the stones that lie in it. */
  private drawFinale(context: CanvasRenderingContext2D): void {
    const { dark } = this;
    if (dark) {
      if (dark.lifted === null && (!this.fight || this.fight.result || dark.by.diedAt !== null)) dark.lifted = this.now;
      const depth = darkness(dark, this.now);
      if (dark.lifted !== null && depth <= 0) this.dark = null;
      drawDark(context, this.project(dark.by.at), this.tile * this.depth(dark.by.at.y), reachOf(dark, this.now), depth, this.hue(dark.by));
    }
    this.fields = this.fields.filter(({ by }) => by.diedAt === null && this.fight && !this.fight.result);
    for (const { by, reach, since } of this.fields) drawField(context, by.at, reach, this.now - since, this.hue(by), this.tile, (at) => this.project(at));
    this.stones = this.stones.filter((stone) => {
      const { at, until, by } = stone;
      if (by.diedAt !== null || !this.fight) return false;
      if (this.now < until) return true;
      const wait = (Math.hypot(at.x, at.y - (HALF_ROWS - 1) / 2) / COLS) * BLAST.over * 2;
      for (const name of this.moves(by, "ability").burst ?? [])
        this.later(wait, () => this.show(name, by, by, "ability", { from: at, height: 0, scale: BLAST.scale, tint: this.tint(by, "ability") }));
      return false;
    });
    for (const { at, black, since } of this.stones) drawStone(context, this.project(at), this.tile * this.depth(at.y), this.now - since, black, FLAT);
  }

  /** Moves the unit in hand after the pointer, and lights the places it can go to. */
  private syncHand(delta: number): void {
    const { drag, room } = this.session;
    const carrying = drag?.kind === "unit" || (drag?.kind === "card" && drag.out);
    this.lit += (Number(carrying) - this.lit) * Math.min(1, delta * LIGHTING);
    this.tiled += (Number(this.session.game.phase === "planning") - this.tiled) * Math.min(1, delta * LIGHTING);
    if (room) this.count = room;
    this.counted += (Number(!!room) - this.counted) * Math.min(1, delta * LIGHTING);
    if (drag?.kind !== "unit") {
      this.hand = null;
      return;
    }
    const home = this.project(this.actors.get(`unit:${drag.uid}`)?.at ?? this.spotPlace(drag.spot));
    if (this.hand?.uid !== drag.uid) this.hand = { uid: drag.uid, ...home };
    const goal = drag.moved ? { x: drag.x, y: drag.y + (this.stoneInHand() ? 0 : this.tile * HAND.below) } : { x: home.x, y: home.y - this.tile * HAND.rise };
    const part = Math.min(1, delta * HAND.speed);
    this.hand.x += (goal.x - this.hand.x) * part;
    this.hand.y += (goal.y - this.hand.y) * part;
  }

  /** Loads whoever may be met in the next fight, one at a time and before it starts. */
  private foresee(): void {
    const { game, field } = this.session;
    if (!field || game.phase === "combat" || game.phase === "aftermath" || !this.renderer.idle) return;
    for (const id of field) {
      for (const view of ["battle", "back", "base"] as const) if (this.renderer.asks(id, view)) return;
      if (recipeOf(id)) this.effects.pack(id);
    }
  }

  /** Makes the actors on screen match the game. */
  private sync(): void {
    const { game, viewed, across } = this.session;
    const open = game.phase === "combat" || game.phase === "aftermath";
    const seat = open ? game.matchOf(viewed.id) : null;
    this.side = seat?.side ?? 0;
    const fight = seat?.match.fight ?? null;
    const stageKey = `${viewed.id}`;
    if (stageKey !== this.stageKey) {
      this.stageKey = stageKey;
      this.actors.clear();
      this.popups = [];
      this.gaits.clear();
      this.landed.clear();
      this.leaving.clear();
      this.seated = [];
      this.props.clear();
      this.owners.clear();
      this.thrown.clear();
      this.loot = [];
      this.held = this.fielded = this.tiers = null;
      this.trips = [];
      this.rising = [];
      this.beams = [];
      this.sparks.clear();
      this.waking = [];
      this.flag = null;
      this.clearEffects();
    }
    for (const actor of this.actors.values()) actor.seen = false;
    this.catchLoot();
    if (!across) this.catchChanges();
    this.held = holdingsOf(viewed);

    if (game.phase === "carousel") this.syncCarousel();
    else if (fight) {
      const joined = fight !== this.fight;
      if (joined) {
        this.cursor = fight.time < 0.3 ? 0 : fight.cues.length;
        this.clearEffects();
        // The set editor goes from one fight straight to another, with no planning between.
        if (this.fight) for (const actor of this.actors.values()) this.settle(actor);
      }
      for (const fighter of fight.fighters) this.syncFighter(fight, fighter);
      this.syncSummoned(fight);
      for (; this.cursor < fight.cues.length; this.cursor++) this.play(fight, fight.cues[this.cursor]);
    } else
      for (const { board, enemy } of [{ board: viewed.board, enemy: false }, { board: across?.board ?? [], enemy: true }])
        board.forEach((unit, index) => {
          if (!unit) return;
          this.syncUnit(unit, { area: "board", index }, enemy);
          // Ready before the fight, when everyone turns round.
          this.renderer.model(unit.id, "back");
          this.renderer.model(unit.id, "base");
          if (recipeOf(unit.id)) this.effects.pack(unit.id);
          // So that a chosen form is there at once.
          for (const { id } of formsOf(unit.id)) this.renderer.model(id, "battle");
          const next = unit.star === 3 && evolutionOf(unit.id);
          if (next) this.renderer.model(next.id, "battle");
        });
    if (!fight) for (const suit of this.session.suits ?? []) this.syncSuit(suit);
    this.fight = fight;
    this.stage.show(this.session.arena, this.now);
    this.fielded = new Set([...viewed.board, ...(across?.board ?? [])].flatMap((unit) => unit?.uid ?? []));
    if (game.phase !== "carousel" && !across) this.syncLineup();
    viewed.bench.forEach((unit, index) => {
      if (unit && this.tripOf(unit.uid)?.was !== 0) this.syncUnit(unit, { area: "bench", index });
    });
    // A unit from the shop stands under the pointer, as a lifted one does.
    const { drag } = this.session;
    if (drag?.kind === "card" && drag.out) {
      const at = this.camera.floorAt(drag.x, drag.y + this.tile * HAND.below);
      this.actor("card", arrivesAs(this.session.me, drag.id), at, false).at = at;
    }

    for (const [key, actor] of this.actors) if (!actor.seen) this.actors.delete(key);
  }

  private actor(key: string, sprite: string, at: Point, enemy: boolean): Actor {
    let actor = this.actors.get(key);
    if (!actor || actor.sprite !== sprite) {
      const def = UNIT_BY_ID.get(sprite);
      actor = {
        key,
        sprite,
        color: def ? COST_COLOR[def.cost] : COLOR.enemy,
        enemy,
        star: 1,
        size: 1,
        frozenUntil: 0,
        stridesUntil: 0,
        dashed: null,
        at,
        walk: null,
        facing: enemy ? -1 : 1,
        puppets: {},
        view: "battle",
        posed: null,
        turn: null,
        walkingUntil: 0,
        tempo: 1,
        jog: { on: false, since: -1 },
        stunnedUntil: 0,
        script: null,
        stance: null,
        restingSince: null,
        frontUntil: 0,
        diedAt: null,
        liesUntil: 0,
        grown: null,
        alpha: 1,
        items: [],
        under: new Map(),
        helped: new Map(),
        reaved: 0,
        bars: null,
        spot: null,
        fighterId: null,
        cuts: 0,
        loaded: false,
        uid: 0,
        option: null,
        arriving: false,
        arrivedAt: -9,
        drops: false,
        hatchedAt: -9,
        seen: true,
      };
      this.actors.set(key, actor);
    }
    actor.seen = true;
    return actor;
  }

  /** Forgets whatever a unit was doing in a fight that is gone. */
  private settle(actor: Actor): void {
    Object.assign(actor, {
      facing: actor.enemy ? -1 : 1, walk: null, walkingUntil: 0, tempo: 1, jog: { on: false, since: -1 }, stunnedUntil: 0, script: null, stance: null,
      restingSince: null, frontUntil: 0, diedAt: null, liesUntil: 0, grown: null, alpha: 1, fighterId: null, cuts: 0, loaded: false, frozenUntil: 0, stridesUntil: 0, dashed: null,
    } satisfies Partial<Actor>);
    for (const { playing } of actor.under.values()) playing?.stop();
    actor.under.clear();
    actor.helped.clear();
    actor.reaved = 0;
    for (const puppet of Object.values(actor.puppets)) this.setClip(actor, puppet, "idle");
  }

  private syncUnit(unit: OwnedUnit, spot: Spot, enemy = false): void {
    const at = enemy ? this.place(toArena(spot.index, 1)) : this.spotPlace(spot);
    const key = `unit:${unit.uid}`;
    // It has changed sides.
    if (this.actors.has(key) && this.actors.get(key)!.enemy !== enemy) this.actors.delete(key);
    const waiting = this.risingOf(unit.uid, false);
    const was = this.actors.get(key)?.sprite;
    const actor = this.actor(key, waiting?.form ?? unit.id, at, enemy);
    // Lands as whoever it has become.
    const turns = !waiting && isEvolved(unit.id) && was === baseOf(unit.id);
    actor.at = at;
    actor.walk = null;
    actor.spot = spot;
    actor.arriving = turns || (spot.area === "board" && (actor.arriving || this.fielded?.has(unit.uid) === false));
    // The copies that complete it are still on their way.
    actor.star = waiting?.was || this.tripOf(unit.uid)?.was || unit.star;
    actor.frozenUntil = 0;
    actor.dashed = null;
    actor.size = spot.area === "board" ? sizeOf((enemy ? this.session.across! : this.session.viewed).augments) : 1;
    actor.items = unit.items;
    actor.uid = unit.uid;
    actor.alpha = 1;
    actor.diedAt = null;
    actor.liesUntil = 0;
    actor.grown = null;
    actor.stunnedUntil = 0;
    if (actor.fighterId !== null) {
      actor.facing = enemy ? -1 : 1;
      for (const puppet of Object.values(actor.puppets)) puppet.clip = "";
    }
    actor.fighterId = null;
    const { hp, sp, maxSp, rounds, magazine } = unitStats(unit.id, unit.star, unit.items);
    actor.bars = { hp, maxHp: hp, shield: 0, sp, maxSp, rounds, magazine, notes: 0, room: noteRoom(unitDef(unit.id).traits) };
  }

  /** A suit of Blacksteel's before the fight. It takes no part in the board: units may be put on its tile, and it makes room. */
  private syncSuit(suit: Fighter): void {
    const enemy = suit.side === 1;
    const at = this.place(suit.hex);
    const key = this.keyOf(suit);
    const known = this.actors.has(key);
    const actor = this.actor(key, `npc-${suit.defId}`, at, enemy);
    if (!known) actor.arriving = true;
    if (actor.fighterId !== null) this.settle(actor);
    const { hp, maxHp, shield, sp, maxSp, rounds, magazine } = suit;
    Object.assign(actor, { at, uid: suit.uid, bars: { hp, maxHp, shield, sp, maxSp, rounds, magazine, notes: 0, room: 0 } } satisfies Partial<Actor>);
  }

  private syncFighter(fight: Fight, fighter: Fighter): void {
    const mine = fighter.side === this.side;
    const key = this.keyOf(fighter);
    const known = this.actors.has(key);
    if (!fighter.alive && !known) return;
    const at = this.place(fighter.hex);
    const actor = this.actor(key, fighter.npc ? `npc-${fighter.defId}` : fighter.defId, at, !mine);
    // A unit fielded from the bench as the fight starts is still drawn there.
    if (!known || (actor.fighterId === null && !actor.walk)) actor.at = at;
    if (actor.fighterId === null) {
      actor.arriving = false;
      const front = actor.puppets.battle;
      if (front?.clip.startsWith("deploy:")) this.setClip(actor, front, "idle");
    }
    if (recipeOf(actor.sprite)) this.effects.pack(actor.sprite);
    actor.fighterId = fighter.id;
    actor.uid = fighter.uid;
    actor.spot = null;
    actor.star = fighter.npc ? 1 : fighter.star;
    actor.size = fighter.npc ? 1 : sizeOf(fight.backing[fighter.side].augments);
    actor.items = fighter.items;
    // What lasts for good is still there when the fight is won.
    const { using } = fighter;
    const lasts = using?.skill.stance?.(using.numbers, fighter.casts)?.time === Infinity;
    actor.stance = fighter.alive && using && (fight.result ? lasts : fighter.stance) ? using.clips : null;
    if (fight.result) actor.script = null;
    if (fighter.alive) actor.alpha = [...fighter.buffs.values()].some(({ mods }) => mods.hidden) ? 0.6 : 1;
    if (fighter.alive && !fight.result && [...fighter.buffs.values()].some(({ mods }) => mods.gone))
      actor.alpha = actor.dashed ? Math.max(0, 1 - (this.now - actor.dashed.since) / DASH.seen) : 0;
    const { hp, maxHp, shield, sp, maxSp, rounds, magazine, notes } = fighter;
    actor.bars = { hp, maxHp, shield, sp, maxSp, rounds, magazine, notes, room: noteRoom(fighter.traits) };
    actor.reaved = fighter.reaved;
    this.syncStatus(fight, fighter, actor);
    if (fighter.alive && fight.result) {
      const puppet = this.pose(actor);
      if (puppet) this.setClip(actor, puppet, "idle");
    }
    if (actor.walk) {
      const { from, to, start, time } = actor.walk;
      const part = Math.min(1, (this.now - start) / time);
      actor.at = { x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part };
      if (part >= 1) actor.walk = null;
    }
    if (actor.dashed && (fight.result || !fighter.alive)) this.dash(actor, null, at);
    if (actor.dashed) {
      const { to } = actor.dashed;
      actor.at = { x: to.at.x - actor.facing * DASH.beside, y: to.at.y + 0.02 };
    }
    if (actor.diedAt !== null) {
      if (fight.result) actor.liesUntil = Math.min(actor.liesUntil, this.now);
      const gone = this.now - Math.max(actor.diedAt, actor.liesUntil);
      actor.alpha = Math.max(0, 1 - Math.max(0, gone - 0.7) / 0.5);
      actor.seen = actor.alpha > 0;
    }
  }

  private syncSummoned(fight: Fight): void {
    for (const [id, { sprite, pair, since, until }] of this.summoned) {
      const owner = this.actorOf(fight, id);
      if (!owner || this.now >= until) {
        this.summoned.delete(id);
        continue;
      }
      // Over as soon as its owner falls.
      if (owner.diedAt !== null || fight.result) this.summoned.get(id)!.until = Math.min(until, this.now + SUMMON.fade);
      for (const side of pair ? [1, -1] : [1]) {
        const at = { x: owner.at.x - owner.facing * SUMMON.beside * side, y: owner.at.y - SUMMON.behind };
        const actor = this.actor(`summon:${id}:${sprite}:${side}`, sprite, at, owner.enemy);
        actor.at = at;
        actor.facing = owner.facing;
        actor.alpha = Math.min(1, (this.now - since) / SUMMON.fade, (until - this.now) / SUMMON.fade);
        actor.walkingUntil = owner.walkingUntil;
        actor.tempo = owner.tempo;
      }
    }
  }

  /** The viewer's own units are the same ones before and after the fight, and so are the others if they were seen before it. */
  private keyOf({ id, uid, side, npc, defId }: Fighter): string {
    // Known by its side, so that the one that stood there before the fight is the one that fights.
    if (isSuit({ npc, defId })) return `suit:${side === this.side ? "own" : "rival"}`;
    return side === this.side || this.session.across ? `unit:${uid}` : `enemy:${id}`;
  }

  private actorOf(fight: Fight, id: number): Actor | undefined {
    return this.actors.get(this.keyOf(fight.fighters[id]));
  }

  private syncDoctors(delta: number): void {
    const { doctors } = this.session;
    this.syncVisits(doctors);
    for (const gait of this.gaits.values()) gait.seen = false;
    for (const guest of doctors) {
      const { id, doctor } = guest.player;
      let gait = this.gaits.get(id);
      if (!gait) this.gaits.set(id, (gait = new Gait()));
      gait.seen = true;
      gait.follow(guest.rival ? across(doctor.at) : doctor.at, delta);
    }
    for (const [id, since] of this.landed) this.gaits.get(id)?.arrive(this.now - since);
    for (const [id, { since }] of this.leaving) this.gaits.get(id)?.leave(this.now - since);
    for (const [id, gait] of this.gaits) if (!gait.seen && !this.leaving.has(id)) this.gaits.delete(id);
    this.syncVerdict();
  }

  /** Notices which Doctors have come to this board and which have left it. The carousel moves them all at once. */
  private syncVisits(doctors: Guest[]): void {
    const still = this.calm.matches || this.session.game.phase === "carousel" || this.session.game.phase === "over";
    const here = new Set(doctors.map(({ player }) => player.id));
    for (const { id, doctor } of this.session.game.players ?? []) {
      const before = this.hosts.get(id);
      const host = doctor.host;
      this.hosts.set(id, host);
      if (still || before === undefined || before === host) continue;
      const was = this.seated.find(({ player }) => player.id === id);
      this.landed.delete(id);
      this.leaving.delete(id);
      if (here.has(id)) {
        this.gaits.delete(id);
        this.landed.set(id, this.now);
      } else if (was) this.leaving.set(id, { guest: was, since: this.now });
    }
    for (const [id, since] of this.landed) if (still || !here.has(id) || this.now - since > LANDS + 0.6) this.landed.delete(id);
    for (const [id, { since }] of this.leaving) if (still || this.now - since > LEAPS) this.leaving.delete(id);
    // A leap starts from where it stood, though the Doctor itself is on the other board already.
    this.seated = doctors.map((guest) => ({ ...guest, player: { ...guest.player, doctor: { ...guest.player.doctor, at: { ...guest.player.doctor.at } } } }));
  }

  /** Notices loot that was opened. */
  private catchLoot(): void {
    const { game, viewed } = this.session;
    if (game.phase !== "carousel" && this.held) {
      const lying = new Set(viewed.orbs.map(({ uid }) => uid));
      const opened = this.loot.filter(({ uid }) => !lying.has(uid));
      // Someone knocked out loses it all at once.
      const left = [...viewed.board, ...viewed.bench, ...viewed.items].some((one) => one);
      if (opened.length && left) {
        const found = caught(opened, this.held, viewed);
        found.forEach((one, index) => this.send(opened[index], one, index));
        const gold = found.reduce((sum, one) => sum + (one.kind === "gold" ? one.gold : 0), 0);
        const at = this.doctorPlace();
        if (gold && at) {
          this.pay(at);
          // Crystals opened in quick succession add up, or their numbers would lie over each other.
          const sum = gold + (this.popups.find((popup) => popup.gold)?.gold ?? 0);
          this.popups = this.popups.filter((popup) => !popup.gold);
          this.popups.push({ at, lift: 1.65, text: `+${sum} gold`, color: COLOR.star, size: 18, born: this.now, gold: sum });
        }
      }
    }
    const lay = new Set(this.loot.map(({ uid }) => uid));
    this.fresh = this.held ? viewed.orbs.flatMap(({ uid }) => (lay.has(uid) ? [] : [uid])) : [];
    this.loot = [...viewed.orbs];
  }

  /** Notices who starred up and what was taken off a unit. */
  private catchChanges(): void {
    const { game, viewed, atHome, deliver } = this.session;
    if (game.phase === "carousel" || !this.held) return;
    const changes: (Raise & { form?: string })[] = [...raised(this.held, viewed), ...turned(this.held, viewed)];
    for (const { uid, spot, was, star, from, form } of changes) {
      // A copy from a crystal strikes as it arrives.
      const trip = this.tripOf(uid);
      const strikes = trip ? trip.since + HAUL.time : this.now + GATHER;
      const copies = from.map((copy) => ({ from: this.spotPlace(copy), since: this.now, bend: between(-0.3, 0.3), ribbon: null }));
      // One that was on the way has gone into this one.
      this.rising = this.rising.filter((one) => one.uid !== uid);
      this.rising.push({ uid, spot, was, star, form, since: this.now, strikes, struck: false, copies });
    }
    for (const { uid, spot, items } of stripped(this.held, viewed)) {
      const from = this.actors.get(`unit:${uid}`)?.at ?? this.spotPlace(spot);
      items.forEach((item, turn) => {
        if (atHome && deliver) deliver(item, this.above(from, CHEST), turn, items.length);
        else this.trips.push({ from, since: this.now + turn * HAUL.next, bend: between(-0.09, 0.09), ribbon: null, to: "doctor", item });
      });
    }
  }

  /** The winner's Doctor shoots the loser's as soon as a fight ends. */
  private syncVerdict(): void {
    const { verdict, doctors } = this.session;
    for (const gait of this.gaits.values()) Object.assign(gait, { lean: 0, push: 0, flash: 0 });
    if (!verdict) return;
    const { fight, since, blows, winner, gold } = verdict;
    const placeOfDoctor = (id: number | null): Point => {
      const guest = doctors.find(({ player }) => player.id === id);
      if (guest) return this.standing(guest);
      // NPCs have no Doctor, so theirs comes from the middle of whoever is left.
      const left = [...this.actors.values()].filter(({ enemy, diedAt }) => enemy && diedAt === null);
      const middle = (axis: "x" | "y") => left.reduce((sum, { at }) => sum + at[axis] / left.length, 0);
      return left.length ? { x: middle("x"), y: middle("y") } : this.own(across(HOME));
    };
    // Someone who starts watching later has missed what is over.
    if (this.volley?.fight !== fight) this.volley = { fight, left: since > SHOT.leaves + 0.1, landed: since > SHOT.lands + 0.1, flights: [] };
    const { volley } = this;
    const color = (id: number | null): Quad => (id === this.session.viewed.id ? TINT.guard : TINT.rise);
    const show = (name: string, at: Point, height: number, tint: Quad, scale: number, flies = false) =>
      this.effects.play(BUILTIN, BUILTIN.effects[name], { at: this.spot(at, height), scale, flies }, { tint });
    const way = (from: number | null, to: number) => (placeOfDoctor(to).x < placeOfDoctor(from).x ? -1 : 1);
    for (const { from, to } of blows) if (from !== null) this.gaits.get(from)?.shoot(way(from, to), since - SHOT.leaves);
    // In a draw both shoot, and then both are hit.
    if (since >= SHOT.lands) for (const { from, to } of blows) this.gaits.get(to)?.hit(way(from, to), since - SHOT.lands);
    if (!volley.left && since >= SHOT.leaves) {
      volley.left = true;
      for (const { from, to } of blows) {
        const start = placeOfDoctor(from);
        show("spark", start, CHEST, color(from), 1.6);
        const playing = show("bolt", start, CHEST, color(from), 2, true);
        if (playing) volley.flights.push({ playing, from: start, to });
      }
      if (winner !== null && gold) this.popups.push({ at: placeOfDoctor(winner), lift: 1.65, text: `+${gold} gold`, color: COLOR.star, size: 18, born: this.now });
    }
    const part = Math.min(1, Math.max(0, (since - SHOT.leaves) / (SHOT.lands - SHOT.leaves)));
    for (const { playing, from, to } of volley.flights) {
      const end = placeOfDoctor(to);
      playing.moveTo(this.spot({ x: from.x + (end.x - from.x) * part, y: from.y + (end.y - from.y) * part }, CHEST + Math.sin(Math.PI * part) * ARC));
    }
    if (volley.landed || since < SHOT.lands) return;
    volley.landed = true;
    for (const { playing } of volley.flights) playing.stop();
    for (const { from, to, damage } of blows) {
      const at = placeOfDoctor(to);
      show("blast", at, CHEST, color(from), 1.4);
      if (damage) this.popups.push({ at, lift: 1.65, text: `−${damage}`, color: COLOR.enemy, size: 32, born: this.now });
    }
  }

  private syncCarousel(): void {
    const { options, turned } = this.session.game.carousel!;
    options.forEach((option, index) => {
      if (option.takenBy !== null) return this.syncTaken(option);
      const { angle, ...place } = ringPlace(index, options.length, turned);
      const at = this.own(place);
      const actor = this.actor(`option:${option.uid}`, option.unitId, at, false);
      actor.at = at;
      actor.option = option;
      actor.items = [{ uid: 0, parts: [option.component] }];
      actor.facing = Math.sin(angle) > 0 ? -1 : 1;
      actor.walkingUntil = this.now + 0.2;
    });
  }

  /** A unit someone took goes along with their Doctor. The viewed player's is on the bench already. */
  private syncTaken(option: CarouselOption): void {
    const guest = this.session.doctors.find(({ player }) => player.id === option.takenBy);
    if (!guest || guest.player.id === this.session.viewed.id) return;
    const { x, y } = this.standing(guest);
    // Towards the middle, so that nobody stands off the platform.
    const side = x < 0 ? 1 : -1;
    const at = { x: x + side * 0.6, y: y - 0.12 };
    const actor = this.actor(`option:${option.uid}`, option.unitId, at, false);
    actor.at = at;
    actor.option = option;
    actor.items = [];
    actor.facing = side;
    if (guest.player.doctor.goal) actor.walkingUntil = this.now + 0.1;
  }

  /** Shows someone beside another, or back on its tile. */
  private dash(actor: Actor, to: Actor | null, home: Point): void {
    if (to) actor.facing = to === actor.dashed?.to || to.at.x < actor.at.x ? (actor.facing === 1 ? -1 : 1) : 1;
    actor.dashed = to && { to, since: this.now };
    if (!to) actor.at = home;
  }

  private play(fight: Fight, cue: Cue): void {
    const actorOf = (id: number) => this.actorOf(fight, id);
    if (cue.kind === "stop") return this.stop(cue.shot, this.between(cue.place));
    if (cue.kind === "cross") {
      const source = actorOf(cue.source);
      if (source && cue.blade) this.blade = { from: this.between(cue.from), to: this.between(cue.to), since: this.now, time: cue.time, color: this.hue(source) };
      else if (source) this.cross(cue.shot, source, this.between(cue.from), this.between(cue.to), cue.time, cue.scale);
      return;
    }
    if (cue.kind === "link") {
      const [source, from, to] = [cue.source, ...cue.ends].map(actorOf);
      const link = source && this.moves(source, "ability").link;
      if (link && from && to) this.join(link, source, from.at, to.at);
      return;
    }
    const actor = actorOf("id" in cue ? cue.id : cue.target!);
    if (!actor) return;
    const face = (x: number) => {
      if (Math.abs(x - actor.at.x) > 0.1) actor.facing = x > actor.at.x ? 1 : -1;
    };
    switch (cue.kind) {
      case "move": {
        const to = this.place(cue.to);
        actor.walk = { from: { ...actor.at }, to, start: this.now, time: cue.time };
        if (cue.thrown) {
          // It slides, and takes no steps of its own.
          actor.walkingUntil = 0;
          break;
        }
        face(to.x);
        actor.walkingUntil = this.now + cue.time + 0.09;
        actor.tempo = MOVE_TIME / cue.time;
        if (cue.stride) actor.stridesUntil = actor.walkingUntil;
        break;
      }
      case "finale": {
        this.dark = { since: this.now, lifted: null, ready: this.now + cue.time, by: actor };
        this.shaken = this.now;
        const times = recipeOf(actor.sprite)?.finale?.grows;
        if (times) actor.grown = { since: this.now, times };
        break;
      }
      case "swipe": {
        const [{ swipe }, at] = [this.moves(actor, "ability"), this.place(cue.hex)];
        actor.facing = at.x < actor.at.x ? -1 : 1;
        if (swipe) this.show(swipe.effect, actor, actor, "ability", { from: at, height: 0, mirror: actor.facing, scale: swipe.scale, tint: this.tint(actor, "ability") });
        break;
      }
      case "quake":
        this.shaken = this.now;
        break;
      case "dash":
        this.dash(actor, (cue.target !== null && actorOf(cue.target)) || null, this.place(fight.fighters[cue.id].hex));
        break;
      case "stone": {
        const { hex } = cue;
        this.stones.push({ at: this.place(hex), black: (hex.col + hex.row) % 2 === 0, since: this.now, until: this.now + cue.time, by: actor });
        break;
      }
      case "whirl":
        for (const name of this.moves(actor, "ability").whirl ?? [])
          for (const wait of [0, SWELL])
            this.later(wait, () => {
              const playing = this.show(name, actor, actor, "ability", { from: this.place(cue.hex), height: 0, scale: cue.scale, tint: this.tint(actor, "ability"), lasting: true });
              if (playing) this.carried.push({ playing, actor, until: Infinity, fixed: true });
            });
        break;
      case "shatter": {
        const { row, time } = cue;
        this.ruins.push({ by: actor, row, tiles: Array.from({ length: COLS }, (_, col) => this.place({ col, row })), since: this.now, until: this.now + time });
        break;
      }
      case "field":
        this.fields.push({ by: actor, reach: cue.reach + 0.5, since: this.now });
        break;
      case "attack": {
        const target = actorOf(cue.target);
        if (target) face(target.at.x);
        actor.loaded = cue.by === "attack" && !!cue.step;
        const beat = cue.step ? this.run(actor, [cue.step], cue.windup + BRIEF) : this.strike(actor, "attack", cue.windup);
        this.begin(actor, target, cue.by, cue.windup, beat);
        const summoned = this.summoned.get(cue.id);
        for (const side of [1, -1]) {
          const beside = summoned && this.actors.get(`summon:${cue.id}:${summoned.sprite}:${side}`);
          if (beside) this.strike(beside, "attack", cue.windup);
        }
        break;
      }
      case "cast": {
        const target = actorOf(cue.target);
        if (target) face(target.at.x);
        const { open = [], strike } = this.moves(actor, "ability");
        actor.cuts = 0;
        this.begin(actor, target, "ability", cue.windup, { from: 0, rate: 1 }, open);
        const blow = cue.steps.find((step) => step.strikes);
        if (cue.steps.length) this.run(actor, cue.steps, cue.time);
        if (blow) this.later(blow.at, () => this.begin(actor, target, "ability", cue.windup - blow.at, blow, strike));
        // A skill without clips of its own borrows whichever fits best.
        else if (!cue.steps.length && cue.time >= PLAIN.duration - 0.1)
          this.begin(actor, target, "ability", cue.windup, this.strike(actor, "skill", cue.windup), strike);
        break;
      }
      case "launch":
        this.launch(cue.shot, actorOf(cue.source), actorOf(cue.from), actor, cue.by, cue.time);
        break;
      case "land":
        this.land(cue.shot, actorOf(cue.source), actor, cue.by, cue.burst);
        break;
      case "summon": {
        const { summon, pair } = this.moves(actor, "ability");
        const here = this.summoned.get(cue.id);
        if (!cue.time) {
          if (here) here.until = Math.min(here.until, this.now + SUMMON.fade);
          break;
        }
        if (summon) this.summoned.set(cue.id, { sprite: summon, pair, since: this.now, until: this.now + cue.time });
        break;
      }
      case "tick":
        this.begin(actor, actorOf(cue.target), "ability", 0, { from: 0, rate: 1 }, this.moves(actor, "ability").tick ?? []);
        break;
      case "glow": {
        const source = actorOf(cue.source);
        if (!source) break;
        const { aura = [], mark = aura } = this.moves(source, "ability");
        for (const name of source === actor ? aura : mark) {
          const playing = this.show(name, source, actor, "ability", { mirror: source.facing, tint: this.tint(source, "ability"), lasting: true });
          if (playing) this.carried.push({ playing, actor, until: this.now + cue.time });
        }
        break;
      }
      case "mend": {
        const source = actorOf(cue.source);
        if (source) for (const name of this.moves(source, "ability").mend ?? []) this.show(name, source, actor, "ability", { tint: TINT.heal });
        break;
      }
      case "hit": {
        if (cue.amount < 1) break;
        const color =
          cue.type === "heal" ? COLOR.heal : cue.type === "arts" ? COLOR.arts : cue.crit ? COLOR.star : COLOR.text;
        this.popups.push({
          at: { x: actor.at.x + (Math.random() - 0.5) * 0.5, y: actor.at.y },
          lift: 0.7,
          text: cue.type === "heal" ? `+${cue.amount}` : String(cue.amount),
          color,
          size: Math.min(15, 10 + Math.sqrt(cue.amount) * 0.14 + (cue.crit ? 1.5 : 0)),
          born: this.now,
          minor: true,
        });
        break;
      }
      case "avoid": {
        this.popups.push({
          at: { ...actor.at }, lift: 0.75, text: cue.how === "dodge" ? "Dodge" : "Block",
          color: COLOR.health, size: 11, born: this.now, minor: true,
        });
        break;
      }
      case "status": {
        if (cue.status === "frozen") {
          // It stays just as it was.
          actor.stunnedUntil = actor.frozenUntil = this.now + cue.time;
          break;
        }
        actor.stunnedUntil = this.now + cue.time;
        actor.script = null;
        const puppet = this.pose(actor);
        if (puppet) this.setClip(actor, puppet, "idle");
        break;
      }
      case "find": {
        const gold = cue.what === "gold";
        // Both can be found at once, so each has a height of its own.
        this.popups.push({ at: { ...actor.at }, lift: gold ? 1.3 : 1.62, text: gold ? "+1 gold" : "+1 module", color: gold ? COLOR.star : COLOR.count, size: 16, born: this.now });
        break;
      }
      case "mark":
        if (cue.on) {
          this.marked.set(cue.target, cue.level);
          // What it needs from now on breaks out of its SP.
          if (fight.fighters[cue.target].reaved) this.later(REAVES, () => this.reave(actor));
        } else this.marked.delete(cue.target);
        break;
      case "shield":
        this.flare("shield", actor);
        break;
      case "stir":
        this.stir(cue.what, actor, cue.by === undefined ? undefined : actorOf(cue.by));
        break;
      case "rise":
        if (actor.diedAt !== null) {
          Object.assign(actor, { diedAt: null, liesUntil: 0, grown: null, alpha: 1, walk: null, at: this.place(fight.fighters[cue.id].hex) } satisfies Partial<Actor>);
          const puppet = this.pose(actor);
          if (puppet) this.setClip(actor, puppet, "idle");
        }
        for (const name of ["guard", "blast"]) this.show(name, actor, actor, "ability", { tint: TINT.rise });
        break;
      case "lie":
        actor.liesUntil = this.now + cue.time;
        break;
      case "death": {
        actor.diedAt = this.now;
        actor.walkingUntil = 0;
        actor.script = null;
        // Only the front view has a falling clip.
        actor.view = "battle";
        actor.turn = null;
        const puppet = this.puppet(actor, "battle");
        if (puppet) this.setClip(actor, puppet, "die");
        break;
      }
    }
  }

  // ---- Animation ----------------------------------------------------------

  /** Shows a unit arriving: with its own clip, or dropping in if it has none. */
  private deploy(actor: Actor, front: Puppet): void {
    const { deploy } = front.model.clips;
    Object.assign(actor, { arriving: false, arrivedAt: this.now, drops: !deploy } satisfies Partial<Actor>);
    if (!deploy) return;
    // Cut, since it starts out of sight.
    front.state.clearTracks();
    front.skeleton.setToSetupPose();
    this.renderer.play(front, deploy, false);
    front.clip = `deploy:${deploy}`;
  }

  private puppet(actor: Actor, view: View): Puppet | null {
    const ready = actor.puppets[view];
    if (ready) return ready;
    const model = this.renderer.model(actor.sprite, view);
    if (!model) return null;
    const made = this.renderer.instance(model);
    const muzzle = made.skeleton.bones.find((one: { data: { name: string } }) => /Muzzle/.test(one.data.name) && !/Origin/.test(one.data.name));
    const puppet: Puppet = { model, ...made, clip: "", muzzle };
    const start = (view === "base" && model.clips.move) || model.clips.idle;
    if (start) {
      const entry = puppet.state.setAnimation(0, start, true);
      // Copies of a unit should not breathe in step.
      entry.trackTime = Math.random() * entry.animationEnd;
    }
    actor.puppets[view] = puppet;
    return puppet;
  }

  /** The side a unit should be showing. One whose attack was only drawn from the front never turns its back. */
  private wantedView(actor: Actor): "battle" | "back" {
    const fighting = actor.fighterId !== null && !actor.enemy && actor.diedAt === null && !this.fight?.result;
    if (!fighting || actor.frontUntil > this.now) return "battle";
    const back = this.renderer.model(actor.sprite, "back");
    const attack = UNIT_BY_ID.get(actor.sprite)?.sprite.attack;
    return back && (!attack || back.info.has(attack)) ? "back" : "battle";
  }

  /** The puppet that acts now, which is the one being turned to. */
  private pose(actor: Actor): Puppet | null {
    return this.puppet(actor, actor.turn?.to ?? actor.view) ?? this.puppet(actor, "battle");
  }

  /** Starts turning. The other side takes over what the unit is doing, not what it last did itself. */
  private turnTo(actor: Actor, view: "battle" | "back"): void {
    const from = this.pose(actor);
    actor.turn = { to: view, start: this.now };
    const to = this.puppet(actor, view);
    if (!from || !to || from === to || view === actor.view) return;
    to.state.clearTracks();
    to.skeleton.setToSetupPose();
    const track = from.state.getCurrent(0);
    const name = track?.animation.name;
    if (from.clip.startsWith("skill:") && to.model.info.has(name) && this.acting(actor, from)) {
      this.renderer.play(to, name, track.loop, track.trackTime, track.timeScale);
      to.clip = from.clip;
    } else {
      to.clip = "";
      this.setClip(actor, to, "idle");
    }
  }

  /** Moves a turn along. Returns the width of the unit, which closes and opens again. */
  private turning(actor: Actor): number {
    const wanted = this.wantedView(actor);
    if (!actor.turn && wanted === actor.view) return 1;
    if (actor.turn?.to !== wanted) this.turnTo(actor, wanted);
    const { to, start } = actor.turn!;
    const part = (this.now - start) / TURN;
    if (part >= 0.5) actor.view = to;
    if (part >= 1) actor.turn = null;
    return part >= 1 ? 1 : Math.max(0.06, Math.abs(Math.cos(part * Math.PI)));
  }

  /** What a unit does between actions, which a stance can change. */
  private idle(actor: Actor, { model }: Puppet): string | null {
    const own = actor.stance?.idle?.name;
    return own && model.info.has(own) ? own : model.clips.idle;
  }

  /** How it falls, in the form it is in. */
  private fall({ model, state }: Puppet): string | null {
    const form = /^[A-Z]_/.exec(state.getCurrent(0)?.animation.name ?? "");
    const own = form && `${form[0]}Die`;
    return own && model.info.has(own) ? own : model.clips.die;
  }

  private setClip(actor: Actor, puppet: Puppet, kind: "idle" | "move" | "die"): void {
    const name = kind === "idle" ? this.idle(actor, puppet) : kind === "die" ? this.fall(puppet) : puppet.model.clips[kind];
    if (puppet.clip === `${kind}:${name}`) return;
    if (name) this.renderer.play(puppet, name, kind !== "die");
    puppet.clip = `${kind}:${name}`;
  }

  /** Plays clips one after another. The back view hands over to the front if it lacks one. */
  private run(actor: Actor, steps: Step[], time: number): Beat {
    const back = actor.puppets.back;
    if (back && !steps.every((step) => back.model.info.has(step.clip))) {
      actor.frontUntil = this.now + time;
      if ((actor.turn?.to ?? actor.view) === "back") this.turnTo(actor, "battle");
    }
    actor.script = { steps: [...steps], start: this.now, end: this.now + (steps[0].strikes ? 0 : time) };
    this.follow(actor);
    return steps[0];
  }

  /** Starts the next clip of a skill once it is due. */
  private follow(actor: Actor): void {
    const { script } = actor;
    if (!script?.steps.length || this.now < script.start + script.steps[0].at - 1e-3) return;
    const step = script.steps.shift()!;
    const puppet = this.pose(actor);
    if (!puppet?.model.info.has(step.clip)) return;
    this.renderer.play(puppet, step.clip, step.loop, step.from, step.rate);
    puppet.clip = `skill:${step.clip}`;
  }

  /** Whether it is still in the middle of a clip that plays once, or of a skill. */
  private acting(actor: Actor, puppet: Puppet): boolean {
    if (actor.diedAt !== null || (actor.script && this.now < actor.script.end)) return true;
    const track = puppet.state.getCurrent(0);
    return !!track && !track.loop && !track.isComplete();
  }

  /** Plays an attack so that its hit frame lands when the damage does. */
  private strike(actor: Actor, kind: "attack" | "skill", windup: number): Beat {
    const puppet = this.pose(actor);
    const name = puppet?.model.clips[kind];
    if (!puppet || !name) return { from: 0, rate: 1 };
    const info = puppet.model.info.get(name)!;
    const hit = info.hits[0] ?? Math.min(0.4, info.duration * 0.4);
    const rate = Math.min(2.5, Math.max(0.8, hit / windup));
    const from = Math.max(0, hit - windup * rate);
    this.renderer.play(puppet, name, false, from, rate);
    puppet.clip = `skill:${name}`;
    return { from, rate };
  }

  // ---- Effects ------------------------------------------------------------

  /** What a unit shows. Its role fills in whatever its recipe leaves out. */
  private moves(actor: Actor, by: Move): Moves {
    // A loaded attack looks like the skill that loads it.
    if (by === "attack" && actor.loaded) return this.moves(actor, "ability");
    const usual = BY_ROLE[UNIT_BY_ID.get(actor.sprite)?.role ?? "fighter"][by === "attack" ? "attack" : "skill"];
    const unit = UNIT_BY_ID.get(actor.sprite);
    const recipe = recipeOf(actor.sprite);
    const skill = by === "attack" ? recipe?.attack : unit && recipe?.skills?.[lookOf(unit)];
    const own = by === "ability" && unit && actor.fighterId !== null && finaleOf(unit, actor.star) ? { ...skill, ...recipe?.finale } : skill;
    if (!own || !this.effects.pack(actor.sprite)) return usual;
    return { ...own, trail: own.trail ?? usual.trail, hit: own.hit ?? (own.cuts ? [] : usual.hit), mend: own.mend ?? usual.mend };
  }

  /** Board position to the effects' tiles. Heights go up the screen, not into it. */
  private spot(at: Point, height = 0): [number, number, number] {
    return [at.x, -at.y * ROW, -height / LIFT];
  }

  private lens: Lens = (x, y, z, out) => this.camera.lay(x, -y / ROW, z * LIFT, out);

  /** Plays one of `owner`'s effects at a unit. */
  private show(
    name: string, owner: Actor, at: Actor, by: Move,
    options: Partial<Omit<Pose, "at">> & { height?: number; tint?: Quad; from?: Point; lasting?: boolean } = {},
  ): Playing | null {
    const own = this.effects.pack(owner.sprite);
    const pack = own?.effects[name] ? own : BUILTIN;
    const effect = pack.effects[name];
    if (!effect) return null;
    const height = options.height ?? (effect.spot === "body" ? CHEST : 0);
    const playing = this.effects.play(
      pack, effect,
      { ...options, at: this.spot(options.from ?? at.at, height) },
      { minor: by === "attack", tint: pack === BUILTIN ? options.tint : undefined },
    );
    // Some of the game's own repeat until told to stop.
    if (effect.loop && !options.lasting) this.later(BRIEF, () => playing?.stop());
    return playing;
  }

  /** Shows one of the looks that everyone shares, as a ring of our own unless the game's was imported. */
  private look({ effect: name, tint, scale = 1, height, lit = 1, mark }: (typeof LASTING)[Lasting], actor: Actor, until: number): Playing | null {
    const pack = this.effects.pack(STATUS_PACK);
    const effect = pack?.effects[name];
    const up = height ?? (effect ? (effect.spot === "body" ? CHEST : 0) : CHEST);
    const playing = this.effects.play(pack && effect ? pack : BUILTIN, effect ?? BUILTIN.effects.guard, { at: this.spot(actor.at, up), scale, mirror: 1 }, { tint: effect ? [lit, lit, lit, 1] : tint });
    if (playing) this.carried.push({ playing, actor, until, height: up, marks: mark && effect !== undefined });
    return effect ? playing : null;
  }

  /** Something helps someone from now on. */
  private flare(what: Flare, actor: Actor): void {
    const known = actor.helped.get(what);
    if (known && this.now - known.at < FLARING.rest) return;
    actor.helped.set(what, { amount: known?.amount ?? 0, at: this.now });
    this.look(FLARES[what], actor, this.now + FLARES[what].time);
  }

  /** Begins and ends whatever shows on a fighter that something is on it. */
  private syncStatus(fight: Fight, fighter: Fighter, actor: Actor): void {
    const on = new Set<Lasting>();
    const strength = new Map<Flare, number>();
    for (const { kind, amount } of fight.statusesOf(fighter)) {
      if (kind === "stun") on.add(actor.frozenUntil > this.now ? "frozen" : "stun");
      else if (kind === "might" || kind === "guard" || kind === "haste") strength.set(kind, amount);
      else if (kind !== "despot" && kind !== "reaved") on.add(kind);
    }
    for (const kind of on) {
      const known = actor.under.get(kind);
      if (known && (known.playing || this.now - known.pulsed < PULSE)) continue;
      actor.under.set(kind, { playing: this.look(LASTING[kind], actor, Infinity), pulsed: this.now });
    }
    for (const [kind, { playing }] of actor.under)
      if (!on.has(kind)) {
        playing?.stop();
        actor.under.delete(kind);
      }
    for (const kind of ["might", "guard", "haste"] as const) {
      const [before, amount] = [actor.helped.get(kind)?.amount ?? 0, strength.get(kind) ?? 0];
      if (amount - before >= FLARING.least) this.flare(kind, actor);
      const known = actor.helped.get(kind);
      if (known) known.amount = amount;
      else if (amount) actor.helped.set(kind, { amount, at: -Infinity });
    }
  }

  /** Shows what a trait does at one moment. */
  private stir(what: Stir, actor: Actor, by?: Actor): void {
    switch (what) {
      case "shielded": return this.flare("shield", actor);
      case "armed": return this.flare("might", actor);
      case "aided": return this.flare("aid", actor);
      case "finished":
        this.look(FLARES.finish, actor, this.now + FLARES.finish.time);
        this.popups.push({ at: { ...actor.at }, lift: 1.05, text: "Executed", color: COLOR.arts, size: 15, born: this.now });
        return;
      case "kindled":
      case "heroic":
        this.shining.push({ sign: signOf({ id: "laterano" }), actor, since: this.now });
        return;
      case "inherits": {
        if (!by) return this.flare("might", actor);
        const { from, height } = { from: { ...by.at }, height: CHEST };
        const playing = this.effects.play(BUILTIN, BUILTIN.effects.bolt, { at: this.spot(from, height), ...this.aim(from, height, actor), flies: true }, { tint: quadOf(signOf({ id: "sui" }).color) });
        const flight = --this.flights;
        if (playing) this.shots.set(flight, { playing, from, height, target: actor, to: { ...actor.at }, start: this.now, time: LEGACY });
        this.later(LEGACY, () => {
          this.stop(flight, actor.at);
          if (actor.diedAt === null) this.flare("might", actor);
        });
      }
    }
  }

  /** SP bursts out of someone's bar. */
  private reave(actor: Actor): void {
    if (actor.diedAt !== null) return;
    const size = this.tile * this.depth(actor.at.y);
    const { x, y } = this.project(actor.at);
    const { sparks } = this;
    sparks.unit = size;
    const bar = y - this.headroom(actor) - (actor.items.length ? size * 0.3 : 0);
    for (const share of [-0.3, -0.1, 0.1, 0.3]) {
      sparks.shards({ x: x + share * size, y: bar }, 5, 0.07, BAR.sp, 4.5);
      sparks.sparks({ x: x + share * size, y: bar }, 4, 6, [COLOR.sp, "#ffffff"]);
    }
    sparks.nova({ x, y: bar }, 0.5, COLOR.sp);
  }

  private later(wait: number, run: () => void): void {
    if (wait <= 0) run();
    else this.due.push({ at: this.now + wait, run });
  }

  /** The end of a unit's weapon: a place on the board and a height above it. It never reaches past a target close by. */
  private muzzle(actor: Actor, target?: Actor): { from: Point; height: number } {
    const bone = this.pose(actor)?.muzzle;
    const size = this.tile * this.depth(actor.at.y);
    if (!bone || !size) return { from: { x: actor.at.x + actor.facing * 0.4, y: actor.at.y }, height: CHEST };
    const feet = this.project(actor.at);
    const reach = (value: number, most = 1.2) => Math.max(-most, Math.min(most, value / size));
    const beside = target && Math.hypot(target.at.x - actor.at.x, (target.at.y - actor.at.y) * ROW) < BESIDE;
    return {
      from: { x: actor.at.x + reach(bone.worldX - feet.x, beside ? SHORT : undefined), y: actor.at.y },
      // Some weapons sweep the floor, and a shot from there looks like it comes from the feet.
      height: Math.max(0.25, reach(bone.worldY - (this.camera.height - feet.y))),
    };
  }

  /** Which way something points when it goes from one spot to a unit's chest. */
  private aim(from: Point, height: number, target: Actor): { mirror: 1 | -1; turn: number } {
    const across = target.at.x - from.x;
    const away = (from.y - target.at.y) * ROW + (CHEST - height) / TILT;
    return { mirror: across < 0 ? -1 : 1, turn: Math.atan2(away, Math.abs(across)) };
  }

  private begin(actor: Actor, target: Actor | undefined, by: Move, windup: number, beat: Beat, start = this.moves(actor, by).start ?? []): void {
    if (actor.diedAt !== null || actor.stunnedUntil > this.now) return;
    const tint = this.tint(actor, by);
    for (const { effect: name, with: moment, muzzle } of start) {
      const pack = this.effects.pack(actor.sprite);
      if (moment === "hit") {
        this.later(windup, () => {
          if (actor.diedAt !== null || actor.stunnedUntil > this.now || !target) return;
          // Without a muzzle the game drew it around the attacker's own pose.
          if (!muzzle) return void this.show(name, actor, actor, by, { mirror: actor.facing, tint });
          const { from, height } = this.muzzle(actor, target);
          this.show(name, actor, actor, by, { ...this.aim(from, height, target), from, height, pivot: muzzle, tint });
        });
        continue;
      }
      // The original starts with the animation, which here may begin part way in.
      const wait = (pack?.effects[name]?.delay ?? 0) - beat.from;
      this.later(wait / beat.rate, () => {
        if (actor.diedAt !== null) return;
        const held = muzzle && this.muzzle(actor);
        const playing = this.show(name, actor, actor, by, { mirror: actor.facing, pivot: muzzle, tint, ...held });
        if (!playing) return;
        if (held) this.carried.push({ playing, actor, until: this.now + windup + BRIEF, held: true });
        playing.rate = beat.rate;
        playing.update(Math.max(0, -wait) / beat.rate);
      });
    }
  }

  private launch(shot: number, source: Actor | undefined, thrower: Actor | undefined, target: Actor, by: Move, time: number): void {
    if (!source || !thrower) return;
    const { trail = "tracer", line } = this.moves(source, by);
    // What leaps on from an enemy starts at its chest.
    const { from, height } = thrower === source ? this.muzzle(source, target) : { from: { ...thrower.at }, height: CHEST };
    const playing = this.show(trail, source, source, by, { ...this.aim(from, height, target), from, height, tint: this.tint(source, by), lasting: true, flies: true });
    if (playing) this.shots.set(shot, { playing, from, height, target, to: { ...target.at }, start: this.now, time });
    if (line) this.draw(line, source, thrower, target, by, time + LINGER);
  }

  /** Draws a line from one unit to another that follows them both. */
  private draw(name: string, owner: Actor, from: Actor, target: Actor, by: Move, time: number): void {
    const end = from === owner ? this.muzzle(from) : { from: from.at, height: CHEST };
    const playing = this.show(name, owner, from, by, { ...end, tint: this.tint(owner, by), lasting: true });
    if (!playing) return;
    playing.reach(this.spot(target.at, CHEST));
    this.lines.push({ playing, owner, from, target, until: this.now + time });
  }

  /** Something sets off over the board, towards a place and not a unit. */
  private cross(shot: number, source: Actor, from: Point, to: Point, time: number, scale = 1): void {
    const { trail = "bolt" } = this.moves(source, "ability");
    const across = to.x - from.x;
    const playing = this.show(trail, source, source, "ability", {
      from, height: 0, tint: this.tint(source, "ability"), lasting: true, flies: true, scale,
      mirror: across < 0 ? -1 : 1, turn: Math.atan2((from.y - to.y) * ROW, Math.abs(across)),
    });
    if (playing) this.shots.set(shot, { playing, from, height: 0, target: null, to, start: this.now, time });
  }

  /** Lays a band over the floor between two places, as long as they are apart. */
  private join(name: string, owner: Actor, a: Point, b: Point): void {
    const [left, right] = a.x <= b.x ? [a, b] : [b, a];
    const [across, away] = [right.x - left.x, (left.y - right.y) * ROW];
    this.show(name, owner, owner, "ability", {
      from: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, height: 0, turn: Math.atan2(away, across),
      scale: LINK.scale, stretch: (Math.hypot(across, away) + LINK.past) / (LINK.length * LINK.scale),
    });
  }

  /** Ends it where it met someone, or where it left the board. */
  private stop(shot: number, at: Point): void {
    const flight = this.shots.get(shot);
    if (!flight) return;
    flight.playing.moveTo(this.spot(at, flight.height));
    flight.playing.stop();
    this.shots.delete(shot);
  }

  private land(shot: number | null, source: Actor | undefined, target: Actor, by: Move, burst = false): void {
    const flight = shot === null ? undefined : this.shots.get(shot);
    if (flight) {
      flight.playing.moveTo(this.spot(target.at, CHEST));
      flight.playing.stop();
      this.shots.delete(shot!);
    }
    if (!source) return;
    const moves = this.moves(source, by);
    const { cuts, line, scale: size = 1 } = moves;
    const hit = (burst && moves.burst) || (moves.hit ?? []);
    if (line && shot === null && source !== target) this.draw(line, source, source, target, by, LINGER);
    const mirror = target.at.x < source.at.x - 0.05 ? -1 : target.at.x > source.at.x + 0.05 ? 1 : source.facing;
    const tint = this.tint(source, by);
    // Attacks are drawn smaller, so abilities stand out.
    const scale = (by === "attack" ? 0.8 : 1) * size;
    const cut = cuts && [cuts[source.cuts++ % cuts.length]];
    for (const name of [...hit, ...(cut ?? [])]) this.show(name, source, target, by, { mirror, tint, scale });
  }

  private tint(actor: Actor, by: Move): Quad {
    const color = recipeOf(actor.sprite)?.color;
    if (color) return [...color, 1];
    if (by === "attack") return TINT.physical;
    const role = UNIT_BY_ID.get(actor.sprite)?.role;
    if (role === "healer") return TINT.heal;
    if (role === "tank") return TINT.guard;
    return role === "caster" || role === "support" ? TINT.arts : TINT.physical;
  }

  private clearEffects(): void {
    this.effects.clear();
    this.shining = [];
    for (const actor of this.actors.values()) {
      actor.under.clear();
      actor.helped.clear();
    }
    this.due = [];
    this.shots.clear();
    this.carried = [];
    this.lines = [];
    this.volley = null;
    this.marked.clear();
    this.summoned.clear();
    this.dark = null;
    this.blade = null;
    this.fields = [];
    this.ruins = [];
    this.stones = [];
  }

  private moveEffects(delta: number): void {
    const ready = this.due.filter(({ at }) => at <= this.now);
    this.due = this.due.filter(({ at }) => at > this.now);
    for (const { run } of ready) run();
    for (const flight of this.shots.values()) {
      const { playing, from, height, target, to, start, time } = flight;
      if (target?.diedAt === null) flight.to = { ...target.at };
      const part = Math.min(1, (this.now - start) / time);
      playing.moveTo(this.spot({ x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part }, target ? height + (CHEST - height) * part : height));
    }
    this.lines = this.lines.filter(({ playing, owner, from, target, until }) => {
      const end = from === owner ? this.muzzle(from) : { from: from.at, height: CHEST };
      playing.moveTo(this.spot(end.from, end.height));
      playing.reach(this.spot(target.at, CHEST));
      if (this.now >= until || owner.diedAt !== null) playing.stop();
      return !playing.done;
    });
    this.carried = this.carried.filter(({ playing, actor, until, held, fixed, height, marks }) => {
      if (actor.diedAt !== null || this.now >= until || (until === Infinity && this.fight?.result)) playing.stop();
      else if (fixed) return !playing.done;
      else if (held) {
        const { from, height } = this.muzzle(actor);
        playing.moveTo(this.spot(from, height));
      } else if (marks) {
        const row = [...actor.under].flatMap(([kind, { playing }]) => (LASTING[kind].mark && playing ? [playing] : []));
        const place = Math.max(0, row.indexOf(playing)) - (Math.max(1, row.length) - 1) / 2;
        playing.moveTo(this.spot({ x: actor.at.x + place * MARKS.apart, y: actor.at.y + MARKS.before }));
      } else playing.moveTo(this.spot(actor.at, height));
      return !playing.done;
    });
    if (this.fight?.result) {
      for (const { playing } of this.shots.values()) playing.stop();
      this.shots.clear();
    }
    this.effects.update(delta);
  }

  private drawEffects(from: number, to: number, under: boolean): void {
    // Rows count towards the viewer, and the effects' own Y away from them.
    const list = this.effects.between(-to * ROW + 1e-6, -from * ROW + 1e-6);
    if (!list.length) return;
    const { width, height } = this.camera;
    this.renderer.interlude(() => this.effects.draw(list, under, width, height, this.lens));
  }

  private drawUnits(delta: number): void {
    if (!this.renderer.begin(this.camera.width, this.camera.height)) return;
    this.moveEffects(delta);
    this.drawEffects(-99, 99, true);
    const guests = [...this.session.doctors, ...[...this.leaving.values()].map(({ guest }) => guest)].map((guest) => ({ guest, at: this.standing(guest) }));
    // Whoever towers over the board stands behind everyone, so that she hides nobody.
    const towers = (one: Actor | (typeof guests)[number]) => Number("grown" in one && one.grown !== null);
    const order = [...this.actors.values(), ...guests]
      .sort((a, b) => Number(this.inHand(a)) - Number(this.inHand(b)) || towers(b) - towers(a) || a.at.y - b.at.y);
    let row = -99;
    let turn = this.frames;
    for (const actor of order) {
      // Effects sit in front of their own row and behind the next one.
      if (!towers(actor) && actor.at.y > row + 0.05) {
        this.drawEffects(row, actor.at.y - 0.05, false);
        row = actor.at.y - 0.05;
      }
      if ("guest" in actor) {
        this.drawDoctor(actor.guest, actor.at);
        continue;
      }
      const front = this.puppet(actor, "battle");
      if (!front) continue;
      if (actor.arriving) this.deploy(actor, front);
      let width = this.turning(actor);
      let shown = this.puppet(actor, actor.view) ?? front;
      const walking = actor.walkingUntil > this.now && actor.diedAt === null;
      if (walking && actor.option && !front.model.clips.move) shown = this.puppet(actor, "base") ?? front;
      this.follow(actor);
      const strides = walking && actor.stridesUntil > this.now;
      const moving = strides || (walking && !this.acting(actor, shown));
      if (moving !== actor.jog.on) actor.jog = { on: moving, since: this.now };
      const jog = this.jogging(actor);
      if (jog) {
        shown = jog.puppet ?? shown;
        width = jog.puppet ? jog.width : width * jog.width;
      }
      const steps = (walking || jog?.puppet) && shown.model.clips.move;
      const acting = !strides && this.acting(actor, shown);
      actor.restingSince = steps || acting ? null : actor.restingSince ?? this.now;
      if (steps) {
        this.setClip(actor, shown, "move");
        shown.state.getCurrent(0).timeScale = actor.tempo;
      } else if (!acting && !(shown.clip.startsWith("skill:") && this.now - actor.restingSince! < HOLD)) this.setClip(actor, shown, "idle");
      const { skeleton, state } = shown;
      if (actor.stunnedUntil <= this.now || actor.diedAt !== null) {
        state.update(delta);
        // The side it is turning to has already begun.
        const next = actor.turn && actor.puppets[actor.turn.to];
        if (next && next !== shown) next.state.update(delta);
      }
      // A processor that is behind poses each unit every other frame. The clips were drawn at 30 a second anyway.
      const posed = !this.pace.heavy || shown !== actor.posed || turn++ % 2 === 0;
      if (posed) state.apply(skeleton);
      actor.posed = shown;
      const at = this.hand && this.inHand(actor) ? { ...this.hand } : this.project(actor.at);
      const falling = actor.drops ? 1 - Math.min(1, (this.now - actor.arrivedAt) / FALL.time) ** 2 : 0;
      at.y -= falling * FALL.high * this.tile;
      const raise = this.risingOf(actor.uid, true);
      const age = raise && !actor.enemy ? this.now - raise.strikes : Infinity;
      const scale = this.unitScale(actor) * this.hatching(actor) * swelling(age, actor.star);
      const [x, y, scaleX] = [at.x, this.camera.height - at.y, scale * actor.facing * width];
      const moved = skeleton.x !== x || skeleton.y !== y || skeleton.scaleX !== scaleX || skeleton.scaleY !== scale;
      Object.assign(skeleton, { x, y, scaleX, scaleY: scale });
      const [red, green, blue] = actor.frozenUntil > this.now ? FROZEN : actor.diedAt !== null && actor.liesUntil > actor.diedAt ? BROKEN : [1, 1, 1];
      Object.assign(skeleton.color, { r: red, g: green, b: blue, a: actor.alpha * (1 - falling * 0.8) });
      const reset = steps || jog || actor.diedAt !== null ? null : this.running(actor, skeleton);
      if (posed || moved || reset) skeleton.updateWorldTransform();
      this.renderer.draw(skeleton, actor.star, whiteness(age));
      reset?.();
    }
    this.drawEffects(row, 99, false);
    this.renderer.end();
  }

  /**
   * Swaps the walking sprite in and out. Returns null for a unit that is not walking, or has no such sprite.
   * It is seen from the front, so only a unit seen from behind turns round for it.
   */
  private jogging(actor: Actor): { puppet: Puppet | null; width: number } | null {
    if (actor.fighterId === null) return null;
    const base = this.puppet(actor, "base");
    if (!base?.model.clips.move) return null;
    const { on, since } = actor.jog;
    const part = actor.view !== "back" ? 1 : Math.min(1, (this.now - since) / JOG.turn);
    if (!on && part >= 1) return null;
    base.state.timeScale = JOG.rate;
    return { puppet: on === part >= 0.5 ? base : null, width: part >= 1 ? 1 : Math.max(0.06, Math.abs(Math.cos(part * Math.PI))) };
  }

  /** Eases a unit without a walking clip in and out of a run. The carousel turns slowly, so there it strolls. */
  private running({ jog, option }: Actor, skeleton: Puppet["skeleton"]): (() => void) | null {
    const part = Math.min(1, (this.now - jog.since) / JOG.turn);
    return takeStep(skeleton, option ? this.now / JOG.rate : this.now, jog.on ? part : 1 - part);
  }

  private drawDoctor({ player }: Guest, at: Point): void {
    const picture = this.renderer.picture(PICTURE);
    if (!picture) return;
    const gait = this.gaits.get(player.id);
    if (!gait) return;
    const flash = HURT.map((part) => part * gait.flash);
    const parts = gait.parts(this.project(at), this.tile * this.depth(at.y) * TALL, this.now);
    for (const { corners, cut } of parts)
      this.renderer.drawPart(picture, corners.map(({ x, y }) => ({ x, y: this.camera.height - y })), cut, flash);
  }

  private inHand(one: object): boolean {
    return "key" in one && (one.key === "card" || (this.hand !== null && one.key === `unit:${this.hand.uid}`));
  }

  private sameSpot(a: Spot | null, b: Spot | null): boolean {
    return a !== null && b !== null && a.area === b.area && a.index === b.index;
  }

  private unitScale(actor: Actor): number {
    const star = [1, 1, 1.08, 1.18][actor.star];
    return ((this.tile * 1.12) / STANDARD_HEIGHT) * this.depth(actor.at.y) * star * actor.size * this.growth(actor) * (actor.sprite === GIANT.sprite ? GIANT.scale : 1);
  }

  /** How many times its size a unit is in its finale. Its fall takes that away again. */
  private growth({ grown, diedAt }: Actor): number {
    if (!grown) return 1;
    const part = (since: number) => 1 - (1 - Math.min(1, (this.now - since) / GROW)) ** 3;
    return 1 + (grown.times - 1) * part(grown.since) * (diedAt === null ? 1 : 1 - part(diedAt));
  }

  /** A unit unfolds from the light that brought it. */
  private hatching(actor: Actor): number {
    const part = (this.now - actor.hatchedAt) / HAUL.out;
    return part >= 1 ? 1 : 1 - 0.4 * (1 - part) ** 2;
  }

  /** Pixels from a unit's feet to just above its head. */
  private headroom(actor: Actor): number {
    const height = actor.puppets.battle?.model.height ?? STANDARD_HEIGHT;
    if (actor.sprite === GIANT.sprite) return height * GIANT.head * this.unitScale(actor);
    return Math.min(640, Math.max(260, Math.min(height, height > 900 ? STANDARD_HEIGHT : height))) *
      this.unitScale(actor);
  }

  // ---- Floor --------------------------------------------------------------

  private hexPath(context: CanvasRenderingContext2D, at: Point, size: number): void {
    const corners: [number, number][] = [
      [-0.5, 1 / 3], [-0.5, -1 / 3], [0, -2 / 3], [0.5, -1 / 3], [0.5, 1 / 3], [0, 2 / 3],
    ];
    context.beginPath();
    corners.forEach(([x, y], index) => {
      const point = this.project({ x: at.x + x * size, y: at.y + y * size });
      if (index) context.lineTo(point.x, point.y);
      else context.moveTo(point.x, point.y);
    });
    context.closePath();
  }

  private drawGround(): void {
    const { ground: context, session, camera } = this;
    const { game } = session;
    context.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    context.clearRect(0, 0, camera.width, camera.height);
    this.stage.draw(context, this.now);
    if (game.phase === "carousel") this.drawRing(context);
    else {
      this.drawSavings(context);
      for (const prop of this.props.values()) prop.draw(context);
      for (const { rival, augments } of session.projectors ?? []) {
        const place = PROJECTOR[rival ? "rival" : "own"];
        drawProjector(context, this.project(place), projectorSize(this.tile * this.depth(place.y)), rival ? COLOR.enemy : COLOR.health, augments);
      }
      this.drawTiles(context);
      this.drawRuins(context);
      this.drawCount(context);
      const stones = this.seenStones();
      for (const stone of stones) if (!this.isHeld(stone)) this.drawReach(context, stone, false);
      const held = stones.find((stone) => this.isHeld(stone));
      if (held) this.drawReach(context, { ...held, at: this.stoneGoal(held) }, true);
      this.drawFinale(context);
      this.drawStones(context, stones);
      for (const at of this.plots()) this.drawPlot(context, at);
      const floor = { path: (at: Point, size: number) => this.hexPath(context, at, size), project: (at: Point) => this.project(at), tile: this.tile, now: this.now };
      for (const { hex, lit } of furnaces(session.viewed.board, this.fight)) drawFurnace(context, this.fight ? this.place(hex) : this.spotPlace({ area: "board", index: FURNACE }), lit, floor);
      if (session.across && !this.fight) for (const { lit } of furnaces(session.across.board, null)) drawFurnace(context, this.place(toArena(FURNACE, 1)), lit, floor);
    }
    this.drawBenchTargets(context);
    this.drawHolder(context);
    this.drawFlag(context);
    this.drawLoot(context, true);
    this.drawSigns(context, "floor");
    for (const { uid, star, strikes, struck } of this.rising) {
      const actor = this.actors.get(`unit:${uid}`);
      if (actor && struck && !this.inHand(actor)) drawRings(context, this.project(actor.at), this.tile * this.depth(actor.at.y), FLAT, star, this.now - strikes);
    }
    for (const guest of [...session.doctors, ...[...this.leaving.values()].map(({ guest }) => guest)]) this.drawFooting(context, guest);
    for (const actor of this.actors.values()) {
      if (this.inHand(actor)) continue;
      const at = this.project(actor.at);
      const size = this.tile * this.depth(actor.at.y);
      context.globalAlpha = actor.alpha * 0.55;
      context.fillStyle = COLOR.ink;
      context.beginPath();
      context.ellipse(at.x, at.y, size * 0.33, size * 0.13, 0, 0, Math.PI * 2);
      context.fill();
      if (actor.fighterId !== null) {
        context.globalAlpha = actor.alpha * 0.8;
        context.strokeStyle = actor.enemy ? COLOR.enemy : COLOR.health;
        context.lineWidth = 1.5;
        context.stroke();
        const { fight } = this;
        const fighter = fight?.fighters[actor.fighterId];
        if (fight && fighter && actor.diedAt === null) {
          for (const boon of fight.boons[fighter.side]) this.drawBoon(context, at, size, boon);
          if (fighter.empathy && !fight.result) drawEmpathy(context, at, size, fighter.empathy);
        }
        if (this.marked.has(actor.fighterId) && actor.diedAt === null) this.drawMark(context, at, size);
      }
      if (!this.isSelected(actor)) continue;
      context.globalAlpha = 1;
      if (actor.spot?.area === "bench") this.stage.benchSlot(context, actor.spot.index);
      else this.hexPath(context, actor.at, 0.94);
      context.strokeStyle = COLOR.act;
      context.lineWidth = 3;
      context.stroke();
    }
    context.globalAlpha = 1;
  }

  /** A Doctor's shadow, and the light that holds it in place until its turn on the carousel. */
  private drawFooting(context: CanvasRenderingContext2D, { player, ...guest }: Guest): void {
    const { game } = this.session;
    const stands = this.standing({ player, ...guest });
    const at = this.project(stands);
    const size = this.tile * this.depth(stands.y);
    const round = (radius: number) => {
      context.beginPath();
      context.ellipse(at.x, at.y, size * radius, size * radius * 0.4, 0, 0, Math.PI * 2);
    };
    const turn = game.carousel?.queue.find((entry) => entry.player === player.id);
    const wait = turn ? turn.release - game.elapsed : 0;
    if (wait > 0) {
      const { light, shade } = this.stage.arena;
      context.globalAlpha = Math.min(1, wait * 4);
      round(0.46);
      context.fillStyle = shade;
      context.fill();
      context.strokeStyle = light;
      context.lineWidth = 2;
      context.stroke();
    }
    const since = this.now - (this.landed.get(player.id) ?? -Infinity) - LANDS;
    if (since > 0 && since < 0.45) {
      const { light } = this.stage.arena;
      context.globalAlpha = 1 - since / 0.45;
      round(0.25 + 0.5 * Math.sqrt(since / 0.45));
      context.strokeStyle = light;
      context.lineWidth = 3;
      context.stroke();
    }
    // The higher it is, the smaller and fainter its shadow.
    const near = 1 / (1 + (this.gaits.get(player.id)?.lift ?? 0));
    context.globalAlpha = 0.55 * near;
    context.fillStyle = COLOR.ink;
    round(0.25 * near);
    context.fill();
    context.globalAlpha = 1;
  }

  private drawFlag(context: CanvasRenderingContext2D): void {
    const { flag } = this;
    const age = flag ? (this.now - flag.born) / 0.45 : 1;
    if (!flag || age >= 1) return;
    const at = this.project(flag.at);
    const size = this.tile * this.depth(flag.at.y) * (0.34 - age * 0.2);
    context.globalAlpha = 1 - age;
    context.strokeStyle = COLOR.act;
    context.lineWidth = 3;
    context.beginPath();
    context.ellipse(at.x, at.y, size, size * 0.4, 0, 0, Math.PI * 2);
    context.stroke();
    context.globalAlpha = 1;
  }

  /** Four points close in on someone a trait has marked. */
  private drawMark(context: CanvasRenderingContext2D, at: Point, size: number): void {
    context.save();
    context.translate(at.x, at.y);
    // The floor is seen at a slant.
    context.scale(size, size * 0.42);
    context.rotate(this.now * 0.5);
    context.globalAlpha = 1;
    context.strokeStyle = context.fillStyle = COLOR.mark;
    const reach = 0.5 + Math.sin(this.now * 4) * 0.02;
    context.lineWidth = 0.035;
    context.beginPath();
    context.arc(0, 0, reach, 0, Math.PI * 2);
    context.stroke();
    for (let side = 0; side < 4; side++) {
      context.rotate(Math.PI / 2);
      context.beginPath();
      context.moveTo(reach - 0.14, 0);
      context.lineTo(reach + 0.08, -0.11);
      context.lineTo(reach + 0.08, 0.11);
      context.fill();
    }
    context.restore();
  }

  /** What a whole team has, around the feet of each: points outwards for more damage, a closed wall for less taken. */
  private drawBoon(context: CanvasRenderingContext2D, at: Point, size: number, boon: Boon): void {
    context.save();
    context.translate(at.x, at.y);
    context.scale(size, size * 0.42);
    context.globalAlpha = 0.95;
    context.strokeStyle = context.fillStyle = COLOR[boon];
    const sides = 6;
    // The points stand in the gaps of the wall, for a team that has both.
    if (boon === "amp") context.rotate(Math.PI / sides);
    for (let side = 0; side < sides; side++) {
      context.rotate((Math.PI * 2) / sides);
      context.beginPath();
      if (boon === "amp") {
        context.moveTo(0.4, -0.11);
        context.lineTo(0.56, 0);
        context.lineTo(0.4, 0.11);
        context.fill();
      } else {
        context.lineWidth = 0.075;
        context.arc(0, 0, 0.44, -0.4, 0.4);
        context.stroke();
      }
    }
    context.restore();
  }

  /** Every stone on the board, before a fight or in one. */
  private seenStones(): Seen[] {
    const { fight } = this;
    if (!fight) return (this.session.stones ?? []).map(({ tile, ...stone }) => ({ ...stone, at: this.spotPlace({ area: "board", index: tile }) }));
    return ([0, 1] as const).flatMap((side) => {
      const { stones } = fight.setup.backing[side];
      return stones ? (["white", "black"] as const).map((which) => ({ uid: 0, black: which === "black", enemy: side !== this.side, at: this.place(arenaAt(stones[which], side)) })) : [];
    });
  }

  private isHeld({ uid }: Seen): boolean {
    return !this.fight && this.hand !== null && this.hand.uid === uid;
  }

  /** Where a stone in hand would lie if it were let go now. */
  private stoneGoal({ at }: Seen): Point {
    const { drag, across, takes } = this.session;
    if (drag?.kind !== "unit" || !drag.moved) return at;
    if (across) {
      const hex = this.hexUnder(drag.x, drag.y);
      return hex ? this.place(hex) : at;
    }
    const target = this.target();
    return target && takes?.(target) !== false ? this.spotPlace(target) : at;
  }

  private drawReach(context: CanvasRenderingContext2D, stone: Seen, held: boolean): void {
    const onBoard = ({ x, y }: Point) => y > -0.1 && y < ROWS - 0.9 && x > -COLS / 2 + 0.1 && x < COLS / 2 - 0.1;
    drawReach(context, stone, held, onBoard, (at) => this.project(at));
  }

  /** Stones fall into place when they come and wherever they are put. */
  private drawStones(context: CanvasRenderingContext2D, stones: Seen[]): void {
    const lain = this.lain;
    this.lain = new Map();
    for (const stone of stones) {
      if (this.isHeld(stone)) continue;
      const key = `${stone.enemy} ${stone.black}`;
      const was = lain.get(key);
      const since = was && Math.hypot(was.at.x - stone.at.x, was.at.y - stone.at.y) < 0.1 ? was.since : this.now;
      this.lain.set(key, { at: stone.at, since });
      drawLargeStone(context, this.project(stone.at), this.tile * this.depth(stone.at.y), this.now - since, stone.black, FLAT);
    }
  }

  /** The tiles Shu has planted, as seen by the viewer. */
  private plots(): Point[] {
    const farms = (id: string) => UNIT_BY_ID.get(id)?.traits.some((trait) => TRAIT_BY_ID.get(trait)?.code === "farmer");
    if (this.fight)
      return this.fight.fighters.filter(({ npc, defId }) => !npc && farms(defId)).map(({ tile, side }) => this.place(toArena(plot(tile), side)));
    const { viewed, across } = this.session;
    return [
      ...viewed.board.flatMap((unit, index) => (unit && farms(unit.id) ? [this.spotPlace({ area: "board", index: plot(index) })] : [])),
      ...(across?.board ?? []).flatMap((unit, index) => (unit && farms(unit.id) ? [this.place(toArena(plot(index), 1))] : [])),
    ];
  }

  private drawPlot(context: CanvasRenderingContext2D, at: Point): void {
    this.hexPath(context, at, 0.86);
    context.globalAlpha = 0.4;
    context.fillStyle = COLOR.soil;
    context.fill();
    context.globalAlpha = 0.95;
    context.strokeStyle = COLOR.heal;
    context.lineWidth = 2;
    context.stroke();
    context.lineCap = "round";
    for (const [x, y] of [[-0.26, -0.16], [0.02, -0.24], [0.28, -0.12], [-0.2, 0.2], [0.1, 0.12], [0.3, 0.24]]) {
      const foot = this.project({ x: at.x + x, y: at.y + y });
      const tall = this.tile * 0.12;
      context.beginPath();
      context.moveTo(foot.x, foot.y);
      context.lineTo(foot.x, foot.y - tall);
      context.moveTo(foot.x, foot.y - tall * 0.5);
      context.quadraticCurveTo(foot.x - tall * 0.5, foot.y - tall * 0.6, foot.x - tall * 0.6, foot.y - tall * 1.1);
      context.moveTo(foot.x, foot.y - tall * 0.5);
      context.quadraticCurveTo(foot.x + tall * 0.5, foot.y - tall * 0.6, foot.x + tall * 0.6, foot.y - tall * 1.1);
      context.stroke();
    }
    context.lineCap = "butt";
    context.globalAlpha = 1;
  }

  /** Tiles are part of the floor. Those a unit in hand can go to light up. */
  private drawTiles(context: CanvasRenderingContext2D): void {
    if (this.tiled < 0.01) return;
    const { light } = this.stage.arena;
    const lit = this.session.game.phase === "planning" ? this.lit : 0;
    const { across, drag } = this.session;
    const target = across ? null : this.target();
    const stone = !!this.stoneInHand();
    const under = across && drag && this.lit > 0.01 ? this.hexUnder(drag.x, drag.y) : null;
    context.lineWidth = 1;
    for (let row = 0; row < ROWS; row++)
      for (let col = 0; col < COLS; col++) {
        const own = row >= HALF_ROWS || !!across || stone;
        this.hexPath(context, { x: col + (row & 1 ? 0.5 : 0) - (COLS - 0.5) / 2, y: row }, 0.93);
        context.globalAlpha = this.tiled * (own ? 0.24 + lit * 0.5 : 0.14);
        context.strokeStyle = light;
        context.stroke();
        if (!own || lit < 0.01) continue;
        if (across) {
          if (!drag) continue;
          context.globalAlpha = under?.row === row && under.col === col ? 0.7 : 0.2 * lit;
          context.fillStyle = row >= HALF_ROWS ? COLOR.act : COLOR.enemy;
          context.fill();
          continue;
        }
        this.light(context, { area: "board", index: row >= HALF_ROWS ? (row - HALF_ROWS) * COLS + col : BOARD_SIZE + (HALF_ROWS - 1 - row) * COLS + COLS - 1 - col }, target);
      }
    context.globalAlpha = 1;
  }

  /** Fills the place whose outline is set, if the unit in hand can go there. */
  private light(context: CanvasRenderingContext2D, spot: Spot, target: Spot | null): void {
    const { drag, takes } = this.session;
    // As the light goes out nothing is in hand any more.
    const free = drag?.kind === "unit" || drag?.kind === "card" ? takes?.(spot) !== false : false;
    if (!free) return;
    context.globalAlpha = this.sameSpot(target, spot) ? 0.7 : 0.2 * this.lit;
    context.fillStyle = COLOR.act;
    context.fill();
  }

  private isSelected(actor: Actor): boolean {
    const { selection } = this.session;
    if (!selection || selection.kind === "prop") return false;
    return selection.kind === "unit"
      ? actor.uid === selection.uid && (!actor.enemy || !!this.session.across)
      : actor.fighterId === selection.fighterId;
  }

  private drawRing(context: CanvasRenderingContext2D): void {
    const { light, shade } = this.stage.arena;
    context.lineWidth = 2;
    for (const [radius, alpha] of [[RING.units + 0.55, 0.5], [RING.units - 0.55, 0]] as const) {
      context.beginPath();
      for (let step = 0; step <= 64; step++) {
        const angle = (step / 64) * Math.PI * 2;
        const at = this.project({ x: Math.cos(angle) * radius, y: 3.4 + Math.sin(angle) * radius });
        if (step) context.lineTo(at.x, at.y);
        else context.moveTo(at.x, at.y);
      }
      context.globalAlpha = alpha;
      context.fillStyle = shade;
      context.fill();
      context.globalAlpha = 0.85;
      context.strokeStyle = light;
      context.stroke();
    }
    context.globalAlpha = 1;
  }

  /** The unit that what is held would go to, and whether it can have it. */
  private holder(): { actor: Actor; spot: Spot | null; takes: boolean } | null {
    const { drag, viewed, atHome, takes, across, wears } = this.session;
    if (!atHome || (drag?.kind !== "item" && drag?.kind !== "remover")) return null;
    if (across) {
      const uid = this.wearerAt(drag.x, drag.y);
      const actor = uid === null ? undefined : this.actors.get(`unit:${uid}`);
      return actor ? { actor, spot: null, takes: wears?.(actor.uid) !== false } : null;
    }
    const spot = this.holderAt(drag.x, drag.y);
    const actor = spot && this.actors.get(`unit:${viewed[spot.area][spot.index]?.uid}`);
    return actor ? { actor, spot, takes: takes?.(spot) !== false } : null;
  }

  /** Lights the place of the unit that a held item would go to. */
  private drawHolder(context: CanvasRenderingContext2D): void {
    const holder = this.holder();
    if (!holder) return;
    const { actor, spot, takes } = holder;
    if (spot?.area === "bench") this.stage.benchSlot(context, spot.index);
    else this.hexPath(context, actor.at, 0.94);
    context.fillStyle = context.strokeStyle = takes ? COLOR.act : COLOR.enemy;
    context.globalAlpha = 0.6;
    context.fill();
    context.globalAlpha = 1;
    context.lineWidth = 3;
    context.stroke();
  }

  /** Points at the same unit from above, since those in front of it may hide its place. */
  private drawPointer(context: CanvasRenderingContext2D): void {
    const holder = this.holder();
    if (!holder) return;
    const { actor, takes } = holder;
    const at = this.project(actor.at);
    const size = this.tile * this.depth(actor.at.y);
    const foot = at.y - this.headroom(actor) - size * (actor.items.length ? 0.5 : 0.2);
    context.beginPath();
    context.moveTo(at.x, foot);
    context.lineTo(at.x - size * 0.17, foot - size * 0.2);
    context.lineTo(at.x + size * 0.17, foot - size * 0.2);
    context.closePath();
    context.lineJoin = "round";
    context.strokeStyle = BAR.solid;
    context.lineWidth = 4;
    context.stroke();
    context.fillStyle = takes ? COLOR.act : COLOR.enemy;
    context.fill();
  }

  private drawBenchTargets(context: CanvasRenderingContext2D): void {
    if (this.lit < 0.01 || this.session.across) return;
    const target = this.target();
    for (let index = 0; index < BENCH_SIZE; index++) {
      this.stage.benchSlot(context, index);
      this.light(context, { area: "bench", index }, target);
    }
    context.globalAlpha = 1;
  }

  /** How many units are fielded, large on the floor of the empty half, while there is room for more. */
  private drawCount(context: CanvasRenderingContext2D): void {
    const { count, counted } = this;
    if (!count || counted < 0.01) return;
    const place = { x: 0, y: 1.05 };
    const at = this.project(place);
    const size = this.tile * this.depth(place.y);
    context.save();
    context.translate(at.x, at.y);
    context.scale(1, FLAT);
    const glow = context.createRadialGradient(0, 0, 0, 0, 0, size * 1.7);
    glow.addColorStop(0, COLOR.act);
    glow.addColorStop(1, `${COLOR.act}00`);
    context.fillStyle = glow;
    context.globalAlpha = counted * 0.6;
    context.fillRect(-size * 1.7, -size * 1.7, size * 3.4, size * 3.4);
    context.globalAlpha = counted;
    context.font = `500 ${size * 1.3}px ${this.font}`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.lineJoin = "round";
    context.lineWidth = size * 0.1;
    context.strokeStyle = BAR.solid;
    const text = `${count.fielded}/${count.most}`;
    context.strokeText(text, 0, 0);
    context.fillStyle = COLOR.count;
    context.fillText(text, 0, 0);
    context.restore();
  }

  /** Beside the platform, a socket for each ten gold that would earn interest, filled for those its player has. */
  private drawSavings(context: CanvasRenderingContext2D): void {
    const { image, state } = this.pictures.get("/icons/prime.svg");
    const { light, seam, shade } = this.stage.arena;
    for (const { rival, tens, most } of this.session.savings ?? [])
      standsFor(this.camera, rival, most)
        .map((stand, index) => ({ stand, coin: index < tens && state === "ready" ? image : null }))
        // What is nearer the viewer is drawn later.
        .reverse()
        .forEach(({ stand, coin }) => drawStand(context, stand, coin, { light, seam, shade, held: COLOR.star }));
  }

  // ---- What origins gather --------------------------------------------------

  /** Matches what stands in the corners with the game. Whatever changes while its owner is in sight is seen to change. */
  private syncProps(delta: number): void {
    const { session, props } = this;
    if (session.game.phase === "carousel") {
      props.clear();
      this.owners.clear();
      return;
    }
    const world = { sparks: this.sparks, pictures: this.pictures, quake: () => void (this.shaken = this.now) };
    const again = session.again?.() ?? [];
    const sites = sitesFor(this.camera, session.landmarks ?? [], !!session.savings);
    const known = new Map(props);
    props.clear();
    for (const { landmark, at } of sites) {
      const { by, rival, kind, corner } = landmark;
      const key = `${by} ${rival} ${kind} ${corner}`;
      let prop = known.get(key);
      const fresh = !prop || prop.gone;
      // Until its pictures are there, nothing is. Whatever stood here all along is then simply there.
      if (!prop && !Prop.ready(kind, this.pictures)) {
        if (!this.owners.has(by)) this.late.add(key);
        continue;
      }
      const late = this.late.delete(key);
      if (!prop || fresh) prop = new Prop(landmark, world);
      known.delete(key);
      props.set(key, prop);
      const opened = !fresh && kind === "ursus" && landmark.won > prop.won;
      const before = again.find((one) => one.by === by && one.kind === kind);
      if (before && !fresh) prop.settle(before);
      if (this.calm.matches) prop.settle(landmark);
      else if (!fresh) prop.follow(landmark, () => this.waysOf(landmark));
      prop.update(this.now, delta, at);
      if (fresh && !late && this.owners.has(by) && !this.calm.matches) prop.arrive();
      if (opened && !rival && !this.calm.matches) this.fresh.forEach((uid, turn) => this.thrown.set(uid, { from: prop, place: this.camera.floorAt(at.x, at.y), turn, since: this.now }));
    }
    // Whoever no longer has the origin loses what stood for it. Someone who has gone took it along.
    const sight = session.across ? [0, 1] : (session.owners ?? session.doctors).map(({ player }) => player.id);
    for (const [key, prop] of known) {
      if (this.calm.matches || prop.gone || !sight.includes(prop.by)) continue;
      prop.leave();
      prop.update(this.now, delta, prop.site);
      props.set(key, prop);
    }
    this.owners = new Set(sight);
  }

  /** Where an origin's gains come from: whoever fell for them, or the units that earn them. What is cashed in goes to its owner, or to the shop while they are away. */
  private waysOf({ kind, rival, by }: Landmark): Ways {
    const actors = [...this.actors.values()].filter(({ fighterId, spot }) => fighterId !== null || spot?.area === "board");
    const fallen = actors.filter(({ diedAt }) => diedAt !== null);
    const foes = fallen.filter(({ enemy }) => enemy !== rival);
    const despots = foes.filter(({ fighterId }) => fighterId !== null && this.marked.has(fighterId));
    const wanted = { ursus: [despots, foes], karlan: [fallen], kazimierz: [fallen] }[kind];
    const from = [...wanted, actors.filter(({ enemy }) => enemy === rival)].find(({ length }) => length) ?? [];
    const guest = this.session.doctors.find(({ player }) => player.id === by);
    const { width, height } = this.camera;
    return {
      from: from.map(({ at }) => this.above(at, 0.35)).sort(() => Math.random() - 0.5),
      to: guest ? this.above(this.standing(guest), CHEST) : { x: width / 2, y: rival ? 0 : height - (this.session.across ? 0 : shopHeight(width, height) / 2) },
    };
  }

  // ---- Bars, loot and numbers ---------------------------------------------

  private drawOverlay(): void {
    const { overlay: context, session } = this;
    context.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    context.clearRect(0, 0, this.camera.width, this.camera.height);
    this.stage.drawAir(context, this.now);
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.imageSmoothingQuality = "high";
    const order = [...this.actors.values()].sort((a, b) => a.at.y - b.at.y);
    for (const actor of order) {
      if (!actor.puppets.battle) this.drawToken(context, actor);
      if (actor.diedAt === null) this.drawBars(context, actor);
    }
    if (this.blade && !drawBlade(context, this.blade, this.now, this.tile, ROWS, (at) => this.project(at))) this.blade = null;
    this.drawSigns(context, "air");
    this.shining = this.shining.filter(({ sign, actor, since }) => {
      drawSign(context, sign, "air", this.project(actor.at), this.tile * this.depth(actor.at.y), this.now - since);
      return this.now - since < SIGN && actor.diedAt === null;
    });
    this.drawPointer(context);
    this.drawLoot(context, false);
    for (const guest of [...session.doctors].sort((a, b) => a.player.doctor.at.y - b.player.doctor.at.y)) this.drawPlate(context, guest);
    this.drawRising(context);
    this.drawTrips(context);
    const stone = this.hand && this.stoneInHand();
    if (stone && this.hand) drawLargeStone(context, this.hand, this.tile * this.depth(this.camera.floorAt(this.hand.x, this.hand.y).y), 9, stone.black, FLAT);
    this.drawBeams(context);
    const bodies = session.doctors.map((guest) => this.standing(guest)).map((at) => ({ foot: this.project(at), tall: this.tile * this.depth(at.y) * TALL }));
    const covered = (place: Point) => bodies.some(({ foot, tall }) => covers(foot, tall, place));
    if (session.game.phase !== "carousel") for (const prop of this.props.values()) prop.drawOver(context, this.font, covered);
    this.sparks.draw(context);
    this.drawPopups(context);
  }

  /** Stands in for a sprite that is loading or was never downloaded. */
  private drawToken(context: CanvasRenderingContext2D, actor: Actor): void {
    const at = this.project(actor.at);
    const size = this.tile * this.depth(actor.at.y);
    context.globalAlpha = actor.alpha;
    context.fillStyle = actor.color;
    context.beginPath();
    context.arc(at.x, at.y - size * 0.36, size * 0.28, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = COLOR.ink;
    context.font = `700 ${size * 0.26}px ${this.font}`;
    const name = UNIT_BY_ID.get(actor.sprite)?.name ?? actor.sprite.replace("npc-", "");
    context.fillText(name.slice(0, 2).toUpperCase(), at.x, at.y - size * 0.35);
    context.globalAlpha = 1;
  }

  private drawBars(context: CanvasRenderingContext2D, actor: Actor): void {
    if (this.inHand(actor) || this.now < actor.arrivedAt + FALL.time || !actor.alpha) return;
    const at = this.project(actor.at);
    const size = this.tile * this.depth(actor.at.y);
    // Bench slots sit closer together than tiles.
    const width = size * (actor.spot?.area === "bench" ? 0.76 : actor.sprite === GIANT.sprite ? GIANT.bar : 0.9);
    const left = at.x - width / 2;
    // Three tiles fill the width. On the carousel the one item is the choice, so it is larger.
    const tile = actor.items.length ? (actor.option ? size * 0.4 : (width - 4) / 3) : 0;
    const tiles = at.y - this.headroom(actor) - tile;
    actor.items.forEach((item, index) =>
      this.drawTile(context, actor.option ? at.x - tile / 2 : left + index * (tile + 2), tiles, tile, item),
    );
    const { bars, reaved } = actor;
    if (!bars) return;
    const { hp, maxHp, shield, sp, maxSp, rounds, magazine, notes, room } = bars;
    const tall = Math.max(4, size * 0.06);
    const thin = maxSp || magazine ? Math.max(2, size * 0.026) : 0;
    const rim = 1.5;
    const usual = tall + (thin ? thin + 1 : 0) + rim * 2;
    // Notes have a strip of their own, below the others.
    const below = room ? thin + 1 : 0;
    const height = usual + below;
    const ranked = UNIT_BY_ID.has(actor.sprite);
    // Emblems are drawn for a bar ten units tall.
    const unit = usual / 10;
    const foot = tiles - (tile ? unit * 6 : 3);

    // One dark plate, leaning like the rest of the interface. Zero is its foot.
    context.save();
    context.translate(left, foot);
    context.transform(1, 0, -SLANT, 1, 0, 0);
    context.fillStyle = BAR.plate;
    // With an emblem, the bar starts out of sight behind it and is measured from its edge.
    const [reach, over] = ranked ? EMBLEM_REACH[actor.star] : [0, 0];
    const tail = ranked ? unit * (reach - 2) : 0;
    context.fillRect(tail, -height, width - tail, height);
    const strip = (x: number, y: number, long: number, high: number, [top, bottom]: readonly [string, string]) => {
      const fill = context.createLinearGradient(0, y, 0, y + high);
      fill.addColorStop(0, top);
      fill.addColorStop(1, bottom);
      context.fillStyle = fill;
      context.fillRect(x, y, long, high);
    };

    const start = ranked ? unit * (reach + over - 2) : rim;
    const hidden = ranked ? start - tail : 0;
    const long = width - rim - start;
    const top = rim - height;
    const total = Math.max(maxHp, hp + shield);
    const filled = (hp / total) * long;
    strip(start - hidden, top, hidden + long, tall, BAR.empty);
    strip(start - hidden, top, hidden + filled, tall, actor.enemy ? BAR.enemy : BAR.health);
    strip(start + filled, top, (shield / total) * long, tall, BAR.shield);
    context.fillStyle = BAR.plate;
    for (let mark = 300; mark < total; mark += 300)
      context.fillRect(start + (mark / total) * long - 0.5, top, 1, tall * 0.6);
    if (thin) {
      const stunned = actor.stunnedUntil > this.now;
      const line = -rim - thin - below;
      strip(start - hidden, line, hidden + long, thin, BAR.empty);
      // Everything past this point is needed on top.
      if (reaved && maxSp) strip(start + long / (1 + reaved), line, long - long / (1 + reaved), thin, BAR.reaved);
      const charged = stunned ? long : (magazine ? Math.floor(rounds) / magazine : sp / maxSp) * long;
      if (charged) strip(start - hidden, line, hidden + charged, thin, stunned ? BAR.stun : magazine ? BAR.rounds : BAR.sp);
      if (room) strip(start - hidden, -rim - thin, hidden + long, thin, BAR.empty);
      if (notes) strip(start - hidden, -rim - thin, hidden + (notes / room) * long, thin, BAR.notes);
      context.fillStyle = BAR.solid;
      for (let round = 1; round < magazine; round++) context.fillRect(start + (round / magazine) * long - 0.4, line, 0.8, thin);
      for (let note = 1; note < room; note++) context.fillRect(start + (note / room) * long - 0.4, -rim - thin, 0.8, thin);
    }
    context.restore();
    const level = actor.fighterId === null ? undefined : this.marked.get(actor.fighterId);
    if (level) drawCrown(context, { x: at.x, y: foot - height - 1 }, size * CROWN[Math.min(level, CROWN.length) - 1], level, this.now);
    if (!ranked) return;
    context.save();
    context.translate(left + unit * reach, foot - height / 2);
    context.scale(unit, unit);
    drawEmblem(context, actor.star, BAR.solid);
    context.restore();
  }

  /** A player's name and health over their Doctor. */
  private drawPlate(context: CanvasRenderingContext2D, { player, ...guest }: Guest): void {
    // One that is in the air has no name until it lands.
    if (this.gaits.get(player.id)?.lift) return;
    const stands = this.standing({ player, ...guest });
    const at = this.project(stands);
    const size = this.tile * this.depth(stands.y);
    const text = Math.max(11, Math.round(size * 0.17));
    const pad = Math.round(text * 0.4);
    const tall = Math.max(4, Math.round(size * 0.07));
    context.font = `600 ${text}px ${this.font}`;
    const health = `${guest.health}`;
    const names = context.measureText(player.name).width;
    const width = Math.max(size * 0.95, names + context.measureText(health).width + pad * 3.5);
    const height = text + pad * 1.4 + tall;
    // On the carousel some stand on the far edge, right under the stage bar.
    const top = Math.max(TOP, at.y - size * (TALL + 0.1) - height);
    // Beside the edge it moves inward, clear of the coins there.
    const row = this.camera.rowAt(top + height);
    const [middle, reach] = [this.project({ x: 0, y: row }).x, inside(this.camera) * this.tile * this.depth(row)];
    const left = this.session.savings?.length ? Math.max(middle - reach, Math.min(middle + reach - width, at.x - width / 2)) : at.x - width / 2;
    context.fillStyle = guest.mine ? COLOR.act : BAR.plate;
    context.fillRect(left, top, width, height);
    const line = top + pad * 0.7 + text / 2 + 0.5;
    context.fillStyle = COLOR.text;
    context.textAlign = "left";
    context.fillText(player.name, left + pad, line);
    context.textAlign = "right";
    context.fillText(health, left + width - pad, line);
    context.textAlign = "center";
    const foot = top + height - tall;
    const strip = (long: number, [light, dark]: readonly [string, string]) => {
      const fill = context.createLinearGradient(0, foot, 0, foot + tall);
      fill.addColorStop(0, light);
      fill.addColorStop(1, dark);
      context.fillStyle = fill;
      context.fillRect(left, foot, long, tall);
    };
    strip(width, BAR.empty);
    strip((width * guest.health) / START_HEALTH, guest.mine ? BAR.shield : guest.rival && !guest.visitor ? BAR.enemy : BAR.health);
  }

  /** An item as the interface shows it. */
  private drawTile(context: CanvasRenderingContext2D, x: number, y: number, size: number, item: Item): void {
    context.fillStyle = COLOR.ink;
    context.fillRect(x - 1.5, y - 1.5, size + 3, size + 3);
    context.drawImage(this.pictures.tile(item), x, y, size, size);
  }

  /** Loot lies over the units, except behind a Doctor. The floor's canvas is behind everyone. */
  private drawLoot(context: CanvasRenderingContext2D, behind: boolean): void {
    const { game, viewed, doctors } = this.session;
    if (game.phase === "carousel") return;
    const stands = doctors.map((guest) => this.standing(guest));
    for (const orb of viewed.orbs) {
      const { x, y } = this.own(placeOf(orb.hex));
      if (this.thrown.has(orb.uid)) {
        if (!behind) this.drawThrown(context, orb, { x, y });
        continue;
      }
      if (stands.some((at) => at.y > y && at.y - y < 2 && Math.abs(at.x - x) < 0.7) === behind) this.drawOrb(context, orb);
    }
  }

  /** It waits inside the chest until that bursts open, and is then thrown to its place. */
  private drawThrown(context: CanvasRenderingContext2D, orb: Orb, to: Point): void {
    const { from, place, turn, since } = this.thrown.get(orb.uid)!;
    const age = this.now - from.burst - turn * TOSSED.next;
    // The chest was already opened, or never will be.
    if (from.gone || this.now > since + TOSSED.patience) return void this.thrown.delete(orb.uid);
    if (from.burst < since || age < 0) return;
    const part = Math.min(1, age / TOSSED.time);
    const at = { x: place.x + (to.x - place.x) * part, y: place.y + (to.y - place.y) * part };
    this.drawOrb(context, orb, at, 0.4 * (1 - part) + 4 * TOSSED.high * part * (1 - part));
    if (part < 1) return;
    this.thrown.delete(orb.uid);
    const { sparks } = this;
    const foot = this.above(to, 0.05);
    sparks.unit = this.tile;
    sparks.nova(this.above(to, 0.25), 0.6, ORB_COLOR[orb.tier][1]);
    sparks.sparks(foot, 9, 7, ["#ffffff", ORB_COLOR[orb.tier][0]], -Math.PI / 2, 1.3);
    sparks.dust(foot, 5, 0.4, "#cfc8ba", 0.4);
  }

  /** Loot is an originium crystal whose faces catch the light as it turns. */
  private drawOrb(context: CanvasRenderingContext2D, orb: Orb, place = this.own(placeOf(orb.hex)), lift = 0): void {
    const at = this.project(place);
    const size = this.tile * 0.2;
    const [light, mid, dark] = ORB_COLOR[orb.tier];
    const y = at.y - lift * this.tile - size * 1.5 + Math.sin(this.now * 2.4 + orb.uid) * size * 0.16;
    const turn = Math.sin(this.now * 0.9 + orb.uid) * 0.32;
    context.save();
    context.globalAlpha = 0.5 / (1 + lift * 2);
    context.fillStyle = COLOR.ink;
    context.beginPath();
    context.ellipse(at.x, at.y, size * 0.8, size * 0.28, 0, 0, Math.PI * 2);
    context.fill();
    const glow = context.createRadialGradient(at.x, y, size * 0.4, at.x, y, size * 2.3);
    glow.addColorStop(0, mid);
    glow.addColorStop(1, "transparent");
    context.globalAlpha = 0.45 + Math.sin(this.now * 3 + orb.uid) * 0.1;
    context.fillStyle = glow;
    context.fillRect(at.x - size * 2.3, y - size * 2.3, size * 4.6, size * 4.6);
    context.globalAlpha = 1;
    context.translate(at.x, y);
    const face = (color: string, points: [number, number][]) => {
      context.fillStyle = color;
      context.beginPath();
      for (const [px, py] of points) context.lineTo(px * size, py * size);
      context.closePath();
      context.fill();
    };
    const left = -0.3 + turn;
    const right = 0.36 + turn;
    face(mid, [[0, -1.35], [-0.72, -0.45], [-0.72, 0.4], [0, 1.3], [left, 0.55], [left, -0.6]]);
    face(light, [[0, -1.35], [left, -0.6], [left, 0.55], [0, 1.3], [right, 0.55], [right, -0.6]]);
    face(dark, [[0, -1.35], [right, -0.6], [right, 0.55], [0, 1.3], [0.72, 0.4], [0.72, -0.45]]);
    context.strokeStyle = light;
    context.lineWidth = 1;
    context.stroke();
    context.restore();
  }

  private drawPopups(context: CanvasRenderingContext2D): void {
    const kindOf = ({ minor }: Popup) => (minor ? COUNT : NOTICE);
    this.popups = this.popups.filter((popup) => this.now - popup.born < kindOf(popup).time);
    context.lineJoin = "round";
    for (const popup of this.popups) {
      const { time, rise } = kindOf(popup);
      const age = (this.now - popup.born) / time;
      const at = this.project(popup.at);
      const y = at.y - this.tile * (popup.lift + age * rise);
      context.globalAlpha = (age < 0.6 ? 1 : 1 - (age - 0.6) / 0.4) * (popup.minor ? 0.85 : 1);
      context.font = `${popup.minor ? 600 : 700} ${popup.size}px ${this.font}`;
      context.lineWidth = popup.minor ? 2 : 3.5;
      context.strokeStyle = COLOR.ink;
      context.strokeText(popup.text, at.x, y);
      context.fillStyle = popup.color;
      context.fillText(popup.text, at.x, y);
    }
    context.globalAlpha = 1;
  }
}
