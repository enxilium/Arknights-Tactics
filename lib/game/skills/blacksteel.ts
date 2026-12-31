// The skills of Blacksteel Worldwide.
import { attack, percent, seconds, share, type Skill } from "./kit.ts";

export const BLACKSTEEL: Record<string, Skill> = {
  counterarc: {
    text: "Gains a shield of {shield} of her max [health]. For {time}, gains {guard} [armor], and whoever attacks her takes {arc} arts damage. When it ends, enemies within 1 tile are stunned for {stun}.",
    numbers: { shield: percent("Shield from max health", 16), time: seconds("Lasts", 5), guard: percent("Armor", 60), arc: attack("Counter damage", 20), stun: seconds("Stun", 1.25) },
    open(f, n) {
      f.glow(f.self, n.time);
      f.shield(f.self, f.self.maxHp * share(n.shield));
    },
    stance: (n) => ({ time: n.time, mods: { armor: share(n.guard) } }),
    struck(f, n, attacker) {
      f.blow(attacker, f.atk(n.arc), { type: "arts" });
    },
    end(f, n) {
      for (const foe of f.foes(1)) f.stun(foe, n.stun);
    },
  },
  reinforcement: {
    text: "Sweeps every enemy within 1 tile for {damage}, and gains a shield of {shield} of her max [health], and {more} more for each one hit.",
    numbers: { damage: attack("Damage", 90), shield: percent("Shield from max health", 14), more: percent("Shield for each enemy", 6) },
    hit(f, n) {
      f.shield(f.self, f.self.maxHp * share(n.shield));
      for (const foe of f.foes(1))
        f.blow(foe, f.atk(n.damage), { crit: true, struck: () => f.shield(f.self, f.self.maxHp * share(n.more)) });
    },
  },
  smokecover: {
    text: "Wraps herself and allies within 1 tile in smoke for {time}. They dodge {dodge} of attacks, and she gains {atk} [attack].",
    numbers: { time: seconds("Lasts", 6), dodge: percent("Dodge", 35), atk: percent("Attack", 140) },
    open(f, n) {
      for (const ally of f.allies(1)) {
        f.glow(ally, n.time);
        f.buff(ally, "smoke", { dodge: share(n.dodge) }, n.time);
      }
    },
    stance: (n) => ({ time: n.time, mods: { atk: share(n.atk) } }),
  },
  vorpaledge: {
    text: "For {time}, attacks deal {damage}, and each has a {chance} chance to ignore the target's [armor].",
    numbers: { time: seconds("Lasts", 6), damage: attack("Damage", 160), chance: percent("Chance to ignore armor", 50) },
    open(f, n) {
      f.glow(f.self, n.time);
    },
    stance: (n) => ({ time: n.time }),
    attack(f, n, target) {
      f.blow(target, f.atk(n.damage), { crit: true, ...(f.chance(share(n.chance)) ? { type: "true", burst: true } : {}) });
    },
  },
};
