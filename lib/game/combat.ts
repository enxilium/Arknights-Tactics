// Fixed-step combat. It knows nothing about the screen: everything visible is
// described by cues, so visuals can change without changing who wins.
import { ALONE, applyAugments, beginAugments, numbersFor, type Backing } from "./augments/fight.ts";
import { arenaAt, BOARD_SIZE, COLS, distance, hexAt, EDGES, hexIndex, neighbours, placeOf, ROW_GAP, ROWS, stepToward, toArena, type Hex, type Place } from "./hex.ts";
import { itemPower, itemStats, moduleOf, traitsOf, type Item, type Stats } from "./items.ts";
import { MODULE_CODE, type ModuleField, type ModuleHooks } from "./module-code.ts";
import { BURN, type Power } from "./modules.ts";
import { Rng } from "./rng.ts";
import { attacksWithArts, kindOf, NO_ROLE, ROLE_RULES, type RoleRule } from "./roles.ts";
import { SHOT, SP_PER_ROUND, starGrowth, TIME } from "./rules.ts";
import { npcDef, unitDef, type Role, type RoleStats, type UnitDef } from "./set.ts";
import { finaleOf, skillNumbers, skillOf, type Blow, type Field, type Mods, type Numbers, type Skill, type Spot, type Sweep } from "./skills.ts";
import { attackTiming, openTiming, PLAIN, strikeTiming, type SkillClips, type Step } from "./timing.ts";
import { statusesOf, type Status, type Stir } from "./status.ts";
import type { Boon, TraitField, TraitHooks } from "./trait-kit.ts";
import { activeTrait, applyTraits, asFielded, beginTraits, type Fielded } from "./traits.ts";

export const STEP = 0.05;
/** How long a step to the next tile takes. */
export const MOVE_TIME = 0.4;
/** What overtime multiplies: how fast everyone attacks and walks, all damage, all healing, new shields, and how long new stuns last. */
const OVERTIME = { speed: 2, damage: 2, healing: 0.33, shield: 0.33, stun: 0.33 };
const CRIT_DAMAGE = 1.4;
/** How soon after an attack a second strike follows. */
const AGAIN_TIME = 0.15;
/** How long being pulled, pushed or leaping takes. */
const SHOVE_TIME = 0.25;
/** The most that chances to dodge add up to. */
const MAX_DODGE = 0.5;
/** How far modules reach that affect enemies nearby. */
export const AURA_RANGE = 2;
/**
 * What crosses the board: tiles a second, the reach of each in tiles, and how far apart they set off in seconds. What is
 * larger begins and ends this many tiles off the board, and sets off this many seconds after the one before.
 */
const WAVE = { speed: 6, reach: 0.6, scatter: 0.4, beyond: 1.5, apart: 0.3 };

export type Side = 0 | 1;
export type Entrant = {
  uid: number;
  /** A set unit id, or an NPC id when `npc` is true. */
  defId: string;
  npc?: boolean;
  star: number;
  tile: number;
  items: Item[];
  /** Its owner's Glory. */
  glory?: number;
  /** Star levels it counts for besides its own, for a trait that counts those. */
  reunion?: number;
};

export type FightSetup = { home: Entrant[]; away: Entrant[]; seed: number; npcScale: number; backing: readonly [Backing, Backing] };

/** True damage ignores armor and resistance. */
export type DamageKind = "physical" | "arts" | "true";
/** Damage from an item never triggers further item powers. */
type Via = "attack" | "ability" | "item";
export type Move = Exclude<Via, "item">;
type Shot = {
  id: number; source: Fighter; target: Fighter; left: number; amount: number; crit: boolean;
  /** How it looks, and how modules count it. An attack made during a skill looks like the skill. */
  by: Move; via: Move; options: Blow;
};

export type Cue =
  /** `thrown` units are moved by someone else, or leap. Those in stride walk while they use their skill. */
  | { kind: "move"; id: number; from: Hex; to: Hex; time: number; thrown?: true; stride?: true }
  /** Attacks made during a skill name the clip to play. */
  | { kind: "attack"; id: number; target: number; windup: number; by: Move; step?: Step }
  /** The clips a skill plays, one after another. `windup` is when it first strikes. */
  | { kind: "cast"; id: number; target: number; windup: number; time: number; steps: Step[] }
  /** The skill's lasting effect shows on someone. */
  | { kind: "glow"; source: number; target: number; time: number }
  /** A skill healed someone. */
  | { kind: "mend"; source: number; target: number }
  /** A shot leaves for its target and arrives after `time`. */
  | { kind: "launch"; shot: number; source: number; from: number; target: number; by: Move; time: number }
  /** An attack or ability reaches its target. Blows struck by hand have no shot. */
  | { kind: "land"; shot: number | null; source: number; target: number; by: Move; burst?: true }
  /** Something sets off across the board, and later stops. `scale` is given for what is larger than usual. */
  | { kind: "cross"; shot: number; source: number; from: Place; to: Place; time: number; scale?: number; blade?: true }
  /** Someone tears across everything around a place. */
  | { kind: "swipe"; id: number; hex: Hex }
  /** A finale begins. */
  | { kind: "finale"; id: number; time: number }
  /** Something shakes the whole board. */
  | { kind: "quake"; id: number }
  /** Someone is seen beside another for a moment, or back on its tile. */
  | { kind: "dash"; id: number; target: number | null }
  /** A stone is laid on a tile, and lies there for a while. */
  | { kind: "stone"; id: number; hex: Hex; time: number }
  /** A skill's lasting effect opens over a place, until its user falls. */
  | { kind: "whirl"; id: number; hex: Hex; scale: number }
  /** A row of the arena breaks, and mends after a while or when its user falls. */
  | { kind: "shatter"; id: number; row: number; time: number }
  /** A field opens around the unit and goes where it goes. */
  | { kind: "field"; id: number; reach: number }
  /** Someone called by a skill stands beside its user for a while. */
  | { kind: "summon"; id: number; time: number }
  | { kind: "stop"; shot: number; place: Place }
  /** Two units are joined for a moment. */
  | { kind: "link"; source: number; ends: [number, number] }
  /** A skill that is held does its part again. */
  | { kind: "tick"; id: number; target: number }
  | { kind: "hit"; source: number; target: number; amount: number; type: DamageKind | "heal"; crit: boolean }
  | { kind: "shield"; target: number; amount: number }
  | { kind: "avoid"; target: number; how: "dodge" | "block" }
  | { kind: "status"; target: number; status: "stun" | "frozen"; time: number }
  /** A trait marks someone, or stops. `level` is the trait's. */
  | { kind: "mark"; target: number; on: boolean; level: number }
  /** A trait does something for someone, or to them, that no blow would show. `by` is where it comes from. */
  | { kind: "stir"; target: number; what: Stir; by?: number }
  /** Someone found something for its player. */
  | { kind: "find"; id: number; what: "gold" | "module" }
  /** Someone gets up again instead of falling. */
  | { kind: "rise"; id: number }
  /** Whoever fell may stand up again within `time`, and is seen lying there until then. Zero once it may not. */
  | { kind: "lie"; id: number; time: number }
  | { kind: "death"; id: number };

/** One of a wave. `left` counts steps, and it has not set off until `wait` is over. */
type Runner = { id: number; source: Fighter; at: Place; by: number; wait: number; left: number; burnt: Set<Fighter>; met: (foe: Fighter) => void; sweep?: Sweep };
/** Gold and random Mark I modules. */
type Found = { gold: number; modules: number };
type Buff = { mods: Mods; left: number; /** Max health it added. */ health: number };
/** One moment of an action, in seconds from its start. */
type Beat = { at: number; run: () => void };
/** A skill from when it begins until its stance is over. */
/** One module on one unit: since which step, and what it does. `key` changes when it is fused. */
type Worn = { key: string; since: number; hooks: ModuleHooks };
type Using = { skill: Skill; numbers: Numbers; clips: SkillClips; field: Field; stance: { left: number; shots: number; lasting: boolean } | null; /** Whether it has done anything yet. */ spent: boolean };

