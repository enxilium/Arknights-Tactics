// The skills of Yan.
import { ARTS, attack, beside, count, grand, hurt, percent, power, seconds, share, TILES, type Skill } from "./kit.ts";

export const YAN: Record<string, Skill> = {
  shadowless: {
    text: "Slashes the target ten times for {damage} each, moving on to the next enemy if it falls. The last slash stuns for {stun}.",
    numbers: { damage: attack("Damage of each slash", 115), stun: seconds("Stun", 2) },
    hits: 10,
    hit(f, n, _, last) {
      if (f.target) f.blow(f.target, f.atk(n.damage), { struck: (hit) => last && f.stun(hit, n.stun) });
    },
  },
  lighttails: {
    text: "Forms a {barrier} crystal barrier. For {time}, attacks deal {damage} arts damage and {edge} of it beside the target. When she defeats an enemy, the crystal shatters for {burst} arts damage within 2 tiles and forms again.",
    numbers: { barrier: power("Barrier", 90), time: seconds("Lasts", 5), damage: power("Damage", 150), edge: percent("Share beside the target", 40), burst: power("Shatter damage", 130) },
    open(f, n) {
      f.glow(f.self, n.time);
      f.shield(f.self, f.pow(n.barrier));
    },
    stance: (n) => ({ time: n.time }),
    attack(f, n, target) {
      f.blow(target, f.pow(n.damage), {
        ...ARTS, blast: 1, edge: share(n.edge),
        struck: (foe) => {
          if (foe.alive || !f.self.alive) return;
          for (const near of f.foes(2)) f.blow(near, f.pow(n.burst), { type: "arts" });
          f.shield(f.self, f.pow(n.barrier));
        },
      });
    },
  },
  cooperative: {
    text: "Gains a shield of {shield} of her max [health]. For {time}, other allies within 1 tile gain {share} [attack] and [power].",
    numbers: { shield: percent("Shield from max health", 22), time: seconds("Lasts", 5), share: percent("Allies' attack and power", 18) },
    open(f, n) {
      f.shield(f.self, f.self.maxHp * share(n.shield));
      for (const ally of f.allies(1)) {
        f.glow(ally, n.time);
        if (ally !== f.self) f.buff(ally, "cooperative", { atk: share(n.share) }, n.time);
      }
    },
    stance: (n) => ({ time: n.time }),
  },
  sevenkick: {
    text: "Gains a shield of {shield} of her max [health] and kicks everyone within 1 tile for {damage}. They gain no [sp] for {seal}.",
    numbers: { shield: percent("Shield from max health", 22), damage: attack("Damage", 80), seal: seconds("No SP", 2) },
    open: (f, n) => f.shield(f.self, f.self.maxHp * share(n.shield)),
    hit(f, n) {
      for (const foe of f.foes(1)) f.blow(foe, f.atk(n.damage), { crit: true, struck: (hit) => f.silence(hit, n.seal) });
    },
  },
  sashimi: {
    text: "For {time}, gains {atk} [attack], and each hit heals the most injured ally within 2 tiles for {heal} of the damage.",
    numbers: { time: seconds("Lasts", 6), atk: percent("Attack", 120), heal: percent("Healing", 70) },
    stance: (n) => ({ time: n.time, mods: { atk: share(n.atk) } }),
    attack(f, n, target) {
      const before = f.self.damageDealt;
      f.blow(target, f.atk(100), {
        crit: true, struck: () => f.heal(hurt(f.allies(2))[0] ?? f.self, (f.self.damageDealt - before) * share(n.heal)),
      });
    },
  },
  saw: {
    text: "Enemies within 2 tiles who can reach her turn on her. For {time}, gains {guard} [armor], heals {heal} of her max [health], and saws through the target and enemies within {reach} of it for {damage} every half second.",
    numbers: { time: seconds("Lasts", 4), guard: grand(percent("Armor", 90), 300), heal: percent("Healing in all", 30), reach: grand(count("Reach", 1, TILES), 3), damage: grand(attack("Damage", 75), 1440) },
    open(f, n) {
      f.buff(f.self, "saw", { armor: share(n.guard) }, n.time + 0.4);
      f.glow(f.self, n.time);
    },
    hold: (n) => n.time,
    every: () => 0.5,
    tick(f, n, index) {
      const { self } = f;
      if (!index) for (const foe of f.foes(2)) if (f.far(foe, self) <= foe.range) foe.target = self.id;
      f.heal(self, (self.maxHp * share(n.heal)) / (n.time / 0.5));
      const { target } = f;
      if (!target || f.far(self, target) > n.reach) return;
      for (const foe of f.foes(n.reach).filter((one) => f.far(one, target) <= n.reach)) f.blow(foe, f.atk(n.damage));
    },
  },
  sheathed: {
    text: "Strikes the target with the sheath for {damage} and stuns it for {stun}.",
    numbers: { damage: attack("Damage", 620), stun: seconds("Stun", 2) },
    hit(f, n) {
      if (f.target) f.blow(f.target, f.atk(n.damage), { crit: true, struck: (foe) => f.stun(foe, n.stun) });
    },
  },
  unsheath: {
    text: "Draws Chi Xiao in one long cut. Up to {targets} enemies on the way to her target and 1 tile past it take {damage}, and as much again as arts damage.",
    numbers: { targets: count("Enemies", 7), damage: attack("Damage", 215) },
    hit(f, n) {
      const { target } = f;
      if (!target) return;
      const ahead = f.foes(3).filter((foe) => f.far(foe, target) <= 1 || f.far(foe, target) + f.far(f.self, target) === f.far(f.self, foe));
      for (const foe of ahead.slice(0, n.targets)) {
        f.blow(foe, f.atk(n.damage), { crit: true });
        f.blow(foe, f.atk(n.damage), { type: "arts", quiet: true });
      }
    },
  },
  elegance: {
    text: "For {time}, attacks deal {damage} arts damage to the target and {edge} of it beside it, and slow by {slow} [speed] for 1.5 seconds.",
    numbers: { time: seconds("Lasts", 6), damage: power("Damage", 165), edge: percent("Share beside the target", 50), slow: percent("Slow", 35) },
    open(f, n) {
      f.glow(f.self, n.time);
    },
    stance: (n) => ({ time: n.time }),
    attack(f, n, target) {
      f.blow(target, f.pow(n.damage), {
        ...ARTS, blast: 1, edge: share(n.edge), struck: (foe) => f.buff(foe, "elegance", { speed: -share(n.slow) }, 1.5),
      });
    },
  },
  shelter: {
    text: "Raises walls of glass for {time}. Allies within 2 tiles gain a {shield} shield and {resist} [resist], and every half second the target and enemies beside it take {damage} arts damage.",
    numbers: { time: seconds("Lasts", 3.5), shield: power("Shield", 60), resist: percent("Resistance", 40), damage: power("Damage", 40) },
    open(f, n) {
      f.glow(f.self, n.time);
      for (const ally of f.allies(2)) {
        f.shield(ally, f.pow(n.shield));
        f.buff(ally, "shelter", { resist: share(n.resist) }, n.time);
      }
    },
    hold: (n) => n.time,
    every: () => 0.5,
    tick(f, n) {
      if (f.target) f.blow(f.target, f.pow(n.damage), { type: "arts", blast: 1, edge: 0.6 });
    },
  },
  dispatch: {
    text: "For {time}, allies within 2 tiles gain {atk} [attack], and so does she.",
    numbers: { time: seconds("Lasts", 6), atk: percent("Attack", 40) },
    open(f, n) {
      for (const ally of f.allies(2)) {
        f.glow(ally, ally === f.self ? n.time : 1.6);
        if (ally !== f.self) f.buff(ally, "dispatch", { atk: share(n.atk) }, n.time);
      }
    },
    stance: (n) => ({ time: n.time, mods: { atk: share(n.atk) } }),
  },
  oneinch: {
    text: "For {time}, gains {atk} [attack]. Enemies she hits lose {weak} of their [attack] for 3 seconds.",
    numbers: { time: seconds("Lasts", 8), atk: percent("Attack", 120), weak: percent("Attack lost", 50) },
    open(f) {
      f.glow(f.self, 1.2);
    },
    stance: (n) => ({ time: n.time, mods: { atk: share(n.atk) } }),
    attack(f, n, target) {
      f.blow(target, f.atk(100), { crit: true, struck: (foe) => f.buff(foe, "weak", { atk: -share(n.weak) }, 3) });
    },
  },
  shellsplitter: {
    text: "For {time}, gains {atk} [attack]. Enemies he hits gain no [sp] for {seal}.",
    numbers: { time: seconds("Lasts", 8), atk: percent("Attack", 130), seal: seconds("No SP", 3) },
    open(f, n) {
      f.glow(f.self, n.time);
    },
    stance: (n) => ({ time: n.time, mods: { atk: share(n.atk) } }),
    attack(f, n, target) {
      f.blow(target, f.atk(100), { crit: true, struck: (foe) => f.silence(foe, n.seal) });
    },
  },
  warpath: {
    text: "For {time}, gains {guard} [armor] and {atk} [attack], and a {shield} shield.",
    numbers: { time: seconds("Lasts", 7), guard: percent("Armor", 80), atk: percent("Attack", 60), shield: power("Shield", 160) },
    open(f, n) {
      f.glow(f.self, 1.2);
      f.shield(f.self, f.pow(n.shield));
    },
    stance: (n) => ({ time: n.time, mods: { armor: share(n.guard), atk: share(n.atk) } }),
  },
  thorns: {
    text: "For {time}, gains {guard} [armor], and whoever attacks her takes {damage}.",
    numbers: { time: seconds("Lasts", 7), guard: percent("Armor", 60), damage: attack("Damage", 95) },
    open(f, n) {
      f.glow(f.self, n.time);
    },
    stance: (n) => ({ time: n.time, mods: { armor: share(n.guard) } }),
    struck(f, n, attacker) {
      f.blow(attacker, f.atk(n.damage), { burst: true });
    },
  },
  seekingpath: {
    text: "For {time}, gains {atk} [attack] and attacks {speed} [speed] faster. Attacks also strike enemies beside the target for {edge} of the damage.",
    numbers: { time: seconds("Lasts", 7), atk: percent("Attack", 80), speed: percent("Attack speed", 25), edge: percent("Share beside the target", 50) },
    open(f, n) {
      f.glow(f.self, n.time);
    },
    stance: (n) => ({ time: n.time, mods: { atk: share(n.atk), speed: share(n.speed) } }),
    attack(f, n, target) {
      f.blow(target, f.atk(100), { shot: true, crit: true, blast: 1, edge: share(n.edge) });
    },
  },
  dustofdays: {
    text: "Throws her chakram, which spins where the target stands for {time}. Every half second, enemies within 1 tile of it take {damage} and attack {slow} [speed] slower.",
    numbers: { time: seconds("Lasts", 3), damage: attack("Damage", 68), slow: percent("Slow", 35) },
    open(f) {
      f.self.marks = [];
    },
    hold: (n) => n.time,
    every: () => 0.5,
    tick(f, n, index) {
      const { marks } = f.self;
      // It stays with the first target, and moves to the next enemy once that falls.
      if (!marks[0]?.alive) {
        const next = marks[0] ? f.foes(8, marks[0])[0] : f.target;
        if (!next) return;
        marks[0] = next;
        f.glow(next, n.time - index * 0.5);
      }
      for (const foe of f.foes(1, marks[0])) f.blow(foe, f.atk(n.damage), { struck: (hit) => f.buff(hit, "chakram", { speed: -share(n.slow) }, 1) });
    },
  },
  haltingfeather: {
    text: "Pins the target for {bind}. Then the feather bursts for {damage} arts damage on it and enemies beside it.",
    numbers: { bind: seconds("Stun", 1.5), damage: attack("Damage", 260) },
    hit(f, n) {
      const { target } = f;
      if (!target) return;
      f.blow(target, f.atk(100), {
        shot: true,
        struck: (foe) => {
          f.stun(foe, n.bind);
          f.glow(foe, n.bind);
          f.after(n.bind, () => f.blow(foe, f.atk(n.damage), { type: "arts", blast: 1, edge: 1, burst: true }));
        },
      });
    },
  },
  holdingshadow: {
    text: "Cuts everyone within 2 tiles for {damage} arts damage. For {time}, gains {atk} [attack] and slows whoever she hits by {slow} [speed].",
    numbers: { damage: attack("Damage", 150), time: seconds("Lasts", 6), atk: percent("Attack", 60), slow: percent("Slow", 30) },
    hit(f, n) {
      f.glow(f.self, 1.2);
      for (const foe of f.foes(2)) f.blow(foe, f.atk(n.damage), { type: "arts", burst: true });
    },
    stance: (n) => ({ time: n.time, mods: { atk: share(n.atk) } }),
    attack(f, n, target) {
      f.blow(target, f.atk(100), { crit: true, struck: (foe) => f.buff(foe, "shadow", { speed: -share(n.slow) }, 2) });
    },
  },
  questioningsnow: {
    text: "For {time}, gains 1 [range], and attacks strike up to {targets} enemies for {damage} arts damage each. Every attack makes her {speed} [speed] faster.",
    numbers: { time: seconds("Lasts", 7), targets: count("Enemies", 3), damage: attack("Damage", 115), speed: percent("Attack speed", 10) },
    open(f, n) {
      f.glow(f.self, n.time);
    },
    stance: (n) => ({ time: n.time, mods: { range: 1 } }),
    attack(f, n, target) {
      f.buff(f.self, "snow", { speed: share(n.speed) * Math.min(8, f.self.stanceAttacks + 1) }, 2.5);
      for (const foe of beside(f, target).slice(0, n.targets)) f.blow(foe, f.atk(n.damage), { type: "arts", shot: true });
    },
  },
  sternadmonishment: {
    text: "For {time}, gains {atk} [attack] and dodges {dodge} of attacks.",
    numbers: { time: seconds("Lasts", 8), atk: percent("Attack", 90), dodge: percent("Dodge", 30) },
    open(f, n) {
      f.glow(f.self, n.time);
    },
    stance: (n) => ({ time: n.time, mods: { atk: share(n.atk), dodge: share(n.dodge) } }),
  },
  exorciseevil: {
    text: "Marks the target with a talisman. After {time}, or when the target falls, it explodes for {damage} arts damage and {more} of all health the target lost meanwhile, hitting enemies within {reach} of it too. He attacks {speed} [speed] faster until then.",
    numbers: { time: grand(seconds("Fuse", 2), 0.5), damage: attack("Damage", 600), more: percent("Share of lost health", 50), reach: grand(count("Blast", 1, TILES), 6), speed: percent("Attack speed", 100) },
    hit(f, n) {
      const { target } = f;
      if (!target) return;
      const from = target.hp + target.shield;
      f.glow(target, n.time);
      let done = false;
      const burst = () => {
        if (done) return;
        done = true;
        const lost = Math.max(0, from - Math.max(0, target.hp) - target.shield);
        for (const foe of f.foes(n.reach, target)) f.blow(foe, f.atk(n.damage) + lost * share(n.more), { type: "arts", burst: true });
      };
      f.blow(target, f.atk(80), {});
      for (let part = 0.25; part < n.time; part += 0.25) f.after(part, () => !target.alive && burst());
      f.after(n.time, burst);
    },
    stance: (n) => ({ time: n.time, mods: { speed: share(n.speed) } }),
  },
  honoredguest: {
    text: "For {time}, gains 1 [range], {atk} [attack] and [armor], and dodges {dodge} of attacks. Each attack pushes back the other enemies within 1 tile.",
    numbers: { time: seconds("Lasts", 7), atk: percent("Attack and armor", 50), dodge: percent("Dodge", 35) },
    open(f, n) {
      f.glow(f.self, n.time);
    },
    stance: (n) => ({ time: n.time, mods: { range: 1, atk: share(n.atk), armor: share(n.atk), dodge: share(n.dodge) } }),
    attack(f, _, target) {
      f.blow(target, f.atk(100), { crit: true });
      for (const foe of f.foes(1)) if (foe !== target) f.push(foe, f.self, 1);
    },
  },
};
