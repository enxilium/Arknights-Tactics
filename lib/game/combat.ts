// Fixed-step combat. It knows nothing about the screen: everything visible is
// described by cues, so visuals can change without changing who wins.
import { COLS, distance, hexIndex, ROWS, stepToward, toArena, type Hex } from "./hex.ts";
import { itemPower, itemStats, type Item, type Stats } from "./items.ts";
import type { Power } from "./relics.ts";
import { Rng } from "./rng.ts";
import { TIME } from "./rules.ts";
import { npcDef, unitDef, type Role } from "./set.ts";
import { traitTier } from "./traits.ts";

export const STEP = 0.05;
const MOVE_TIME = 0.4;
const CAST_TIME = 0.9;
const CAST_POINT = 0.45;
const CRIT_DAMAGE = 1.4;
const STUN_TIME = 1.25;
/** How long relic effects last or take, in seconds. */
const HURT_TIME = 5;
const DODGE_TIME = 6;
const MARK_TIME = 4;
const LATE_TIME = 8;
const MAX_DODGE = 0.5;
const AURA_RANGE = 2;

export type Side = 0 | 1;
export type Entrant = {
  uid: number;
  /** A set unit id, or an NPC id when `npc` is true. */
  defId: string;
  npc?: boolean;
  star: number;
  tile: number;
  items: Item[];
  /** Gold its owner holds as the fight starts. */
  gold?: number;
};

type DamageKind = "physical" | "arts";
/** Damage from an item never triggers further item powers. */
type Via = "attack" | "ability" | "item";

export type Cue =
  | { kind: "move"; id: number; from: Hex; to: Hex; time: number }
  | { kind: "attack"; id: number; target: number; windup: number }
  | { kind: "cast"; id: number; target: number; windup: number; time: number }
  | { kind: "hit"; source: number; target: number; amount: number; type: DamageKind | "heal"; crit: boolean }
  | { kind: "shield"; target: number; amount: number }
  | { kind: "avoid"; target: number; how: "dodge" | "block" }
  | { kind: "status"; target: number; status: "stun"; time: number }
  | { kind: "death"; id: number };

export type Fighter = {
  /** Unique inside one fight. */
  id: number;
  uid: number;
  defId: string;
  npc: boolean;
  side: Side;
  star: number;
  role: Role;
  items: Item[];
  hex: Hex;
  hp: number;
  maxHp: number;
  shield: number;
  attack: number;
  power: number;
  speed: number;
  armor: number;
  resist: number;
  crit: number;
  range: number;
  mana: number;
  maxMana: number;
  manaRegen: number;
  target: number;
  alive: boolean;
  /** Seconds until each of these finishes. */
  moving: number;
  cooldown: number;
  stunned: number;
  hasted: number;
  action: { kind: "attack" | "cast"; target: number; windup: number; left: number; done: boolean } | null;
  /** Shield granted once below half health, as a fraction of max health. */
  rescue: number;
  tankBonus: number;
  damageDealt: number;
  defeats: number;
  /** What its relics do, and the stats they build on. */
  relics: Power;
  base: Base;
  gold: number;
  /** Seconds left of each relic effect. */
  hurtFor: number;
  dodgedFor: number;
  markedFor: number;
  mark: number;
  /** Seconds since its last ability, and how many it has used. */
  calm: number;
  casts: number;
  dodgesLeft: number;
  blocksLeft: number;
  crowded: boolean;
};

/** Stats before bonuses, and the bonuses that are always on. */
type Base = {
  attack: number;
  power: number;
  speed: number;
  armor: number;
  resist: number;
  attackBonus: number;
  powerBonus: number;
  speedBonus: number;
  armorBonus: number;
};

type RoleStats = {
  hp: number;
  attack: number;
  speed: number;
  armor: number;
  resist: number;
  maxMana: number;
  mana: number;
};

