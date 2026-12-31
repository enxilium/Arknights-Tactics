// What a skill is made of, and the helpers skills share.
import type { DamageKind, Fighter } from "../combat.ts";
import type { Hex } from "../hex.ts";
import { kindOf } from "../roles.ts";
import { unitDef } from "../set.ts";
import type { SkillClips } from "../timing.ts";

/** `attack` numbers are percentages of attack. `power` numbers grow with power. */
export type Measure = "attack" | "power" | "percent" | "seconds" | "count";
export type NumberDef = {
  label: string;
  value: number;
  as: Measure;
  /** What it is at three stars for the dearest units, where more damage alone would not win a fight. */
  grand?: number;
  /** What a count counts: one, and more than one. */
  noun?: readonly [string, string];
  /** For a knight of Kazimierz: what each 100 Glory adds, and the most that Glory can add. */
  glory?: { each: number; most: number };
};
export type Numbers = Record<string, number>;

/** Lasting changes to a fighter. Fractions, unless noted. */
export type Mods = {
  /** Attack and power together. */
  atk?: number;
  /** One of them alone. */
  attack?: number;
  power?: number;
  speed?: number;
  /** Shares of armor and resistance. */
  armor?: number;
  resist?: number;
  /** Points of armor and resistance, before shares. */
  points?: number;
  /** Shares of armor, resistance and healing received that modules take away. Of each, only the largest counts. */
  thinArmor?: number;
  thinResist?: number;
  cut?: number;
  /** Tiles. */
  range?: number;
  /** Max health, gained along with the health itself. */
  hp?: number;
  dodge?: number;
  /** Dodges every attack. */
  elusive?: boolean;
  /** Extra damage taken from arts. */
  artsTaken?: number;
  /** Enemies pass it over while they have anyone else to fight. */
  hidden?: boolean;
  immune?: boolean;
  /** Share it takes less from everything that hurts it. */
  less?: number;
  /** Cannot fall below 1 health. */
  undying?: boolean;
  /** Returns with this share of its health, once, when it would fall. */
  revive?: number;
  /** Heals for this share of the damage that its attacks and abilities deal. */
  drain?: number;
  /** Its attacks and abilities deal true damage. */
  pure?: boolean;
  /** Cannot be stunned or moved by others. */
  steady?: boolean;
  /** Gains no more SP. */
  sated?: boolean;
  /** Cannot begin an attack. */
  disarmed?: boolean;
  /** Cannot be seen at all, but for the moments it strikes. */
  gone?: boolean;
};

export type Blow = {
  type?: DamageKind;
  /** Whether it may land a critical hit. "sure" always does. */
  crit?: boolean | "sure";
  /** Flies there. Without this it lands at once. */
  shot?: boolean;
  /** Where the shot leaves from. The user of the skill unless given. */
  from?: Fighter;
  /** Also strikes enemies this many tiles around the target, for a share of the damage. */
  blast?: number;
  edge?: number;
  /** Dealt by an ability, though it counts as an attack. */
  able?: true;
  /** Lands without any effect, for damage that goes on and on. */
  quiet?: true;
  /** Lands with the skill's `burst` effects in place of its usual ones. */
  burst?: true;
  /** For everyone it really hurts, so not for those who dodge or block it. */
  struck?: (victim: Fighter) => void;
  /** Once it arrives, whatever came of it. */
  then?: () => void;
};

/** Anything with a tile: someone, or a place. */
export type Spot = { hex: Hex };

/** How something crosses the board, where it is not one small thing along each row. */
export type Sweep = {
  /** The rows their middles are on, how many rows each covers, and how large they are drawn. */
  rows: number[];
  width: number;
  scale: number;
  /** Tiles a second. */
  speed: number;
  /** Turns round at the edge until its user falls. Every other one begins on the far side. */
  endless?: true;
  /** Is one blade of light, as tall as the board. */
  blade?: true;
};

