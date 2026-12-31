// The skills of Abyssal Hunters.
import { attack, beside, count, glory, percent, power, seconds, share, type Skill } from "./kit.ts";

export const ABYSSAL: Record<string, Skill> = {
  maelstrom: {
    text: "Gains a shield of {shield} of her max [health] and opens a whirlpool around herself for {time}. Every half second it drags enemies within 3 tiles towards her and deals {damage} arts damage to those within 2 tiles. Meanwhile she gains {guard} [armor] and [resist].",
    numbers: { shield: percent("Shield from max health", 20), time: seconds("Lasts", 3), damage: attack("Damage", 76), guard: percent("Armor and resistance", 80) },
    open(f, n) {
      f.shield(f.self, f.self.maxHp * share(n.shield));
    },
    hold: (n) => n.time,
    every: () => 0.5,
    tick(f, n, index) {
      if (index % 2 === 0) f.glow(f.self, 1);
      f.buff(f.self, "maelstrom", { armor: share(n.guard), resist: share(n.guard) }, 0.6);
      for (const foe of f.foes(3)) f.pull(foe, f.self, 1);
      for (const foe of f.foes(2)) f.blow(foe, f.atk(n.damage), { type: "arts" });
    },
  },
  paths: {
    text: "Hurls his anchor at the furthest enemy for {burst} to everyone within 1 tile, stuns them for {stun} and follows it. For {time}, attacks deal {damage}. If whom he threw it at falls meanwhile, he throws it again.",
    numbers: { burst: attack("Anchor damage", 130), stun: seconds("Stun", 1.5), time: seconds("Lasts", 6), damage: attack("Damage", 142) },
    hit(f, n) {
      const { uses } = f;
      const hurl = () => {
        const foes = f.foes();
        const prey = foes.findLast(({ buffs }) => ![...buffs.values()].some(({ mods }) => mods.hidden)) ?? foes.at(-1);
        if (!prey) return;
        f.glow(f.self, 1.8);
        f.leap(prey);
        f.self.target = prey.id;
        for (const foe of f.foes(1, prey)) f.blow(foe, f.atk(n.burst), { struck: (hit) => f.stun(hit, n.stun) });
        const watch = () => {
          if (f.uses !== uses || !f.self.using) return;
          if (prey.alive || f.self.stunned > 0) f.after(0.25, watch);
          else hurl();
        };
        f.after(0.25, watch);
      };
      hurl();
    },
    stance: (n) => ({ time: n.time }),
    attack(f, n, target) {
      f.blow(target, f.atk(n.damage), { crit: true });
    },
  },
  tidalelegy: {
    text: "For {time}, gains {bonus} [attack], [armor] and max [health].",
    numbers: { time: seconds("Lasts", 6), bonus: percent("Attack, armor and max health", 32) },
    open(f, n) {
      f.glow(f.self, n.time);
    },
    stance: (n) => ({ time: n.time, mods: { atk: share(n.bonus), armor: share(n.bonus), hp: share(n.bonus) } }),
  },
  bonefracture: {
    text: "For {time}, she cannot fall below 1 health. Then she heals for {heal} of her max [health].",
    numbers: { time: seconds("Lasts", 3), heal: percent("Healing after", 20) },
    open(f, n) {
      f.glow(f.self, n.time);
    },
    stance: (n) => ({ time: n.time, mods: { undying: true } }),
    end: (f, n) => f.heal(f.self, f.self.maxHp * share(n.heal)),
  },
  parting: {
    text: "Hurls her harpoon at the furthest enemy within 4 tiles for {damage}, drags it to her and stuns it for {stun}.",
    numbers: { damage: attack("Damage", 620), stun: seconds("Stun", 1.25) },
    hit(f, n) {
      const prey = f.foes(4).at(-1) ?? f.target;
      if (prey)
        f.blow(prey, f.atk(n.damage), {
          shot: true,
          struck: (foe) => {
            f.pull(foe, f.self, 4);
            f.stun(foe, n.stun);
          },
        });
    },
  },
  grasp: {
    text: "For {time}, gains 2 [range]. Attacks hook {targets} enemies for {damage} each and drag them a tile closer.",
    numbers: { time: seconds("Lasts", 6), targets: count("Enemies", 2), damage: attack("Damage", 280) },
    open(f, n) {
      f.glow(f.self, n.time);
    },
    stance: (n) => ({ time: n.time, mods: { range: 2 } }),
    attack(f, n, target) {
      for (const foe of beside(f, target).slice(0, n.targets)) f.blow(foe, f.atk(n.damage), { shot: true, crit: true, struck: (hit) => f.pull(hit, f.self, 1) });
    },
  },
  contact: {
    text: "Throws his anchor through {targets} enemies within 3 tiles for {damage} each, drags them to him and stuns them for {stun}. He gains a {shield} shield.",
    numbers: { targets: count("Enemies", 2), damage: attack("Damage", 120), stun: seconds("Stun", 1.25), shield: power("Shield", 100) },
    hit(f, n) {
      f.shield(f.self, f.pow(n.shield));
      for (const foe of f.foes(3).reverse().slice(0, n.targets))
        f.blow(foe, f.atk(n.damage), {
          shot: true,
          struck: (hit) => {
            f.pull(hit, f.self, 2);
            f.stun(hit, n.stun);
          },
        });
    },
  },
  boundaries: {
    text: "For {time}, gains {hp} max [health] and {atk} [attack], and recovers {heal} of his max [health] with each attack.",
    numbers: { time: seconds("Lasts", 7), hp: percent("Max health", 25), atk: percent("Attack", 60), heal: percent("Healing", 5) },
    open(f, n) {
      f.glow(f.self, n.time);
    },
    stance: (n) => ({ time: n.time, mods: { hp: share(n.hp), atk: share(n.atk) } }),
    attack(f, n, target) {
      f.blow(target, f.atk(100), { crit: true, struck: () => f.heal(f.self, f.self.maxHp * share(n.heal)) });
    },
  },
  swiftstrike: {
    text: "For {time}, gains {atk} [attack] and attacks {speed} [speed] faster.",
    numbers: { time: seconds("Lasts", 8), atk: glory(percent("Attack", 70), 10, 80), speed: glory(percent("Attack speed", 70), 10, 80) },
    open(f) {
      f.glow(f.self, 1.2);
    },
    stance: (n) => ({ time: n.time, mods: { atk: share(n.atk), speed: share(n.speed) } }),
  },
  wavestrike: {
    text: "Comes down like a wave on everyone within 1 tile for {damage}. For {time}, gains {atk} [attack].",
    numbers: { damage: attack("Damage", 130), time: seconds("Lasts", 6), atk: percent("Attack", 60) },
    hit(f, n) {
      f.glow(f.self, 1.6);
      for (const foe of f.foes(1)) f.blow(foe, f.atk(n.damage));
    },
    stance: (n) => ({ time: n.time, mods: { atk: share(n.atk) } }),
  },
};
