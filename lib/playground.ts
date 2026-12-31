// The playground: two teams made by hand, without a match around them, and the fights between them.
// Fights are the game's own, so what is seen here is what happens in a match.
import { FIGHT_CODE, type Backing } from "./game/augments/fight.ts";
import { augment, AUGMENTS, type AugmentDef } from "./game/augments/list.ts";
import { Fight, type Entrant, type FightSetup, type Side } from "./game/combat.ts";
import { BOARD_SIZE, COLS, HALF_ROWS, type Hex } from "./game/hex.ts";
import { carried, COMPONENTS, EMBLEM_TRAITS, emblemParts, isLoose, LENT, lentOf, mayHold, partsOf, tierOf, traitsOf, type Item } from "./game/items.ts";
import { GLORY_TO_WIN } from "./game/glory.ts";
import { FURNACE } from "./game/kazdel.ts";
import { MARK_THREE, MARK_TWO } from "./game/modules.ts";
import { Rng } from "./game/rng.ts";
import { ITEMS_PER_UNIT, START_HEALTH } from "./game/rules.ts";
import { ALL_UNITS, formsOf, rowOf, unitDef, type UnitDef } from "./game/set.ts";
import { newStones, settleStones, STONE_HOME, stoneFits, trade, type Stone } from "./game/stones.ts";
import { activeTrait } from "./game/traits.ts";

export type Parts = Item["parts"];
export type Placed = { uid: number; id: string; star: number; items: Item[]; reunion?: number };
export type Seat = { side: Side; index: number };
/** What a player has besides units: what a fight asks for, and what origins have gathered. */
export type Purse = { glory: number; health: number } & Record<(typeof GATHERED)[number], number>;
/** What only shows beside the arena, in the order that links have it. */
const GATHERED = ["infamy", "shards"] as const;
export type Team = Purse & { units: (Placed | null)[]; augments: { id: string; count: number }[]; /** Wang's, white and then black, wherever they lay last. */ stones: Stone[] };

/** Whoever can stand in a fight. A unit with forms always takes one first. */
export const FIGHTERS: UnitDef[] = ALL_UNITS.filter(({ id }) => !formsOf(id).length);

/** Everything a unit can wear. Read anew each time, since the set editor can add an emblem. */
export const GOODS = (): Record<"markOne" | "markTwo" | "markThree" | "emblems" | "lent", Parts[]> => ({
  markOne: COMPONENTS.map(({ id }) => [id]),
  markTwo: MARK_TWO.map(partsOf),
  markThree: MARK_THREE.map(partsOf),
  emblems: EMBLEM_TRAITS().map(({ id }) => emblemParts(id)),
  lent: LENT.map(({ id }) => [id]),
});

/** Augments that change a fight. Landship Crew does through its trait. */
export const FIGHT_AUGMENTS: AugmentDef[] = AUGMENTS.filter(({ id }) => Object.hasOwn(FIGHT_CODE, id) || id === "landship-crew");
/** Those that grow during a match, with what each step is. */
export const GROWING: Readonly<Record<string, string>> = { "rising-tempo": "Rounds", "eternal-flame": "Sacrifices" };

const LIMITS: Record<keyof Purse, [least: number, most: number]> = { glory: [0, GLORY_TO_WIN], health: [1, START_HEALTH], infamy: [0, 999], shards: [0, 999] };
const MOST_STEPS = 99;
const within = (value: unknown, least: number, most: number, otherwise: number) =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(most, Math.max(least, Math.round(value))) : otherwise;

const HOME = Object.values(STONE_HOME);

/** Whose tile one of the arena is, and which of theirs. The reverse of `toArena`. */
export const seatOn = ({ col, row }: Hex): Seat =>
  row >= HALF_ROWS ? { side: 0, index: (row - HALF_ROWS) * COLS + col } : { side: 1, index: (HALF_ROWS - 1 - row) * COLS + COLS - 1 - col };

/** Places in the order they fill up. The Soul Furnace comes last, since whoever stands there is sacrificed. */
const PLACES = [[0, 1, 2, 3], [1, 0, 2, 3], [], [3, 2, 1, 0]].map((rows) =>
  rows.flatMap((row) => [3, 2, 4, 1, 5, 0, 6].map((col) => row * COLS + col)).sort((a, b) => Number(a === FURNACE) - Number(b === FURNACE)));

export class Field {
  private last = 0;
  teams: [Team, Team] = [this.nobody(), this.nobody()];

  private nobody(): Team {
    return { units: Array(BOARD_SIZE).fill(null), augments: [], glory: 0, health: START_HEALTH, infamy: 0, shards: 0, stones: newStones(() => ++this.last) };
  }

