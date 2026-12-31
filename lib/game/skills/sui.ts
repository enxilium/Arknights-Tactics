// The skills of Sui.
import { ARTS, attack, beside, chain, count, grand, hurt, percent, power, seconds, share, type Skill } from "./kit.ts";

export const SUI: Record<string, Skill> = {
  samsara: {
    text: "Gains a shield of {shield} of her max [health]. For {time}, each attack also heals the most injured ally within 3 tiles for {heal}. Allies within 2 tiles gain {atk} [attack] and attack {speed} [speed] faster.",
    numbers: { shield: percent("Shield from max health", 14), time: seconds("Lasts", 6), heal: power("Healing", 75), atk: grand(percent("Attack", 15), 200), speed: grand(percent("Attack speed", 15), 100) },
    open(f, n) {
      f.glow(f.self, 1.8);
      f.shield(f.self, f.self.maxHp * share(n.shield));
      for (const ally of f.allies(2)) f.buff(ally, "samsara", { atk: share(n.atk), speed: share(n.speed) }, n.time);
    },
    stance: (n) => ({ time: n.time }),
    attack(f, n, target) {
      f.blow(target, f.atk(100), { crit: true });
      f.heal(hurt(f.allies(3))[0], f.pow(n.heal));
    },
  },
  imageoverform: {
    text: "For {time}, paints with broader strokes: each attack deals {damage} arts damage, and {edge} of it up to 2 tiles around its target.",
    numbers: { time: seconds("Lasts", 6), damage: power("Damage", 125), edge: percent("Share around the target", 55) },
    open(f, n) {
      f.summon(n.time);
    },
    stance: (n) => ({ time: n.time }),
    attack(f, n, target) {
      f.blow(target, f.pow(n.damage), { ...ARTS, blast: 2, edge: share(n.edge) });
    },
  },
  copperseal: {
    text: "Gains a shield of {shield} of her max [health]. Stops attacking for {time} and gains {guard} [armor]. Whoever attacks her takes {damage} arts damage and gains no [sp] for {seal}.",
    numbers: { shield: percent("Shield from max health", 20), time: seconds("Lasts", 3), guard: percent("Armor", 60), damage: power("Damage", 20), seal: seconds("No SP", 1) },
    open(f, n) {
      f.glow(f.self, n.time);
      f.shield(f.self, f.self.maxHp * share(n.shield));
      f.buff(f.self, "seal", { armor: share(n.guard) }, n.time + 1);
    },
    hold: (n) => n.time,
    struck(f, n, attacker) {
      f.blow(attacker, f.pow(n.damage), { type: "arts", struck: (foe) => f.silence(foe, n.seal) });
    },
  },
  calamity: {
    text: "Places {pieces} pieces under different enemies within 4 tiles. Each deals {damage} arts damage, and {edge} of it beside it.",
    numbers: { pieces: count("Pieces", 5), damage: attack("Damage", 250), edge: percent("Share beside a piece", 40) },
    hit(f, n) {
      f.foes(4).slice(0, n.pieces).forEach((foe, index) =>
        f.after(index * 0.12, () => f.blow(foe, f.atk(n.damage), { type: "arts", blast: 1, edge: share(n.edge) })));
    },
  },
  anatta: {
    text: "Strikes the target and everyone beside it for {damage}. From use {uses} on, he strikes twice, and his attacks gain 1 [range] and hit twice for the rest of the fight.",
    numbers: { damage: attack("Damage", 230), uses: count("Uses to awaken", 2) },
    hit(f, n) {
      const strike = () => f.target && f.blow(f.target, f.atk(n.damage), { blast: 1, edge: 1 });
      strike();
      if (f.uses >= n.uses) f.after(0.2, strike);
    },
    stance: (n, uses) => (uses === n.uses ? { time: Infinity, mods: { range: 1 } } : null),
    attack(f, _, target) {
      f.blow(target, f.atk(100), { crit: true });
      f.after(0.12, () => f.blow(target, f.atk(100), { crit: true }));
    },
  },
  melodies: {
    text: "Deals {damage} arts damage to {targets} enemies and binds them, stunned, for {bind}.",
    numbers: { damage: power("Damage", 115), targets: grand(count("Enemies", 2), 8), bind: grand(seconds("Bind", 1.25), 4) },
    open(f, n) {
      f.summon(n.bind + 2);
    },
    hit(f, n) {
      if (!f.target) return;
      for (const foe of beside(f, f.target).slice(0, n.targets))
        f.blow(foe, f.pow(n.damage), { ...ARTS, struck: (hit) => f.stun(hit, n.bind) });
    },
  },
  gifts: {
    text: "Pulls enemies within 2 tiles to him and deals {burst} arts damage to each. For {time}, gains {hp} max [health].",
    numbers: { burst: attack("Damage", 80), time: seconds("Lasts", 6), hp: percent("Max health", 30) },
    open(f, n) {
      f.glow(f.self, 1.8);
      for (const foe of f.foes(2)) {
        f.pull(foe, f.self, 1);
        f.blow(foe, f.atk(n.burst), { type: "arts" });
      }
    },
    stance: (n) => ({ time: n.time, mods: { hp: share(n.hp) } }),
  },
  blessings: {
    text: "Slashes seven times, hitting up to 3 enemies within 1 tile for {damage} each time. The last slash deals double and stuns for {stun}. Every slash gives him a {shield} shield.",
    numbers: { damage: attack("Damage of each slash", 34), stun: seconds("Stun", 1.25), shield: power("Shield", 12) },
    hits: 7,
    hit(f, n, _, last) {
      if (!f.target) return;
      for (const foe of beside(f, f.target, 1).slice(0, 3))
        f.blow(foe, f.atk(n.damage) * (last ? 2 : 1), { struck: (hit) => last && f.stun(hit, n.stun) });
      f.shield(f.self, f.pow(n.shield));
    },
  },
  thunderclap: {
    text: "For {time}, attacks become lightning that leaps through {targets} enemies for {damage} arts damage each.",
    numbers: { time: seconds("Lasts", 5), targets: count("Enemies", 4), damage: power("Damage", 72) },
    stance: (n) => ({ time: n.time }),
    attack(f, n, target) {
      chain(f, target, n.targets, 2, (foe, from, next) => f.blow(foe, f.pow(n.damage), { ...ARTS, from, then: next }));
    },
  },
  verdantwisdom: {
    text: "Strikes the target for {damage} and heals the {allies} most injured allies for {heal}. Those below half health get half as much again.",
    numbers: { damage: attack("Damage", 115), allies: count("Allies", 2), heal: power("Healing", 115) },
    hit(f, n) {
      if (f.target) f.blow(f.target, f.atk(n.damage));
      for (const ally of hurt(f.allies()).slice(0, n.allies)) f.heal(ally, f.pow(n.heal) * (ally.hp < ally.maxHp / 2 ? 1.5 : 1));
    },
  },
  harvest: {
    text: "Stops fighting for {time} and gains {guard} [armor]. Each attack instead heals the {allies} most injured allies within 3 tiles for {heal}.",
    numbers: { time: seconds("Lasts", 6), guard: percent("Armor", 45), allies: count("Allies", 2), heal: power("Healing", 85) },
    open(f, n) {
      f.glow(f.self, n.time);
    },
    stance: (n) => ({ time: n.time, mods: { armor: share(n.guard) } }),
    attack(f, n) {
      for (const ally of hurt(f.allies(3)).slice(0, n.allies)) f.heal(ally, f.pow(n.heal));
    },
  },
  transcendental: {
    text: "One great stroke of the brush deals {damage} arts damage to the target, and {edge} of it up to 2 tiles around it.",
    numbers: { damage: power("Damage", 185), edge: percent("Share around the target", 65) },
    hit(f, n) {
      if (f.target) f.blow(f.target, f.pow(n.damage), { type: "arts", blast: 2, edge: share(n.edge) });
    },
  },
  flowingink: {
    text: "Lets the ink flow for {time}: {beats} times, every enemy within range takes {damage} arts damage. Enemies below half health take {more} more.",
    numbers: { time: seconds("Lasts", 3.2), beats: count("Times", 5), damage: power("Damage", 50), more: percent("More damage", 30) },
    open(f, n) {
      f.glow(f.self, n.time + 0.3);
    },
    hold: (n) => n.time,
    every: (n) => n.time / n.beats,
    tick(f, n) {
      for (const foe of f.foes(f.self.range)) f.blow(foe, f.pow(n.damage) * (foe.hp < foe.maxHp / 2 ? 1 + share(n.more) : 1), { type: "arts" });
    },
  },
  tinburning: {
    text: "For {time}, gains {guard} [armor], and attacks deal {damage} arts damage.",
    numbers: { time: seconds("Lasts", 7), guard: percent("Armor", 90), damage: attack("Damage", 190) },
    open(f) {
      f.glow(f.self, 1.2);
    },
    stance: (n) => ({ time: n.time, mods: { armor: share(n.guard) } }),
    attack(f, n, target) {
      f.blow(target, f.atk(n.damage), { type: "arts", crit: true });
    },
  },
  irondefense: {
    text: "For {time}, she and allies within 2 tiles gain {guard} [armor] and a {shield} shield, and her attacks deal {damage}.",
    numbers: { time: seconds("Lasts", 6), guard: percent("Armor", 45), shield: power("Shield", 70), damage: attack("Damage", 150) },
    open(f, n) {
      for (const ally of f.allies(2)) {
        f.shield(ally, f.pow(n.shield));
        f.buff(ally, "iron", { armor: share(n.guard) }, n.time);
      }
      f.glow(f.self, n.time);
    },
    stance: (n) => ({ time: n.time }),
    attack(f, n, target) {
      f.blow(target, f.atk(n.damage), { crit: true });
    },
  },
  momentum: {
    text: "Places {pieces} pieces under different enemies within 3 tiles. Each burns its target for {damage} arts damage every second for {time}, and slows it by {slow} [speed].",
    numbers: { pieces: count("Pieces", 3), damage: attack("Damage each second", 110), time: seconds("Lasts", 5), slow: percent("Slow", 40) },
    hit(f, n) {
      for (const foe of f.foes(3).slice(0, n.pieces)) {
        f.glow(foe, n.time);
        f.buff(foe, "piece", { speed: -share(n.slow) }, n.time);
        f.blow(foe, f.atk(n.damage), { type: "arts" });
        for (let second = 1; second < n.time; second++) f.after(second, () => f.blow(foe, f.atk(n.damage), { type: "arts", quiet: true }));
      }
    },
  },
  linkedstars: {
    text: "Links two pieces, one under the target and one under the enemy furthest from it within 4 tiles. Both, and everyone beside them, take {damage} arts damage and are slowed by {slow} [speed] for {time}.",
    numbers: { damage: attack("Damage", 240), slow: percent("Slow", 40), time: seconds("Slow lasts", 4) },
    hit(f, n) {
      const { target } = f;
      if (!target) return;
      const ends = [...new Set([target, f.foes(4, target).at(-1) ?? target])];
      f.link(ends[0], ends[ends.length - 1]);
      for (const foe of new Set(ends.flatMap((end) => f.foes(1, end))))
        f.blow(foe, f.atk(n.damage) * (ends.length < 2 ? 1.6 : 1), {
          type: "arts", from: ends[0], struck: (hit) => f.buff(hit, "piece", { speed: -share(n.slow) }, n.time),
        });
    },
  },
  abundant: {
    text: "Strikes the target for {damage}. Every {charges} uses, he strikes that many times.",
    numbers: { damage: attack("Damage", 460), charges: count("Uses", 3) },
    hit(f, n) {
      const { target } = f;
      if (!target) return;
      const full = f.uses % n.charges === 0;
      for (let blow = 0; blow < (full ? n.charges : 1); blow++)
        f.after(blow * 0.15, () => f.blow(target, f.atk(n.damage), full ? { burst: true } : {}));
    },
  },
  whisk: {
    text: "Sweeps up to {targets} enemies within 1 tile off their feet for {damage}, stunning them for {lift}, and brings them down for {fall} more.",
    numbers: { targets: count("Enemies", 4), damage: attack("Damage", 90), lift: seconds("Stun", 0.75), fall: attack("Damage of the fall", 125) },
    open(f, n) {
      f.after(0.25, () => {
        for (const foe of f.foes(1).slice(0, n.targets)) f.blow(foe, f.atk(n.damage), { struck: (hit) => f.stun(hit, n.lift) });
      });
    },
    hit(f, n) {
      for (const foe of f.foes(1).slice(0, n.targets)) f.blow(foe, f.atk(n.fall), { crit: true });
    },
  },
  sipsofwine: {
    text: "Tranquility joins her for {time}. She gains {atk} [attack] and attacks {speed} [speed] faster, and with each attack the dragon strikes an enemy for {damage} arts damage.",
    numbers: { time: seconds("Lasts", 6), atk: percent("Attack", 25), speed: percent("Attack speed", 25), damage: power("Dragon's damage", 60) },
    open(f, n) {
      f.summon(n.time);
      f.glow(f.self, 1.2);
    },
    stance: (n) => ({ time: n.time, mods: { atk: share(n.atk), speed: share(n.speed) } }),
    attack(f, n, target) {
      f.blow(target, f.pow(100), ARTS);
      const prey = f.pick(f.foes(f.self.range)) ?? target;
      f.after(0.15, () => f.blow(prey, f.pow(n.damage), { type: "arts", burst: true }));
    },
  },
  remainoneself: {
    text: "Thearchy joins her for {time}. She gains {bonus} [attack] and [armor]. Every half second the dragon burns the {targets} nearest enemies for {burn} arts damage.",
    numbers: { time: seconds("Lasts", 6), bonus: percent("Attack and armor", 15), targets: count("Enemies", 3), burn: power("Dragon's damage", 10) },
    open(f, n) {
      f.summon(n.time);
      f.glow(f.self, n.time);
      for (let beat = 1; beat <= n.time * 2; beat++)
        f.after(beat / 2, () => {
          for (const foe of f.foes().slice(0, n.targets)) f.blow(foe, f.pow(n.burn), { type: "arts", quiet: true });
        });
    },
    stance: (n) => ({ time: n.time, mods: { atk: share(n.bonus), armor: share(n.bonus) } }),
    attack(f, _, target) {
      f.blow(target, f.pow(100), ARTS);
    },
  },
  todayshost: {
    text: "For {time}, gains {hp} max [health] and {guard} [armor]. Whoever attacks him is burned for {burn} arts damage.",
    numbers: { time: seconds("Lasts", 6), hp: percent("Max health", 15), guard: percent("Armor", 30), burn: attack("Burn", 40) },
    open(f, n) {
      f.glow(f.self, n.time);
    },
    stance: (n) => ({ time: n.time, mods: { hp: share(n.hp), armor: share(n.guard) } }),
    struck(f, n, attacker) {
      f.blow(attacker, f.atk(n.burn), { type: "arts" });
    },
  },
  stovespalm: {
    text: "Raises a wall of fire: enemies within 2 tiles take {burst} arts damage, and {frail} more from arts for {time}. In that time he gains {hp} max [health] and {bonus} [attack] and [armor].",
    numbers: { burst: power("Damage", 75), frail: percent("More arts damage", 25), time: seconds("Lasts", 6), hp: percent("Max health", 15), bonus: percent("Attack and armor", 25) },
    hit(f, n) {
      f.glow(f.self, n.time);
      for (const foe of f.foes(2))
        f.blow(foe, f.pow(n.burst), { type: "arts", struck: (hit) => f.buff(hit, "stove", { artsTaken: share(n.frail) }, n.time) });
    },
    stance: (n) => ({ time: n.time, mods: { hp: share(n.hp), atk: share(n.bonus), armor: share(n.bonus) } }),
  },
  fiendslayer: {
    text: "Strikes the target for {damage}, twice if he is below {first} health, and three times below {second}.",
    numbers: { damage: attack("Damage", 185), first: percent("Health for a second strike", 80), second: percent("Health for a third strike", 50) },
    hit(f, n) {
      const { target, self } = f;
      if (!target) return;
      const health = (self.hp / self.maxHp) * 100;
      const strikes = health < n.second ? 3 : health < n.first ? 2 : 1;
      for (let strike = 0; strike < strikes; strike++) f.after(strike * 0.18, () => f.blow(target, f.atk(n.damage), { crit: true }));
    },
  },
  risktaker: {
    text: "Gives up {cost} of his health for a shield of {shield} of his max [health]. For {time}, gains {atk} [attack] and hits everyone beside him.",
    numbers: { cost: percent("Health given up", 30), shield: percent("Shield", 30), time: seconds("Lasts", 6), atk: percent("Attack", 40) },
    open(f, n) {
      const { self } = f;
      self.hp = Math.max(1, self.hp * (1 - share(n.cost)));
      f.shield(self, self.maxHp * share(n.shield));
      f.glow(self, n.time);
    },
    stance: (n) => ({ time: n.time, mods: { atk: share(n.atk) } }),
    attack(f, _, target) {
      for (const foe of beside(f, target, 1)) f.blow(foe, f.atk(100), { crit: true });
    },
  },
};
