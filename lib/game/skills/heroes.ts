// The abilities of heroes and of Wiš'adel. All they do, they do for themselves: none of them helps an ally.
import { attack, count, percent, power, seconds, share, SHOT, type Blow, type Skill } from "./kit.ts";

const ROUNDS = ["round", "rounds"] as const;

export const HEROES: Record<string, Skill> = {
  guaranteed: {
    text: "Fires rounds instead of using [sp], and starts with {start}. An ally's attack loads {load}, or {kin} if the ally is Laterano, up to {size}. Each of her attacks spends {cost} to fire as many shots for {damage} each, or fires one plain shot. Whatever gives her [sp] loads rounds instead.",
    numbers: {
      load: count("Loaded by an ally's attack", 1, ROUNDS), kin: count("Loaded by a Laterano ally's attack", 2),
      size: count("Magazine", 20), start: count("Rounds at the start", 10), cost: count("Rounds spent by an attack", 5, ROUNDS), damage: attack("Damage of each shot", 41),
    },
    magazine: (n) => ({ size: n.size, start: n.start, cost: n.cost, load: ({ traits }) => (traits.includes("laterano") ? n.kin : n.load) }),
    always(f, n, target) {
      if (!f.fire()) return f.blow(target, f.self.attack, SHOT);
      for (let shot = 0; shot < n.cost; shot++) f.after(shot * 0.05, () => f.blow(target, f.atk(n.damage), { ...SHOT, able: true }));
    },
  },
  neverbow: {
    text: "Her attacks always deal {splash} of their damage to enemies beside the target too. For {time}, gains {atk} [attack] and {speed} [speed], that share is {full}, and she heals for {drain} of the damage she deals.",
    numbers: {
      splash: percent("Share beside the target", 25), time: seconds("Lasts", 6), atk: percent("Attack", 30), speed: percent("Attack speed", 20),
      full: percent("Share beside the target while it lasts", 60), drain: percent("Healing from damage", 10),
    },
    always(f, n, target) {
      f.blow(target, f.self.attack, cleave(n.splash));
    },
    open(f, n) {
      f.glow(f.self, n.time);
    },
    stance: (n) => ({ time: n.time, mods: { atk: share(n.atk), speed: share(n.speed), drain: share(n.drain) } }),
    attack(f, n, target) {
      f.blow(target, f.self.attack, cleave(n.full));
    },
  },
  tides: {
    text: "Stops attacking and sings for {time}, which costs her {cost} of max [health] each second. Each second, enemies within {reach} tiles take {damage} arts damage, {more} more with every wave. At the end, she heals for {back} of the damage the song dealt.",
    numbers: {
      time: seconds("Lasts", 8), cost: percent("Health lost each second", 4), reach: count("Reach", 4), damage: power("Damage each second", 50),
      more: percent("More with every wave", 12), back: percent("Healing from damage", 20),
    },
    open(f, n) {
      f.self.counters = f.self.damageDealt;
      f.glow(f.self, n.time);
    },
    hold: (n) => n.time,
    tick(f, n, wave) {
      const { self } = f;
      for (const foe of f.foes(n.reach)) f.blow(foe, f.pow(n.damage) * (1 + share(n.more)) ** wave, { type: "arts" });
      self.hp = Math.max(Math.min(1, self.hp), self.hp - self.maxHp * share(n.cost));
    },
    end(f, n) {
      f.heal(f.self, (f.self.damageDealt - f.self.counters) * share(n.back));
    },
  },
  explosivedawn: {
    text: "Loads {shells} shells. Until they are spent, she attacks {slow} slower, enemies pass her over while they have anyone else to fight, and each shell deals {damage}, and {edge} of it within {reach} tiles. A shell stuns whoever an earlier one hit for {stun}.",
    numbers: {
      shells: count("Shells", 6), damage: attack("Damage", 243), edge: percent("Share around the target", 60), reach: count("Reach", 2),
      slow: percent("Attack speed lost", 40), stun: seconds("Stun", 1),
    },
    open(f) {
      f.self.marks = [];
      f.summon(Infinity);
    },
    stance: (n) => ({ time: Infinity, shots: n.shells, mods: { hidden: true, speed: -share(n.slow) } }),
    attack(f, n, target) {
      const { marks } = f.self;
      f.blow(target, f.atk(n.damage), {
        shot: true, crit: true, blast: n.reach, edge: share(n.edge),
        struck: (foe) => {
          if (marks.includes(foe)) f.stun(foe, n.stun);
          else marks.push(foe);
        },
      });
    },
    // Her Shadows leave with the last shell.
    end(f) {
      f.summon(0);
    },
  },
};

function cleave(edge: number): Blow {
  return { crit: true, blast: 1, edge: share(edge) };
}
