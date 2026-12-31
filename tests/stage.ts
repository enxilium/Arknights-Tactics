// One unit on a stage: what the tests of abilities, roles and traits share.
import assert from "node:assert/strict";
import { Fight, STEP, type Cue, type DamageKind, type Entrant, type Fighter } from "../lib/game/combat.ts";
import { toArena } from "../lib/game/hex.ts";
import { emblemParts, partsOf, type Item } from "../lib/game/items.ts";
import { moduleById } from "../lib/game/modules.ts";
import { unitDef, type UnitDef } from "../lib/game/set.ts";
import { SKILLS, type Skill } from "../lib/game/skills.ts";

export type Seen = Cue & { at: number };
export type Hit = Extract<Seen, { kind: "hit" }>;
export type Spot = [col: number, row: number];
export type Options = { foes?: Spot[]; allies?: { id?: string; at: Spot; items?: Item[] }[]; at?: Spot; star?: number; items?: Item[]; idle?: boolean; armor?: boolean };

const tileOf = (side: 0 | 1, [col, row]: Spot) =>
  Array.from({ length: 28 }, (_, tile) => tile).find((tile) => {
    const hex = toArena(tile, side);
    return hex.col === col && hex.row === row;
  })!;
let uids = 100;
export const wearing = (parts: Item["parts"]): Item => ({ uid: uids++, parts });
export const emblem = (trait: string): Item => ({ uid: uids++, parts: emblemParts(trait) });

/** One unit against tough enemies who do nothing. Allies do nothing either, unless they are told not to be idle. */
export function stage(id: string, { foes = [[3, 3]], allies = [], at = [3, 4], star = 1, items = [], idle = true, armor = false }: Options = {}) {
  const place = (unit: string, spot: Spot, side: 0 | 1, uid: number, held: Item[] = [], stars = 1): Entrant =>
    ({ uid, defId: unit, star: stars, items: held, tile: tileOf(side, spot) });
  const fight = new Fight(
    [place(id, at, 0, 0, items, star), ...allies.map((one, index) => place(one.id ?? "damazti", one.at, 0, index + 1, one.items))],
    foes.map((spot, index) => place("damazti", spot, 1, index + 50)), 1);
  const [me] = fight.fighters;
  const friends = fight.fighters.filter(({ side, uid }) => side === 0 && uid);
  const enemies = fight.fighters.filter(({ side }) => side === 1);
  for (const one of fight.fighters) one.rescue = one.crit = 0;
  for (const one of enemies) {
    one.maxHp = one.hp = 1e7;
    if (!armor) one.base.armor = one.base.resist = 0;
  }
  const seen: Seen[] = [];
  const step = () => {
    for (const one of [...enemies, ...(idle ? friends : [])]) one.stunned = 99;
    const begun = fight.cues.length;
    fight.step();
    for (const cue of fight.cues.slice(begun)) seen.push({ ...cue, at: fight.time });
  };
  const run = (seconds: number) => {
    for (let count = Math.round(seconds / STEP); count > 0 && !fight.result; count--) step();
  };
  const until = (done: () => boolean, what: string) => {
    for (let guard = 0; !done(); guard++) {
      assert.ok(guard < 800, what);
      step();
    }
  };
  /** Uses the ability at once and waits until it is over. */
  const begin = () => {
    me.sp = me.maxSp;
    if (me.reloads) me.rounds = 0;
    until(() => seen.some(({ kind }) => kind === "cast"), `${id} never uses its ability`);
  };
  const finish = () => until(() => !me.using, `${id}'s ability never ends`);
  const hits = (target?: Fighter): Hit[] =>
    seen.filter((cue): cue is Hit => cue.kind === "hit" && cue.type !== "heal" && cue.source === me.id && (!target || cue.target === target.id));
  /** Damage from someone, as an ability deals it. */
  const hurt = (source: Fighter, target: Fighter, amount: number, type: DamageKind = "true", via: "attack" | "ability" | "item" = "ability") =>
    (fight as unknown as { damage(...args: unknown[]): boolean }).damage(source, target, amount, type, false, via);
  const count = (kind: Cue["kind"]) => seen.filter((cue) => cue.kind === kind && (!("id" in cue) || cue.id === me.id)).length;
  return { fight, me, friends, enemies, seen, step, run, until, begin, finish, hits, count, hurt };
}
export const near = (actual: number, expected: number, what = "") =>
  assert.ok(Math.abs(actual - expected) <= Math.max(1, Math.abs(expected) * 0.01), `${what} ${actual} is not ${expected}`);

/** Lends a unit another skill for one test. */
export function lend(id: string, skill: Skill, run: () => void, clips: UnitDef["skill"]["clips"] = {}) {
  const def = unitDef(id);
  const own = def.skill;
  const code = `test-${id}`;
  SKILLS[code] = skill;
  def.skill = { code, name: "A test", numbers: {}, clips };
  try {
    run();
  } finally {
    def.skill = own;
    delete SKILLS[code];
  }
}

// ---- Two teams set up by hand, for what modules do ---------------------------

export const make = (id: string, uid = 0): Item => ({ uid, parts: partsOf(moduleById(id)) });
export const unit = (defId: string, tile: number, worn: string[] = [], more: Partial<Entrant> = {}): Entrant => ({
  uid: tile,
  defId,
  star: 1,
  tile,
  items: worn.map((id, index) => make(id, index)),
  ...more,
});
export const exactly = (actual: number, expected: number, message?: string) =>
  assert.ok(Math.abs(actual - expected) < 1e-6 * Math.max(1, Math.abs(expected)), `${message ?? ""} ${actual} is not ${expected}`);

/** Reaches into a fight to set up one exact moment. */
type Bench = {
  damage(source: Fighter, target: Fighter, raw: number, type: "physical" | "arts", crit: boolean, via: string): boolean;
  heal(source: Fighter, target: Fighter, raw: number): void;
  strike(self: Fighter, target: number): void;
  cast(self: Fighter, target: Fighter): void;
  fly(): void;
  refreshAll(): void;
  pass(self: Fighter): void;
  act(self: Fighter): void;
};
export function bench(home: Entrant[], away: Entrant[], seed = 1) {
  const fight = new Fight(home, away, seed);
  const inside = fight as unknown as Bench;
  const [me] = fight.fighters;
  const foes = fight.fighters.filter((fighter) => fighter.side === 1);
  /** Health and shield lost to one hit. */
  const hit = (source: Fighter, target: Fighter, raw: number, type: "physical" | "arts", via = "attack") => {
    const before = target.hp + target.shield;
    inside.damage(source, target, raw, type, false, via);
    return before - target.hp - target.shield;
  };
  /** Uses a unit's skill, with everyone else standing still. */
  const skill = (self: Fighter, target: Fighter) => {
    inside.cast(self, target);
    for (const other of fight.fighters) if (other !== self) other.stunned = 99;
    while (self.using) {
      inside.fly();
      inside.act(self);
    }
    // Long enough for the last shot to arrive.
    for (let step = 0; step < 20; step++) inside.fly();
  };
  return { fight, inside, me, foe: foes[0], foes, hit, skill };
}