/** What a skill can see and do. The fight provides it. */
export type Field = {
  self: Fighter;
  /** Whom it is fighting. Another enemy takes the place of one who fell. */
  readonly target: Fighter | null;
  /** How many times it has used its skill, this one included. */
  readonly uses: number;
  /** Damage or healing that follows attack (in percent) or power. */
  atk(percent: number): number;
  pow(amount: number): number;
  /** Living enemies or allies, nearest first. An ally search includes the centre. */
  foes(within?: number, around?: Spot): Fighter[];
  allies(within?: number, around?: Fighter): Fighter[];
  chance(share: number): boolean;
  pick<T>(list: T[]): T | undefined;
  far(a: Fighter, b: Fighter): number;
  blow(target: Fighter, amount: number, options?: Blow): void;
  /** Heals no one if there is no one left to heal. */
  heal(target: Fighter | undefined, amount: number): void;
  shield(target: Fighter, amount: number): void;
  /** Puts a shield of several layers around someone, in place of what is left of its last ones. As one breaks, `broke` hears by whom, if the target still stands. */
  layers(target: Fighter, count: number, each: number, broke: (by: Fighter) => void): void;
  /** A second buff under the same name takes the place of the first. */
  buff(target: Fighter, name: string, mods: Mods, seconds: number): void;
  /** How long a buff still lasts. Zero without one. */
  left(target: Fighter, name: string): number;
  stun(target: Fighter, seconds: number): void;
  /** Gives SP, unless it is using its skill. */
  charge(target: Fighter, amount: number): void;
  /** Stops it gaining SP. */
  silence(target: Fighter, seconds: number): void;
  /** Moves someone towards or away from a place, as far as there is room. */
  pull(target: Fighter, to: Spot, tiles: number): void;
  push(target: Fighter, from: Fighter, tiles: number): void;
  /** Sweeps the whole board, one thing along each row, from behind its user towards a target. It meets each enemy once, or once on each way across. */
  wave(target: Fighter, met: (foe: Fighter) => void, sweep?: Sweep): void;
  /** Takes the free tile nearest to a target. */
  leap(target: Fighter): void;
  /** Shows the skill's lasting effect on someone. */
  glow(target: Fighter, seconds: number): void;
  /** The skill's summon stands beside its user for a while. It is only seen: the skill does its part. */
  summon(seconds: number): void;
  /** Shows a band across the floor between two units. */
  link(a: Fighter, b: Fighter): void;
  after(seconds: number, run: () => void): void;
  /** Spends an attack's rounds, if the magazine holds them. The second strike of an attack gets the first one's answer for nothing. */
  fire(): boolean;
  /** Breaks a row of the board, counted from the edge of its user's side. It looks broken for this long, or until its user falls. */
  shatter(row: number, seconds: number): void;
  /** Living enemies on such a row. */
  on(row: number): Fighter[];

  // What only finales do.

  /** Stops time for someone. */
  freeze(target: Fighter, seconds: number): void;
  /** Lands on someone without hurting them. */
  show(target: Fighter, burst?: true): void;
  /** Is seen beside someone for a moment, though it never leaves its tile. Null brings it back. */
  dash(target: Fighter | null): void;
  /** Its user tears across everything around a place, which is only seen. */
  swipe(at: Spot): void;
  /** Shakes the whole board. */
  quake(): void;
  /** Walks a tile towards the enemy's end of the board while it uses its skill, past whoever is in the way. */
  stride(): void;
  /** Lays a stone on a tile of the enemy's side, by its number, which stays for a while. */
  stone(tile: number, seconds: number): void;
  /** Opens the skill's lasting effect over a place, this large, until its user falls. */
  whirl(at: Spot, scale: number): void;
  /** Shows a field this many tiles wide each way around the unit, until the fight ends. */
  field(reach: number): void;
  /** Allies who fell in this fight, and what brings one back at full health where it fell. */
  fallen(): Fighter[];
  raise(ally: Fighter): void;
};

/** What the dearest units do at three stars in place of their skill. Its numbers are what they are at three stars. */
export type Finale = Skill & {
  name: string;
  /** The clips it plays, out of the unit's own. All of them unless given. */
  clips?(own: SkillClips): SkillClips;
};