const ROLE: Record<Role, RoleStats> = {
  tank: { hp: 720, attack: 48, speed: 0.6, armor: 45, resist: 45, maxMana: 90, mana: 30 },
  fighter: { hp: 660, attack: 60, speed: 0.72, armor: 35, resist: 35, maxMana: 70, mana: 10 },
  assassin: { hp: 560, attack: 62, speed: 0.8, armor: 28, resist: 28, maxMana: 60, mana: 10 },
  marksman: { hp: 480, attack: 54, speed: 0.75, armor: 18, resist: 18, maxMana: 70, mana: 0 },
  caster: { hp: 480, attack: 38, speed: 0.68, armor: 18, resist: 20, maxMana: 50, mana: 10 },
  healer: { hp: 500, attack: 34, speed: 0.68, armor: 18, resist: 24, maxMana: 60, mana: 20 },
  support: { hp: 520, attack: 38, speed: 0.68, armor: 20, resist: 24, maxMana: 60, mana: 20 },
};
const COST_SCALE = [0, 1, 1.12, 1.27, 1.5, 1.8];
const STAR_HP = [0, 1, 1.8, 3.24];
const STAR_ATTACK = [0, 1, 1.5, 2.25];
const STAR_POWER = [0, 1, 1.5, 2.5];

function baseStats(defId: string, star: number, items: Item[]) {
  const def = unitDef(defId);
  const role = ROLE[def.role];
  const scale = COST_SCALE[def.cost];
  const gear: Stats = { hp: 0, attack: 0, power: 0, speed: 0, armor: 0, resist: 0, crit: 0, mana: 0 };
  for (const item of items)
    for (const [key, value] of Object.entries(itemStats(item)) as [keyof Stats, number][])
      gear[key] += value;
  const relics = itemPower(items);
  const atk = relics.atk + relics.growth + (def.range > 2 ? relics.rangedAtk : relics.meleeAtk);
  const base: Base = {
    attack: role.attack * scale * STAR_ATTACK[star],
    power: scale * STAR_POWER[star],
    speed: role.speed,
    armor: role.armor + gear.armor,
    resist: role.resist + gear.resist,
    attackBonus: gear.attack + atk,
    powerBonus: gear.power / 100 + atk,
    speedBonus: gear.speed + relics.growth,
    armorBonus: relics.armor,
  };
  return { def, role, gear, relics, base, scale };
}

