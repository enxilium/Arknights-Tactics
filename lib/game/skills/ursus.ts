// The skills of Ursus.
import { grand, ARTS, attack, beside, count, hurt, percent, power, seconds, share, SHOT, type Skill } from "./kit.ts";

export const URSUS: Record<string, Skill> = {
  frostfire: {
    text: "Black fire bursts on the target for {damage} arts damage, and {edge} of it on enemies beside it. Everyone hit flees in terror and cannot act for {fear}.",
    numbers: { damage: power("Damage", 216), edge: percent("Share beside the target", 70), fear: seconds("Terror", 1.5) },
    hit(f, n) {
      if (!f.target) return;
      f.blow(f.target, f.pow(n.damage), { type: "arts", blast: 1, edge: share(n.edge), struck: (foe) => f.stun(foe, n.fear) });
    },
  },
  marching: {
    text: "Raises the shield for {shield} of his max [health], then marches for {time} with {guard} more [armor] and [resist]. Attacks strike four times for {damage} each.",
    numbers: { shield: grand(percent("Shield from max health", 36), 80), time: seconds("Lasts", 5), guard: percent("Armor and resistance", 70), damage: grand(attack("Damage of each strike", 44), 520) },
    open(f, n) {
      f.glow(f.self, 1.8);
      f.shield(f.self, f.self.maxHp * share(n.shield));
    },
    blows: 4,
    stance: (n) => ({ time: n.time, mods: { armor: share(n.guard), resist: share(n.guard) } }),
    attack(f, n, target) {
      f.blow(target, f.atk(n.damage), { crit: true });
    },
  },
  handinhand: {
    text: "For {time}, attacks deal {damage} arts damage. Enemies hit are slowed by {slow} [speed] and take {frail} more arts damage for 2 seconds.",
    numbers: { time: grand(seconds("Lasts", 6), 12), damage: power("Damage", 180), slow: percent("Slow", 25), frail: percent("More arts damage", 35) },
    open(f, n) {
      f.summon(n.time);
      f.glow(f.self, n.time);
    },
    stance: (n) => ({ time: n.time }),
    attack(f, n, target) {
      f.blow(target, f.pow(n.damage), {
        ...ARTS, struck: (foe) => f.buff(foe, "arc", { speed: -share(n.slow), artsTaken: share(n.frail) }, 2),
      });
    },
  },
  icenova: {
    text: "Ice erupts under the target for {damage} arts damage, and {edge} of it beside it. Enemies hit attack {slow} [speed] slower for {time}.",
    numbers: { damage: power("Damage", 225), edge: percent("Share beside the target", 60), slow: percent("Slow", 35), time: seconds("Lasts", 3) },
    hit(f, n) {
      if (!f.target) return;
      f.blow(f.target, f.pow(n.damage), {
        ...ARTS, blast: 1, edge: share(n.edge), struck: (foe) => f.buff(foe, "chill", { speed: -share(n.slow) }, n.time),
      });
    },
  },
  smokemirrors: {
    text: "Vanishes into smoke for {time}: {atk} more [attack], and dodges {dodge} of attacks.",
    numbers: { time: seconds("Lasts", 5), atk: percent("Attack", 90), dodge: percent("Dodge", 50) },
    open(f, n) {
      f.glow(f.self, n.time);
    },
    stance: (n) => ({ time: n.time, mods: { atk: share(n.atk), dodge: share(n.dodge) } }),
  },
  crossbolt: {
    text: "Fires a special bolt for {damage} that ignores [armor].",
    numbers: { damage: attack("Damage", 270) },
    hit(f, n) {
      if (f.target) f.blow(f.target, f.atk(n.damage), { shot: true, type: "true" });
    },
  },
  ursusroar: {
    text: "Gains a shield of {shield} of her max [health] and roars. For {time}, allies within 1 tile gain {guard} [armor] and [resist], and she gains twice as much.",
    numbers: { shield: percent("Shield from max health", 16), time: seconds("Lasts", 6), guard: percent("Armor and resistance", 20) },
    open(f, n) {
      f.shield(f.self, f.self.maxHp * share(n.shield));
      for (const ally of f.allies(1)) {
        f.glow(ally, 0.6);
        f.buff(ally, "roar", { armor: share(n.guard), resist: share(n.guard) }, n.time);
      }
    },
    stance: (n) => ({ time: n.time, mods: { armor: share(n.guard), resist: share(n.guard) } }),
  },
  chorus: {
    text: "Heals the {targets} most injured allies for {heal} each.",
    numbers: { targets: count("Allies", 3), heal: power("Healing", 105) },
    hit(f, n) {
      for (const ally of hurt(f.allies()).slice(0, n.targets)) f.heal(ally, f.pow(n.heal));
    },
  },
  unstoppable: {
    text: "Cuts down everyone around him and around his target for {damage}, and stuns them for {stun}.",
    numbers: { damage: grand(attack("Damage", 260), 5000), stun: grand(seconds("Stun", 1), 4) },
    hit(f, n) {
      const around = f.target ? f.foes(1, f.target) : [];
      for (const foe of new Set([...around, ...f.foes(1)]))
        f.blow(foe, f.atk(n.damage), { struck: (hit) => f.stun(hit, n.stun) });
    },
  },
  qed: {
    text: "For {time}, attacks {speed} [speed] faster for {damage} each. Every hit slows its target by {slow} [speed], up to 60%. After every {shots} attacks, one more enemy is hit at once.",
    numbers: { time: seconds("Lasts", 6), speed: percent("Attack speed", 120), damage: power("Damage", 75), slow: percent("Slow", 6), shots: count("Attacks for one more target", 3) },
    stance: (n) => ({ time: n.time, mods: { speed: share(n.speed) } }),
    attack(f, n, target) {
      const extra = Math.floor(f.self.stanceAttacks / n.shots);
      for (const foe of beside(f, target).slice(0, 1 + extra))
        f.blow(foe, f.pow(n.damage), {
          shot: true,
          struck: (hit) => {
            const slow = Math.min(0.6, share(n.slow) - (hit.buffs.get("qed")?.mods.speed ?? 0));
            f.buff(hit, "qed", { speed: -slow }, 3);
          },
        });
    },
  },
  snowsquall: {
    text: "Severs the storm: deals {damage} arts damage to the target and enemies beside it. For {time}, gains {bonus} [attack] and [armor] and hits everyone beside the target. The first {counters} attacks against her are answered with {counter} arts damage and heal her for {heal} of her max [health].",
    numbers: { damage: power("Damage", 75), time: seconds("Lasts", 5), bonus: percent("Attack and armor", 25), counters: count("Answers", 5), counter: power("Damage of each answer", 40), heal: percent("Healing", 4) },
    open(f, n) {
      f.glow(f.self, n.time + 1);
      f.self.counters = n.counters;
    },
    hit(f, n) {
      if (f.target) f.blow(f.target, f.pow(n.damage), { type: "arts", burst: true, blast: 1, edge: 1 });
    },
    stance: (n) => ({ time: n.time, mods: { atk: share(n.bonus), armor: share(n.bonus) } }),
    attack(f, _, target) {
      f.blow(target, f.atk(100), { crit: true, blast: 1, edge: 1 });
    },
    struck(f, n, attacker) {
      if (f.self.counters-- <= 0) return;
      f.blow(attacker, f.pow(n.counter), { type: "arts", burst: true, blast: 1, edge: 0.5 });
      f.heal(f.self, f.self.maxHp * share(n.heal));
    },
  },
  corona: {
    text: "Stops attacking and commands the flames for {time}. Every {every}, burning dragons sweep the whole battlefield, one along each row, and deal {damage} arts damage to every enemy. Damage is reduced by {loss} for each unit passed through.",
    numbers: { time: seconds("Lasts", 4.2), every: seconds("Between waves", 1.4), damage: power("Damage", 78), loss: percent("Damage lost per unit", 10) },
    open(f, n) {
      f.glow(f.self, n.time + 0.5);
    },
    hold: (n) => n.time,
    every: (n) => n.every,
    tick(f, n) {
      if (!f.target) return;
      // Each row has a dragon of its own.
      const passed = new Map<number, number>();
      f.wave(f.target, (foe) => {
        const { row } = foe.hex;
        const before = passed.get(row) ?? 0;
        passed.set(row, before + 1);
        f.blow(foe, f.pow(n.damage) * Math.max(0, 1 - before * share(n.loss)), { type: "arts" });
      });
    },
  },
  ruination: {
    text: "Hurls his spear at the furthest enemy for {spear}. For {time}, gains {reach} [range], attacks deal {damage}, and every second everyone within 2 tiles of him takes {burn} true damage.",
    numbers: { spear: attack("Spear damage", 420), time: seconds("Lasts", 6), reach: count("Reach", 2), damage: attack("Damage", 220), burn: attack("True damage each second", 50) },
    hit(f, n) {
      const prey = f.foes().at(-1);
      if (prey) f.blow(prey, f.atk(n.spear), { shot: true, burst: true });
      f.glow(f.self, n.time);
      for (let second = 1; second <= n.time; second++)
        f.after(second, () => {
          for (const foe of f.foes(2)) f.blow(foe, f.atk(n.burn), { type: "true", quiet: true });
        });
    },
    stance: (n) => ({ time: n.time, mods: { range: n.reach } }),
    attack(f, n, target) {
      f.blow(target, f.atk(n.damage), { crit: true });
    },
  },
  grooveline: {
    text: "For {time}, she and the {allies} nearest allies gain {guard} [armor] and a {shield} shield, and her attacks deal {damage} arts damage.",
    numbers: { time: seconds("Lasts", 6), allies: count("Allies", 2), guard: percent("Armor", 40), shield: power("Shield", 105), damage: power("Damage", 95) },
    open(f, n) {
      f.summon(n.time);
      for (const ally of f.allies().slice(0, n.allies + 1)) {
        f.shield(ally, f.pow(n.shield));
        f.buff(ally, "groove", { armor: share(n.guard) }, n.time);
        f.glow(ally, ally === f.self ? n.time : 1.6);
      }
    },
    stance: (n) => ({ time: n.time }),
    attack(f, n, target) {
      f.blow(target, f.pow(n.damage), ARTS);
    },
  },
  ringland: {
    text: "For {time}, gains 1 [range] and fires {bullets} bullets with every attack, at different enemies if there are enough, for {damage} arts damage each.",
    numbers: { time: seconds("Lasts", 5), bullets: count("Bullets", 3), damage: power("Damage", 70) },
    open(f, n) {
      f.summon(n.time);
      f.glow(f.self, n.time);
    },
    stance: (n) => ({ time: n.time, mods: { range: 1 } }),
    attack(f, n, target) {
      const foes = beside(f, target);
      for (let index = 0; index < n.bullets; index++) f.blow(foes[index % foes.length], f.pow(n.damage), ARTS);
    },
  },
  frozenground: {
    text: "Freezes the ground under the target and within 1 tile of it for {damage} arts damage. Enemies there are frozen, stunned for {freeze}, and thaw {slow} [speed] slower for 3 seconds.",
    numbers: { damage: power("Damage", 95), freeze: seconds("Freeze", 1.5), slow: percent("Slow", 30) },
    hit(f, n) {
      if (!f.target) return;
      f.blow(f.target, f.pow(n.damage), {
        type: "arts", blast: 1, edge: 1,
        struck: (foe) => {
          f.stun(foe, n.freeze);
          f.buff(foe, "chill", { speed: -share(n.slow) }, n.freeze + 3);
        },
      });
    },
  },
  winterscar: {
    text: "Falls silent in the ice for {sleep}, immune to damage, and recovers {heal} of her max [health]. Then rises: for {time}, gains {atk} [attack], and attacks deal {damage} arts damage.",
    numbers: { sleep: seconds("Silence", 1.6), heal: percent("Healing", 25), time: seconds("Lasts", 6), atk: percent("Attack", 35), damage: power("Damage", 115) },
    open(f, n) {
      f.buff(f.self, "ice", { immune: true }, n.sleep);
      f.glow(f.self, n.sleep);
    },
    hold: (n) => n.sleep,
    every: (n) => n.sleep / 4,
    tick(f, n) {
      f.heal(f.self, (f.self.maxHp * share(n.heal)) / 4);
    },
    stance: (n) => ({ time: n.time, mods: { atk: share(n.atk) } }),
    attack(f, n, target) {
      f.blow(target, f.pow(n.damage), ARTS);
    },
  },
  smokebomb: {
    text: "Waits in smoke for {time}. Enemies look for someone else, and those within 1 tile attack {slow} [speed] slower. Then strikes everyone within 1 tile for {damage}.",
    numbers: { time: seconds("Waits", 1.2), slow: percent("Slow", 50), damage: attack("Damage", 560) },
    open(f, n) {
      f.glow(f.self, n.time + 0.4);
      f.buff(f.self, "smoke", { hidden: true, dodge: 0.5 }, n.time + 0.5);
    },
    hold: (n) => n.time,
    every: () => 0.4,
    tick(f, n) {
      for (const foe of f.foes(1)) f.buff(foe, "smoke", { speed: -share(n.slow) }, 1);
    },
    hit(f, n) {
      for (const foe of f.foes(1)) f.blow(foe, f.atk(n.damage));
    },
  },
  smokescreen: {
    text: "Disappears into the smoke for {time} and cannot be hurt. {strikes} times, she strikes an enemy within 2 tiles twice for {damage} each and stuns it for {stun}.",
    numbers: { time: seconds("Lasts", 2.7), strikes: count("Appearances", 3), damage: attack("Damage of each strike", 45), stun: seconds("Stun", 0.3) },
    open(f, n) {
      f.glow(f.self, n.time);
      f.buff(f.self, "smoke", { hidden: true, immune: true }, n.time);
    },
    hold: (n) => n.time,
    every: (n) => n.time / n.strikes,
    tick(f, n) {
      const foe = f.pick(f.foes(2)) ?? f.target;
      if (!foe || f.far(f.self, foe) > 2) return;
      f.blow(foe, f.atk(n.damage));
      f.after(0.2, () => f.blow(foe, f.atk(n.damage), { struck: (hit) => f.stun(hit, n.stun) }));
    },
  },
  ballista: {
    text: "Sets up a hidden ballista. Every second for {time}, it fires at an enemy for {damage}, while he fights on.",
    numbers: { time: seconds("Lasts", 6), damage: attack("Damage", 78) },
    hit(f, n) {
      for (let second = 0; second < n.time; second++)
        f.after(second, () => {
          const foe = f.pick(f.foes(f.self.range + 1));
          if (foe) f.blow(foe, f.atk(n.damage), SHOT);
        });
    },
  },
  charge: {
    text: "Strikes the target for {damage} and gives the {allies} nearest allies {sp} [sp].",
    numbers: { damage: attack("Damage", 240), allies: count("Allies", 2), sp: count("SP", 15) },
    hit(f, n) {
      if (f.target) f.blow(f.target, f.atk(n.damage));
      for (const ally of f.allies().filter((one) => one !== f.self).slice(0, n.allies)) {
        f.glow(ally, 0.6);
        f.charge(ally, n.sp);
      }
    },
  },
  recursion: {
    text: "Gives herself and the {allies} most injured allies a {shield} shield, and allies {sp} [sp]. Each time she has used it, the shield grows by {more}.",
    numbers: { allies: count("Allies", 2), shield: power("Shield", 75), sp: count("SP", 10), more: percent("Growth", 15) },
    hit(f, n) {
      const others = hurt(f.allies().filter((ally) => ally !== f.self)).slice(0, n.allies);
      for (const ally of [f.self, ...others]) {
        f.shield(ally, f.pow(n.shield) * (1 + share(n.more) * (f.uses - 1)));
        f.glow(ally, 1.6);
        if (ally !== f.self) f.charge(ally, n.sp);
      }
    },
  },
  expansion: {
    text: "Gives the {allies} nearest allies {sp} [sp] and {guard} [armor]. For {time}, attacks hit 2 enemies for {damage} each.",
    numbers: { allies: count("Allies", 2), sp: count("SP", 10), guard: percent("Armor", 30), time: seconds("Lasts", 6), damage: power("Damage", 105) },
    open(f, n) {
      f.glow(f.self, n.time);
      for (const ally of f.allies().filter((one) => one !== f.self).slice(0, n.allies)) {
        f.charge(ally, n.sp);
        f.buff(ally, "expansion", { armor: share(n.guard) }, n.time);
      }
    },
    stance: (n) => ({ time: n.time }),
    attack(f, n, target) {
      for (const foe of beside(f, target).slice(0, 2)) f.blow(foe, f.pow(n.damage), { shot: true });
    },
  },
};