export type Fighter = {
  /** Unique inside one fight. */
  id: number;
  uid: number;
  defId: string;
  npc: boolean;
  side: Side;
  star: number;
  reunion: number;
  role: Role;
  /** What it gains SP from, and what it is good at. */
  rule: RoleRule;
  items: Item[];
  /** As the fight began. An emblem given since then counts from the next one. */
  traits: readonly string[];
  hex: Hex;
  hp: number;
  maxHp: number;
  shield: number;
  /** Parts of its shield that something answers for as they break. They are used up in turn, before the rest of it. */
  layers: { left: number; broke: (by: Fighter) => void }[];
  attack: number;
  power: number;
  speed: number;
  armor: number;
  resist: number;
  crit: number;
  range: number;
  sp: number;
  maxSp: number;
  spRegen: number;
  /** What it fires instead of using SP, and the most it holds. Zero for nearly every unit. */
  rounds: number;
  magazine: number;
  /** Whether it uses its ability once its magazine is empty, which loads it again. */
  reloads: boolean;
  /** Whether speed it gains becomes attack. */
  evenPace: boolean;
  /** What raises only its arts raises its attack by as much. */
  artful: boolean;
  target: number;
  alive: boolean;
  /** Seconds until each of these finishes. */
  moving: number;
  cooldown: number;
  stunned: number;
  /** Gains no SP for this long. */
  silenced: number;
  action: { kind: "attack" | "cast"; time: number; left: number; beats: Beat[] } | null;
  using: Using | null;
  /** Whether it is in a skill's stance, and how often it has attacked in it. */
  stance: boolean;
  stanceAttacks: number;
  /** What its skill remembers: answers left, enemies marked, and whom it is locked on to. */
  counters: number;
  marks: Fighter[];
  locked: { on: number; since: number };
  buffs: Map<string, Buff>;
  /** What burns it: who lit it last, shares of max health a second and of healing lost, and the steps left. */
  fire: { by: Fighter; burn: number; cut: number; left: number; age: number } | null;
  /** Seconds for which a trait's burn still hurts it. It has its own damage, so this is only for show. */
  scorched: number;
  /** What a trait marked it for: the trait's level, and the share of extra damage it takes. */
  marked: { level: number; more: number } | null;
  /** The share by which a trait has raised the SP it needs. */
  reaved: number;
  /** For whoever holds a Mark of Empathy: how far it has grown, from 0 to 1, and whether a holder's fall has doubled it. */
  empathy: { grown: number; heroic: boolean } | null;
  /** Shield granted once below half health, as a fraction of max health. */
  rescue: number;
  tankBonus: number;
  /** What traits give: attacks that strike twice with this share of their strength, the share of a
   * skill's damage that splashes, and a share of extra damage. */
  twin: number;
  splash: number;
  amp: number;
  /** How much more a crit deals, and whether abilities can always crit. */
  critDamage: number;
  sharp: boolean;
  /** A share of extra damage from its ability, which attacks made while it lasts are part of. */
  craft: number;
  /** Where it began, as a tile of its player's board, and whether that is in the two front rows. */
  tile: number;
  front: boolean;
  damageDealt: number;
  /** Attacks it made, SP its skills used, and damage dealt to it. */
  attacks: number;
  spent: number;
  taken: number;
  /** Health it restored, to anyone, and damage its armor, resistance and shield kept off it. */
  healed: number;
  blocked: number;
  defeats: number;
  /** Given up to the Soul Furnace, so it never fought. */
  sacrificed?: true;
  /** What its modules always do, and the stats that bonuses build on. */
  modules: Power;
  base: Base;
  /** Its owner's Glory, and how much of it its skill grows with: all of it for a knight of a working Kazimierz, or none. */
  glory: number;
  renown: number;
  /** How many abilities it has used. */
  casts: number;
  /** What Ebenholz has stored of his allies' abilities, and how much of it goes into the one he is using. */
  notes: number;
  scored: number;
};

/** Stats before bonuses, and the bonuses that are always on. */
export type Base = {
  range: number;
  attack: number;
  power: number;
  speed: number;
  armor: number;
  resist: number;
  attackBonus: number;
  powerBonus: number;
  speedBonus: number;
};

export const ROLE: Record<Role, RoleStats> = {
  tank: { hp: 720, attack: 48, speed: 0.6, armor: 45, resist: 45, maxSp: 90, sp: 30 },
  fighter: { hp: 660, attack: 60, speed: 0.72, armor: 35, resist: 35, maxSp: 70, sp: 10 },
  assassin: { hp: 560, attack: 62, speed: 0.8, armor: 28, resist: 28, maxSp: 60, sp: 10 },
  marksman: { hp: 480, attack: 54, speed: 0.75, armor: 18, resist: 18, maxSp: 70, sp: 0 },
  caster: { hp: 480, attack: 38, speed: 0.68, armor: 18, resist: 20, maxSp: 50, sp: 10 },
  healer: { hp: 500, attack: 34, speed: 0.68, armor: 18, resist: 24, maxSp: 60, sp: 20 },
  support: { hp: 520, attack: 38, speed: 0.68, armor: 20, resist: 24, maxSp: 60, sp: 20 },
};
const COST_SCALE = [0, 1, 1.12, 1.27, 1.5, 1.8];

/** The base stats a unit has unless its own say otherwise. What its job does to the SP bar is in them. */
export const usualStats = ({ role, job }: Pick<UnitDef, "role" | "job">): RoleStats =>
  ({ ...ROLE[role], maxSp: ROLE[role].maxSp + ROLE_RULES[kindOf(job)].bar });

function baseStats(defId: string, star: number, items: Item[]) {
  const def = unitDef(defId);
  const role = { ...usualStats(def), ...def.stats };
  const scale = COST_SCALE[def.cost];
  const growth = starGrowth(def, star);
  const artful = attacksWithArts(def.job);
  const gear: Stats = { hp: 0, attack: 0, power: 0, speed: 0, armor: 0, resist: 0, crit: 0, sp: 0 };
  for (const item of items)
    for (const [key, value] of Object.entries(itemStats(item)) as [keyof Stats, number][])
      gear[key] += value;
  const modules = itemPower(items);
  const base: Base = {
    range: def.range,
    attack: role.attack * scale * growth.attack,
    power: scale * growth.power,
    speed: role.speed,
    armor: role.armor + gear.armor,
    resist: role.resist + gear.resist,
    attackBonus: gear.attack + modules.attack + (artful ? gear.power / 100 + modules.arts : 0),
    powerBonus: gear.power / 100 + modules.arts,
    speedBonus: gear.speed,
  };
  return { def, role, gear, modules, base, health: role.hp * scale * growth.hp, artful };
}

/** What a unit fires instead of using SP, if it does. */
function magazineOf(def: UnitDef, star: number): ReturnType<NonNullable<Skill["magazine"]>> | undefined {
  const { magazine, rounds } = skillOf(def, star);
  const numbers = skillNumbers(def, star);
  if (!rounds) return magazine?.(numbers);
  const size = rounds(numbers);
  return { size, start: size, cost: 1, load: () => 0 };
}

/** What attack and speed come to with these bonuses. Whoever keeps an even pace turns speed into attack. */
const paced = ({ attack, speed }: Pick<Base, "attack" | "speed">, more: number, faster: number, even: boolean) =>
  even
    ? { attack: attack * (1 + more + Math.max(0, faster)), speed }
    : { attack: attack * (1 + more), speed: speed * Math.max(0.2, 1 + faster) };

/** Stats before traits and before anything that depends on the fight. */
export function unitStats(defId: string, star: number, items: Item[]) {
  const { def, role, gear, modules, base, health, artful } = baseStats(defId, star, items);
  const magazine = magazineOf(def, star);
  const { rounds, evenPace = false } = skillOf(def, star);
  const { maxSp } = role;
  return {
    hp: Math.round((health + gear.hp) * (1 + modules.hp)),
    ...paced(base, base.attackBonus, base.speedBonus, evenPace),
    evenPace,
    artful,
    reloads: !!rounds,
    power: base.power * (1 + base.powerBonus),
    armor: base.armor,
    resist: base.resist,
    crit: Math.min(1, 0.25 + gear.crit),
    sp: magazine ? 0 : Math.min(maxSp - 10, role.sp + modules.startSp),
    maxSp: magazine ? 0 : maxSp,
    rounds: magazine ? Math.min(magazine.size, magazine.start + modules.startSp / SP_PER_ROUND) : 0,
    magazine: magazine?.size ?? 0,
    spRegen: gear.sp,
    range: def.range,
    role: def.role,
  };
}

export type FightResult = {
  /** null is a draw. */
  winner: Side | null;
  survivors: [number, number];
};

export class Fight {
  fighters: Fighter[] = [];
  cues: Cue[] = [];
  time = 0;
  result: FightResult | null = null;
  private rng: Rng;
  private order: Fighter[] = [];
  private occupied = new Set<number>();
  private steps = 0;
  /** Fighters whose modules reach past themselves. Usually none. */
  private auras: Fighter[] = [];
  private shots: Shot[] = [];
  private runners: Runner[] = [];
  private launched = 0;
  /** The strength of the blows being struck. Less than 1 for each of a double strike. */
  private force = 1;
  /** Things that skills and traits do a moment later. */
  private due: { left: number; run: () => void }[] = [];
  /** What each side's traits do during the fight, and the gold they earned. */
  private traits: [TraitHooks[], TraitHooks[]] = [[], []];
  /** What each fighter's modules do, by its id. */
  private worn: Worn[][] = [];
  readonly gold: [number, number] = [0, 0];
  /** What each side's units found, which its owner gets as well. */
  readonly found: [Found, Found] = [{ gold: 0, modules: 0 }, { gold: 0, modules: 0 }];
  /** What a trait gives each whole team at the moment, where that changes during a fight. */
  readonly boons: [Set<Boon>, Set<Boon>] = [new Set(), new Set()];
  /** Whether Sui's Garden has opened. */
  garden = false;
  /** What felled Despots earned each side. */
  readonly infamy: [number, number] = [0, 0];
  /** Who each side fielded, with what they held then. */
  private readonly fielded: readonly [Fielded[], Fielded[]];
  /** What each player brings besides units. */
  readonly backing: readonly [Backing, Backing];

  /** What it was made from. The same again gives the same fight. */
  readonly setup: FightSetup;