export type Skill = {
  /** What it does. Braces hold numbers. */
  text: string;
  numbers: Record<string, NumberDef>;
  /** In place of the damage of a plain attack, whenever no stance has an attack of its own. */
  always?(f: Field, n: Numbers, target: Fighter): void;
  /**
   * Fires rounds instead of using SP, so it is never cast. An attack with the rounds for it, `cost`, plays the skill's
   * attack clip. `load` is what an ally's attack puts into the magazine.
   */
  magazine?(n: Numbers): { size: number; start: number; cost: number; load(ally: Fighter): number };
  /** Fires this many rounds instead of using SP, one with each attack. It is cast once none is left, which loads them all again. */
  rounds?(n: Numbers): number;
  /** Its user always attacks at the same pace: whatever speed it gains becomes attack instead. */
  evenPace?: true;
  /** Right away, as the opening clip begins. */
  open?(f: Field, n: Numbers): void;
  /** How long the hold clip repeats, and how often `tick` runs in that time. */
  hold?(n: Numbers): number;
  every?(n: Numbers): number;
  tick?(f: Field, n: Numbers, index: number): void;
  /** The hold clip repeats once for each tick, which comes on the clip's hit. */
  paced?: true;
  /** On each hit of the strike clip. */
  hit?(f: Field, n: Numbers, index: number, last: boolean): void;
  /** How many times it strikes, and how many times each attack of its stance does. One unless given. */
  hits?: number;
  blows?: number;
  /** Fights on for this long with the stance's clips. Null for no stance this time. */
  stance?(n: Numbers, uses: number): { time: number; mods?: Mods; shots?: number } | null;
  /** In place of the damage of each hit of a stance's attack. */
  attack?(f: Field, n: Numbers, target: Fighter): void;
  /** When an enemy's attack lands on it before the skill is over. */
  struck?(f: Field, n: Numbers, attacker: Fighter): void;
  end?(f: Field, n: Numbers): void;
};

export const attack = (label: string, value: number): NumberDef => ({ label, value, as: "attack" });
export const power = (label: string, value: number): NumberDef => ({ label, value, as: "power" });
export const percent = (label: string, value: number): NumberDef => ({ label, value, as: "percent" });
export const seconds = (label: string, value: number): NumberDef => ({ label, value, as: "seconds" });
export const count = (label: string, value: number, noun?: NumberDef["noun"]): NumberDef => ({ label, value, as: "count", noun });
export const grand = (def: NumberDef, value: number): NumberDef => ({ ...def, grand: value });
export const glory = (def: NumberDef, each: number, most: number): NumberDef => ({ ...def, glory: { each, most } });
export const TILES = ["tile", "tiles"] as const;
export const share = (value: number) => value / 100;

/** The hurt first, by share of health. */
export const hurt = (list: Fighter[]) => [...list].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
/** Only for units: whoever a trait calls is none. */
export const isTank = ({ defId, npc }: Fighter) => !npc && kindOf(unitDef(defId).job) === "tank";
export const strongest = (list: Fighter[]) => [...list].sort((a, b) => b.hp - a.hp);
/** The target and then whoever is nearest to it. */
export const beside = (f: Field, target: Fighter, reach = f.self.range) =>
  [target, ...f.foes(reach).filter((foe) => foe !== target)];

export const SHOT: Blow = { shot: true, crit: true };
export const ARTS: Blow = { shot: true, type: "arts" };

/** Passes something from enemy to enemy. Each link starts once the one before it lands. */
export function chain(
  f: Field, first: Fighter, links: number, reach: number,
  send: (foe: Fighter, from: Fighter | undefined, next: () => void) => void, again = false,
): void {
  const seen = new Set<Fighter>();
  const step = (foe: Fighter, from: Fighter | undefined, left: number) => {
    seen.add(foe);
    send(foe, from, () => {
      if (left <= 1) return;
      const near = f.foes(reach, foe).filter((other) => other !== foe);
      const next = near.find((other) => !seen.has(other)) ?? (again ? f.pick(near) : undefined);
      if (next) step(next, foe, left - 1);
    });
  };
  step(first, undefined, links);
}
