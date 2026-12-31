// Skills for units without one of their own.
import { ARTS, attack, glory, hurt, percent, power, seconds, share, type Skill } from "./kit.ts";

export const PLAIN: Record<string, Skill> = {
  "plain-shield": {
    text: "Gains a {shield} shield and {bonus} more from max [health].",
    numbers: { shield: power("Shield", 60), bonus: percent("Shield from max health", 22) },
    hit(f, n) {
      f.glow(f.self, 1.8);
      f.shield(f.self, f.self.maxHp * share(n.bonus) + f.pow(n.shield));
    },
  },
  "plain-blow": {
    text: "Strikes the target for {damage} and heals for {heal}.",
    numbers: { damage: attack("Damage", 220), heal: power("Healing", 90) },
    hit(f, n) {
      if (f.target) f.blow(f.target, f.atk(n.damage), { shot: f.self.range > 1 });
      f.heal(f.self, f.pow(n.heal));
    },
  },
  "plain-ambush": {
    text: "Strikes the weakest enemy in reach for {damage}, always as a critical hit.",
    numbers: { damage: attack("Damage", 300) },
    hit(f, n) {
      const prey = f.foes(f.self.range + 1).sort((a, b) => a.hp - b.hp)[0];
      if (prey) f.blow(prey, f.atk(n.damage), { crit: "sure", shot: f.self.range > 1 });
    },
  },
  "plain-shot": {
    text: "Fires one heavy shot for {damage}.",
    numbers: { damage: attack("Damage", 320) },
    hit(f, n) {
      if (f.target) f.blow(f.target, f.atk(n.damage), { shot: true });
    },
  },
  "plain-blast": {
    text: "Deals {damage} arts damage to the target and {edge} of it to enemies beside it.",
    numbers: { damage: power("Damage", 230), edge: percent("Share beside the target", 57) },
    hit(f, n) {
      if (f.target) f.blow(f.target, f.pow(n.damage), { ...ARTS, blast: 1, edge: share(n.edge) });
    },
  },
  "plain-mend": {
    text: "Heals the most injured ally for {heal}.",
    numbers: { heal: power("Healing", 260) },
    hit(f, n) {
      f.heal(hurt(f.allies())[0], f.pow(n.heal));
    },
  },
  "plain-rally": {
    text: "Allies within 2 tiles attack {speed} [speed] faster for {time}. Deals {damage} arts damage to the target and stuns it for {stun}.",
    numbers: { speed: percent("Attack speed", 40), time: seconds("Lasts", 4), damage: power("Damage", 120), stun: seconds("Stun", 1.25) },
    hit(f, n) {
      for (const ally of f.allies(2)) f.buff(ally, "rally", { speed: share(n.speed) }, n.time);
      if (f.target) f.blow(f.target, f.pow(n.damage), { ...ARTS, struck: (foe) => f.stun(foe, n.stun) });
    },
  },
  // Shared by several operators.
  atkup: {
    text: "For {time}, gains {atk} [attack].",
    numbers: { time: seconds("Lasts", 8), atk: glory(percent("Attack", 120), 50, 400) },
    open(f) {
      f.glow(f.self, 1.2);
    },
    stance: (n) => ({ time: n.time, mods: { atk: share(n.atk) } }),
  },
};