  // ---- Units ----------------------------------------------------------------

  fielded(side: Side): Placed[] {
    return this.teams[side].units.flatMap((unit) => unit ?? []);
  }

  seatOf(uid: number): Seat | null {
    for (const side of [0, 1] as const) {
      const index = this.teams[side].units.findIndex((unit) => unit?.uid === uid);
      if (index >= 0) return { side, index };
    }
    return null;
  }

  unit(uid: number): Placed | null {
    const seat = this.seatOf(uid);
    return seat && this.teams[seat.side].units[seat.index];
  }

  /** Fields a new unit: on a tile, in place of whoever stands there, or else where there is room. Null on a full board. */
  add(id: string, side: Side, index = PLACES[rowOf(unitDef(id))].find((place) => !this.teams[side].units[place])): number | null {
    if (index === undefined) return null;
    const uid = ++this.last;
    this.teams[side].units[index] = { uid, id, star: 1, items: [] };
    this.settle(side);
    return uid;
  }

  remove(uid: number): void {
    const seat = this.seatOf(uid);
    if (seat) this.teams[seat.side].units[seat.index] = null;
  }

  /** Whoever stands there already trades places, across the middle too. */
  move(uid: number, to: Seat): void {
    const from = this.seatOf(uid);
    if (!from) return;
    const [here, there] = [this.teams[from.side].units, this.teams[to.side].units];
    [here[from.index], there[to.index]] = [there[to.index], here[from.index]];
    this.settle(0);
    this.settle(1);
  }

  raise(uid: number, star: number): void {
    const unit = this.unit(uid);
    if (unit) unit.star = star;
  }

  // ---- Stones ---------------------------------------------------------------

  /** The stones a side can place now. None without Wang. */
  stones(side: Side): Stone[] {
    return activeTrait(this.fielded(side), "boardmaster") ? this.teams[side].stones : [];
  }

  stone(uid: number): { side: Side; stone: Stone } | null {
    for (const side of [0, 1] as const) {
      const stone = this.stones(side).find((one) => one.uid === uid);
      if (stone) return { side, stone };
    }
    return null;
  }

  /** As a match moves them: onto either half, and in trade with whatever is on its own. */
  moveStone(uid: number, to: Seat): void {
    const found = this.stone(uid);
    if (!found) return;
    const { side, stone } = found;
    const { units: board, stones } = this.teams[side];
    const index = to.side === side ? to.index : BOARD_SIZE + to.index;
    if (stoneFits(board, stone.tile, index)) trade({ board, bench: [], stones }, stones, { area: "board", index: stone.tile }, { area: "board", index });
  }

  /** Stones make room for units. */
  private settle(side: Side): void {
    const { units: board, stones } = this.teams[side];
    if (this.stones(side).length) settleStones({ board, bench: [], stones });
  }

  // ---- Items ----------------------------------------------------------------

  /** The Mark I that a new one would join on a unit. */
  private half(unit: Placed, item: Item): Item | undefined {
    return isLoose(item) ? unit.items.find(isLoose) : undefined;
  }

  canEquip(uid: number, parts: Parts): boolean {
    const unit = this.unit(uid);
    const item: Item = { uid: 0, parts };
    if (tierOf(item) === 3 && unit?.items.some((one) => tierOf(one) === 3)) return false;
    return !!unit && mayHold(item, traitsOf(unit.id, unit.items)) && (unit.items.length < ITEMS_PER_UNIT || !!this.half(unit, item));
  }

  equip(uid: number, parts: Parts): boolean {
    if (!this.canEquip(uid, parts)) return false;
    const unit = this.unit(uid)!;
    const item: Item = { uid: ++this.last, parts: [...parts] };
    const half = this.half(unit, item);
    unit.items = half ? unit.items.map((one) => (one === half ? { ...item, parts: [half.parts[0], parts[0]] } : one)) : [...unit.items, item];
    return true;
  }

  /** Takes an item away, and with an emblem whatever only that let the unit hold. */
  unequip(uid: number, item: number): void {
    const unit = this.unit(uid);
    if (unit) unit.items = carried(unit.id, unit.items.filter((one) => one.uid !== item));
  }

  // ---- Sides ----------------------------------------------------------------

  set(side: Side, purse: Partial<Purse>): void {
    const team = this.teams[side];
    for (const key of Object.keys(purse) as (keyof Purse)[]) team[key] = within(purse[key], ...LIMITS[key], team[key]);
  }

