// The skills of Kazdel.
import type { Fighter } from "../combat.ts";
import { ARTS, attack, beside, count, hurt, percent, power, seconds, share, SHOT, strongest, type Skill } from "./kit.ts";

export const KAZDEL: Record<string, Skill> = {
  acuity: {
    text: "For {time}, gains 1 [range] and strikes {targets} enemies at once for {damage} arts damage each.",
    numbers: { time: seconds("Lasts", 5), targets: count("Enemies", 4), damage: power("Damage", 75) },
    stance: (n) => ({ time: n.time, mods: { range: 1 } }),
    attack(f, n, target) {
      for (const foe of beside(f, target).slice(0, n.targets)) f.blow(foe, f.pow(n.damage), ARTS);
    },
  },
  triage: {
    text: "Heals the most injured ally for {heal} and {bonus} of their max [health]. An ally below half health gets half as much again.",
    numbers: { heal: power("Healing", 120), bonus: percent("Healing from max health", 9) },
    hit(f, n) {
      const [ally] = hurt(f.allies());
      f.heal(ally, (f.pow(n.heal) + ally.maxHp * share(n.bonus)) * (ally.hp < ally.maxHp / 2 ? 1.5 : 1));
    },
  },
  bloodline: {
    text: "Sleeps in stone for {sleep}: immune to damage, she heals {heal} of her max [health], and enemies within 1 tile are slowed by {slow} [speed]. Then wakes, stuns them for {stun} and deals {damage} to each.",
    numbers: { sleep: seconds("Sleep", 1), heal: percent("Healing", 16), slow: percent("Slow", 30), stun: seconds("Stun", 0.5), damage: attack("Damage", 50) },
    open(f, n) {
      f.buff(f.self, "stone", { immune: true }, n.sleep + 1.6);
      f.glow(f.self, n.sleep + 1);
    },
    hold: (n) => n.sleep,
    every: () => 0.5,
    tick(f, n) {
      f.heal(f.self, (f.self.maxHp * share(n.heal)) / (n.sleep / 0.5));
      for (const foe of f.foes(1)) f.buff(foe, "stone", { speed: -share(n.slow) }, 0.7);
    },
    hit(f, n) {
      f.buff(f.self, "stone", {}, 0);
      for (const foe of f.foes(1)) f.blow(foe, f.atk(n.damage), { crit: true, struck: (hit) => f.stun(hit, n.stun) });
    },
  },
  murkynight: {
    text: "Hides in shadow for {time}: enemies look for someone else, attacks deal {damage}, and each hit steals {steal} [speed].",
    numbers: { time: seconds("Lasts", 5), damage: attack("Damage", 165), steal: percent("Attack speed", 7) },
    open(f, n) {
      f.glow(f.self, n.time);
    },
    stance: (n) => ({ time: n.time, mods: { hidden: true } }),
    attack(f, n, target) {
      f.blow(target, f.atk(n.damage), {
        crit: true,
        struck: (foe) => {
          const steal = (who: Fighter, sign: 1 | -1) => {
            const before = Math.abs(who.buffs.get("shadow")?.mods.speed ?? 0);
            f.buff(who, "shadow", { speed: sign * Math.min(0.7, before + share(n.steal)) }, 4);
          };
          steal(f.self, 1);
          steal(foe, -1);
        },
      });
    },
  },
  kingofhearts: {
    text: "Launches a grenade at the target for {damage}, and {edge} of it beside it. Everyone hit is stunned for {stun}.",
    numbers: { damage: attack("Damage", 220), edge: percent("Share beside the target", 60), stun: seconds("Stun", 1) },
    hit(f, n) {
      if (f.target)
        f.blow(f.target, f.atk(n.damage), {
          shot: true, blast: 1, edge: share(n.edge), struck: (foe) => f.stun(foe, n.stun),
        });
    },
  },
  fogofwar: {
    text: "For {time}, takes {less} less damage. Attacks deal {damage}, heal him for {heal} of his max [health] and have a {chance} chance to stun for {stun}.",
    numbers: { time: seconds("Lasts", 6), less: percent("Less damage taken", 15), damage: attack("Damage", 110), heal: percent("Healing", 8), chance: percent("Stun chance", 25), stun: seconds("Stun", 1.5) },
    stance: (n) => ({ time: n.time, mods: { less: share(n.less) } }),
    attack(f, n, target) {
      f.blow(target, f.atk(n.damage), {
        crit: true,
        struck: (foe) => {
          f.heal(f.self, f.self.maxHp * share(n.heal));
          if (f.chance(share(n.chance))) f.stun(foe, n.stun);
        },
      });
    },
  },
  mimicry: {
    text: "Takes the shape of its target: gains a shield of {shield} of its max [health], and {copy} of the target's [armor] and [resist] for {time}.",
    numbers: { shield: percent("Shield from max health", 25), copy: percent("Armor and resistance copied", 40), time: seconds("Lasts", 6) },
    hit(f, n) {
      f.glow(f.self, 1.8);
      f.shield(f.self, f.self.maxHp * share(n.shield));
      if (!f.target) return;
      const { self, target } = f;
      f.buff(self, "shape", {
        armor: (share(n.copy) * target.armor) / Math.max(1, self.base.armor),
        resist: (share(n.copy) * target.resist) / Math.max(1, self.base.resist),
      }, n.time);
    },
  },
  artsshield: {
    text: "Heals the {targets} most injured allies for {heal}, and gives each a {shield} shield and {resist} more [resist] for {time}.",
    numbers: { targets: count("Allies", 3), heal: power("Healing", 35), shield: power("Shield", 35), resist: percent("Resistance", 30), time: seconds("Lasts", 4) },
    hit(f, n) {
      for (const ally of hurt(f.allies()).slice(0, n.targets)) {
        f.heal(ally, f.pow(n.heal));
        f.shield(ally, f.pow(n.shield));
        f.buff(ally, "arts-shield", { resist: share(n.resist) }, n.time);
        f.glow(ally, 1.6);
      }
    },
  },
  pronation: {
    text: "For {time}, attacks hit 2 enemies twice each, for {damage} a shot.",
    numbers: { time: seconds("Lasts", 5), damage: attack("Damage", 95) },
    stance: (n) => ({ time: n.time }),
    attack(f, n, target) {
      for (const foe of beside(f, target).slice(0, 2)) {
        f.blow(foe, f.atk(n.damage), SHOT);
        f.after(0.12, () => f.blow(foe, f.atk(n.damage), SHOT));
      }
    },
  },
  perish: {
    text: "For {time}, gains 1 [range], and attacks deal {damage} arts damage. An enemy they leave below {line} health is defeated outright, and another within 3 tiles takes {passed} arts damage.",
    numbers: { time: seconds("Lasts", 6), damage: power("Damage", 135), line: percent("Health to defeat below", 15), passed: power("Damage passed on", 110) },
    open(f, n) {
      f.glow(f.self, n.time);
    },
    stance: (n) => ({ time: n.time, mods: { range: 1 } }),
    attack(f, n, target) {
      f.blow(target, f.pow(n.damage), {
        ...ARTS,
        struck: (foe) => {
          if (!foe.alive || foe.hp > foe.maxHp * share(n.line)) return;
          f.blow(foe, foe.hp + foe.shield + 1, { type: "true", burst: true });
          const other = f.pick(f.foes(3, foe));
          if (other) f.blow(other, f.pow(n.passed), { type: "arts", from: foe });
        },
      });
    },
  },
  synecdoche: {
    text: "Locks on to the target for {time} with {resist} more [resist]. Every half second it takes {damage} arts damage, growing to {most} times as much, and slows by up to {slow} [speed].",
    numbers: { time: seconds("Lasts", 5), resist: percent("Resistance", 70), damage: power("Damage", 30), most: count("Most", 3), slow: percent("Slow", 40) },
    open(f, n) {
      f.glow(f.self, n.time);
      f.buff(f.self, "synecdoche", { resist: share(n.resist) }, n.time + 0.4);
    },
    hold: (n) => n.time,
    every: () => 0.5,
    tick(f, n, index) {
      const { target } = f;
      if (!target) return;
      // Another enemy starts it over.
      if (f.self.locked.on !== target.id || !index) f.self.locked = { on: target.id, since: index };
      const grown = Math.min(1, (index - f.self.locked.since) / 6);
      f.blow(target, f.pow(n.damage) * (1 + (n.most - 1) * grown), { type: "arts" });
      f.buff(target, "synecdoche", { speed: -share(n.slow) * grown }, 1);
    },
  },
  plasma: {
    text: "She and the ally with the most [attack] gain {atk} [attack] for {time}, and lose {cost} of their max [health] each second.",
    numbers: { atk: percent("Attack", 60), time: seconds("Lasts", 6), cost: percent("Health lost", 2) },
    hit(f, n) {
      const [ally] = f.allies().filter((one) => one !== f.self).sort((a, b) => b.attack - a.attack);
      for (const one of ally ? [ally, f.self] : [f.self]) {
        f.glow(one, n.time);
        f.buff(one, "plasma", { atk: share(n.atk) }, n.time);
        for (let second = 1; second <= n.time; second++)
          f.after(second, () => {
            if (one.alive) one.hp = Math.max(1, one.hp - one.maxHp * share(n.cost));
          });
      }
    },
    stance: (n) => ({ time: n.time }),
    attack(f, _, target) {
      f.blow(target, f.atk(100), SHOT);
      f.heal(hurt(f.allies())[0], f.pow(60));
    },
  },
  defup: {
    text: "For {time}, gains {guard} [armor] and {heal} of her max [health] back each second.",
    numbers: { time: seconds("Lasts", 7), guard: percent("Armor", 100), heal: percent("Healing", 4) },
    open(f, n) {
      f.glow(f.self, 1.2);
      for (let second = 1; second <= n.time; second++) f.after(second, () => f.heal(f.self, f.self.maxHp * share(n.heal)));
    },
    stance: (n) => ({ time: n.time, mods: { armor: share(n.guard) } }),
  },
  cragsplitter: {
    text: "Slams the ground for {damage} to everyone within 1 tile, with a {chance} chance to stun each for {stun}, and heals for {heal} of her max [health].",
    numbers: { damage: attack("Damage", 210), chance: percent("Stun chance", 45), stun: seconds("Stun", 1.2), heal: percent("Healing", 16) },
    hit(f, n) {
      for (const foe of f.foes(1)) f.blow(foe, f.atk(n.damage), { struck: (hit) => f.chance(share(n.chance)) && f.stun(hit, n.stun) });
      f.heal(f.self, f.self.maxHp * share(n.heal));
    },
  },
  shadowraid: {
    text: "Pierces the target for {damage} arts damage at once and {burn} each second for {time}. She recovers {sp} [sp].",
    numbers: { damage: attack("Damage", 390), burn: attack("Damage each second", 160), time: seconds("Lasts", 4), sp: count("SP", 25) },
    hit(f, n) {
      const { target } = f;
      if (!target) return;
      f.blow(target, f.atk(n.damage), { type: "arts" });
      f.glow(target, n.time);
      for (let second = 1; second <= n.time; second++) f.after(second, () => f.blow(target, f.atk(n.burn), { type: "arts", quiet: true }));
      f.after(0.7, () => f.charge(f.self, n.sp));
    },
  },
  solitary: {
    text: "Calls her shadow sentry back through up to {targets} enemies within 3 tiles for {damage} each. For {time}, gains {atk} [attack].",
    numbers: { targets: count("Enemies", 6), damage: attack("Damage", 200), time: seconds("Lasts", 5), atk: percent("Attack", 100) },
    hit(f, n) {
      f.glow(f.self, n.time);
      f.foes(3).slice(0, n.targets).reverse().forEach((foe, index) =>
        f.after(index * 0.08, () => f.blow(foe, f.atk(n.damage), { burst: true })));
    },
    stance: (n) => ({ time: n.time, mods: { atk: share(n.atk) } }),
  },
  jackinthebox: {
    text: "Buries a mine under the target. After {wait} it goes off for {damage} to everyone within 1 tile, and stuns them for {stun}.",
    numbers: { wait: seconds("Fuse", 0.8), damage: attack("Damage", 240), stun: seconds("Stun", 1.25) },
    hit(f, n) {
      const { target } = f;
      if (!target) return;
      f.glow(target, n.wait);
      f.after(n.wait, () => f.blow(target, f.atk(n.damage), { blast: 1, edge: 0.8, struck: (foe) => f.stun(foe, n.stun) }));
    },
  },
  dtwelve: {
    text: "Places bombs on the {targets} healthiest enemies within range. After {wait} each explodes for {damage}, and {edge} of it beside it, and stuns its target for {stun}.",
    numbers: { targets: count("Bombs", 4), wait: seconds("Fuse", 1), damage: attack("Damage", 130), edge: percent("Share beside a bomb", 35), stun: seconds("Stun", 1) },
    hit(f, n) {
      for (const foe of strongest(f.foes(f.self.range)).slice(0, n.targets)) {
        f.glow(foe, n.wait);
        f.after(n.wait, () => f.blow(foe, f.atk(n.damage), { blast: 1, edge: share(n.edge), struck: (hit) => hit === foe && f.stun(hit, n.stun) }));
      }
    },
  },
  unquenchable: {
    text: "Strikes the target for {damage} and heals for {heal} of his max [health].",
    numbers: { damage: attack("Damage", 330), heal: percent("Healing", 22) },
    hit(f, n) {
      if (f.target) f.blow(f.target, f.atk(n.damage));
      f.heal(f.self, f.self.maxHp * share(n.heal));
    },
  },
  cinderandash: {
    text: "For {time}, attacks deal {damage} to the target and one more enemy, and have a {chance} chance to stun for {stun}.",
    numbers: { time: seconds("Lasts", 6), damage: attack("Damage", 165), chance: percent("Stun chance", 60), stun: seconds("Stun", 1) },
    open(f, n) {
      f.glow(f.self, n.time);
    },
    stance: (n) => ({ time: n.time }),
    attack(f, n, target) {
      for (const foe of beside(f, target, 1).slice(0, 2))
        f.blow(foe, f.atk(n.damage), { crit: true, struck: (hit) => f.chance(share(n.chance)) && f.stun(hit, n.stun) });
    },
  },
  manyselves: {
    text: "Comes apart into many bodies that strike up to {targets} enemies within 2 tiles for {damage} each, and heals for {heal} of its max [health] for each one hit.",
    numbers: { targets: count("Enemies", 4), damage: attack("Damage", 230), heal: percent("Healing for each", 7) },
    hit(f, n) {
      for (const foe of f.foes(2).slice(0, n.targets))
        f.blow(foe, f.atk(n.damage), { struck: () => f.heal(f.self, f.self.maxHp * share(n.heal)) });
    },
  },
  healup: {
    text: "For {time}, each attack also heals the {targets} most injured allies for {heal}.",
    numbers: { time: seconds("Lasts", 6), targets: count("Allies", 2), heal: power("Healing", 62) },
    open(f) {
      f.glow(f.self, 1.2);
    },
    stance: (n) => ({ time: n.time }),
    attack(f, n, target) {
      f.blow(target, f.atk(100), SHOT);
      for (const ally of hurt(f.allies()).slice(0, n.targets)) f.heal(ally, f.pow(n.heal));
    },
  },
  sanctuary: {
    text: "For {time}, allies within 3 tiles gain {resist} [resist] and dodge {dodge} of attacks. Her attacks also heal the most injured ally for {heal}.",
    numbers: { time: seconds("Lasts", 6), resist: percent("Resistance", 55), dodge: percent("Dodge", 15), heal: power("Healing", 55) },
    open(f, n) {
      f.glow(f.self, n.time);
      for (const ally of f.allies(3)) f.buff(ally, "sanctuary", { resist: share(n.resist), dodge: share(n.dodge) }, n.time);
    },
    stance: (n) => ({ time: n.time }),
    attack(f, n, target) {
      f.blow(target, f.atk(100), SHOT);
      f.heal(hurt(f.allies())[0], f.pow(n.heal));
    },
  },
};