/** Stats before traits and before anything that depends on the fight. */
export function unitStats(defId: string, star: number, items: Item[]) {
  const { def, role, gear, relics, base, scale } = baseStats(defId, star, items);
  return {
    hp: Math.round((role.hp * scale * STAR_HP[star] + gear.hp) * (1 + relics.hp)),
    attack: base.attack * (1 + base.attackBonus),
    power: base.power * (1 + base.powerBonus),
    speed: base.speed * (1 + base.speedBonus),
    armor: base.armor * (1 + base.armorBonus),
    resist: base.resist,
    crit: Math.min(1, 0.25 + gear.crit),
    mana: Math.min(role.maxMana - 10, role.mana + relics.startMana),
    maxMana: role.maxMana,
    manaRegen: gear.mana + relics.manaRegen,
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
  /** Fighters whose relics reach past themselves. Usually none. */
  private auras: Fighter[] = [];

  constructor(home: Entrant[], away: Entrant[], seed: number, npcScale = 1) {
    this.rng = new Rng(seed);
    this.addTeam(home, 0, npcScale);
    this.addTeam(away, 1, npcScale);
    // A shuffled but fixed turn order stops either side acting first by default.
    this.order = this.rng.shuffle(this.fighters);
    this.auras = this.fighters.filter(
      ({ relics }) => relics.soften || relics.artsTaken || relics.tideSpeed || relics.tideSlow,
    );
    this.refreshAll();
    for (const fighter of this.fighters)
      if (fighter.relics.shield) this.giveShield(fighter, fighter.maxHp * fighter.relics.shield);
    this.checkEnd();
  }

  get overtime(): boolean {
    return this.time >= TIME.combat;
  }

  private addTeam(team: Entrant[], side: Side, npcScale: number): void {
    const ids = team.filter((unit) => !unit.npc).map((unit) => unit.defId);
    const marksman = traitTier(ids, "marksman");
    const vanguard = traitTier(ids, "vanguard");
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
        items: unit.items,
        hex,
        shield: 0,
        target: -1,
        alive: true,
        moving: 0,
        cooldown: 0,
        stunned: 0,
        hasted: 0,
        action: null,
        damageDealt: 0,
        defeats: 0,
        gold: unit.gold ?? 0,
        hurtFor: 0,
        dodgedFor: 0,
        markedFor: 0,
        mark: 0,
        calm: 0,
        casts: 0,
        crowded: false,
      };
      if (unit.npc) {
        const def = npcDef(unit.defId);
        const hp = Math.round(def.hp * npcScale);
        const base: Base = {
          attack: def.damage * npcScale,
          power: 1,
          speed: def.attackSpeed,
          armor: def.armor,
          resist: def.resist,
          attackBonus: 0,
          powerBonus: 0,
          speedBonus: 0,
          armorBonus: 0,
        };
        this.fighters.push({
          ...common,
          ...base,
          base,
          relics: itemPower([]),
          dodgesLeft: 0,
          blocksLeft: 0,
          manaRegen: 0,
          npc: true,
          role: def.range > 1 ? "marksman" : "fighter",
          hp,
          maxHp: hp,
          crit: 0,
          range: def.range,
          mana: 0,
          maxMana: 0,
          rescue: 0,
          tankBonus: 0,
        });
        continue;
      }
      const stats = unitStats(unit.defId, unit.star, unit.items);
      const { base, relics } = baseStats(unit.defId, unit.star, unit.items);
      const traits = unitDef(unit.defId).traits;
      const isMarksman = marksman > 0 && traits.includes("marksman");
      if (isMarksman) base.attack *= 1 + [0, 0.1, 0.25, 0.5][marksman];
      this.fighters.push({
        ...common,
        ...stats,
        base,
        relics,
        dodgesLeft: relics.abilityDodges,
        blocksLeft: relics.blocks,
        npc: false,
        maxHp: stats.hp,
        rescue: [0, 0.05, 0.1, 0.15][vanguard] * (traits.includes("vanguard") ? 2 : 1),
        tankBonus: isMarksman ? 0.2 : 0,
      });
    }
  }

  /** Moves the fight on by one step. */
  step(): void {
    if (this.result) return;
    this.time += STEP;
    this.steps++;
    this.refreshAll();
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
  }

  /** Works out every fighter's stats at this moment. */
  private refreshAll(): void {
    const attackers = this.fighters.map(() => 0);
    for (const fighter of this.fighters) if (fighter.alive && fighter.target >= 0) attackers[fighter.target]++;
    for (const fighter of this.fighters) if (fighter.alive) this.refresh(fighter, attackers[fighter.id]);
  }

  private refresh(self: Fighter, attackers: number): void {
    const { base, relics } = self;
    const health = self.hp / self.maxHp;
    self.crowded = attackers >= 2;
    let atk = relics.fever + relics.highAtk * health + relics.buildAtk * Math.min(10, Math.floor(self.calm + 1e-6));
    let speed = relics.fever + relics.goldSpeed * Math.min(5, Math.floor(self.gold / 10));
    if (attackers === 1) atk += relics.duelAtk;
    if (self.crowded) {
      atk += relics.crowdAtk;
      speed += relics.crowdSpeed;
    }
    if (self.dodgedFor > 0) atk += relics.dodgeAtk;
    if (self.hurtFor > 0) speed += relics.hurtSpeed;
    if (relics.lowSpeed) speed += relics.lowSpeed * Math.min(1, (1 - health) / 0.7);
    if (relics.kinSpeed) speed += relics.kinSpeed * Math.min(4, this.alliesBeside(self));
    if (this.auras.length) {
      const ally = (other: Fighter) => other.side === self.side && distance(other.hex, self.hex) <= 1;
      speed += this.strongest("tideSpeed", ally) - this.strongest("tideSlow", this.reaches(self));
    }
    const late = this.time >= LATE_TIME - 1e-6;
    const guard = self.crowded ? relics.crowdGuard : 0;
    self.attack = base.attack * (1 + base.attackBonus + atk);
    self.power = base.power * (1 + base.powerBonus + atk);
    self.speed = base.speed * Math.max(0.2, 1 + base.speedBonus + speed);
    self.armor = (base.armor + (late ? relics.lateArmor : 0)) * (1 + base.armorBonus + guard);
    self.resist = (base.resist + (late ? relics.lateResist : 0)) * (1 + guard);
  }

  private alliesBeside(self: Fighter): number {
    return this.fighters.filter(
      (other) => other !== self && other.alive && other.side === self.side && distance(other.hex, self.hex) <= 1,
    ).length;
  }

  /** Whether an enemy's relic reaches this fighter. */
  private reaches = (self: Fighter) => (other: Fighter) =>
    other.side !== self.side && distance(other.hex, self.hex) <= AURA_RANGE;

  private strongest(key: "tideSpeed" | "tideSlow" | "soften" | "artsTaken", counts: (other: Fighter) => boolean): number {
    let best = 0;
    for (const other of this.auras)
      if (other.alive && other.relics[key] > best && counts(other)) best = other.relics[key];
    return best;
  }

  /** Relic effects that run on time, even while stunned. */
  private pass(self: Fighter): void {
    const { relics } = self;
    self.hurtFor = Math.max(0, self.hurtFor - STEP);
    self.dodgedFor = Math.max(0, self.dodgedFor - STEP);
    self.markedFor = Math.max(0, self.markedFor - STEP);
    self.calm += STEP;
    self.mana = Math.min(self.maxMana, self.mana + self.manaRegen * STEP);
    if (relics.feverCost) self.hp = Math.max(Math.min(1, self.hp), self.hp - self.maxHp * relics.feverCost * STEP);
    if (relics.regen && this.steps % Math.round(1 / STEP) === 0) this.heal(self, self, self.maxHp * relics.regen);
  }

  private act(self: Fighter): void {
    this.pass(self);
    self.hasted = Math.max(0, self.hasted - STEP);
    self.cooldown = Math.max(0, self.cooldown - STEP);
    if (self.stunned > 0) {
      self.stunned = Math.max(0, self.stunned - STEP);
      return;
    }
    if (self.moving > 0) {
      self.moving = Math.max(0, self.moving - STEP);
      if (self.moving > 1e-6) return;
      self.moving = 0;
    }
    if (self.action) {
      const action = self.action;
      action.windup -= STEP;
      action.left -= STEP;
      if (!action.done && action.windup <= 1e-6) {
        action.done = true;
        if (action.kind === "attack") this.strike(self, action.target);
        else {
          this.useAbility(self, action.target);
          self.calm = 0;
          if (self.casts++ === 0)
            self.mana = Math.min(self.maxMana, self.mana + self.maxMana * self.relics.refill);
        }
      }
      if (action.left > 1e-6 && self.alive) return;
      self.action = null;
      if (!self.alive) return;
    }
    const target = this.chooseTarget(self);
    if (!target) return;
    self.target = target.id;
    if (distance(self.hex, target.hex) <= self.range) {
      if (self.maxMana && self.mana >= self.maxMana) {
        self.mana = 0;
        self.action = { kind: "cast", target: target.id, windup: CAST_POINT, left: CAST_TIME, done: false };
        this.cues.push({ kind: "cast", id: self.id, target: target.id, windup: CAST_POINT, time: CAST_TIME });
      } else if (self.cooldown <= 1e-6) {
        const rate = self.speed * (self.hasted > 0 ? 1.4 : 1) * (this.overtime ? 2 : 1);
        const cycle = 1 / Math.min(5, rate);
        const windup = Math.min(0.45, cycle * 0.35);
        self.cooldown = cycle;
        self.action = { kind: "attack", target: target.id, windup, left: windup, done: false };
        this.cues.push({ kind: "attack", id: self.id, target: target.id, windup });
      }
      return;
    }
    const step = stepToward(self.hex, target.hex, self.range, (index) => this.occupied.has(index));
    if (!step) return;
    this.cues.push({ kind: "move", id: self.id, from: self.hex, to: step, time: MOVE_TIME });
    this.occupied.delete(hexIndex(self.hex));
    this.occupied.add(hexIndex(step));
    self.hex = step;
    self.moving = MOVE_TIME;
  }

  /** Keeps a reachable target, otherwise takes the nearest enemy. */
  private chooseTarget(self: Fighter): Fighter | null {
    const current = this.fighters[self.target];
    if (current?.alive && distance(self.hex, current.hex) <= self.range) return current;
    return this.nearestEnemy(self);
  }

  private nearestEnemy(self: Fighter): Fighter | null {
    let best: Fighter | null = null;
    let nearest = Infinity;
    for (const other of this.fighters) {
      if (!other.alive || other.side === self.side) continue;
      const gap = distance(self.hex, other.hex);
      if (gap < nearest) {
        nearest = gap;
        best = other;
      }
    }
    return best;
  }

  private strike(self: Fighter, targetId: number): void {
    const target = this.fighters[targetId];
    if (!target.alive) return;
    self.mana = Math.min(self.maxMana, self.mana + 10 + self.relics.attackMana);
    this.damage(self, target, self.attack, "physical", this.rng.chance(self.crit), "attack");
    this.fireBolt(self);
  }

  /** Extra Arts damage to a random enemy in range. */
  private fireBolt(self: Fighter): void {
    if (!self.relics.bolt || !self.alive) return;
    const reachable = this.fighters.filter(
      (other) => other.alive && other.side !== self.side && distance(self.hex, other.hex) <= self.range,
    );
    if (reachable.length)
      this.damage(self, this.rng.pick(reachable), self.relics.bolt * self.power, "arts", false, "item");
  }

  /** One simple stand-in ability per role, until the set defines real ones. */
  private useAbility(self: Fighter, targetId: number): void {
    const enemies = this.fighters.filter((other) => other.alive && other.side !== self.side);
    const allies = this.fighters.filter((other) => other.alive && other.side === self.side);
    const chosen = this.fighters[targetId];
    const target = chosen.alive ? chosen : this.chooseTarget(self);
    const weakest = allies.reduce((low, ally) => (ally.hp / ally.maxHp < low.hp / low.maxHp ? ally : low));
    switch (self.role) {
      case "tank":
        this.giveShield(self, self.maxHp * 0.22 + 60 * self.power);
        return;
      case "fighter":
        if (target) this.damage(self, target, self.attack * 2.2, "physical", false, "ability");
        this.heal(self, self, 90 * self.power);
        this.fireBolt(self);
        return;
      case "assassin": {
        const prey = enemies
          .filter((enemy) => distance(self.hex, enemy.hex) <= self.range + 1)
          .sort((a, b) => a.hp - b.hp)[0];
        if (prey) this.damage(self, prey, self.attack * 3, "physical", true, "ability");
        return;
      }
      case "marksman":
        if (target) this.damage(self, target, self.attack * 3.2, "physical", false, "ability");
        return;
      case "caster":
        if (!target) return;
        for (const enemy of enemies)
          if (distance(enemy.hex, target.hex) <= 1)
            this.damage(self, enemy, (enemy === target ? 230 : 130) * self.power, "arts", false, "ability");
        return;
      case "healer":
        this.heal(self, weakest, 260 * self.power);
        this.fireBolt(self);
        return;
      case "support":
        for (const ally of allies) if (distance(self.hex, ally.hex) <= 2) ally.hasted = 4;
        if (target) {
          const landed = this.damage(self, target, 120 * self.power, "arts", false, "ability");
          if (landed && target.alive) this.stun(target, STUN_TIME);
        }
    }
  }

  /** Returns whether it landed, rather than being dodged or blocked. */
  private damage(source: Fighter, target: Fighter, raw: number, type: DamageKind, crit: boolean, via: Via): boolean {
    if (!target.alive) return false;
    if (via !== "item" && this.avoids(target, via)) return false;
    let amount = raw * (crit ? CRIT_DAMAGE : 1) * (this.overtime ? 2 : 1);
    if (source.tankBonus && target.role === "tank") amount *= 1 + source.tankBonus;
    if (via !== "item")
      amount *= 1 + source.relics[type] + source.relics.reach * Math.max(0, distance(source.hex, target.hex) - 1);
    if (type === "physical" && target.markedFor > 0) amount *= 1 + target.mark;
    if (this.auras.length) {
      if (type === "arts") amount *= 1 + this.strongest("artsTaken", this.reaches(target));
      amount *= 1 - this.strongest("soften", this.reaches(source));
    }
    const guard = type === "physical" ? target.armor : target.resist;
    const dealt = Math.max(1, (amount * 100) / (100 + guard));
    source.damageDealt += dealt;
    const absorbed = Math.min(target.shield, dealt);
    target.shield -= absorbed;
    target.hp -= dealt - absorbed;
    target.mana = Math.min(target.maxMana, target.mana + Math.min(20, amount * 0.01 + dealt * 0.03));
    this.cues.push({ kind: "hit", source: source.id, target: target.id, amount: Math.round(dealt), type, crit });
    if (target.hp <= 0) {
      target.hp = 0;
      target.alive = false;
      target.action = null;
      source.defeats++;
      this.occupied.delete(hexIndex(target.hex));
      this.cues.push({ kind: "death", id: target.id });
    } else if (target.rescue && target.hp < target.maxHp / 2) {
      const amountShielded = target.maxHp * target.rescue;
      target.rescue = 0;
      this.giveShield(target, amountShielded);
    }
    if (via !== "item") this.afterHit(source, target, dealt, via);
    return true;
  }

  private avoids(target: Fighter, via: "attack" | "ability"): boolean {
    const { relics } = target;
    let how: "dodge" | "block" | null = null;
    if (via === "ability" && target.dodgesLeft > 0) {
      target.dodgesLeft--;
      how = "dodge";
    } else if (via === "attack") {
      const chance = Math.min(MAX_DODGE, relics.dodge + (target.crowded ? relics.crowdDodge : 0));
      if (chance > 0 && this.rng.chance(chance)) how = "dodge";
    }
    if (how) target.dodgedFor = DODGE_TIME;
    else if (target.blocksLeft > 0) {
      target.blocksLeft--;
      how = "block";
    }
    if (how) this.cues.push({ kind: "avoid", target: target.id, how });
    return how !== null;
  }

  /** Relic powers set off by an attack or ability that landed. */
  private afterHit(source: Fighter, target: Fighter, dealt: number, via: "attack" | "ability"): void {
    if (target.alive) {
      target.hurtFor = HURT_TIME;
      target.mana = Math.min(target.maxMana, target.mana + target.relics.hurtMana);
      if (source.relics.physicalTaken) {
        target.mark = target.markedFor > 0 ? Math.max(target.mark, source.relics.physicalTaken) : source.relics.physicalTaken;
        target.markedFor = MARK_TIME;
      }
    }
    if (source.relics.leech && source.alive) this.heal(source, source, dealt * source.relics.leech);
    if (via === "attack" && target.relics.thorns)
      this.damage(target, source, target.armor * target.relics.thorns, "arts", false, "item");
  }

  private heal(source: Fighter, target: Fighter, raw: number): void {
    const mending = 1 + source.relics.mending + (source === target ? 0 : target.relics.mending);
    const full = raw * mending * (this.overtime ? 0.33 : 1);
    const amount = Math.min(target.maxHp - target.hp, full);
    if (target.relics.leech && full > amount) {
      const nearest = this.nearestEnemy(target);
      if (nearest) this.damage(target, nearest, full - amount, "arts", false, "item");
    }
    if (amount < 1) return;
    target.hp += amount;
    this.cues.push({
      kind: "hit",
      source: source.id,
      target: target.id,
      amount: Math.round(amount),
      type: "heal",
      crit: false,
    });
  }

  private giveShield(target: Fighter, amount: number): void {
    target.shield += amount;
    this.cues.push({ kind: "shield", target: target.id, amount: Math.round(amount) });
  }

  private stun(target: Fighter, time: number): void {
    target.stunned = Math.max(target.stunned, time);
    target.action = null;
    this.cues.push({ kind: "status", target: target.id, status: "stun", time });
  }
}

export const ARENA_TILES = COLS * ROWS;
