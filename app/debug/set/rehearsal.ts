// A small fight that never ends: one unit attacks, uses its skill, and starts again.
import type { Focus, Framing } from "../../../app/play/camera.ts";
import type { Show } from "../../../app/play/session.ts";
import { ARENA_BY_TRAIT, type ArenaId } from "../../../lib/arenas.ts";
import { Fight, STEP, type Entrant, type Fighter, type Side } from "../../../lib/game/combat.ts";
import { COLS, ROWS, type Hex } from "../../../lib/game/hex.ts";
import { UNITS, unitDef } from "../../../lib/game/set.ts";
import { skillOf } from "../../../lib/game/skills.ts";

const ROW = 3;
/** Seconds at ease before each fight, so that another skill does not cut in. */
const EASE = 0.35;
/** Seconds of ordinary attacks before the skill, and of rest after it. */
const BEFORE = 1.3;
const AFTER = 0.9;
/** Some skills go on for the whole fight. */
const LONGEST = 9;

export class Rehearsal implements Show {
  artMissing = false;
  readonly atHome = false;
  readonly drag = null;
  readonly selection = null;
  readonly me = { items: [], augments: [] };
  readonly doctors = [];
  readonly verdict = null;
  readonly viewed = { id: 0, board: [], bench: [], orbs: [], items: [], augments: [] };
  /** Shows the whole board rather than the units up close. */
  whole = false;
  private near: Focus = { x: 0, y: ROW, across: 6 };
  arena: ArenaId = "rhodes";
  private fight: Fight | null = null;
  private left = 0;
  private endAt = 0;
  private showing: unknown[] = [];
  private unit: Fighter | null = null;
  private pinned: Fighter[] = [];
  readonly game: Show["game"];
  private readonly id: string;
  private readonly side: Side;
  private readonly onProblem: (text: string) => void;

  /** `side` 1 watches it as an opponent does. */
  constructor(id: string, side: Side, onProblem: (text: string) => void) {
    this.id = id;
    this.side = side;
    this.onProblem = onProblem;
    this.game = {
      phase: "combat",
      carousel: null,
      elapsed: 0,
      tick: (delta: number) => this.tick(delta),
      matchOf: () => ({ match: { fight: this.fight }, side: this.side }),
    };
  }

  get focus(): Framing {
    return this.whole ? "board" : this.near;
  }

  notify = () => {};
  poll = () => {};
  fail = (text: string) => this.onProblem(text);

  private tick(delta: number): void {
    // Another skill, or other clips for it, are shown at once.
    const { code, look, clips } = unitDef(this.id).skill;
    const showing = [code, look, clips];
    if (!this.fight || this.fight.time >= this.endAt || showing.some((part, index) => part !== this.showing[index])) {
      this.showing = showing;
      this.begin();
    }
    const fight = this.fight!;
    const unit = this.unit!;
    for (this.left += Math.min(delta, 0.1); this.left >= STEP; this.left -= STEP) {
      for (const one of this.pinned) one.stunned = 99;
      if (unit.maxSp && !unit.casts && !unit.using && fight.time >= BEFORE && !unit.action) unit.sp = unit.maxSp;
      fight.step();
      if (unit.casts && !unit.using && this.endAt === LONGEST) this.endAt = fight.time + AFTER;
    }
  }

  private begin(): void {
    const def = unitDef(this.id);
    const team = (id: string, tile: number, uid: number, npc = false): Entrant => ({ uid, defId: id, star: 1, items: [], tile, npc });
    const friend = UNITS.find(({ id, cost }) => id !== this.id && cost === 1) ?? def;
    // They start in the back rows, out of the way of the places they are then given.
    const fight = new Fight(
      [team(this.id, 21, 1), team(friend.id, 22, 2)],
      [team("soldier", 21, 3, true), team("soldier", 22, 4, true)],
      7,
    );
    const [unit, ally, first, second] = fight.fighters;
    const gap = Math.min(3, def.range);
    // In the middle of the board, so whatever crosses it has room.
    const col = Math.floor((COLS - gap) / 2);
    const spots: Hex[] = [{ col, row: ROW }, { col: col - 1, row: ROW - 1 }, { col: col + gap, row: ROW }, { col: col + gap, row: ROW - 1 }];
    [unit, ally, first, second].forEach((one, index) => fight.stand(one, spots[index]));
    for (const foe of [first, second]) foe.hp = foe.maxHp = 1e6;
    ally.maxHp *= 20;
    ally.hp = ally.maxHp / 2;
    unit.maxHp *= 20;
    unit.hp = unit.maxHp * 0.7;
    unit.crit = 0;
    unit.sp = 0;
    // Some skills answer an enemy's attack, so for those one enemy fights back.
    this.pinned = skillOf(def).struck ? [ally, second] : [ally, first, second];
    this.unit = unit;
    this.fight = fight;
    this.left = -EASE;
    this.endAt = LONGEST;
    this.arena = def.traits.map((trait) => ARENA_BY_TRAIT.get(trait)).find((home) => home) ?? "rhodes";
    const middle = col + gap / 2 + 0.5 - (COLS - 0.5) / 2;
    const x = this.side ? -middle : middle;
    if (this.near.x !== x) this.near = { x, y: this.side ? ROWS - 1 - ROW : ROW, across: 6 };
  }
}
