// What a trait's code is made of, shared by classes and origins.
import type { DamageKind, Fighter, Move } from "./combat.ts";
import type { Hex } from "./hex.ts";
import type { NumberDef, Numbers } from "./skills.ts";
import type { Mods } from "./skills/kit.ts";
import type { Stir } from "./status.ts";

export type TraitCode = {
  name: string;
  /** A first text for each level. Braces hold numbers. */
  text: string;
  numbers: Record<string, NumberDef>;
  /** Its breakpoints count the star levels of its units, not the units. */
  stars?: true;
  /** Its numbers are for 1, 2 and 3 stars of its unit, and not for its breakpoints. */
  byStar?: true;
  /** Begins before or after every other trait of its team. */
  turn?: "first" | "last";
  /** Changes the stats of every unit of the team as the fight begins. */
  apply?(unit: Fighter, member: boolean, n: Numbers): void;
  /** For whatever goes on during the fight. Runs once both teams stand. */
  begin?(f: TraitField, n: Numbers): TraitHooks | TraitHooks[];
};

/** More damage dealt, or less taken. */
export type Boon = "amp" | "guard";

/** What a trait can see and do on behalf of its team. The fight provides it. */
export type TraitField = {
  /** Counted from 1. */
  level: number;
  /** Everyone its player fielded, fallen or not. */
  team: Fighter[];
  /** Everyone who has the trait and went into the fight, fallen or not. */
  members: Fighter[];
  /** The numbers of an augment that this team's player has. Null without it. */
  augment(id: string): Numbers | null;
  /** Where a stone of this team's player lies. Null if it has none. */
  stone(which: "white" | "black"): Hex | null;
  /** Whoever is standing. */
  allies(): Fighter[];
  foes(): Fighter[];
  chance(share: number): boolean;
  pick<T>(list: T[]): T | undefined;
  far(a: Fighter, b: Fighter): number;
  /** Damage and healing here set off nothing else. */
  hurt(source: Fighter, target: Fighter, amount: number, type: DamageKind): void;
  /** Returns what went past full health. */
  heal(source: Fighter, target: Fighter, amount: number): number;
  /** `healed`: it comes from healing, which overtime has cut already. */
  shield(target: Fighter, amount: number, healed?: boolean): void;
  buff(target: Fighter, name: string, mods: Mods, seconds: number): void;
  stun(target: Fighter, seconds: number): void;
  /** Sets someone on fire, as modules do. Fires do not add up. */
  burn(source: Fighter, target: Fighter): void;
  after(seconds: number, run: () => void): void;
  /** Pays the team's owner once the fight is over. `by` is who is seen to earn it. */
  gold(amount: number, by?: Fighter): void;
  /** Someone finds a gold or a random Mark I module, which the owner gets once the fight is over. */
  find(who: Fighter, what: "gold" | "module"): void;
  /** Adds to the owner's Infamy once the fight is over. */
  infamy(amount: number): void;
  /** Someone's ability is seen to land on another, without hurting them. */
  show(source: Fighter, target: Fighter): void;
  /** Shows everyone that someone is marked and for how much more damage, or no longer. */
  mark(target: Fighter, mark: Fighter["marked"]): void;
  /** Shows what a trait gives the whole team now, if anything. */
  boon(from: string, what: Boon | null): void;
  /** Shows something that a trait does for someone, or to them, and whom it comes from. */
  stir(target: Fighter, what: Stir, by?: Fighter): void;
  /** The arena turns into Sui's Garden for the rest of the fight. */
  garden(): void;
  /** Someone leaves as the fight begins. No one defeated it, and it does not count as fallen. */
  sacrifice(who: Fighter): void;
  /** An enemy from the game fights for this side, on a free tile near a tile of its own, or near its front. Null without room. */
  join(id: string, stats: Pick<Fighter, "hp" | "attack" | "armor" | "resist">, near?: number): Fighter | null;
  /** Shows that someone who fell may stand up again within this time, or with zero that it no longer may. */
  lie(who: Fighter, seconds: number): void;
  /** Someone who fell stands up again with this share of its health and no SP. */
  raise(who: Fighter, share: number): void;
  /** Someone's shield takes up to this much damage from another. Returns how much it took. */
  absorb(who: Fighter, amount: number, by: Fighter): number;
  /** Someone falls at once, whatever would have saved it. */
  end(who: Fighter, by: Fighter): void;
};

export type TraitHooks = {
  /** Runs this often, in seconds. */
  every?: number;
  tick?(): void;
  /** Extra damage one of the team deals to someone, and how much less it takes, as shares. */
  more?(source: Fighter, target: Fighter): number;
  less?(target: Fighter, source: Fighter, type: DamageKind): number;
  /** One of the team used its skill: its first effect is about to come. */
  used?(who: Fighter): void;
  /** How much of the damage to one of the team others take for it. */
  cover?(target: Fighter, dealt: number, source: Fighter): number;
  /** One of the team attacked. A second strike is part of the same attack. */
  attacked?(source: Fighter, target: Fighter): void;
  /** One of the team landed an attack or skill. */
  hit?(source: Fighter, target: Fighter, dealt: number, via: Move, type: DamageKind): void;
  /** One of the team lost health or shield to someone. */
  struck?(target: Fighter, source: Fighter, dealt: number): void;
  /** Someone fell, on either side. */
  fell?(who: Fighter, by: Fighter): void;
  /** The share of health one of the team returns with instead of falling. 0 lets it fall. */
  saves?(who: Fighter, by: Fighter): number;
  /** The team won. */
  won?(): void;
};

/** Whether someone holds an item that a trait lends. */
export const holds = (unit: Fighter, item: string) => unit.items.some(({ parts }) => parts[0] === item);

/** Raises max health before the fight, along with the health itself. */
export function health(unit: Fighter, more: number): void {
  unit.maxHp = unit.hp = Math.round(unit.maxHp * (1 + more / 100));
}