  toggleAugment(side: Side, id: string): void {
    const team = this.teams[side];
    team.augments = team.augments.some((one) => one.id === id) ? team.augments.filter((one) => one.id !== id) : [...team.augments, { id, count: 0 }];
  }

  /** How far an augment that grows has grown. */
  count(side: Side, id: string, count: number): void {
    this.teams[side].augments = this.teams[side].augments.map((one) => (one.id === id ? { id, count: within(count, 0, MOST_STEPS, one.count) } : one));
  }

  clear(side: Side): void {
    this.teams[side] = this.nobody();
  }

  copy(from: Side, to: Side): void {
    this.field(this.teams[from], to);
  }

  /** Puts a copy of a team on a side. Its units and items are not those it was copied from. */
  private field(from: Team, to: Side): void {
    const team = structuredClone(from);
    for (const stone of team.stones) stone.uid = ++this.last;
    for (const unit of team.units) {
      if (!unit) continue;
      unit.uid = ++this.last;
      for (const item of unit.items) item.uid = ++this.last;
    }
    this.teams[to] = team;
  }

  swap(): void {
    this.teams.reverse();
  }

  // ---- Fights ---------------------------------------------------------------

  /** A side's units as a match would send them into a fight, tile by tile. */
  lineup(side: Side): (Placed | null)[] {
    const { units, augments } = this.teams[side];
    const reunited = augments.some(({ id }) => id === "family-reunion") ? this.reunited(side) : undefined;
    const team = units.map((unit) => unit && { ...unit, reunion: unit.uid === reunited ? augment("family-reunion").numbers.stars : undefined });
    const fielded = team.flatMap((unit) => unit ?? []);
    const level = (item: Item) => {
      const lent = lentOf(item);
      return lent ? { ...item, level: activeTrait(fielded, lent.trait)?.level ?? 1 } : { ...item };
    };
    return team.map((unit) => unit && { ...unit, items: unit.items.map(level) });
  }

  /** The unit that Family Reunion counts for more: the dearest Sui unit with 3 stars. */
  private reunited(side: Side): number | undefined {
    return this.fielded(side)
      .filter(({ id, star, items }) => star === 3 && traitsOf(id, items).includes("sui"))
      .sort((a, b) => unitDef(b.id).cost - unitDef(a.id).cost)[0]?.uid;
  }

  setup(seed: number): FightSetup {
    const team = (side: Side): Entrant[] => {
      const { glory } = this.teams[side];
      return this.lineup(side).flatMap((unit, tile) => (unit ? [{ uid: unit.uid, defId: unit.id, star: unit.star, tile, items: unit.items, glory, reunion: unit.reunion }] : []));
    };
    const backing = (side: Side): Backing => {
      const [white, black] = this.stones(side);
      return {
        augments: this.teams[side].augments.map((one) => ({ ...one })), lost: START_HEALTH - this.teams[side].health,
        ...(white && black ? { stones: { white: white.tile, black: black.tile } } : {}),
      };
    };
    return { home: team(0), away: team(1), seed, npcScale: 1, backing: [backing(0), backing(1)] };
  }

  /** The same number gives the same fight. */
  fight(seed: number): Fight {
    const { home, away, npcScale, backing } = this.setup(seed);
    return new Fight(home, away, seed, npcScale, backing);
  }

  // ---- Links ----------------------------------------------------------------

