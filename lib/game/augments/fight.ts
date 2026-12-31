// What augments do in a fight: stats as it begins, and hooks like those of traits while it goes on.
import type { Fighter } from "../combat.ts";
import { distance, hexAt } from "../hex.ts";
import { emblemOf, traitsOf } from "../items.ts";
import { unitDef } from "../set.ts";
import type { Numbers } from "../skills.ts";
import { asFielded, countTraits } from "../traits.ts";
import type { TraitField, TraitHooks } from "../trait-kit.ts";
import { augment, type Taken } from "./list.ts";
import { COMPANIONS } from "./versions.ts";

/** What a side brings besides its units. `lost` is the health its player has lost. */
export type Backing = {
  augments: Pick<Taken, "id" | "count">[];
  lost: number;
  /** The tiles of Wang's stones, as their player counts them. Left out without him. */
  stones?: { white: number; black: number };
};
export const ALONE: Backing = { augments: [], lost: 0 };
/** In percent, except points of armor and resistance, and SP a second. Attack is attack without power. */
type Boost = { health?: number; atk?: number; attack?: number; speed?: number; points?: number; sp?: number; crit?: number; critDamage?: number };

/** The numbers of an augment a side has. Null without it. */
export const numbersFor = ({ augments }: Backing, id: string): Numbers | null => (augments.some((one) => one.id === id) ? (augment(id).numbers as Numbers) : null);

type FightCode = {
  /** For each unit its player fielded. Boosts of all augments add up. */
  boost?(unit: Fighter, team: Fighter[], n: Numbers, side: Backing, count: number): Boost;
  /** Abilities can crit. */
  sharp?: true;
  begin?(f: TraitField, n: Numbers): TraitHooks;
};

const rowOf = ({ tile }: Fighter) => hexAt(tile).row;
const FRONT = 0;
const BACK = 3;
const inFront = (team: Fighter[]) => team.filter((unit) => rowOf(unit) === FRONT).length;
/** Whoever stands and was fielded by the player. Helpers of traits are not in the team. */
const standing = ({ team }: TraitField) => team.filter(({ alive }) => alive);
/** Until the fight ends. */
const LASTING = Infinity;
/** How often to look at who stands where, in seconds. */
const LOOK = 0.5;

const phase: FightCode["begin"] = (f, n) => {
  let more = n.most ? n.more : 0;
  f.after(n.after, () => (more = n.most ?? n.more));
  return { more: (source) => (f.team.includes(source) ? more / 100 : 0) };
};

const dressing: FightCode["begin"] = (f, n) => ({
  hit(source, _, dealt) {
    if (!f.team.includes(source)) return;
    const over = f.heal(source, source, (dealt * n.heal) / 100);
    const room = n.shield ? (source.maxHp * n.shield) / 100 - source.shield : 0;
    if (over > 0 && room > 0) f.shield(source, Math.min(over, room), true);
  },
});

const cause: FightCode["boost"] = (unit, team, n) => {
  const own = traitsOf(unit.defId, unit.items);
  const allies = team.filter((other) => other !== unit && traitsOf(other.defId, other.items).some((trait) => own.includes(trait))).length;
  return { atk: n.atk * allies, points: n.points * allies };
};

/** What the augment of an origin gives the units of it. */
const forOrigin = (id: string, share: (n: Numbers, count: number) => number): FightCode => ({
  boost({ defId, items }, _, n, __, count) {
    const more = share(n, count);
    return traitsOf(defId, items).includes(COMPANIONS[id].origin) ? { atk: more, health: more } : {};
  },
});