  constructor(home: Entrant[], away: Entrant[], seed: number, npcScale = 1, backing: readonly [Backing, Backing] = [ALONE, ALONE]) {
    this.setup = { home, away, seed, npcScale, backing };
    this.backing = backing;
    this.rng = new Rng(seed);
    const began = (team: Entrant[]) => team.filter(({ npc }) => !npc).map((one) => ({ ...asFielded(one), items: [...one.items] }));
    this.fielded = [began(home), began(away)];
    this.addTeam(home, 0, npcScale);
    this.addTeam(away, 1, npcScale);
    // A shuffled but fixed turn order stops either side acting first by default.
    this.order = this.rng.shuffle(this.fighters);
    this.findAuras();
    this.refreshAll();
    for (const fighter of this.fighters)
      if (fighter.modules.shield) this.giveShield(fighter, fighter.maxHp * fighter.modules.shield);
    this.traits = [this.beginSide(0), this.beginSide(1)];
    for (const fighter of this.order) this.outfit(fighter, true);
    this.checkEnd();
  }

  /** What a trait gave a side as the fight began. Null if it was not active. */
  trait(side: Side, code: string) {
    return activeTrait(this.fielded[side], code);
  }

  private findAuras(): void {
    this.auras = this.fighters.filter(({ modules }) => modules.tideSp || modules.thinArmor || modules.thinResist);
  }

  /**
   * Gives a fighter other items in the middle of the fight. What they add counts from now on, on top of
   * what traits already gave. What a module does as a fight begins is missed.
   */
  regear(fighter: Fighter, items: Item[]): void {
    if (this.result || !fighter.alive || fighter.npc) return;
    const { defId, star, base } = fighter;
    const [old, now] = [fighter.items, items].map((worn) => ({ ...baseStats(defId, star, worn), stats: unitStats(defId, star, worn) }));
    for (const key of Object.keys(base) as (keyof Base)[]) base[key] += now.base[key] - old.base[key];
    const health = now.stats.hp - old.stats.hp;
    fighter.maxHp += health;
    fighter.hp = Math.min(fighter.maxHp, Math.max(1, fighter.hp + health));
    fighter.crit = Math.min(1, fighter.crit + now.stats.crit - old.stats.crit);
    fighter.spRegen += now.stats.spRegen - old.stats.spRegen;
    fighter.modules = now.modules;
    fighter.items = items;
    this.outfit(fighter, false);
    this.findAuras();
    this.refreshAll();
  }

  /** Starts what a fighter's modules do, and ends what it no longer wears. */
  private outfit(fighter: Fighter, opening: boolean): void {
    if (!fighter.alive) return;
    const before = this.worn[fighter.id] ?? [];
    const now: Worn[] = [];
    for (const item of fighter.items) {
      const found = moduleOf(item);
      const code = found && MODULE_CODE[found.id];
      if (!code) continue;
      const key = `module:${fighter.id}:${item.uid}:${found.id}`;
      const kept = before.find((one) => one.key === key);
      now.push(kept ?? { key, since: this.steps, hooks: code(this.moduleField(fighter, key, found.numbers, opening), { ...found.power, ...found.numbers }) });
    }
    for (const { key } of before)
      if (!now.some((one) => one.key === key))
        for (const other of this.fighters) for (const name of [...other.buffs.keys()]) if (name.startsWith(`${key}:`)) this.unbuff(other, name);
    this.worn[fighter.id] = now;
  }

  private moduleField(me: Fighter, key: string, { burn = 0, cut = 0, time = 0 }: Record<string, number>, opening: boolean): ModuleField {
    const standing = (own: boolean) => this.order.filter((other) => other.alive && (other.side === me.side) === own);
    return {
      me,
      opening,
      now: () => this.time,
      allies: () => standing(true),
      foes: () => standing(false),
      chance: (share) => this.rng.chance(share),
      pick: (list) => (list.length ? this.rng.pick(list) : undefined),
      far: (a, b) => distance(a.hex, b.hex),
      hurt: (source, target, amount, type) => void this.damage(source, target, amount, type, false, "item"),
      heal: (source, target, amount) => this.heal(source, target, amount),
      shield: (target, amount) => this.giveShield(target, amount),
      after: (seconds, run) => this.later(seconds, run),
      buff: (target, name, mods, seconds) => this.buff(target, `${key}:${name}`, mods, seconds),
      burn: (target) => this.ignite(me, target, { burn, cut, time }),
      sp: (amount) => this.fill(me, amount),
      refund: (share) => {
        if (me.maxSp) this.fill(me, me.maxSp * share);
      },
      finish: (target) => {
        if (target.alive && !this.has(target, "immune") && !this.survives(target, me)) this.fall(target, me);
      },
    };
  }

  /** Runs something a moment later, but never at once. */
  private later(seconds: number, run: () => void): void {
    this.due.push({ left: Math.max(1, Math.round(seconds / STEP)), run });
  }

  /** Only the strongest fire counts, and a new one does not begin the second again. */
  private ignite(by: Fighter, target: Fighter, { burn, cut, time }: typeof BURN): void {
    if (!target.alive) return;
    const { fire } = target;
    target.fire = { by, burn: Math.max(burn, fire?.burn ?? 0), cut: Math.max(cut, fire?.cut ?? 0), left: Math.round(time / STEP), age: fire?.age ?? 0 };
  }

  /** What burns hurts once a second, whoever is stunned or has fallen by then. */
  private smoulder(): void {
    for (const target of this.order) {
      const { fire } = target;
      if (!target.alive || !fire) continue;
      fire.left--;
      if (++fire.age % Math.round(1 / STEP) === 0) this.damage(fire.by, target, target.maxHp * fire.burn, "true", false, "item");
      if (fire.left <= 0 && target.fire === fire) target.fire = null;
    }
  }

  /** Whatever modules do on time. */
  private runModules(): void {
    for (const fighter of this.order)
      if (fighter.alive)
        for (const { since, hooks } of this.worn[fighter.id] ?? [])
          if (hooks.every && (this.steps - since) % Math.round(hooks.every / STEP) === 0) hooks.tick?.();
  }

  /** Puts someone on a free tile at once, for scenes that are set up by hand. */
  stand(fighter: Fighter, hex: Hex): void {
    this.occupied.delete(hexIndex(fighter.hex));
    if (this.occupied.has(hexIndex(hex))) throw new Error("Two units share a tile");
    this.occupied.add(hexIndex(hex));
    fighter.hex = hex;
  }

  get overtime(): boolean {
    return this.time >= TIME.combat;
  }

  private beginSide(side: Side): TraitHooks[] {
    const own = this.fighters.filter((fighter) => fighter.side === side && !fighter.npc);
    const standing = (wanted: boolean) => this.order.filter((other) => other.alive && (other.side === side) === wanted);
    /** What each trait gives the whole team now. */
    const given = new Map<string, Boon>();
    const field = (members: Fighter[], level: number): TraitField => ({
      level,
      team: own,
      members,
      augment: (id) => numbersFor(this.backing[side], id),
      stone: (which) => {
        const tile = this.backing[side].stones?.[which];
        return tile === undefined ? null : arenaAt(tile, side);
      },
      allies: () => standing(true),
      foes: () => standing(false),
      chance: (share) => this.rng.chance(share),
      pick: (list) => (list.length ? this.rng.pick(list) : undefined),
      far: (a, b) => distance(a.hex, b.hex),
      hurt: (source, target, amount, type) => void this.damage(source, target, amount, type, false, "item"),
      heal: (source, target, amount) => this.heal(source, target, amount),
      shield: (target, amount, healed) => this.giveShield(target, amount, healed),
      buff: (target, name, mods, seconds) => this.buff(target, name, mods, seconds),
      stun: (target, seconds) => this.stun(target, seconds),
      lie: (who, seconds) => void this.cues.push({ kind: "lie", id: who.id, time: seconds }),
      raise: (who, share) => {
        if (who.alive) return;
        this.raise(who, share);
        who.sp = 0;
      },
      burn: (source, target) => this.ignite(source, target, BURN),
      after: (seconds, run) => this.later(seconds, run),
      gold: (amount, by) => {
        this.gold[side] += amount;
        if (by) this.cues.push({ kind: "find", id: by.id, what: "gold" });
      },
      find: (who, what) => {
        this.found[side][what === "gold" ? "gold" : "modules"]++;
        this.cues.push({ kind: "find", id: who.id, what });
      },
      infamy: (amount) => void (this.infamy[side] += amount),
      show: (source, target) => void this.cues.push({ kind: "land", shot: null, source: source.id, target: target.id, by: "ability" }),
      mark: (target, mark) => {
        target.marked = mark;
        this.cues.push({ kind: "mark", target: target.id, on: mark !== null, level: mark?.level ?? 0 });
      },
      boon: (from, what) => {
        if (what) given.set(from, what);
        else given.delete(from);
        const now = this.boons[side];
        now.clear();
        for (const one of given.values()) now.add(one);
      },
      stir: (target, what, by) => void this.cues.push({ kind: "stir", target: target.id, what, ...(by ? { by: by.id } : {}) }),
      garden: () => void (this.garden = true),
      sacrifice: (who) => {
        who.hp = 0;
        who.alive = false;
        who.sacrificed = true;
        this.occupied.delete(hexIndex(who.hex));
        this.cues.push({ kind: "death", id: who.id });
      },
      join: (id, stats, near) => this.join(id, side, stats, near),
      absorb: (who, amount, by) => {
        const taken = Math.min(who.shield, amount);
        this.snap(who, this.peel(who, taken), by);
        return taken;
      },
      end: (who, by) => {
        if (who.alive) this.fall(who, by);
      },
    });
    return [...beginTraits(own, field), ...beginAugments(this.backing[side], field(own, 1))];
  }

