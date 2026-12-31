// The skills of Siracusa.
import { ARTS, attack, beside, count, grand, percent, power, seconds, share, SHOT, type Field, type Skill } from "./kit.ts";

/** Something small keeps hunting: it stays on its prey, and picks the nearest enemy once that falls. */
function hunt(f: Field, first: ReturnType<Field["foes"]>[number], times: number, pause: number, bite: (foe: typeof first, fresh: boolean) => void): void {
  let prey = first;
  for (let turn = 0; turn < times; turn++)
    f.after(turn * pause, () => {
      const next = prey.alive ? prey : f.foes(8, prey)[0];
      if (!next) return;
      const fresh = turn === 0 || next !== prey;
      prey = next;
      bite(prey, fresh);
    });
}

export const SIRACUSA: Record<string, Skill> = {
  dobest: {
    text: "For {time}, gains {atk} [attack] and attacks {speed} [speed] faster.",
    numbers: { time: seconds("Lasts", 8), atk: percent("Attack", 80), speed: percent("Attack speed", 40) },
    open(f) {
      f.glow(f.self, 1.2);
    },
    stance: (n) => ({ time: n.time, mods: { atk: share(n.atk), speed: share(n.speed) } }),
  },
  frolic: {
    text: "For {time}, each attack sends foxfire at up to {targets} enemies for {damage} arts damage each, slowing them by {slow} [speed].",
    numbers: { time: seconds("Lasts", 7), targets: count("Enemies", 3), damage: power("Damage", 60), slow: percent("Slow", 20) },
    open(f, n) {
      f.glow(f.self, n.time);
    },
    stance: (n) => ({ time: n.time }),
    attack(f, n, target) {
      for (const foe of beside(f, target).slice(0, n.targets))
        f.blow(foe, f.pow(n.damage), { ...ARTS, struck: (hit) => f.buff(hit, "foxfire", { speed: -share(n.slow) }, 2) });
    },
  },
  foxfirehaze: {
    text: "Fills {reach} tiles around her with foxfire for {time}. Enemies inside attack {slow} [speed] slower and take {weak} more arts damage, and allies heal {heal} each second.",
    numbers: { reach: count("Reach", 3), time: seconds("Lasts", 4), slow: percent("Slow", 30), weak: percent("Extra arts damage", 20), heal: power("Healing each second", 32) },
    open(f, n) {
      f.glow(f.self, n.time);
    },
    hold: (n) => n.time,
    every: () => 1,
    tick(f, n) {
      for (const foe of f.foes(n.reach)) {
        f.glow(foe, 1.2);
        f.buff(foe, "haze", { speed: -share(n.slow), artsTaken: share(n.weak) }, 1.5);
      }
      for (const ally of f.allies(n.reach)) f.heal(ally, f.pow(n.heal));
    },
  },
  shadownails: {
    text: "For {time}, attacks {speed} [speed] faster, and shots deal {damage} to the furthest enemy within range and {edge} of it to enemies beside it.",
    numbers: { time: seconds("Lasts", 6), speed: percent("Attack speed", 60), damage: attack("Damage", 180), edge: percent("Share beside the target", 50) },
    open(f, n) {
      f.glow(f.self, n.time);
    },
    stance: (n) => ({ time: n.time, mods: { speed: share(n.speed) } }),
    attack(f, n, target) {
      f.blow(f.foes(f.self.range).at(-1) ?? target, f.atk(n.damage), { ...SHOT, blast: 1, edge: share(n.edge) });
    },
  },
  discreet: {
    text: "Strikes the target for {damage} and {arts} arts damage.",
    numbers: { damage: attack("Damage", 100), arts: attack("Arts damage", 240) },
    hit(f, n) {
      const { target } = f;
      if (!target) return;
      f.blow(target, f.atk(n.damage), { crit: true });
      f.blow(target, f.atk(n.arts), { type: "arts", quiet: true });
    },
  },
  damoclean: {
    text: "Swords fall on up to {targets} enemies within {reach} tiles for {damage} arts damage and slow them by {slow} [speed] for {time}. Enemies already slowed by it are stunned for {stun}.",
    numbers: { targets: count("Enemies", 6), reach: count("Reach", 1), damage: attack("Damage", 400), slow: percent("Slow", 30), time: seconds("Slow lasts", 8), stun: seconds("Stun", 1.5) },
    hit(f, n) {
      for (const foe of f.foes(n.reach).slice(0, n.targets))
        f.blow(foe, f.atk(n.damage), {
          type: "arts",
          struck: (hit) => {
            if (f.left(hit, "damoclean") > 0) f.stun(hit, n.stun);
            f.buff(hit, "damoclean", { speed: -share(n.slow) }, n.time);
          },
        });
    },
  },
  volpenascosta: {
    text: "For {time}, gains 1 [range] and {atk} [attack], and her attacks begin {speed} [speed] faster and calm down over time. If an enemy falls to her meanwhile, enemies then overlook her for {hide}.",
    numbers: { time: grand(seconds("Lasts", 6), 12), atk: grand(percent("Attack", 55), 400), speed: grand(percent("Attack speed", 120), 300), hide: seconds("Overlooked", 4) },
    open(f, n) {
      f.self.marks = [];
      f.glow(f.self, n.time);
      const steps = 6;
      for (let step = 0; step < steps; step++)
        f.after((step * n.time) / steps, () => f.buff(f.self, "volpe", { speed: share(n.speed) * (1 - step / steps) }, n.time / steps + 0.1));
    },
    stance: (n) => ({ time: n.time, mods: { range: 1, atk: share(n.atk) } }),
    attack(f, _, target) {
      f.blow(target, f.atk(100), { crit: true, struck: (foe) => !foe.alive && f.self.marks.push(foe) });
    },
    end(f, n) {
      if (f.self.marks.length) f.buff(f.self, "hidden", { hidden: true }, n.hide);
    },
  },
  packleaderscall: {
    text: "Calls wolf shadows until {shadows} stand by him, each a shield of {shield} of his max [health]. When one breaks, it bites whoever broke it for {bite}.",
    numbers: { shadows: count("Shadows", 3), shield: percent("Shield from max health", 8), bite: attack("Bite", 60) },
    open(f, n) {
      f.glow(f.self, 1.2);
      if (!f.self.layers.length) f.summon(Infinity);
      f.layers(f.self, n.shadows, f.self.maxHp * share(n.shield), (by) => {
        if (!f.self.layers.length) f.summon(0);
        if (by.alive) f.blow(by, f.atk(n.bite));
      });
    },
  },
  packleadersgift: {
    text: "His wolf shadow pounces on the target for {damage} and heals him for {heal} of his max [health]. If the target falls, the nearest {allies} allies gain {sp} [sp].",
    numbers: { damage: attack("Damage", 330), heal: percent("Healing", 10), allies: count("Allies", 2), sp: count("SP", 20) },
    hit(f, n) {
      f.summon(2);
      if (f.target)
        f.blow(f.target, f.atk(n.damage), {
          burst: true,
          struck: (foe) => {
            if (foe.alive) return;
            for (const ally of f.allies().filter((one) => one !== f.self).slice(0, n.allies)) f.charge(ally, n.sp);
          },
        });
      f.heal(f.self, f.self.maxHp * share(n.heal));
    },
  },
  packdignity: {
    text: "For {time}, each attack fires three shots for {damage} each. Shots at an enemy who is fighting one of his allies deal {arts} more as arts damage.",
    numbers: { time: seconds("Lasts", 6), damage: attack("Damage of each shot", 130), arts: attack("Arts damage", 50) },
    blows: 3,
    open(f, n) {
      f.glow(f.self, n.time);
    },
    stance: (n) => ({ time: n.time }),
    attack(f, n, target) {
      const held = f.allies(1, target).some((ally) => ally !== f.self);
      f.blow(target, f.atk(n.damage), { ...SHOT, struck: (foe) => held && foe.alive && f.blow(foe, f.atk(n.arts), { type: "arts", quiet: true }) });
    },
  },
  lastword: {
    text: "Strikes the target for {damage} and {arts} arts damage, and stuns it for {stun}.",
    numbers: { damage: attack("Damage", 150), arts: attack("Arts damage", 260), stun: seconds("Stun", 2) },
    hit(f, n) {
      const { target } = f;
      if (!target) return;
      f.blow(target, f.atk(n.damage), { struck: (foe) => f.stun(foe, n.stun) });
      f.blow(target, f.atk(n.arts), { type: "arts", quiet: true });
    },
  },
  stoicatonement: {
    text: "Stops attacking for {time} and gains {guard} [armor] and [resist]. Each second, enemies within 1 tile take {damage} arts damage, and she gains a {shield} shield.",
    numbers: { time: seconds("Lasts", 4), guard: percent("Armor and resistance", 60), damage: attack("Damage each second", 110), shield: power("Shield each second", 55) },
    open(f, n) {
      f.glow(f.self, n.time);
      f.buff(f.self, "stoic", { armor: share(n.guard), resist: share(n.guard) }, n.time + 0.4);
    },
    hold: (n) => n.time,
    every: () => 1,
    tick(f, n) {
      for (const foe of f.foes(1)) f.blow(foe, f.atk(n.damage), { type: "arts" });
      f.shield(f.self, f.pow(n.shield));
    },
  },
  trialofthorns: {
    text: "Gains a shield of {shield} of her max [health]. For {time}, whoever attacks her takes {thorns} arts damage.",
    numbers: { shield: percent("Shield from max health", 30), time: seconds("Lasts", 7), thorns: attack("Thorns", 32) },
    open(f, n) {
      f.glow(f.self, n.time);
      f.shield(f.self, f.self.maxHp * share(n.shield));
    },
    stance: (n) => ({ time: n.time }),
    struck(f, n, attacker) {
      f.blow(attacker, f.atk(n.thorns), { type: "arts", quiet: true });
    },
  },
  lament: {
    text: "For {time}, gains {atk} [power], and with each attack a drone strikes another enemy anywhere for {damage} arts damage.",
    numbers: { time: seconds("Lasts", 7), atk: percent("Power", 35), damage: power("Drone damage", 45) },
    open(f, n) {
      f.glow(f.self, n.time);
    },
    stance: (n) => ({ time: n.time, mods: { atk: share(n.atk) } }),
    attack(f, n, target) {
      f.blow(target, f.pow(n.damage), ARTS);
      const other = f.pick(f.foes().filter((foe) => foe !== target));
      if (other) f.blow(other, f.pow(n.damage), ARTS);
    },
  },
  hurricanechase: {
    text: "For {time}, gains 1 [range], and each attack sends {drones} drones at random enemies for {damage} arts damage each. Each has a {chance} chance to frighten its target for {fear}.",
    numbers: { time: seconds("Lasts", 6), drones: count("Drones", 4), damage: power("Damage of each drone", 55), chance: percent("Chance of fear", 15), fear: seconds("Fear", 1) },
    open(f, n) {
      f.glow(f.self, n.time);
    },
    stance: (n) => ({ time: n.time, mods: { range: 1 } }),
    attack(f, n, target) {
      for (let drone = 0; drone < n.drones; drone++)
        f.blow((drone && f.pick(f.foes(f.self.range))) || target, f.pow(n.damage), { ...ARTS, struck: (foe) => f.chance(share(n.chance)) && f.stun(foe, n.fear) });
    },
  },
  finalecatastrofe: {
    text: "Sends {drones} drones across the whole battlefield for {time}. Each frightens the enemy it reaches for {fear}, then deals {damage} arts damage each second to it and enemies beside it, who attack {slow} [speed] slower. When its prey falls, a drone finds the next. Her own attacks deal {shot} arts damage meanwhile.",
    numbers: { drones: count("Drones", 3), time: seconds("Lasts", 4), fear: seconds("Fear", 1), damage: power("Damage each second", 25), slow: percent("Slow", 25), shot: power("Attack damage", 40) },
    hit(f, n) {
      const foes = f.foes();
      if (!foes.length) return;
      const met = new Set<object>();
      for (let drone = 0; drone < Math.min(n.drones, foes.length); drone++)
        hunt(f, foes[drone], n.time, 1, (foe, fresh) => {
          if (fresh) f.glow(foe, 1.4);
          f.blow(foe, f.pow(n.damage), {
            type: "arts",
            struck: (hit) => {
              if (!met.has(hit)) f.stun(hit, n.fear);
              met.add(hit);
              for (const near of f.foes(1, hit)) f.buff(near, "drones", { speed: -share(n.slow) }, 1.2);
            },
          });
          for (const near of f.foes(1, foe)) if (near !== foe) f.blow(near, f.pow(n.damage) / 2, { type: "arts", quiet: true });
        });
    },
    stance: (n) => ({ time: n.time }),
    attack(f, n, target) {
      f.blow(target, f.pow(n.shot), ARTS);
    },
  },
};
