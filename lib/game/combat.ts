// Fixed-step combat. It knows nothing about the screen: everything visible is
// described by cues, so visuals can change without changing who wins.
import { COLS, distance, hexIndex, ROWS, stepToward, toArena, type Hex } from "./hex.ts";
import { itemStats, type Item, type Stats } from "./items.ts";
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

export type Side = 0 | 1;
export type Entrant = {
  uid: number;
  /** A set unit id, or an NPC id when `npc` is true. */
  defId: string;
  npc?: boolean;
  star: number;
  tile: number;
  items: Item[];
};

type DamageKind = "physical" | "arts";

export type Cue =
  | { kind: "move"; id: number; from: Hex; to: Hex; time: number }
  | { kind: "attack"; id: number; target: number; windup: number }
  | { kind: "cast"; id: number; target: number; windup: number; time: number }
  | { kind: "hit"; source: number; target: number; amount: number; type: DamageKind | "heal"; crit: boolean }
  | { kind: "shield"; target: number; amount: number }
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

/** Health and attack before traits, also shown in the interface. */
export function unitStats(defId: string, star: number, items: Item[]) {
  const def = unitDef(defId);
  const base = ROLE[def.role];
  const scale = COST_SCALE[def.cost];
  const gear: Stats = { hp: 0, attack: 0, power: 0, speed: 0, armor: 0, resist: 0, crit: 0, mana: 0 };
  for (const item of items)
    for (const [key, value] of Object.entries(itemStats(item)) as [keyof Stats, number][])
      gear[key] += value;
  return {
    hp: Math.round(base.hp * scale * STAR_HP[star] + gear.hp),
    attack: base.attack * scale * STAR_ATTACK[star] * (1 + gear.attack),
    power: ((100 + gear.power) / 100) * scale * STAR_POWER[star],
    speed: base.speed * (1 + gear.speed),
    armor: base.armor + gear.armor,
    resist: base.resist + gear.resist,
    crit: Math.min(1, 0.25 + gear.crit),
    mana: Math.min(base.maxMana - 10, base.mana + gear.mana),
    maxMana: base.maxMana,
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

  constructor(home: Entrant[], away: Entrant[], seed: number, npcScale = 1) {
    this.rng = new Rng(seed);
    this.addTeam(home, 0, npcScale);
    this.addTeam(away, 1, npcScale);
    // A shuffled but fixed turn order stops either side acting first by default.
    this.order = this.rng.shuffle(this.fighters);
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
      };
      if (unit.npc) {
        const def = npcDef(unit.defId);
        const hp = Math.round(def.hp * npcScale);
        this.fighters.push({
          ...common,
          npc: true,
          role: def.range > 1 ? "marksman" : "fighter",
          hp,
          maxHp: hp,
          attack: def.damage * npcScale,
          power: 1,
          speed: def.attackSpeed,
          armor: def.armor,
          resist: def.resist,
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
      const traits = unitDef(unit.defId).traits;
      const isMarksman = marksman > 0 && traits.includes("marksman");
      this.fighters.push({
        ...common,
        ...stats,
        npc: false,
        maxHp: stats.hp,
        attack: stats.attack * (isMarksman ? 1 + [0, 0.1, 0.25, 0.5][marksman] : 1),
        rescue: [0, 0.05, 0.1, 0.15][vanguard] * (traits.includes("vanguard") ? 2 : 1),
        tankBonus: isMarksman ? 0.2 : 0,
      });
    }
  }

  /** Moves the fight on by one step. */
  step(): void {
    if (this.result) return;
    this.time += STEP;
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

  private act(self: Fighter): void {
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
        else this.useAbility(self, action.target);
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
    self.mana = Math.min(self.maxMana, self.mana + 10);
    this.damage(self, target, self.attack, "physical", this.rng.chance(self.crit));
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
        if (target) this.damage(self, target, self.attack * 2.2, "physical", false);
        this.heal(self, self, 90 * self.power);
        return;
      case "assassin": {
        const prey = enemies
          .filter((enemy) => distance(self.hex, enemy.hex) <= self.range + 1)
          .sort((a, b) => a.hp - b.hp)[0];
        if (prey) this.damage(self, prey, self.attack * 3, "physical", true);
        return;
      }
      case "marksman":
        if (target) this.damage(self, target, self.attack * 3.2, "physical", false);
        return;
      case "caster":
        if (!target) return;
        for (const enemy of enemies)
          if (distance(enemy.hex, target.hex) <= 1)
            this.damage(self, enemy, (enemy === target ? 230 : 130) * self.power, "arts", false);
        return;
      case "healer":
        this.heal(self, weakest, 260 * self.power);
        return;
      case "support":
        for (const ally of allies) if (distance(self.hex, ally.hex) <= 2) ally.hasted = 4;
        if (target) {
          this.damage(self, target, 120 * self.power, "arts", false);
          if (target.alive) this.stun(target, STUN_TIME);
        }
    }
  }

  private damage(source: Fighter, target: Fighter, raw: number, type: DamageKind, crit: boolean): void {
    if (!target.alive) return;
    let amount = raw * (crit ? CRIT_DAMAGE : 1) * (this.overtime ? 2 : 1);
    if (source.tankBonus && target.role === "tank") amount *= 1 + source.tankBonus;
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
      this.occupied.delete(hexIndex(target.hex));
      this.cues.push({ kind: "death", id: target.id });
    } else if (target.rescue && target.hp < target.maxHp / 2) {
      const amountShielded = target.maxHp * target.rescue;
      target.rescue = 0;
      this.giveShield(target, amountShielded);
    }
  }

  private heal(source: Fighter, target: Fighter, raw: number): void {
    const amount = Math.min(target.maxHp - target.hp, raw * (this.overtime ? 0.33 : 1));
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