  /** Adds someone as the fight begins, as near a tile as there is room: the middle of its side's front unless given. */
  private join(id: string, side: Side, { hp, attack, armor, resist }: Pick<Fighter, "hp" | "attack" | "armor" | "resist">, near = Math.floor(COLS / 2)): Fighter | null {
    const [tile] = Array.from({ length: BOARD_SIZE }, (_, index) => index)
      .filter((index) => !this.occupied.has(hexIndex(toArena(index, side))))
      .sort((a, b) => distance(hexAt(a), hexAt(near)) - distance(hexAt(b), hexAt(near)));
    if (tile === undefined) return null;
    this.addTeam([{ uid: -100 - this.fighters.length, defId: id, npc: true, star: 1, tile, items: [] }], side, 1);
    const made = this.fighters.at(-1)!;
    made.hp = made.maxHp = Math.round(hp);
    Object.assign(made.base, { attack, armor, resist });
    this.refresh(made);
    this.order.splice(this.rng.int(this.order.length + 1), 0, made);
    return made;
  }

  /** Whatever traits do on time. */
  private runTraits(): void {
    for (const hooks of this.traits)
      for (const { every, tick } of hooks) if (every && tick && this.steps % Math.round(every / STEP) === 0) tick();
  }

  private addTeam(team: Entrant[], side: Side, npcScale: number): void {
    const units: Fighter[] = [];
    for (const unit of team) {
      const hex = toArena(unit.tile, side);
      if (this.occupied.has(hexIndex(hex))) throw new Error("Two units share a tile");
      this.occupied.add(hexIndex(hex));
      const common = {
        id: this.fighters.length,
        uid: unit.uid,
        defId: unit.defId,
        side,
        star: unit.star,
        reunion: unit.reunion ?? 0,
        items: unit.items,
        rule: unit.npc ? NO_ROLE : ROLE_RULES[kindOf(unitDef(unit.defId).job)],
        traits: unit.npc ? [] : traitsOf(unit.defId, unit.items),
        hex,
        shield: 0,
        layers: [],
        target: -1,
        alive: true,
        moving: 0,
        cooldown: 0,
        stunned: 0,
        silenced: 0,
        action: null,
        using: null,
        stance: false,
        stanceAttacks: 0,
        counters: 0,
        notes: 0,
        scored: 0,
        marks: [],
        locked: { on: -1, since: 0 },
        fire: null,
        scorched: 0,
        marked: null,
        reaved: 0,
        empathy: null,
        damageDealt: 0,
        attacks: 0,
        spent: 0,
        taken: 0,
        healed: 0,
        blocked: 0,
        defeats: 0,
        glory: unit.glory ?? 0,
        renown: 0,
        casts: 0,
        twin: 0,
        splash: 0,
        amp: 0,
        critDamage: CRIT_DAMAGE,
        sharp: false,
        craft: 0,
        tile: unit.tile,
        front: hexAt(unit.tile).row < 2,
      };
      if (unit.npc) {
        const def = npcDef(unit.defId);
        const hp = Math.round(def.hp * npcScale);
        const base: Base = {
          range: def.range,
          attack: def.damage * npcScale,
          power: 1,
          speed: def.attackSpeed,
          armor: def.armor,
          resist: def.resist,
          attackBonus: 0,
          powerBonus: 0,
          speedBonus: 0,
        };
        this.fighters.push(Object.assign(common, {
          ...base,
          base,
          buffs: new Map(),
          modules: itemPower([]),
          spRegen: 0,
          npc: true,
          role: (def.range > 1 ? "marksman" : "fighter") as Role,
          hp,
          maxHp: hp,
          crit: 0,
          range: def.range,
          sp: 0,
          maxSp: 0,
          rounds: 0,
          magazine: 0,
          reloads: false,
          evenPace: false,
          artful: false,
          rescue: 0,
          tankBonus: 0,
        }));
        continue;
      }
      const stats = unitStats(unit.defId, unit.star, unit.items);
      const { base, modules } = baseStats(unit.defId, unit.star, unit.items);
      const fighter: Fighter = Object.assign(common, {
        ...stats,
        base,
        buffs: new Map(),
        modules,
        npc: false,
        maxHp: stats.hp,
        rescue: 0,
        tankBonus: 0,
      });
      this.fighters.push(fighter);
      units.push(fighter);
    }
    applyTraits(units);
    applyAugments(units, this.backing[side]);
  }

  /** Moves the fight on by one step. */
  step(): void {
    if (this.result) return;
    this.time += STEP;
    this.steps++;
    this.refreshAll();
    this.fly();
    this.cross();
    this.runDue();
    this.runTraits();
    this.smoulder();
    this.runModules();
    for (const fighter of this.order) if (fighter.alive) this.act(fighter);
    this.checkEnd();
  }

  /** Plays the whole fight out at once. */
  finish(): FightResult {
    while (!this.result) this.step();
    return this.result;
  }

  private checkEnd(): void {
    const survivors: [number, number] = [0, 0];
    for (const fighter of this.fighters) if (fighter.alive) survivors[fighter.side]++;
    const timedOut = this.time >= TIME.combat + TIME.overtime - 1e-6;
    if (survivors[0] && survivors[1] && !timedOut) return;
    const winner = survivors[0] && !survivors[1] ? 0 : survivors[1] && !survivors[0] ? 1 : null;
    this.result = { winner, survivors };
    if (winner !== null) for (const { won } of this.traits[winner]) won?.();
  }

  /** Works out every fighter's stats at this moment. */
  private refreshAll(): void {
    for (const fighter of this.fighters) if (fighter.alive) this.refresh(fighter);
  }

  private refresh(self: Fighter): void {
    const { base } = self;
    let [atk, might, arts, speed, plate, ward, points, range] = [0, 0, 0, 0, 0, 0, 0, base.range];
    for (const { mods } of self.buffs.values()) {
      atk += mods.atk ?? 0;
      might += mods.attack ?? 0;
      arts += mods.power ?? 0;
      speed += mods.speed ?? 0;
      plate += mods.armor ?? 0;
      ward += mods.resist ?? 0;
      points += mods.points ?? 0;
      range += mods.range ?? 0;
    }
    self.range = range;
    Object.assign(self, paced(base, base.attackBonus + atk + might + (self.artful ? arts : 0), base.speedBonus + speed, self.evenPace));
    self.power = base.power * (1 + base.powerBonus + atk + arts);
    self.armor = Math.max(0, base.armor + points) * Math.max(0, 1 + plate - this.worst(self, "thinArmor"));
    self.resist = Math.max(0, base.resist + points) * Math.max(0, 1 + ward - this.worst(self, "thinResist"));
  }

  /** What is on someone now, for the board and the unit's card. */
  statusesOf(self: Fighter): Status[] {
    return this.result ? [] : statusesOf(self, (key) => this.worst(self, key), STEP);
  }

  /** What modules take from someone. However many do it, only the strongest counts. */
  private worst(self: Fighter, key: "thinArmor" | "thinResist" | "cut"): number {
    let most = key === "cut" ? (self.fire?.cut ?? 0) : 0;
    for (const { mods } of self.buffs.values()) most = Math.max(most, mods[key] ?? 0);
    if (key === "cut" || !this.auras.length) return most;
    return Math.max(most, this.strongest(key, (other) => other.side !== self.side && distance(other.hex, self.hex) <= AURA_RANGE));
  }

  private strongest(key: "tideSp" | "thinArmor" | "thinResist", counts: (other: Fighter) => boolean): number {
    let best = 0;
    for (const other of this.auras)
      if (other.alive && other.modules[key] > best && counts(other)) best = other.modules[key];
    return best;
  }

  /** What runs on time, even while stunned. */
  private pass(self: Fighter): void {
    const { modules } = self;
    self.silenced = Math.max(0, self.silenced - STEP);
    self.scorched = Math.max(0, self.scorched - STEP);
    const tide = this.auras.length ? this.strongest("tideSp", (other) => other.side === self.side && distance(other.hex, self.hex) <= 1) : 0;
    this.gainSp(self, (self.spRegen + tide + self.rule.passiveSp) * STEP, self.rule.passiveSp * STEP);
    for (const [name, buff] of self.buffs) if ((buff.left -= STEP) <= 1e-6) this.unbuff(self, name);
    const { using } = self;
    if (using?.stance && (using.stance.left -= STEP) <= 1e-6 && !self.action) this.leaveStance(self);
    if (modules.regen && this.steps % Math.round(1 / STEP) === 0) this.heal(self, self, self.maxHp * modules.regen);
  }

