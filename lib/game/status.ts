// What ails someone in a fight, and what helps, sorted into the few kinds that the board and the unit's
// card tell apart. Whatever skill, trait or module it comes from, the same kind always looks the same.
import type { Fighter } from "./combat.ts";
import type { Mods } from "./skills/kit.ts";

export const AILMENTS = ["despot", "reaved", "burn", "stun", "slow", "armor", "resist", "weak", "fragile", "wound", "disarmed"] as const;
export const BOOSTS = ["might", "guard", "haste", "undying"] as const;
export type Ailment = (typeof AILMENTS)[number];
export type Boost = (typeof BOOSTS)[number];
export type StatusKind = Ailment | Boost;
export type Status = {
  kind: StatusKind;
  /** How strong it is, as a share. 0 for what someone either has or has not. */
  amount: number;
  /** Seconds left. Infinity for what does not run out by itself. */
  left: number;
};

/** How each reads on a unit's card, before its strength. */
export const STATUS_NAME: Record<StatusKind, string> = {
  despot: "Despot, takes more", reaved: "Needs more SP", burn: "Burning", stun: "Stunned", slow: "Slowed", armor: "Armor cut", resist: "Resistance cut",
  weak: "Weakened", fragile: "Takes more arts", wound: "Healing cut", disarmed: "Disarmed", might: "Attack up", guard: "Defence up", haste: "Attack speed up", undying: "Cannot fall",
};

/** What a trait does to someone at one moment, for the board to show. */
export const STIRS = ["shielded", "armed", "aided", "finished", "inherits", "kindled", "heroic"] as const;
export type Stir = (typeof STIRS)[number];

/** Less than this is not worth telling anyone. */
const LEAST = 0.03;

/** The largest share of something that is taken away by anyone, buffs and auras alike. */
export type Worst = (key: "thinArmor" | "thinResist" | "cut") => number;

/** Everything that is on someone now, ailments first. `step` is how long a step of the fight takes. */
export function statusesOf(self: Fighter, worst: Worst, step: number): Status[] {
  if (!self.alive) return [];
  const found: Status[] = [];
  const add = (kind: StatusKind, amount: number, left: number) => {
    if (amount >= LEAST) found.push({ kind, amount, left });
  };
  const plain = (kind: StatusKind, left: number) => {
    if (left > 1e-6) found.push({ kind, amount: 0, left });
  };
  /** Adds up what buffs do of one kind, and how long the last of them stays. */
  const sum = (of: (mods: Mods) => number): [amount: number, left: number] => {
    let [amount, left] = [0, 0];
    for (const { mods, left: stays } of self.buffs.values()) {
      const share = of(mods);
      if (share > 0) [amount, left] = [amount + share, Math.max(left, stays)];
    }
    return [amount, left];
  };
  const has = (key: "disarmed" | "undying") => {
    let left = 0;
    for (const { mods, left: stays } of self.buffs.values()) if (mods[key]) left = Math.max(left, stays);
    return left;
  };
  /** Of what thins or cuts, only the strongest counts, and an aura lasts as long as it is near. */
  const most = (kind: StatusKind, key: Parameters<Worst>[0], [amount, left]: [number, number], fire = 0) => {
    const [, stays] = sum((mods) => mods[key] ?? 0);
    const thin = worst(key);
    add(kind, amount + thin, Math.max(left, fire, stays, thin && !stays && !fire ? Infinity : 0));
  };
  const { base, fire, marked } = self;
  const [plate, ward] = [Math.max(1, base.armor), Math.max(1, base.resist)];

  if (marked) add("despot", marked.more, Infinity);
  add("reaved", self.reaved, Infinity);
  plain("burn", Math.max(self.scorched, fire ? fire.left * step : 0));
  plain("stun", self.stunned);
  add("slow", ...sum(({ speed = 0 }) => -speed));
  most("armor", "thinArmor", sum(({ armor = 0, points = 0 }) => Math.max(0, -armor) + Math.max(0, -points) / plate));
  most("resist", "thinResist", sum(({ resist = 0, points = 0 }) => Math.max(0, -resist) + Math.max(0, -points) / ward));
  add("weak", ...sum(({ atk = 0, attack = 0, power = 0 }) => Math.max(0, -atk) + Math.max(0, -attack, -power)));
  add("fragile", ...sum(({ artsTaken = 0 }) => artsTaken));
  most("wound", "cut", [0, 0], fire?.cut ? fire.left * step : 0);
  plain("disarmed", has("disarmed"));

  add("might", ...sum(({ atk = 0, attack = 0, power = 0 }) => Math.max(0, atk) + Math.max(0, attack, power)));
  add("guard", ...sum(({ armor = 0, resist = 0, points = 0, less = 0 }) => Math.max(0, armor, resist, less) + Math.max(0, points) / plate));
  add("haste", ...sum(({ speed = 0 }) => speed));
  plain("undying", has("undying"));
  return found;
}
