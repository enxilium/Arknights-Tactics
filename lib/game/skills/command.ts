// The skills of Kal'tsit and Mon3tr, who belong to no origin. What they do for each other is in ../command.ts.
import type { Fighter } from "../combat.ts";
import { attack, beside, count, grand, hurt, isTank, percent, power, seconds, share, type Skill } from "./kit.ts";

/** Whoever does more, or could: attack and power are on scales of their own. */
const might = ({ attack, power }: Fighter) => Math.max(attack / 50, power);

export const COMMAND: Record<string, Skill> = {
  tacticalcoordination: {
    text: "Heals the {hurt} most injured allies for {heal} each. Then commands the {allies} who dealt the most damage, tanks last: for {time}, their attacks and abilities deal true damage, and they gain {speed} [speed].",
    numbers: {
      hurt: grand(count("Allies healed", 3), 10), heal: power("Healing", 100),
      allies: grand(count("Allies commanded", 1, ["ally", "allies"]), 10), time: seconds("Time", 4), speed: grand(percent("Speed", 35), 100),
    },
    hit(f, n) {
      for (const ally of hurt(f.allies()).slice(0, n.hurt)) f.heal(ally, f.pow(n.heal));
      const best = f.allies().filter((one) => one !== f.self && !one.npc)
        .sort((a, b) => Number(isTank(a)) - Number(isTank(b)) || b.damageDealt - a.damageDealt || might(b) - might(a) || a.id - b.id);
      for (const ally of best.slice(0, n.allies)) {
        f.buff(ally, "commanded", { pure: true, speed: share(n.speed) }, n.time);
        f.glow(ally, n.time);
      }
    },
  },
  stratagemmeltdown: {
    text: "Gains a shield of {shield} of her max [health]. For {time}, each attack strikes up to {targets} enemies within 1 tile for {damage} true damage, and heals her for {heal} of her max [health] for each of them.",
    numbers: { shield: percent("Shield from max health", 60), time: seconds("Time", 6), targets: count("Enemies struck", 3), damage: attack("Damage", 70), heal: percent("Healing for each", 7) },
    open: (f, n) => f.shield(f.self, f.self.maxHp * share(n.shield)),
    stance: (n) => ({ time: n.time }),
    attack(f, n, target) {
      for (const foe of beside(f, target, 1).slice(0, n.targets))
        f.blow(foe, f.atk(n.damage), { type: "true", crit: true, struck: () => f.heal(f.self, f.self.maxHp * share(n.heal)) });
    },
  },
};