  private act(self: Fighter): void {
    this.pass(self);
    self.cooldown = Math.max(0, self.cooldown - STEP);
    // Being thrown takes no longer for whoever is stunned by it.
    self.moving = self.moving - STEP > 1e-6 ? self.moving - STEP : 0;
    if (self.stunned > 0) {
      self.stunned = Math.max(0, self.stunned - STEP);
      return;
    }
    if (self.moving > 0) return;
    if (self.action) {
      const { action } = self;
      action.time += STEP;
      while (action.beats.length && action.beats[0].at <= action.time + 1e-6) {
        action.beats.shift()!.run();
        // Something it did may have stunned or defeated it.
        if (self.action !== action) return;
      }
      if (action.time < action.left - 1e-6) return;
      self.action = null;
      if (action.kind === "cast") this.afterCast(self);
    }
    if (self.using?.stance && self.using.stance.left <= 1e-6) this.leaveStance(self);
    if (self.stunned > 0) return;
    const target = this.chooseTarget(self);
    if (!target) return;
    self.target = target.id;
    if (distance(self.hex, target.hex) <= self.range) {
      if (this.ready(self) && !this.busy(self)) this.cast(self, target);
      else if (self.cooldown <= 1e-6 && !this.has(self, "disarmed")) this.attack(self, target);
      return;
    }
    const step = stepToward(self.hex, target.hex, self.range, (index) => this.occupied.has(index));
    if (!step) return;
    const time = MOVE_TIME / (this.overtime ? OVERTIME.speed : 1);
    this.cues.push({ kind: "move", id: self.id, from: self.hex, to: step, time });
    this.occupied.delete(hexIndex(self.hex));
    this.occupied.add(hexIndex(step));
    self.hex = step;
    self.moving = time;
  }

  /** Whether it can use its ability: with all its SP, or with an empty magazine. */
  private ready(self: Fighter): boolean {
    return self.reloads ? self.rounds < 1 && !this.has(self, "sated") : self.maxSp > 0 && self.sp >= self.maxSp;
  }

  /** Keeps a reachable target, otherwise takes the nearest enemy. */
  private chooseTarget(self: Fighter): Fighter | null {
    const current = this.fighters[self.target];
    if (current?.alive && distance(self.hex, current.hex) <= self.range && !this.hidden(current)) return current;
    return this.nearestEnemy(self);
  }

  private nearestEnemy(self: Fighter): Fighter | null {
    let best: Fighter | null = null;
    let nearest = Infinity;
    for (const other of this.fighters) {
      if (!other.alive || other.side === self.side) continue;
      const gap = distance(self.hex, other.hex) + (this.hidden(other) ? 100 : 0);
      if (gap < nearest || (gap === nearest && other.rule.first && !best!.rule.first)) {
        nearest = gap;
        best = other;
      }
    }
    return best;
  }

  private hidden(self: Fighter): boolean {
    for (const { mods } of self.buffs.values()) if (mods.hidden) return true;
    return false;
  }

  // ---- Attacks ---------------------------------------------------------------

  private attack(self: Fighter, target: Fighter): void {
    const { using } = self;
    const stance = using?.stance ? using : null;
    const clip = stance?.clips.attack ?? (this.loaded(self) ? unitDef(self.defId).skill.clips.attack : undefined);
    const cycle = 1 / Math.min(5, self.speed * (this.overtime ? OVERTIME.speed : 1));
    const windup = Math.min(0.45, cycle * 0.35);
    const timing = attackTiming(clip ?? { ...PLAIN, hits: [windup] }, windup, stance?.skill.blows ?? 1);
    const last = timing.beats.at(-1)!;
    self.cooldown = Math.max(cycle, last + STEP);
    self.action = {
      kind: "attack", time: 0, left: last,
      beats: timing.beats.map((at, index) => ({ at, run: () => this.strike(self, target.id, index === 0) })),
    };
    this.cues.push({
      kind: "attack", id: self.id, target: target.id, windup, by: stance ? "ability" : "attack",
      ...(clip ? { step: { clip: clip.name, at: 0, from: timing.from, rate: timing.rate, loop: false, strikes: true } } : {}),
    });
  }

  /** One hit of an attack. Only the first counts for SP and modules. */
  private strike(self: Fighter, targetId: number, first = true, strength = self.twin || 1): void {
    const target = this.fighters[targetId];
    if (!target.alive) return;
    const using = self.using?.stance ? self.using : null;
    if (first) {
      self.attacks++;
      this.gainSp(self, self.rule.attackSp + self.modules.attackSp, self.rule.attackSp);
      this.load(self);
      if (self.reloads && !this.has(self, "sated")) self.rounds = Math.max(0, self.rounds - 1);
      for (const { attacked } of this.traits[self.side]) attacked?.(self, target);
      for (const { hooks } of this.worn[self.id] ?? []) hooks.attacked?.(target);
    }
    this.force = strength;
    this.again = !first;
    const def = self.npc ? null : unitDef(self.defId);
    const always = def && skillOf(def, self.star).always;
    if (using?.skill.attack) using.skill.attack(this.field(self, "attack"), using.numbers, target);
    else if (always) always(this.field(self, "attack", using ? "ability" : "attack"), skillNumbers(def, self.star, self.renown), target);
    else this.blow(self, target, self.attack, { shot: true, crit: true, ...(self.npc && npcDef(self.defId).arts ? { type: "arts" } : {}) }, using ? "ability" : "attack", "attack");
    this.force = 1;
    if (!first) return;
    const { echo } = self.modules;
    if (self.twin) this.later(AGAIN_TIME, () => self.alive && this.strike(self, targetId, false));
    if (echo) this.later(self.twin ? 2 * AGAIN_TIME : AGAIN_TIME, () => self.alive && this.strike(self, targetId, false, echo));
    if (using?.stance) {
      self.stanceAttacks++;
      if (--using.stance.shots <= 0) using.stance.left = 0;
    }
  }

  /**
   * None while a skill lasts, unless it lasts for the whole fight. A magazine takes rounds instead, but none for `usual`:
   * the part that comes from its role.
   */
  private gainSp(self: Fighter, amount: number, usual = 0): void {
    if (this.busy(self)) return;
    this.fill(self, amount, usual);
  }

  /** Gives SP, also to someone whose skill lasts. */
  private fill(self: Fighter, amount: number, usual = 0): void {
    if (self.silenced > 0 || self.reloads || this.has(self, "sated")) return;
    if (self.magazine) self.rounds = Math.min(self.magazine, self.rounds + (amount - usual) / SP_PER_ROUND);
    else self.sp = Math.min(self.maxSp, self.sp + amount);
  }

  /** Whether its magazine holds enough for an attack. */
  private loaded(self: Fighter): boolean {
    return !!self.magazine && self.rounds >= magazineOf(unitDef(self.defId), self.star)!.cost;
  }

  /** An attack loads the magazines of the attacker's allies. */
  private load(self: Fighter): void {
    for (const ally of this.fighters) {
      if (!ally.magazine || !ally.alive || ally === self || ally.side !== self.side) continue;
      ally.rounds = Math.min(ally.magazine, ally.rounds + magazineOf(unitDef(ally.defId), ally.star)!.load(self));
    }
  }

  /** Whether this is the second strike of an attack, and whose first one fired its rounds. */
  private again = false;
  private fired = new Set<Fighter>();

  private busy(self: Fighter): boolean {
    return self.action?.kind === "cast" || (!!self.using?.stance && !self.using.stance.lasting);
  }

  // ---- Skills ----------------------------------------------------------------

  /** Lays out everything a skill does along its clips, then plays it like an attack. */
  private cast(self: Fighter, target: Fighter): void {
    const def = unitDef(self.defId);
    const finale = finaleOf(def, self.star);
    const skill = finale ?? skillOf(def);
    const clips = finale?.clips?.(def.skill.clips) ?? def.skill.clips;
    const numbers = skillNumbers(def, self.star, self.renown);
    const field = this.field(self, "ability");
    self.target = target.id;
    // A stance that lasts the whole fight goes on underneath.
    const using: Using = { skill, numbers, clips, field, stance: self.using?.stance ?? null, spent: false };
    self.using = using;

    const steps: Step[] = [];
    const beats: Beat[] = [];
    /** Runs a part of the skill. */
    const act = (at: number, part: () => void) =>
      beats.push({
        at,
        run: () => {
          this.release(self);
          part();
        },
      });
    let time = 0;
    if (skill.open)
      beats.push({
        at: 0,
        run: () => {
          this.opening = self;
          skill.open!(field, numbers);
          this.opening = null;
        },
      });
    if (clips.open) {
      const { time: length, rate } = openTiming(clips.open);
      steps.push({ clip: clips.open.name, at: 0, from: 0, rate, loop: false });
      time += length;
    }
    let first: number | null = null;
    const held = skill.hold?.(numbers) ?? 0;
    if (held > 0) {
      // Holding it is all that some skills do.
      if (skill.struck || !(skill.tick || skill.hit)) act(time, () => {});
      const every = skill.tick ? (skill.every?.(numbers) ?? 1) : Infinity;
      const paced = skill.paced && clips.hold ? { rate: clips.hold.duration / every, lead: (clips.hold.hits[0] * every) / clips.hold.duration } : { rate: 1, lead: 0 };
      if (clips.hold) steps.push({ clip: clips.hold.name, at: time, from: 0, rate: paced.rate, loop: true });
      for (let index = 0; index * every < held - 1e-6 && skill.tick; index++) {
        const at = time + paced.lead + index * every;
        first ??= at;
        act(at, () => {
          this.cues.push({ kind: "tick", id: self.id, target: self.target });
          skill.tick!(field, numbers, index);
        });
      }
      time += held;
    }
    if (skill.hit) {
      const clip = clips.strike ?? PLAIN;
      const timing = strikeTiming(clip, skill.hits ?? 1);
      if (clip.name) steps.push({ clip: clip.name, at: time, from: timing.from, rate: timing.rate, loop: false, strikes: true });
      const begins = time;
      timing.beats.forEach((beat, index) =>
        act(begins + beat, () => skill.hit!(field, numbers, index, index === timing.beats.length - 1)));
      first ??= begins + timing.beats[0];
      time += timing.time;
    }
    beats.sort((a, b) => a.at - b.at);
    self.action = { kind: "cast", time: 0, left: Math.max(STEP, time), beats };
    this.cues.push({ kind: "cast", id: self.id, target: target.id, windup: first ?? 0, time, steps });
    if (!finale) return;
    // From here on, nothing but its fall stops it.
    this.cues.push({ kind: "finale", id: self.id, time: skill.paced ? first! : time });
    this.buff(self, "finale", { steady: true }, Infinity);
  }

