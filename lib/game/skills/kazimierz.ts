// The skills of Kazimierz. Glory feeds each of them in a way of its own, as Souls do in TFT's Shadow Isles.
import { attack, beside, count, glory, grand, hurt, percent, power, seconds, share, SHOT, type Skill } from "./kit.ts";

export const KAZIMIERZ: Record<string, Skill> = {
  bombardment: {
    text: "Braces behind her cannon and gains a shield of {shield} of her max [health]. For {time}, her shells deal {damage} to her target and {edge} of it to enemies beside it, and slow whoever they hit by {slow} [speed] for {hold}.",
    numbers: { shield: glory(percent("Shield from max health", 25), 5, 40), time: seconds("Lasts", 4), damage: attack("Damage", 110), edge: percent("Share beside the target", 50), slow: percent("Slow", 30), hold: seconds("Slow lasts", 2) },
    open(f, n) {
      f.glow(f.self, n.time);
      f.shield(f.self, f.self.maxHp * share(n.shield));
    },
    stance: (n) => ({ time: n.time }),
    attack(f, n, target) {
      f.blow(target, f.atk(n.damage), {
        ...SHOT, blast: 1, edge: share(n.edge), struck: (foe) => f.buff(foe, "shelled", { speed: -share(n.slow) }, n.hold),
      });
    },
  },
  shadowassault: {
    text: "Gains {guard} [armor], which fades over {time}. Until then she has {atk} more [attack].",
    numbers: { guard: glory(percent("Armor", 300), 70, 560), time: seconds("Lasts", 6), atk: glory(percent("Attack", 70), 20, 160) },
    open(f, n) {
      f.glow(f.self, n.time);
      const steps = 6;
      for (let step = 0; step < steps; step++)
        f.after((step * n.time) / steps, () => f.buff(f.self, "shadowassault", { armor: share(n.guard) * (1 - step / steps) }, n.time / steps + 0.1));
    },
    stance: (n) => ({ time: n.time, mods: { atk: share(n.atk) } }),
  },
  ratswarm: {
    text: "Her rats give her a shield of {shield} of her max [health]. For {time}, she has {atk} more [attack].",
    numbers: { shield: glory(percent("Shield from max health", 40), 6, 48), time: seconds("Lasts", 6), atk: glory(percent("Attack", 75), 12, 96) },
    open(f, n) {
      f.glow(f.self, n.time);
      f.shield(f.self, f.self.maxHp * share(n.shield));
    },
    stance: (n) => ({ time: n.time, mods: { atk: share(n.atk) } }),
  },
  quickintuition: {
    text: "Strikes the target for {damage}, dodges everything for {time} and gives the nearest ally {sp} [sp].",
    numbers: { damage: glory(attack("Damage", 280), 56, 450), time: glory(seconds("Dodge", 1.25), 0.4, 3), sp: count("SP", 15) },
    hit(f, n) {
      f.glow(f.self, n.time);
      f.buff(f.self, "intuition", { dodge: 1 }, n.time);
      if (f.target) f.blow(f.target, f.atk(n.damage), { crit: true });
      const ally = f.allies().find((one) => one !== f.self);
      if (ally) f.charge(ally, n.sp);
    },
  },
  pinussylvestris: {
    text: "Cuts twice at up to {targets} enemies within 1 tile, for {damage} and a {stun} stun each time. Allies within 1 tile dodge {dodge} of attacks for {time}.",
    numbers: { targets: count("Enemies", 6), damage: glory(attack("Damage of each cut", 130), 20, 160), stun: seconds("Stun", 0.5), dodge: glory(percent("Dodge", 25), 6, 45), time: seconds("Dodge lasts", 4) },
    hits: 2,
    hit(f, n, index) {
      for (const foe of f.foes(1).slice(0, n.targets)) f.blow(foe, f.atk(n.damage), { struck: (hit) => f.stun(hit, n.stun) });
      if (index) return;
      for (const ally of f.allies(1)) {
        f.glow(ally, n.time);
        f.buff(ally, "pinus", { dodge: share(n.dodge) }, n.time);
      }
    },
  },
  flameheart: {
    text: "For {time}, gains {atk} [attack], attacks {speed} [speed] faster and dodges {dodge} of attacks.",
    numbers: { time: seconds("Lasts", 6), atk: percent("Attack", 35), speed: glory(percent("Attack speed", 45), 24, 192), dodge: glory(percent("Dodge", 40), 6, 40) },
    open(f, n) {
      f.glow(f.self, n.time);
    },
    stance: (n) => ({ time: n.time, mods: { atk: share(n.atk), speed: share(n.speed), dodge: share(n.dodge) } }),
  },
  allysupport: {
    text: "For {time}, attacks {speed} [speed] faster and can hit any enemy that is fighting one of her allies, however far away, for {damage}.",
    numbers: { time: seconds("Lasts", 6), speed: glory(percent("Attack speed", 90), 14, 110), damage: glory(attack("Damage", 110), 8, 60) },
    open(f, n) {
      f.glow(f.self, n.time);
    },
    stance: (n) => ({ time: n.time, mods: { range: 8, speed: share(n.speed) } }),
    attack(f, n, target) {
      const held = (foe: typeof target) => f.allies(1, foe).some((ally) => ally !== f.self);
      f.blow(held(target) ? target : (f.foes().find(held) ?? target), f.atk(n.damage), SHOT);
    },
  },
  feathershine: {
    text: "For {time}, she reaches across the whole battlefield and her arrows deal {damage} to the furthest enemy, and {far} more to enemies over 4 tiles away.",
    numbers: { time: seconds("Lasts", 6), damage: attack("Damage", 222), far: glory(percent("From afar", 40), 18, 150) },
    open(f, n) {
      f.glow(f.self, n.time);
    },
    stance: (n) => ({ time: n.time, mods: { range: 10 } }),
    attack(f, n, target) {
      const prey = f.foes().at(-1) ?? target;
      f.blow(prey, f.atk(n.damage) * (f.far(f.self, prey) > 4 ? 1 + share(n.far) : 1), SHOT);
    },
  },
  surging: {
    text: "Strikes the target for {damage} and heals the most injured ally within 2 tiles for {heal}.",
    numbers: { damage: glory(attack("Damage", 290), 24, 192), heal: glory(power("Healing", 190), 28, 224) },
    hit(f, n) {
      if (f.target) f.blow(f.target, f.atk(n.damage), { crit: true });
      f.heal(hurt(f.allies(2))[0], f.pow(n.heal));
    },
  },
  deterringradiance: {
    text: "Her light puts enemies within 1 tile to sleep for {sleep}. For {time}, she has {atk} more [attack] and heals allies within 2 tiles for {heal} each second.",
    numbers: { sleep: glory(seconds("Sleep", 1.5), 0.1, 0.8), time: seconds("Lasts", 6), atk: percent("Attack", 60), heal: glory(power("Healing each second", 22), 3, 24) },
    open(f, n) {
      f.glow(f.self, n.time);
      for (const foe of f.foes(1)) f.stun(foe, n.sleep);
      for (let second = 1; second <= n.time; second++)
        f.after(second, () => f.self.alive && f.allies(2).forEach((ally) => f.heal(ally, f.pow(n.heal))));
    },
    stance: (n) => ({ time: n.time, mods: { atk: share(n.atk) } }),
  },
  divineavatar: {
    text: "For {time}, gains {guard} [armor]. Attacks deal {damage}, heal her for {own} of her max [health], and heal the most injured other ally within 2 tiles for {heal}.",
    numbers: { time: seconds("Lasts", 7), guard: percent("Armor", 100), damage: attack("Damage", 110), own: glory(percent("Own healing", 5), 1, 8), heal: glory(power("Healing", 90), 15, 120) },
    open(f, n) {
      f.glow(f.self, n.time);
    },
    stance: (n) => ({ time: n.time, mods: { armor: share(n.guard) } }),
    attack(f, n, target) {
      f.blow(target, f.atk(n.damage), { crit: true });
      f.heal(f.self, f.self.maxHp * share(n.own));
      f.heal(hurt(f.allies(2).filter((ally) => ally !== f.self))[0], f.pow(n.heal));
    },
  },
  flamingedge: {
    text: "For {time}, gains 1 [range] and {atk} [attack], and attacks {speed} [speed] faster.",
    numbers: { time: seconds("Lasts", 8), atk: glory(percent("Attack", 55), 12, 90), speed: glory(percent("Attack speed", 45), 8, 60) },
    open(f, n) {
      f.glow(f.self, n.time);
    },
    stance: (n) => ({ time: n.time, mods: { range: 1, atk: share(n.atk), speed: share(n.speed) } }),
    attack(f, _, target) {
      f.blow(target, f.atk(100), { crit: true });
    },
  },
  nightscouring: {
    text: "For {time}, gains {atk} [attack] and a shield of {shield} of her max [health].",
    numbers: { time: seconds("Lasts", 6), atk: glory(percent("Attack", 110), 10, 80), shield: glory(percent("Shield from max health", 30), 3, 24) },
    open(f, n) {
      f.glow(f.self, n.time);
      f.shield(f.self, f.self.maxHp * share(n.shield));
    },
    stance: (n) => ({ time: n.time, mods: { atk: share(n.atk) } }),
  },
  blazingsun: {
    text: "Drives the Blazing Sun into the ground: enemies within {near} tiles take {burst} true damage and are stunned for {stun}. She gains a shield of {shield} of her max [health], and {guard} [armor] for {time}.",
    numbers: { near: count("Reach", 2), burst: glory(attack("Sun damage", 105), 20, 160), stun: grand(seconds("Stun", 1.5), 3), shield: glory(percent("Shield from max health", 24), 4, 32), guard: grand(percent("Armor", 60), 200), time: grand(seconds("Lasts", 7), 12) },
    open(f, n) {
      f.glow(f.self, n.time);
      f.summon(n.time);
      f.shield(f.self, f.self.maxHp * share(n.shield));
      for (const foe of f.foes(n.near)) f.blow(foe, f.atk(n.burst), { type: "true", burst: true, struck: (hit) => f.stun(hit, n.stun) });
    },
    stance: (n) => ({ time: n.time, mods: { armor: share(n.guard) } }),
  },
  unvoicedanger: {
    text: "For {time}, gains {guard} [armor], and attacks deal {damage}.",
    numbers: { time: seconds("Lasts", 7), guard: percent("Armor", 60), damage: glory(attack("Damage", 200), 24, 190) },
    open(f, n) {
      f.glow(f.self, n.time);
    },
    stance: (n) => ({ time: n.time, mods: { armor: share(n.guard) } }),
    attack(f, n, target) {
      f.blow(target, f.atk(n.damage), { crit: true });
    },
  },
  unresolvedsorrow: {
    text: "For {time}, gains 1 [range] and strikes twice with each attack, for {damage} each time.",
    numbers: { time: seconds("Lasts", 6), damage: glory(attack("Damage of each strike", 135), 16, 130) },
    blows: 2,
    open(f, n) {
      f.glow(f.self, n.time);
    },
    stance: (n) => ({ time: n.time, mods: { range: 1 } }),
    attack(f, n, target) {
      f.blow(target, f.atk(n.damage), { crit: true });
    },
  },
  unbrilliantglory: {
    text: "For {time}, gains {reach} [range]. Each attack cuts up to {targets} enemies for {damage} arts damage and {pure} true damage.",
    numbers: { time: seconds("Lasts", 6), reach: count("Reach", 2), targets: glory(count("Enemies", 5), 0.5, 3), damage: power("Damage", 90), pure: glory(power("True damage", 15), 7, 60) },
    open(f, n) {
      f.glow(f.self, n.time);
    },
    stance: (n) => ({ time: n.time, mods: { range: n.reach } }),
    attack(f, n, target) {
      for (const foe of beside(f, target).slice(0, n.targets)) {
        f.blow(foe, f.pow(n.damage), { type: "arts", crit: true });
        f.blow(foe, f.pow(n.pure), { type: "true", quiet: true });
      }
    },
  },
};