export const FIGHT_CODE: Record<string, FightCode> = {
  "hold-the-gate": { boost: (_, team, n) => ({ health: n.health * inFront(team) }) },
  "suppressing-fire": {
    boost: (_, __, n) => ({ atk: n.atk }),
    begin(f, n) {
      let steps = 0;
      return {
        every: n.every,
        tick() {
          steps++;
          for (const unit of standing(f)) f.buff(unit, "suppressing-fire", { atk: (n.more * steps) / 100 }, LASTING);
        },
      };
    },
  },
  "second-phase": { begin: phase },
  "second-phase-2": { begin: phase },
  "second-phase-3": { begin: phase },
  "originium-dust": {
    begin(f, n) {
      let steps = 0;
      return {
        every: n.every,
        tick() {
          steps++;
          for (const foe of f.foes()) if (foe.front) f.buff(foe, "originium-dust", { points: -n.points * steps }, LASTING);
        },
      };
    },
  },
  "field-dressing": { begin: dressing },
  "field-dressing-2": { begin: dressing },
  "field-dressing-3": { begin: dressing },
  "close-ranks": {
    begin(f, n) {
      const look = () => {
        const units = standing(f);
        for (const unit of units) {
          const beside = units.filter((other) => other !== unit && distance(other.hex, unit.hex) <= 1).length;
          f.buff(unit, "close-ranks", { points: n.points * beside }, LASTING);
        }
      };
      look();
      return { every: LOOK, tick: look };
    },
  },
  "twin-gatekeepers": {
    boost: (unit, team, n) => (rowOf(unit) === FRONT && inFront(team) === n.units ? { health: n.health, points: n.points } : {}),
  },
  "travelling-light": { boost: ({ items }, _, n) => (items.length ? {} : { points: n.points }) },

  "glass-cannon": {
    begin(f, n) {
      const behind = new Set(f.team.filter((unit) => rowOf(unit) === BACK));
      for (const unit of behind) if (unit.alive) unit.hp *= n.health / 100;
      return { more: (source) => (behind.has(source) ? n.more / 100 : 0) };
    },
  },
  "common-cause": { boost: cause },
  "common-cause-2": { boost: cause },
  "joint-operation": {
    begin(f, n) {
      const traits = countTraits(f.team.map(asFielded));
      const more = (n.more * traits.filter(({ def, tier }) => tier === 1 && def.tiers.length > 1).length) / 100;
      return { more: (source) => (f.team.includes(source) ? more : 0) };
    },
  },
  "new-colours": { boost: ({ items }, _, n) => (items.some(emblemOf) ? { health: n.health, speed: n.speed } : {}) },
  "fatal-precision": { sharp: true, boost: (_, __, n) => ({ crit: n.crit }) },
  "fatal-precision-2": { sharp: true, boost: (_, __, n) => ({ crit: n.crit, critDamage: n.damage }) },
  "emergency-rescue": {
    begin(f, n) {
      const helped = new Set<Fighter>();
      const look = (unit: Fighter) => {
        if (unit.hp <= 0 || unit.hp >= (unit.maxHp * n.below) / 100 || helped.has(unit) || !f.team.includes(unit)) return;
        helped.add(unit);
        f.heal(unit, unit, (unit.maxHp * n.heal) / 100);
      };
      // Burns cost health without a blow.
      return { struck: look, every: LOOK, tick: () => standing(f).forEach(look) };
    },
  },
  "for-the-fallen": {
    begin(f, n) {
      let fallen = 0;
      return {
        fell(who) {
          if (!f.team.includes(who) || ++fallen !== n.fallen) return;
          for (const unit of standing(f)) f.buff(unit, "for-the-fallen", { atk: n.atk / 100, points: n.points }, LASTING);
        },
      };
    },
  },
  "field-generator": { boost: ({ items }, _, n) => (items.length ? { health: n.health, sp: n.sp } : {}) },
  "field-armament": { boost: ({ items }, _, n) => (items.length ? { health: n.health, attack: n.attack } : {}) },
  // It grows with every fight in which someone was sacrificed: see match.ts.
  "eternal-flame": forOrigin("eternal-flame", (n, count) => n.each * count),
  // What else these do is in match.ts, and in blacksteel.ts for the last.
  ...Object.fromEntries(["family-reunion", "third-halo", "made-man", "deeper-waters", "field-trial"].map((id) => [id, forOrigin(id, (n) => n.more)])),
  mentors: {
    boost({ defId }, team, n) {
      if (unitDef(defId).cost < 4) return {};
      const cheap = team.filter((other) => unitDef(other.defId).cost <= 2).length;
      return { health: n.health * cheap, speed: n.speed * cheap };
    },
  },

  "all-hands": { boost: (_, __, n) => ({ health: -n.health }) },
  colossus: { boost: (_, __, n) => ({ health: n.health }) },
  "behind-the-shieldwall": { boost: (unit, team, n) => (rowOf(unit) >= BACK - 1 ? { atk: n.atk * inFront(team) } : {}) },
  "backs-to-the-wall": { boost: (_, __, n, { lost }) => ({ health: n.health * lost, speed: n.speed * lost }) },
  "rising-tempo": { boost: (_, __, n, ___, count) => ({ speed: n.speed + n.each * count }) },
};

const working = ({ augments }: Backing) =>
  augments.flatMap(({ id, count }) => (Object.hasOwn(FIGHT_CODE, id) ? [{ code: FIGHT_CODE[id], n: augment(id).numbers as Numbers, count }] : []));

/** How large a side's units are drawn. */
export const sizeOf = (augments: readonly Pick<Taken, "id">[]): number => (augments.some(({ id }) => id === "colossus") ? 1.15 : 1);

/** Gives the units a player fielded what their augments add, once their traits have. */
export function applyAugments(team: Fighter[], side: Backing): void {
  const codes = working(side);
  if (!codes.length) return;
  for (const unit of team) {
    const sum: Required<Boost> = { health: 0, atk: 0, attack: 0, speed: 0, points: 0, sp: 0, crit: 0, critDamage: 0 };
    for (const { code, n, count } of codes)
      for (const [key, value] of Object.entries(code.boost?.(unit, team, n, side, count) ?? {}) as [keyof Boost, number][]) sum[key] += value;
    const { base } = unit;
    unit.maxHp = unit.hp = Math.round(unit.maxHp * (1 + sum.health / 100));
    base.attackBonus += (sum.atk + sum.attack) / 100;
    base.powerBonus += sum.atk / 100;
    base.speedBonus += sum.speed / 100;
    base.armor += sum.points;
    base.resist += sum.points;
    unit.spRegen += sum.sp;
    unit.crit = Math.min(1, unit.crit + sum.crit / 100);
    unit.critDamage += sum.critDamage / 100;
    unit.sharp ||= codes.some(({ code }) => code.sharp);
  }
}

/** Starts whatever one side's augments do during the fight. */
export const beginAugments = (side: Backing, field: TraitField): TraitHooks[] =>
  working(side).flatMap(({ code, n }) => code.begin?.(field, n) ?? []);