  /** Who is opening a skill right now. An opening may be no more than a look. */
  private opening: Fighter | null = null;

  /** From its first effect on, a skill counts as used. A stun before that wastes no SP. */
  private release(self: Fighter): void {
    const { using } = self;
    // What its opening set off may have cut the skill short.
    if (!using || using.spent) return;
    using.spent = true;
    self.spent += self.sp;
    self.sp = 0;
    if (self.reloads) self.rounds = self.magazine;
    self.casts++;
    for (const { used } of this.traits[self.side]) used?.(self);
    for (const { hooks } of this.worn[self.id] ?? []) hooks.used?.();
    for (const foe of this.order) if (foe.alive && foe.side !== self.side) for (const { hooks } of this.worn[foe.id] ?? []) hooks.provoked?.(self);
  }

  private afterCast(self: Fighter): void {
    this.release(self);
    for (const { hooks } of this.worn[self.id] ?? []) hooks.done?.();
    const using = self.using!;
    const spec = using.skill.stance?.(using.numbers, self.casts);
    if (spec) {
      using.stance = { left: spec.time, shots: spec.shots ?? Infinity, lasting: spec.time === Infinity && !spec.shots };
      self.stance = true;
      self.stanceAttacks = 0;
      if (spec.mods) this.buff(self, "stance", spec.mods, Infinity);
      self.cooldown = 0;
    } else if (!using.stance) this.finishSkill(self);
  }

  private leaveStance(self: Fighter): void {
    if (!self.using?.stance) return;
    this.unbuff(self, "stance");
    self.stance = false;
    this.finishSkill(self);
  }

  private finishSkill(self: Fighter): void {
    const using = self.using!;
    self.using = null;
    using.skill.end?.(using.field, using.numbers);
  }

  /** Everything a skill may see and do, on behalf of one fighter. */
  private field(self: Fighter, via: Move, by: Move = "ability"): Field {
    /** Nearest first. The turn order of the set-up breaks ties, so neither side is favoured. */
    const near = (centre: Spot, within: number, wanted: (other: Fighter) => boolean) =>
      this.order
        .filter((other) => other.alive && wanted(other) && distance(centre.hex, other.hex) <= within)
        .sort((a, b) => distance(centre.hex, a.hex) - distance(centre.hex, b.hex));
    const choose = () => {
      const current = this.fighters[self.target];
      return current?.alive ? current : this.nearestEnemy(self);
    };
    /** The row of the arena that is this many from the edge of its side. */
    const rowOf = (row: number) => (self.side ? row : ROWS - 1 - row);
    /** An opening that does this makes the skill count as used. */
    const does = <Args extends unknown[]>(run: (...args: Args) => void) => (...args: Args) => {
      if (this.opening) this.release(this.opening);
      run(...args);
    };
    return {
      self,
      get target() {
        return choose();
      },
      get uses() {
        return self.casts;
      },
      atk: (percent) => (self.attack * percent) / 100,
      pow: (amount) => self.power * amount,
      foes: (within = Infinity, around = self) => near(around, within, (other) => other.side !== self.side),
      allies: (within = Infinity, around = self) => near(around, within, (other) => other.side === self.side),
      chance: (share) => this.rng.chance(share),
      pick: (list) => (list.length ? this.rng.pick(list) : undefined),
      far: (a, b) => distance(a.hex, b.hex),
      blow: does((target, amount, options = {}) => this.blow(self, target, amount, options, by, via)),
      heal: does((target, amount) => {
        if (!target) return;
        if (target.alive) this.cues.push({ kind: "mend", source: self.id, target: target.id });
        this.heal(self, target, amount);
      }),
      shield: does((target, amount) => this.giveShield(target, amount)),
      layers: does((target, count, each, broke) => {
        target.shield -= target.layers.reduce((sum, { left }) => sum + left, 0);
        const left = each * (this.overtime ? OVERTIME.shield : 1);
        target.layers = Array.from({ length: count }, () => ({ left, broke }));
        this.giveShield(target, count * each);
      }),
      buff: (target, name, mods, seconds) => {
        // One's own is only renewed by another use, unless it brings health.
        if (this.opening && (target !== self || mods.hp)) this.release(this.opening);
        this.buff(target, name, mods, seconds);
      },
      left: (target, name) => target.buffs.get(name)?.left ?? 0,
      stun: does((target, seconds) => this.stun(target, seconds)),
      charge: does((target, amount) => {
        if (target.alive) this.gainSp(target, amount);
      }),
      wave: does((target, met, sweep) => this.wave(self, target, met, sweep)),
      silence: does((target, seconds) => {
        if (target.alive) target.silenced = Math.max(target.silenced, seconds);
      }),
      pull: does((target, to, tiles) => this.shove(target, to, tiles, -1)),
      push: does((target, from, tiles) => this.shove(target, from, tiles, 1)),
      leap: does((target) => this.leap(self, target)),
      glow: (target, seconds) => {
        if (target.alive) this.cues.push({ kind: "glow", source: self.id, target: target.id, time: seconds });
      },
      summon: (seconds) => {
        this.cues.push({ kind: "summon", id: self.id, time: seconds });
      },
      link: (a, b) => {
        if (a !== b) this.cues.push({ kind: "link", source: self.id, ends: [a.id, b.id] });
      },
      after: does((seconds, run) => {
        if (seconds <= 0) return run();
        // What a strike sets off later is as strong as the strike.
        const { force } = this;
        const later = () => {
          this.force = force;
          run();
          this.force = 1;
        };
        this.later(seconds, () => self.alive && later());
      }),
      fire: () => {
        if (this.again) return this.fired.has(self);
        this.fired.delete(self);
        if (!this.loaded(self)) return false;
        self.rounds -= magazineOf(unitDef(self.defId), self.star)!.cost;
        this.fired.add(self);
        return true;
      },
      shatter: does((row, seconds) => {
        this.cues.push({ kind: "shatter", id: self.id, row: rowOf(row), time: seconds });
      }),
      on: (row) => this.order.filter((other) => other.alive && other.side !== self.side && other.hex.row === rowOf(row)),
      freeze: does((target, seconds) => this.stun(target, seconds, "frozen")),
      show: (target, burst) => {
        this.cues.push({ kind: "land", shot: null, source: self.id, target: target.id, by: "ability", ...(burst ? { burst } : {}) });
      },
      dash: (target) => {
        this.cues.push({ kind: "dash", id: self.id, target: target?.id ?? null });
      },
      swipe: (at) => {
        this.cues.push({ kind: "swipe", id: self.id, hex: at.hex });
      },
      quake: () => {
        this.cues.push({ kind: "quake", id: self.id });
      },
      stride: does(() => this.stride(self)),
      stone: does((tile, seconds) => {
        this.cues.push({ kind: "stone", id: self.id, hex: toArena(tile, self.side ? 0 : 1), time: seconds });
      }),
      whirl: does((at, scale) => {
        this.cues.push({ kind: "whirl", id: self.id, hex: at.hex, scale });
      }),
      field: does((reach) => {
        this.cues.push({ kind: "field", id: self.id, reach });
      }),
      fallen: () => this.fighters.filter((one) => !one.alive && one.side === self.side && !one.npc && !one.sacrificed),
      raise: does((ally) => this.raise(ally)),
    };
  }

  private runDue(): void {
    if (!this.due.length) return;
    const waiting = this.due;
    this.due = [];
    const ready = waiting.filter((item) => --item.left <= 0);
    this.due.push(...waiting.filter((item) => item.left > 0));
    for (const { run } of ready) run();
  }

  private buff(target: Fighter, name: string, mods: Mods, seconds: number): void {
    if (!target.alive) return;
    this.unbuff(target, name);
    if (seconds <= 0) return;
    const health = (mods.hp ?? 0) * target.maxHp;
    target.maxHp += health;
    target.hp += health;
    target.buffs.set(name, { mods: { ...mods }, left: seconds, health });
  }