  /** Both teams in letters that a link can hold. */
  encode(): string {
    const packed = this.teams.map((team) => {
      const { units, augments, glory, health, stones } = team;
      // Only once there is something, so that a team is still the same as when it was saved before there was any of it.
      const [laid, gathered] = [stones.some(({ tile }, index) => tile !== HOME[index]), GATHERED.some((key) => team[key])];
      return [
        units.flatMap((unit, index) => (unit ? [[index, unit.id, unit.star, unit.items.map(({ parts }) => parts.join("+"))]] : [])),
        augments.map(({ id, count }) => [id, count]),
        // Gold stood here once, and the links from then still open.
        0, glory, health,
        ...(laid || gathered ? [laid ? stones.map(({ tile }) => tile) : 0] : []),
        ...(gathered ? [GATHERED.map((key) => team[key])] : []),
      ];
    });
    return btoa(JSON.stringify(packed)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
  }

  /** One team by itself, in the same letters. Two teams that are alike give the same. */
  pack(side: Side): string {
    const alone = new Field();
    alone.teams[0] = this.teams[side];
    return alone.encode();
  }

  /** Puts a packed team on a side, in place of whoever stands there. False if it is none. */
  unpack(text: string, side: Side): boolean {
    const packed = Field.decode(text);
    if (packed) this.field(packed.teams[0], side);
    return !!packed;
  }

  /** Leaves out whatever is not in the game any more. Null if it is no such link at all. */
  static decode(text: string): Field | null {
    let packed: unknown;
    try {
      packed = JSON.parse(atob(text.replaceAll("-", "+").replaceAll("_", "/")));
    } catch {
      return null;
    }
    if (!Array.isArray(packed) || packed.length !== 2 || !packed.every(Array.isArray)) return null;
    const field = new Field();
    const rows = (list: unknown): unknown[][] => (Array.isArray(list) ? list.filter(Array.isArray) : []);
    const known = new Set(Object.values(GOODS()).flat().map((parts) => [...parts].sort().join("+")));
    for (const side of [0, 1] as const) {
      const [units, augments, , glory, health, stones, gathered] = packed[side] as unknown[];
      for (const [index, id, star, items] of rows(units)) {
        if (typeof index !== "number" || !(index in field.teams[side].units) || !FIGHTERS.some((one) => one.id === id)) continue;
        const uid = field.add(id as string, side, index)!;
        field.raise(uid, within(star, 1, 3, 1));
        for (const item of Array.isArray(items) ? items : [])
          if (typeof item === "string" && known.has(item.split("+").sort().join("+"))) field.equip(uid, item.split("+") as Parts);
      }
      for (const [id, count] of rows(augments)) {
        if (!FIGHT_AUGMENTS.some((one) => one.id === id) || field.teams[side].augments.some((one) => one.id === id)) continue;
        field.toggleAugment(side, id as string);
        field.count(side, id as string, count as number);
      }
      field.set(side, { glory, health } as Partial<Purse>);
      if (Array.isArray(gathered)) field.set(side, Object.fromEntries(GATHERED.map((key, index) => [key, gathered[index]])));
      if (Array.isArray(stones) && stones.length === HOME.length && new Set(stones).size === HOME.length && stones.every((tile) => Number.isInteger(tile) && tile >= 0 && tile < 2 * BOARD_SIZE))
        field.teams[side].stones.forEach((stone, index) => (stone.tile = stones[index]));
      field.settle(side);
    }
    return field;
  }
}

/** What is counted for each unit in a fight. */
export const COUNTED = ["damageDealt", "healed", "blocked", "taken", "casts", "defeats"] as const;
export type Tally = { uid: number; id: string; side: Side; star: number; survived: number } & Record<(typeof COUNTED)[number], number>;
export type Score = { fights: number; wins: [number, number]; draws: number; seconds: number; units: Tally[] };

/** How far the true win rate may be from the one seen, in 19 of 20 cases (Wilson's interval, which also holds near 0 and 1). */
export function marginOf(wins: number, fights: number): number {
  const [share, z] = [wins / fights, 1.96];
  return (z / (1 + z ** 2 / fights)) * Math.sqrt((share * (1 - share)) / fights + z ** 2 / (4 * fights ** 2));
}

/** The same two teams fighting many times, each time with other luck. */
export class Trial {
  private readonly field: Field;
  private readonly rng: Rng;
  private readonly wins: [number, number] = [0, 0];
  private fights = 0;
  private seconds = 0;
  private readonly sums: Tally[];

  /** Later changes to the field do not reach it. */
  constructor(field: Field, seed: number) {
    this.field = new Field();
    this.field.teams = structuredClone(field.teams);
    this.rng = new Rng(seed);
    this.sums = ([0, 1] as const).flatMap((side) =>
      this.field.fielded(side).map(({ uid, id, star }) => ({ uid, id, side, star, survived: 0, damageDealt: 0, healed: 0, blocked: 0, taken: 0, casts: 0, defeats: 0 })));
  }

  run(fights: number): void {
    for (; fights > 0; fights--) {
      const fight = this.field.fight(this.rng.int(2 ** 31));
      const { winner } = fight.finish();
      this.fights++;
      this.seconds += fight.time;
      if (winner !== null) this.wins[winner]++;
      this.sums.forEach((sum, index) => {
        const fighter = fight.fighters[index];
        for (const key of COUNTED) sum[key] += fighter[key];
        if (fighter.alive) sum.survived++;
      });
    }
  }

  /** Wins are counted, everything else is for one fight on average. */
  get score(): Score {
    const { fights, wins, sums } = this;
    const each = Math.max(1, fights);
    return {
      fights,
      wins: [...wins],
      draws: fights - wins[0] - wins[1],
      seconds: this.seconds / each,
      units: sums.map((sum) => ({ ...sum, survived: sum.survived / each, ...Object.fromEntries(COUNTED.map((key) => [key, sum[key] / each])) })),
    };
  }
}
