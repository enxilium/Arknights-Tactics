// What the Mob Boss's ability gains, for each Siracusa unit that can hold the Kingpin. None
// depends on which skill it is, so they go with every skill the unit can be given.
import { STEP, type Fighter, type Move } from "./combat.ts";
import { TRAIT_BY_ID } from "./set.ts";
import type { NumberDef, Numbers } from "./skills.ts";
import { percent, seconds } from "./skills/kit.ts";
import type { TraitField, TraitHooks } from "./trait-kit.ts";

export type Boss = {
  name: string;
  /** Braces hold numbers. */
  text: string;
  /** The Kingpin's own improvement raises the percentages. */
  numbers: Record<string, NumberDef>;
  rule(f: TraitField, me: Fighter, n: Numbers): TraitHooks;
};

const FOREVER = Infinity;
/** The most attack and power Lappland takes from one enemy. */
const MOST_TAKEN = 0.6;

/** Whether a blow is part of the ability. Attacks made while a skill lasts are. */
const byAbility = (source: Fighter, via: Move) => via === "ability" || source.using !== null;

export const MOB_BOSS: Record<string, Boss> = {
  suzuran: {
    name: "Under Her Tails",
    text: "While her ability lasts, your team takes {less} less damage.",
    numbers: { less: percent("Less damage", 8) },
    rule(f, me, n) {
      const active = () => me.alive && me.using !== null;
      return { every: STEP, tick: () => f.boon("kingpin", active() ? "guard" : null), less: () => (active() ? n.less / 100 : 0) };
    },
  },
  aosta: {
    name: "Settled Accounts",
    text: "Enemies that fall within {time} of a hit from this ability burst, and deal {burst} of their max [health] to enemies within 1 tile.",
    numbers: { burst: percent("Burst from max health", 20), time: seconds("After a hit", 3) },
    rule(f, me, n) {
      const owed = new Map<Fighter, object>();
      let bursting = false;
      return {
        hit(source, target, _, via) {
          if (source !== me || !target.alive || !byAbility(me, via)) return;
          const debt = {};
          owed.set(target, debt);
          f.after(n.time, () => owed.get(target) === debt && owed.delete(target));
        },
        fell(who, by) {
          // The hit that brings it down counts, and is only heard of afterwards. A burst is no such hit.
          if (!owed.delete(who) && !(by === me && me.using && !bursting)) return;
          const outer = bursting;
          bursting = true;
          for (const foe of f.foes()) if (f.far(foe, who) <= 1) f.hurt(me, foe, (who.maxHp * n.burst) / 100, "physical");
          bursting = outer;
        },
      };
    },
  },
  vulpisfoglia: {
    name: "No Witnesses",
    text: "Her ability deals {more} more damage to enemies below half health. Whenever an enemy falls to it, her [sp] refills.",
    numbers: { more: percent("More damage", 50) },
    rule: (_, me, n) => ({
      more: (source, target) => (source === me && me.using && target.hp < target.maxHp / 2 ? n.more / 100 : 0),
      fell(_, by) {
        if (by === me && me.using) me.sp = me.maxSp;
      },
    }),
  },
  vigil: {
    name: "The Whole Pack",
    text: "Whenever he uses his ability, each Siracusa unit still standing gains a shield of {shield} of his max [health].",
    numbers: { shield: percent("Shield from max health", 6) },
    rule: (f, me, n) => ({
      used(who) {
        if (who === me) for (const one of f.members) if (one.alive) f.shield(one, (me.maxHp * n.shield) / 100);
      },
    }),
  },
  penance: {
    name: "Court Is in Session",
    text: "Whenever she uses her ability, every enemy that can reach her turns on her, and she gains a shield of {shield} of her max [health] for each.",
    numbers: { shield: percent("Shield for each", 3) },
    rule: (f, me, n) => ({
      used(who) {
        if (who !== me) return;
        const summoned = f.foes().filter((foe) => f.far(foe, me) <= foe.range);
        for (const foe of summoned) foe.target = me.id;
        if (summoned.length) f.shield(me, (me.maxHp * n.shield * summoned.length) / 100);
      },
    }),
  },
  lappland: {
    name: "Tribute",
    text: "Each time she uses her ability, she takes {taken} [attack] and [power] from every enemy it strikes, for the rest of the fight, up to 60% from each.",
    numbers: { taken: percent("Taken from each", 2.5) },
    rule(f, me, n) {
      const paid = new Map<Fighter, number>();
      const now = new Set<Fighter>();
      let wealth = 0;
      return {
        used(who) {
          if (who === me) now.clear();
        },
        hit(source, target, _, via) {
          if (source !== me || !byAbility(me, via) || now.has(target)) return;
          now.add(target);
          const before = paid.get(target) ?? 0;
          const after = Math.min(MOST_TAKEN, before + n.taken / 100);
          paid.set(target, after);
          wealth += after - before;
          f.buff(target, "tribute", { atk: -after }, FOREVER);
          f.buff(me, "wealth", { atk: wealth }, FOREVER);
        },
      };
    },
  },
};

/** For a unit that joins Siracusa by an emblem. */
const ASSOCIATE: Boss = {
  name: "Associate",
  text: "This ability deals {more} more damage.",
  numbers: { more: percent("More damage", 20) },
  rule(_, me, n) {
    me.craft = n.more / 100;
    return {};
  },
};
export const bossOf = (id: string): Boss => (Object.hasOwn(MOB_BOSS, id) ? MOB_BOSS[id] : ASSOCIATE);

/** A boss's numbers, with its percentages raised by the Kingpin's own improvement. */
export const bossNumbers = ({ numbers }: Boss, improved: number): Numbers =>
  Object.fromEntries(Object.entries(numbers).map(([key, { value, as }]) => [key, as === "percent" ? value * (1 + improved / 100) : value]));

/** What someone gains as the Mob Boss, at a level of the trait. */
export function describeBoss(unitId: string, level = 1): { name: string; text: string } {
  const boss = bossOf(unitId);
  const values = bossNumbers(boss, TRAIT_BY_ID.get("siracusa")?.numbers?.percent?.[level - 1] ?? 0);
  const text = boss.text.replace(/\{(\w+)\}/g, (_, key: string) => `${Math.round(values[key] * 10) / 10}${boss.numbers[key].as === "percent" ? "%" : " seconds"}`);
  return { name: boss.name, text };
}

export const beginBoss = (f: TraitField, me: Fighter, improved: number): TraitHooks[] =>
  [bossOf(me.defId).rule(f, me, bossNumbers(bossOf(me.defId), improved))];