  private unbuff(target: Fighter, name: string): void {
    const buff = target.buffs.get(name);
    if (!buff) return;
    target.buffs.delete(name);
    target.maxHp -= buff.health;
    target.hp = Math.min(target.hp, target.maxHp);
  }

  /** Moves someone tile by tile, away from a place (1) or towards it (-1). */
  private shove(target: Fighter, place: Spot, tiles: number, way: 1 | -1): void {
    if (!target.alive || this.has(target, "immune") || this.has(target, "steady")) return;
    let hex = target.hex;
    for (let step = 0; step < tiles; step++) {
      const now = distance(hex, place.hex);
      const next = neighbours(hex)
        .filter((tile) => !this.occupied.has(hexIndex(tile)) && (distance(tile, place.hex) - now) * way > 0)
        .sort((a, b) => distance(a, target.hex) - distance(b, target.hex))[0];
      if (!next) break;
      hex = next;
    }
    this.place(target, hex);
  }

  private leap(self: Fighter, target: Fighter): void {
    let best = self.hex;
    const cost = (hex: Hex) => distance(hex, target.hex) * 100 + distance(hex, self.hex);
    for (let index = 0; index < ARENA_TILES; index++) {
      const hex = hexAt(index);
      if (!this.occupied.has(index) && cost(hex) < cost(best)) best = hex;
    }
    this.place(self, best);
  }

  /** A step in the middle of a skill, which goes on meanwhile. */
  private stride(self: Fighter): void {
    const way = self.side ? 1 : -1;
    const [step] = Array.from({ length: ARENA_TILES }, (_, index) => hexAt(index))
      .filter((hex) => !this.occupied.has(hexIndex(hex)) && [1, 2].some((rows) => hex.row === self.hex.row + way * rows && distance(hex, self.hex) === rows))
      .sort((a, b) => distance(a, self.hex) - distance(b, self.hex) || Math.abs(a.col - COLS / 2) - Math.abs(b.col - COLS / 2));
    if (!step) return;
    this.cues.push({ kind: "move", id: self.id, from: self.hex, to: step, time: MOVE_TIME, stride: true });
    this.occupied.delete(hexIndex(self.hex));
    this.occupied.add(hexIndex(step));
    self.hex = step;
  }

  /** Someone who fell stands up again, where it fell or as near as there is room. */
  private raise(ally: Fighter, share = 1): void {
    if (ally.alive) return;
    const [hex] = Array.from({ length: ARENA_TILES }, (_, index) => hexAt(index))
      .filter((tile) => !this.occupied.has(hexIndex(tile)))
      .sort((a, b) => distance(a, ally.hex) - distance(b, ally.hex));
    if (!hex) return;
    // What traits gave it for the whole fight stays. A finale of its own is over, and it may use it again.
    const over = ally.buffs.has("finale");
    for (const [name, { left }] of [...ally.buffs]) if (over || name === "stance" || left < Infinity) this.unbuff(ally, name);
    Object.assign(ally, { alive: true, hp: ally.maxHp * share, shield: 0, layers: [], hex, action: null, using: null, stance: false, stunned: 0, silenced: 0, moving: 0, cooldown: 0, target: -1, fire: null, scorched: 0 } satisfies Partial<Fighter>);
    this.occupied.add(hexIndex(hex));
    this.cues.push({ kind: "rise", id: ally.id });
  }

  private place(target: Fighter, hex: Hex): void {
    if (hex === target.hex) return;
    this.cues.push({ kind: "move", id: target.id, from: target.hex, to: hex, time: SHOVE_TIME, thrown: true });
    this.occupied.delete(hexIndex(target.hex));
    this.occupied.add(hexIndex(hex));
    target.hex = hex;
    target.moving = Math.max(target.moving, SHOVE_TIME);
  }

  private has(self: Fighter, what: "immune" | "undying" | "steady" | "sated" | "disarmed" | "elusive" | "pure"): boolean {
    for (const { mods } of self.buffs.values()) if (mods[what]) return true;
    return false;
  }

  // ---- Damage ----------------------------------------------------------------

  /** Shots fly, and the rest lands at once. Strength is settled now. */
  private blow(source: Fighter, target: Fighter, amount: number, options: Blow, by: Move, via: Move): void {
    const able = options.crit === true || ((source.sharp || source.modules.sharp > 0) && by === "ability");
    const crit = options.crit === "sure" || (able && this.rng.chance(source.crit));
    const from = options.from ?? source;
    const gap = distance(from.hex, target.hex);
    const steps = Math.max(1, Math.round(Math.max(SHOT.least, gap / SHOT.speed) / STEP));
    const shot: Shot = { id: this.launched++, source, target, left: steps, amount: amount * this.force * (by === "ability" || options.able ? 1 + source.craft : 1), crit, by, via, options };
    if (!options.shot || (source.base.range <= 1 && gap <= 1)) return this.land(shot, null);
    this.shots.push(shot);
    this.cues.push({ kind: "launch", shot: shot.id, source: source.id, from: from.id, target: target.id, by, time: steps * STEP });
  }

  private fly(): void {
    if (!this.shots.length) return;
    const flying = this.shots;
    this.shots = flying.filter((shot) => --shot.left > 0);
    for (const shot of flying) if (shot.left <= 0) this.land(shot, shot.id);
  }

  /** A shot outlives whoever fired it, but is wasted if its target fell first. A blast still goes off. */
  private land({ source, target, by, via, amount, crit, options }: Shot, shot: number | null): void {
    const { blast, edge = 1 } = options;
    const type = this.has(source, "pure") ? "true" : options.type ?? "physical";
    if (!options.quiet) this.cues.push({ kind: "land", shot, source: source.id, target: target.id, by, ...(options.burst ? { burst: true } : {}) });
    const caught = blast
      ? this.fighters.filter((foe) => foe !== target && foe.alive && foe.side !== source.side && distance(foe.hex, target.hex) <= blast)
      : [];
    if (this.damage(source, target, amount, type, crit, via, by)) {
      options.struck?.(target);
      // What a trait calls has no skills, so its attacks splash.
      if (source.splash && (by === "ability" || source.npc))
        for (const foe of this.fighters)
          if (foe !== target && foe.alive && foe.side !== source.side && distance(foe.hex, target.hex) <= 1)
            this.damage(source, foe, amount * source.splash, type, crit, "item");
    }
    for (const foe of caught) if (this.damage(source, foe, amount * edge, type, crit, via, by)) options.struck?.(foe);
    options.then?.();
  }

  /** Fires sweep the whole board, one along each row, from the edge behind their user to the edge ahead. */
  private wave(source: Fighter, target: Fighter, met: Runner["met"], sweep?: Sweep): void {
    const ahead = placeOf(target.hex).x - placeOf(source.hex).x;
    const way = Math.sign(ahead) || (source.side ? -1 : 1);
    const [near, far] = way > 0 ? [EDGES.left, EDGES.right] : [EDGES.right, EDGES.left];
    const by = way * WAVE.speed * STEP;
    if (sweep) {
      const [from, to] = [near - way * WAVE.beyond, far + way * WAVE.beyond];
      const step = way * sweep.speed * STEP;
      sweep.rows.forEach((row, index) => {
        const back = sweep.endless && index % 2 ? -1 : 1;
        this.runners.push({
          id: this.launched++, source, at: { x: back > 0 ? from : to, y: row * ROW_GAP }, by: step * back, wait: Math.round((index * WAVE.apart) / STEP),
          left: Math.ceil((to - from) / step), burnt: new Set(), met, sweep,
        });
      });
      return;
    }
    const burnt = new Set<Fighter>();
    for (let row = 0; row < ROWS; row++) {
      // They set off a little apart, as in the original.
      const wait = Math.round((this.rng.next() * WAVE.scatter) / STEP);
      const left = Math.ceil((far - near) / by);
      this.runners.push({ id: this.launched++, source, at: { x: near, y: row * ROW_GAP }, by, wait, left, burnt, met });
    }
  }

  private cross(): void {
    if (!this.runners.length) return;
    const moving = this.runners;
    this.runners = [];
    for (const runner of moving) {
      const { id, source, at, by, burnt, sweep } = runner;
      // What goes on for good ends with its user.
      if (sweep && !source.alive) {
        if (runner.wait < 0) this.cues.push({ kind: "stop", shot: id, place: { ...at } });
        continue;
      }
      if (runner.wait-- > 0) {
        this.runners.push(runner);
        continue;
      }
      if (runner.wait === -1)
        this.cues.push({ kind: "cross", shot: id, source: source.id, from: { ...at }, to: { x: at.x + by * runner.left, y: at.y }, time: runner.left * STEP, ...(sweep ? { scale: sweep.scale } : {}), ...(sweep?.blade ? { blade: true } : {}) });
      at.x += by;
      // Someone who changes rows is still only burnt once by a wave.
      for (const foe of this.order) {
        if (!foe.alive || foe.side === source.side || burnt.has(foe)) continue;
        const { x, y } = placeOf(foe.hex);
        if (sweep ? Math.abs(x - at.x) > WAVE.reach || Math.abs(y - at.y) > (sweep.width / 2) * ROW_GAP : Math.hypot(x - at.x, y - at.y) > WAVE.reach) continue;
        burnt.add(foe);
        runner.met(foe);
      }
      if (--runner.left > 0) this.runners.push(runner);
      else {
        this.cues.push({ kind: "stop", shot: id, place: { ...at } });
        if (sweep?.endless) this.runners.push({ ...runner, id: this.launched++, by: -by, wait: 0, left: Math.ceil((EDGES.right - EDGES.left + 2 * WAVE.beyond) / Math.abs(by)), burnt: new Set() });
      }
    }
  }

