// The skills of Laterano.
import { ARTS, attack, beside, chain, count, grand, percent, power, seconds, share, SHOT, strongest, TILES, type Skill } from "./kit.ts";

export const LATERANO: Record<string, Skill> = {
  honesta: {
    text: "Takes aim for {aim}, then fires {shots} for {damage}, at the healthiest enemies first. This cannot be dodged and ignores {pierce} of [armor].",
    numbers: { aim: grand(seconds("Aim", 1.2), 0.5), shots: grand(count("Shots", 1, ["shot", "shots"]), 6), damage: attack("Damage", 1000), pierce: percent("Armor ignored", 50) },
    open(f, n) {
      for (const prey of strongest(f.foes()).slice(0, n.shots)) f.glow(prey, n.aim + 0.8);
    },
    hold: (n) => n.aim,
    hit(f, n) {
      for (const prey of strongest(f.foes()).slice(0, n.shots)) {
        const armor = Math.max(0, prey.armor);
        // Armor is a share of damage, so ignoring some of it is the same as dealing more.
        const pierced = (100 + armor) / (100 + armor * (1 - share(n.pierce)));
        f.blow(prey, f.atk(n.damage) * pierced, { shot: true });
      }
    },
  },
  overloading: {
    text: "For {time}, every attack fires five shots for {damage} each.",
    numbers: { time: seconds("Lasts", 4), damage: attack("Damage of each shot", 78) },
    open(f, n) {
      f.glow(f.self, n.time);
    },
    stance: (n) => ({ time: n.time }),
    attack(f, n, target) {
      for (let shot = 0; shot < 5; shot++) f.after(shot * 0.07, () => f.blow(target, f.atk(n.damage), SHOT));
    },
  },
  chainsaw: {
    text: "For {time}, takes {less} less damage. Attacks deal {damage} and heal him for {heal} of his max [health]. A killing blow in that time leaves him at {revive} health instead, once.",
    numbers: { time: grand(seconds("Lasts", 7), 20), less: grand(percent("Less damage taken", 20), 60), damage: grand(attack("Damage", 160), 2160), heal: percent("Healing", 5), revive: grand(percent("Health kept", 40), 100) },
    stance: (n) => ({ time: n.time, mods: { less: share(n.less), revive: share(n.revive) } }),
    attack(f, n, target) {
      f.blow(target, f.atk(n.damage), { crit: true, struck: () => f.heal(f.self, f.self.maxHp * share(n.heal)) });
    },
  },
  staggering: {
    text: "Gains a shield of {shield} of his max [health] and blasts every enemy within 1 tile for {damage} arts damage. It pushes them back {tiles} and stuns them for {stun}.",
    numbers: { shield: percent("Shield from max health", 27), damage: power("Damage", 66), tiles: count("Pushed", 1, TILES), stun: seconds("Stun", 0.75) },
    open: (f, n) => f.shield(f.self, f.self.maxHp * share(n.shield)),
    hit(f, n) {
      for (const foe of f.foes(1).reverse())
        f.blow(foe, f.pow(n.damage), {
          type: "arts",
          struck: (hit) => {
            f.push(hit, f.self, n.tiles);
            f.stun(hit, n.stun);
          },
        });
    },
  },
  finaljourney: {
    text: "For {time}, attacks {speed} [speed] faster and strikes twice for {damage} each time.",
    numbers: { time: seconds("Lasts", 5), speed: percent("Attack speed", 40), damage: attack("Damage of each strike", 75) },
    blows: 2,
    stance: (n) => ({ time: n.time, mods: { speed: share(n.speed) } }),
    attack(f, n, target) {
      f.blow(target, f.atk(n.damage), SHOT);
    },
  },
  bouncing: {
    text: "Fires a bullet for {damage} that bounces between enemies up to {bounces} times, losing {loss} of its damage each time.",
    numbers: { damage: attack("Damage", 220), bounces: count("Bounces", 5), loss: percent("Damage lost", 15) },
    hit(f, n) {
      if (!f.target) return;
      let strength = 1;
      chain(f, f.target, n.bounces + 1, 3, (foe, from, next) => {
        f.blow(foe, f.atk(n.damage) * strength, { shot: true, from, then: next });
        strength *= 1 - share(n.loss);
      }, true);
    },
  },
  problemsolver: {
    text: "Loads {shots} rounds. Until they are spent, attacks {speed} [speed] faster for {damage} each, and goes for enemies who fight from afar.",
    numbers: { shots: count("Rounds", 7), speed: percent("Attack speed", 60), damage: attack("Damage", 230) },
    stance: (n) => ({ time: Infinity, shots: n.shots, mods: { speed: share(n.speed) } }),
    attack(f, n, target) {
      const prey = f.foes(f.self.range).find((foe) => foe.range > 1) ?? target;
      f.blow(prey, f.atk(n.damage), SHOT);
    },
  },
  chronology: {
    text: "For {time}, attacks become ripples that deal {damage} arts damage to the target and enemies beside it, slowing them by {slow} [speed].",
    numbers: { time: seconds("Lasts", 6), damage: power("Damage", 95), slow: percent("Slow", 25) },
    stance: (n) => ({ time: n.time }),
    attack(f, n, target) {
      f.blow(target, f.pow(n.damage), {
        ...ARTS, blast: 1, edge: 1, struck: (foe) => f.buff(foe, "ripple", { speed: -share(n.slow) }, 2),
      });
    },
  },
  salveetiam: {
    text: "Loads {shots} rounds. Until they are spent, attacks hit {targets} enemies for {damage} each.",
    numbers: { shots: count("Rounds", 5), targets: count("Enemies", 2), damage: attack("Damage", 175) },
    open(f) {
      f.glow(f.self, 1.6);
    },
    stance: (n) => ({ time: Infinity, shots: n.shots }),
    attack(f, n, target) {
      for (const foe of beside(f, target).slice(0, n.targets)) f.blow(foe, f.atk(n.damage), SHOT);
    },
  },
  mementomori: {
    text: "Takes aim at {locks} enemies one after another, wherever they are, then bombards each for {damage}, and {edge} of it beside them.",
    numbers: { locks: count("Targets", 5), damage: attack("Damage", 170), edge: percent("Share beside a target", 50) },
    open(f) {
      f.self.marks = [];
      f.glow(f.self, 1);
    },
    hold: (n) => n.locks * 0.3,
    every: () => 0.3,
    tick(f, n, index) {
      const foes = strongest(f.foes());
      const foe = foes.find((one) => !f.self.marks.includes(one)) ?? foes[index % Math.max(1, foes.length)];
      if (!foe) return;
      f.self.marks.push(foe);
      f.glow(foe, (n.locks - index) * 0.3 + 0.6);
    },
    hit(f, n) {
      f.self.marks.forEach((foe, index) =>
        f.after(index * 0.12, () => f.blow(foe, f.atk(n.damage), { shot: true, blast: 1, edge: share(n.edge) })));
    },
  },
  charging: {
    text: "Fires {shots} shots at the target in a row for {damage} each.",
    numbers: { shots: count("Shots", 3), damage: attack("Damage of each shot", 125) },
    hit(f, n) {
      const { target } = f;
      if (target) for (let shot = 0; shot < n.shots; shot++) f.after(shot * 0.08, () => f.blow(target, f.atk(n.damage), SHOT));
    },
  },
  shooting: {
    text: "For {time}, every attack fires four shots for {damage} each.",
    numbers: { time: seconds("Lasts", 5), damage: attack("Damage of each shot", 46) },
    open(f, n) {
      f.glow(f.self, n.time);
    },
    stance: (n) => ({ time: n.time }),
    attack(f, n, target) {
      for (let shot = 0; shot < 4; shot++) f.after(shot * 0.08, () => f.blow(target, f.atk(n.damage), SHOT));
    },
  },
  examiner: {
    text: "Hits the target three times for {damage} each, gains a {shield} shield, and gives the nearest ally {sp} [sp].",
    numbers: { damage: attack("Damage of each hit", 140), shield: power("Shield", 180), sp: count("SP", 20) },
    hits: 3,
    hit(f, n, _, last) {
      if (f.target) f.blow(f.target, f.atk(n.damage), { crit: true });
      if (!last) return;
      f.shield(f.self, f.pow(n.shield));
      const ally = f.allies().find((one) => one !== f.self);
      if (ally) f.charge(ally, n.sp);
    },
  },
  preaching: {
    text: "Stops attacking for {time} and gains {guard} [armor] and a {shield} shield. When attacked, he answers with {damage} to up to {targets} enemies within 2 tiles, at most every {pause}.",
    numbers: { time: seconds("Lasts", 5), guard: percent("Armor", 70), shield: power("Shield", 110), damage: attack("Damage", 75), targets: count("Enemies", 3), pause: seconds("Between answers", 0.25) },
    open(f, n) {
      f.glow(f.self, n.time);
      f.shield(f.self, f.pow(n.shield));
      f.buff(f.self, "preaching", { armor: share(n.guard) }, n.time + 0.7);
      for (const ally of f.allies().filter((one) => one !== f.self).slice(0, 2)) f.charge(ally, 10);
    },
    hold: (n) => n.time,
    struck(f, n) {
      if (f.left(f.self, "answered") > 0) return;
      f.buff(f.self, "answered", {}, n.pause);
      for (const foe of f.foes(2).slice(0, n.targets)) f.blow(foe, f.atk(n.damage));
    },
  },
  deterring: {
    text: "Fires at the target for {damage}, throws it back 3 tiles and stuns it for {stun}. If someone is in the way, both are stunned.",
    numbers: { damage: power("Damage", 235), stun: seconds("Stun", 1.5) },
    hit(f, n) {
      const { target } = f;
      if (!target) return;
      f.blow(target, f.pow(n.damage), {
        type: "arts",
        struck: (foe) => {
          const before = f.far(f.self, foe);
          f.push(foe, f.self, 3);
          f.stun(foe, n.stun);
          const hit = f.far(f.self, foe) - before < 3 ? f.foes(1, foe).find((one) => one !== foe) : undefined;
          if (hit) f.stun(hit, n.stun);
        },
      });
    },
  },
  muzzleselegy: {
    text: "For {time}, gains {atk} [attack], and attacks hit every enemy within range, for {edge} of the damage on those beside the target.",
    numbers: { time: seconds("Lasts", 6), atk: percent("Attack", 45), edge: percent("Share on the others", 60) },
    open(f) {
      f.glow(f.self, 1.2);
    },
    stance: (n) => ({ time: n.time, mods: { atk: share(n.atk) } }),
    attack(f, n, target) {
      for (const foe of beside(f, target)) f.blow(foe, f.atk(foe === target ? 100 : n.edge), { crit: true });
    },
  },
  ashestoashes: {
    text: "Holds {rounds} rounds and fires one with each attack. His attack speed never changes: whatever he gains becomes [attack] instead. Once the rounds are spent, he scans the battlefield for {scan} and fires at the {targets} enemies with the lowest [health] for {damage} each. Then he is loaded again.",
    numbers: { rounds: count("Rounds", 5), scan: seconds("Scan", 1.2), targets: count("Enemies", 5), damage: attack("Damage", 290) },
    rounds: (n) => n.rounds,
    evenPace: true,
    open(f, n) {
      f.self.marks = f.foes().sort((a, b) => a.hp - b.hp).slice(0, n.targets);
      // Only a look: a stun before the shots wastes nothing.
      for (const foe of f.self.marks) f.glow(foe, n.scan + 0.8);
    },
    hold: (n) => n.scan,
    hit(f, n) {
      for (const foe of f.self.marks) f.blow(foe, f.atk(n.damage), { shot: true });
    },
  },
  lightuntosufferers: {
    text: "Light falls on allies within 2 tiles for {time}. They dodge {dodge} of attacks, and he fires at the target for {damage}.",
    numbers: { time: seconds("Lasts", 4), dodge: percent("Dodge", 35), damage: attack("Damage", 330) },
    hit(f, n) {
      f.glow(f.self, n.time);
      for (const ally of f.allies(2)) f.buff(ally, "light", { dodge: share(n.dodge) }, n.time);
      if (f.target) f.blow(f.target, f.atk(n.damage), { shot: true });
    },
  },
  donttrouble: {
    text: "Loads {shots} heavy rounds. Until they are spent, attacks deal {damage}.",
    numbers: { shots: count("Rounds", 4), damage: attack("Damage", 270) },
    stance: (n) => ({ time: Infinity, shots: n.shots }),
    attack(f, n, target) {
      f.blow(target, f.atk(n.damage), SHOT);
    },
  },
  lockoftime: {
    text: "Stops time for {time}: every enemy within {reach} tiles is stunned for {stun}, and all take {damage} arts damage each half second.",
    numbers: { time: seconds("Lasts", 2.5), reach: count("Reach", 3), stun: seconds("Stun", 1.25), damage: power("Damage", 90) },
    open(f, n) {
      f.glow(f.self, n.time + 0.4);
    },
    hold: (n) => n.time,
    every: () => 0.5,
    tick(f, n, index) {
      for (const foe of f.foes(n.reach)) {
        f.blow(foe, f.pow(n.damage), { type: "arts" });
        if (!index) f.stun(foe, n.stun);
      }
    },
  },
  justkidding: {
    text: "For {time}, every attack strikes twice for {damage} each time.",
    numbers: { time: seconds("Lasts", 6), damage: attack("Damage of each strike", 140) },
    blows: 2,
    stance: (n) => ({ time: n.time }),
    attack(f, n, target) {
      f.blow(target, f.atk(n.damage), SHOT);
    },
  },
  deadlyprank: {
    text: "For {time}, gains {reach} [range], and attacks deal {damage} arts damage to {targets} enemies.",
    numbers: { time: seconds("Lasts", 6), reach: count("Reach", 2), damage: attack("Damage", 165), targets: count("Enemies", 2) },
    open(f, n) {
      f.glow(f.self, n.time);
    },
    stance: (n) => ({ time: n.time, mods: { range: n.reach } }),
    attack(f, n, target) {
      for (const foe of beside(f, target).slice(0, n.targets)) f.blow(foe, f.atk(n.damage), ARTS);
    },
  },
  testament: {
    text: "Loads {shots} rounds. Until they are spent, he gains {reach} [range], and attacks deal {damage} and ignore {pierce} of [armor].",
    numbers: { shots: count("Rounds", 6), reach: count("Reach", 1), damage: attack("Damage", 260), pierce: percent("Armor ignored", 40) },
    open(f) {
      f.glow(f.self, 1.6);
    },
    stance: (n) => ({ time: Infinity, shots: n.shots, mods: { range: n.reach } }),
    attack(f, n, target) {
      const armor = Math.max(0, target.armor);
      f.blow(target, f.atk(n.damage) * ((100 + armor) / (100 + armor * (1 - share(n.pierce)))), { crit: true });
    },
  },
  closecombat: {
    text: "For {time}, gains {guard} [armor] and {atk} [attack], and dodges {dodge} of attacks.",
    numbers: { time: seconds("Lasts", 6), guard: percent("Armor", 80), atk: percent("Attack", 80), dodge: percent("Dodge", 25) },
    open(f, n) {
      f.glow(f.self, n.time);
    },
    stance: (n) => ({ time: n.time, mods: { armor: share(n.guard), atk: share(n.atk), dodge: share(n.dodge) } }),
  },
  damnatus: {
    text: "Loads {shots} rounds. Until they are spent, he gains {reach} [range], and attacks deal {damage}, and {more} more for every round already fired. Then everyone he hit takes {last}.",
    numbers: { shots: count("Rounds", 6), reach: count("Reach", 1), damage: attack("Damage", 250), more: percent("Damage gained per round", 6), last: attack("Last damage", 220) },
    open(f) {
      f.self.marks = [];
      f.glow(f.self, 1.6);
    },
    stance: (n) => ({ time: Infinity, shots: n.shots, mods: { range: n.reach } }),
    attack(f, n, target) {
      if (!f.self.marks.includes(target)) f.self.marks.push(target);
      f.blow(target, f.atk(n.damage) * (1 + f.self.stanceAttacks * share(n.more)), { crit: true });
    },
    end(f, n) {
      for (const foe of f.self.marks) if (foe.alive) f.blow(foe, f.atk(n.last), { burst: true });
      f.self.marks = [];
    },
  },
};