  /** Returns whether it landed, rather than being dodged or blocked. */
  private damage(source: Fighter, target: Fighter, raw: number, type: DamageKind, crit: boolean, via: Via, by: Move = via === "item" ? "ability" : via): boolean {
    if (!target.alive) return false;
    if (this.has(target, "immune")) {
      this.cues.push({ kind: "avoid", target: target.id, how: "block" });
      return false;
    }
    if (via !== "item" && this.avoids(target, via)) return false;
    // Nothing that modules do answers to damage from an item.
    const [mine, theirs] = via === "item" ? [[], []] : [this.worn[source.id] ?? [], this.worn[target.id] ?? []];
    const struck = raw * (crit ? source.critDamage + source.modules.critDamage : 1);
    let amount = struck * (1 + source.amp) * (this.overtime ? OVERTIME.damage : 1);
    for (const { more } of this.traits[source.side]) if (more) amount *= 1 + more(source, target);
    for (const { less } of this.traits[target.side]) if (less) amount *= 1 - less(target, source, type);
    for (const { hooks } of mine) amount *= 1 + (hooks.more?.(target, by) ?? 0);
    for (const { hooks } of theirs) amount *= 1 - (hooks.less?.(source) ?? 0);
    if (target.rule.guard && source.id !== target.target) amount *= 1 - target.rule.guard;
    if (source.tankBonus && target.role === "tank") amount *= 1 + source.tankBonus;
    amount *= Math.max(0, 1 - target.modules.guard);
    for (const { mods } of target.buffs.values()) amount *= 1 - (mods.less ?? 0);
    if (type === "arts") for (const { mods } of target.buffs.values()) amount *= 1 + (mods.artsTaken ?? 0);
    const guard = type === "true" ? 0 : type === "physical" ? target.armor : target.resist;
    // Only what is kept off completely does nothing at all.
    const dealt = amount > 0 ? Math.max(1, (amount * 100) / (100 + guard)) : 0;
    source.damageDealt += dealt;
    target.taken += dealt;
    let left = dealt;
    for (const { cover } of this.traits[target.side]) if (cover) left -= cover(target, left, source);
    const absorbed = Math.min(target.shield, left);
    const broken = this.peel(target, absorbed);
    target.blocked += Math.max(0, amount - dealt) + absorbed;
    target.hp -= left - absorbed;
    if (target.rule.hurtSp) {
      const pain = Math.min(20, amount * 0.01 + dealt * 0.03);
      this.gainSp(target, pain, pain);
    }
    if (dealt) this.cues.push({ kind: "hit", source: source.id, target: target.id, amount: Math.round(dealt), type, crit });
    else this.cues.push({ kind: "avoid", target: target.id, how: "block" });
    for (const hooks of this.traits[target.side]) hooks.struck?.(target, source, dealt);
    const saved = target.hp <= 0 && this.survives(target, source);
    if (target.hp <= 0 && !saved) this.fall(target, source);
    else if (target.rescue && target.hp < target.maxHp / 2) {
      const amountShielded = target.maxHp * target.rescue;
      target.rescue = 0;
      this.giveShield(target, amountShielded);
    }
    if (via !== "item") {
      this.afterHit(source, target, dealt, via);
      for (const { hit } of this.traits[source.side]) hit?.(source, target, dealt, via, type);
      for (const { hooks } of mine) hooks.hit?.(target, { raw: struck, dealt, type, via, by, crit, saved });
      if (target.alive) for (const { hooks } of theirs) hooks.struck?.(source, dealt);
    }
    this.snap(target, broken, source);
    return true;
  }

  /** What breaking a shield's layers does. It is as strong as ever, however weak the blow was. */
  private snap(target: Fighter, broken: Fighter["layers"], by: Fighter): void {
    const { force } = this;
    this.force = 1;
    for (const { broke } of broken) if (target.alive) broke(by);
    this.force = force;
  }

  /** Takes this much off a shield and its layers, and returns those that broke. */
  private peel(target: Fighter, absorbed: number): Fighter["layers"] {
    target.shield -= absorbed;
    const whole = target.layers.length;
    for (const layer of target.layers) {
      const lost = Math.min(layer.left, absorbed);
      layer.left -= lost;
      absorbed -= lost;
    }
    const broken = target.layers.filter(({ left }) => left <= 1e-6);
    if (whole && broken.length) target.layers = target.layers.filter(({ left }) => left > 1e-6);
    return broken;
  }

  private fall(target: Fighter, source: Fighter): void {
    target.hp = 0;
    target.alive = false;
    target.action = null;
    source.defeats++;
    this.occupied.delete(hexIndex(target.hex));
    this.cues.push({ kind: "death", id: target.id });
    for (const hooks of this.traits) for (const { fell } of hooks) fell?.(target, source);
    for (const { id } of this.order) for (const { hooks } of this.worn[id] ?? []) hooks.fell?.(target, source);
  }

  /** Skills and traits that keep someone from falling. */
  private survives(self: Fighter, by: Fighter): boolean {
    if (this.has(self, "undying")) {
      self.hp = 1;
      return true;
    }
    for (const { mods } of self.buffs.values())
      if (mods.revive) {
        self.hp = self.maxHp * mods.revive;
        mods.revive = 0;
        return true;
      }
    if (!self.npc)
      for (const { saves } of this.traits[self.side]) {
        const share = saves?.(self, by) ?? 0;
        if (!share) continue;
        self.hp = self.maxHp * share;
        this.cues.push({ kind: "rise", id: self.id });
        return true;
      }
    for (const { hooks } of this.worn[self.id] ?? []) {
      const share = hooks.saves?.(by) ?? 0;
      if (!share) continue;
      self.hp = self.maxHp * share;
      this.cues.push({ kind: "rise", id: self.id });
      return true;
    }
    return false;
  }

  private avoids(target: Fighter, via: Move): boolean {
    if (via !== "attack") return false;
    let share = 0;
    for (const { mods } of target.buffs.values()) share += mods.dodge ?? 0;
    const chance = Math.min(MAX_DODGE, share);
    if (!this.has(target, "elusive") && (chance <= 0 || !this.rng.chance(chance))) return false;
    this.cues.push({ kind: "avoid", target: target.id, how: "dodge" });
    return true;
  }

  /** What an attack or ability that landed gives back. */
  private afterHit(source: Fighter, target: Fighter, dealt: number, via: Move): void {
    let drain = source.rule.drain + source.modules.leech;
    for (const { mods } of source.buffs.values()) drain += mods.drain ?? 0;
    if (drain && source.alive) this.heal(source, source, dealt * drain);
    const { using } = target;
    if (via === "attack" && target.alive && using?.skill.struck) using.skill.struck(using.field, using.numbers, source);
    if (via === "attack" && target.modules.thorns)
      this.damage(target, source, target.armor * target.modules.thorns, "arts", false, "item");
  }

  /** Returns what went past full health. */
  private heal(source: Fighter, target: Fighter, raw: number): number {
    if (!target.alive) return 0;
    const mending = 1 + source.modules.mending + source.modules.giving + (source === target ? 0 : target.modules.mending);
    const full = raw * mending * (1 - this.worst(target, "cut")) * (this.overtime ? OVERTIME.healing : 1);
    const amount = Math.min(target.maxHp - target.hp, full);
    const nearest = target.modules.spill && full > amount ? this.nearestEnemy(target) : null;
    if (nearest) this.damage(target, nearest, full - amount, "arts", false, "item");
    const room = target.maxHp * target.modules.hoard - target.shield;
    if (room > 0 && full > amount) this.giveShield(target, Math.min(room, full - amount), true);
    if (amount < 1) return full - amount;
    target.hp += amount;
    source.healed += amount;
    this.cues.push({
      kind: "hit",
      source: source.id,
      target: target.id,
      amount: Math.round(amount),
      type: "heal",
      crit: false,
    });
    return full - amount;
  }

  /** One that comes from healing is not cut in overtime, as the healing was already. */
  private giveShield(target: Fighter, whole: number, healed = false): void {
    if (!target.alive) return;
    const amount = whole * (this.overtime && !healed ? OVERTIME.shield : 1);
    target.shield += amount;
    this.cues.push({ kind: "shield", target: target.id, amount: Math.round(amount) });
  }

  private stun(target: Fighter, seconds: number, status: "stun" | "frozen" = "stun"): void {
    if (!target.alive || this.has(target, "immune") || this.has(target, "steady")) return;
    const time = seconds * (this.overtime ? OVERTIME.stun : 1);
    target.stunned = Math.max(target.stunned, time);
    // A skill cut short is over, but a stance goes on once the stun ends.
    if (target.action?.kind === "cast" && !target.using?.stance) target.using = null;
    target.action = null;
    this.cues.push({ kind: "status", target: target.id, status, time });
  }
}

export const ARENA_TILES = COLS * ROWS;
