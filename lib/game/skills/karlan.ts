// The skills of Karlan.
import { ARTS, attack, beside, count, isTank, percent, power, seconds, share, type Skill } from "./kit.ts";

export const KARLAN: Record<string, Skill> = {
  truesilver: {
    text: "For {time}, gains 1 [range] and cuts up to {targets} enemies at once for {damage} each, but loses {guard} [armor].",
    numbers: { time: seconds("Lasts", 5), targets: count("Enemies", 6), damage: attack("Damage", 135), guard: percent("Armor lost", 40) },
    stance: (n) => ({ time: n.time, mods: { range: 1, armor: -share(n.guard) } }),
    attack(f, n, target) {
      for (const foe of beside(f, target).slice(0, n.targets)) f.blow(foe, f.atk(n.damage), { crit: true });
    },
  },
  bindingchains: {
    text: "Hooks up to {targets} enemies within 3 tiles and drags them to her, for {damage} true damage and a {stun} stun.",
    numbers: { targets: count("Enemies", 3), damage: attack("Damage", 90), stun: seconds("Stun", 1) },
    hit(f, n) {
      for (const foe of f.foes(3).slice(0, n.targets))
        f.blow(foe, f.atk(n.damage), {
          type: "true",
          struck: (hit) => {
            f.pull(hit, f.self, 2);
            f.stun(hit, n.stun);
          },
        });
    },
  },
  deterrent: {
    text: "Rings her bell for {time}. Enemies within range lose {armor} [armor] and {resist} [resist], and take {damage} arts damage each second.",
    numbers: { time: seconds("Lasts", 4), armor: percent("Armor lost", 50), resist: percent("Resistance lost", 30), damage: power("Damage", 70) },
    open(f, n) {
      f.glow(f.self, n.time);
    },
    hold: (n) => n.time,
    every: () => 1,
    tick(f, n) {
      for (const foe of f.foes(f.self.range)) {
        f.buff(foe, "deterrent", { armor: -share(n.armor), resist: -share(n.resist) }, 3);
        f.blow(foe, f.pow(n.damage), { type: "arts" });
      }
    },
  },
  zeropoint: {
    text: "Deals {damage} arts damage to every enemy within range and chills them: {slow} [speed] slower for {time}. Enemies already chilled freeze for {freeze}.",
    numbers: { damage: power("Damage", 75), slow: percent("Slow", 30), time: seconds("Chill", 8), freeze: seconds("Freeze", 1.25) },
    hit(f, n) {
      for (const foe of f.foes(f.self.range))
        f.blow(foe, f.pow(n.damage), {
          ...ARTS,
          struck: (hit) => {
            if (f.left(hit, "cold") > 0) f.stun(hit, n.freeze);
            f.buff(hit, "cold", { speed: -share(n.slow) }, n.time);
          },
        });
    },
  },
  pureforce: {
    text: "Gains a shield of {shield} of her max [health], and gives one of {guard} to the nearest ally who is no tank. Then slashes twice at everyone within 1 tile, for {damage} each time.",
    numbers: { shield: percent("Shield from max health", 18), guard: percent("Ally's shield from her max health", 8), damage: attack("Damage of each slash", 40) },
    open(f, n) {
      f.shield(f.self, f.self.maxHp * share(n.shield));
      const ward = f.allies().find((ally) => ally !== f.self && !ally.npc && !isTank(ally));
      if (ward) f.shield(ward, f.self.maxHp * share(n.guard));
    },
    hits: 2,
    hit(f, n) {
      for (const foe of f.foes(1)) f.blow(foe, f.atk(n.damage));
    },
  },
  powerstrike: {
    text: "Sends a wave of cold steel through the target for {damage}, and {edge} of it to enemies beside it.",
    numbers: { damage: attack("Damage", 330), edge: percent("Share beside the target", 50) },
    hit(f, n) {
      if (f.target) f.blow(f.target, f.atk(n.damage), { shot: true, crit: true, blast: 1, edge: share(n.edge) });
    },
  },
  survival: {
    text: "For {time}, gains {guard} [armor] and {atk} [attack], and recovers {heal} of his max [health] each second.",
    numbers: { time: seconds("Lasts", 7), guard: percent("Armor", 80), atk: percent("Attack", 40), heal: percent("Healing", 5) },
    open(f, n) {
      f.glow(f.self, n.time);
      for (let second = 1; second <= n.time; second++) f.after(second, () => f.heal(f.self, f.self.maxHp * share(n.heal)));
    },
    stance: (n) => ({ time: n.time, mods: { armor: share(n.guard), atk: share(n.atk) } }),
  },
  chainhook: {
    text: "Hooks the furthest enemy within 3 tiles for {damage} arts damage, drags it to her and stuns it for {stun}.",
    numbers: { damage: attack("Damage", 330), stun: seconds("Stun", 1.25) },
    hit(f, n) {
      const prey = f.foes(3).at(-1) ?? f.target;
      if (prey)
        f.blow(prey, f.atk(n.damage), {
          type: "arts",
          struck: (foe) => {
            f.pull(foe, f.self, 3);
            f.stun(foe, n.stun);
          },
        });
    },
  },
  echolocation: {
    text: "Rings her bell for {time}. Enemies within range attack {slow} [speed] slower, and every half second {targets} of them take {damage} arts damage.",
    numbers: { time: seconds("Lasts", 4), slow: percent("Slow", 45), targets: count("Enemies", 2), damage: power("Damage", 30) },
    open(f, n) {
      f.glow(f.self, n.time);
    },
    hold: (n) => n.time,
    every: () => 0.5,
    tick(f, n) {
      const near = f.foes(f.self.range);
      for (const foe of near) f.buff(foe, "echo", { speed: -share(n.slow) }, 2);
      for (const foe of near.slice(0, n.targets)) f.blow(foe, f.pow(n.damage), { type: "arts" });
    },
  },
  cogitation: {
    text: "Casts twice at once: each deals {damage} arts damage to the target and chills it, {slow} [speed] slower for {time}. A target already chilled freezes for {freeze}.",
    numbers: { damage: power("Damage of each", 75), slow: percent("Slow", 30), time: seconds("Chill", 8), freeze: seconds("Freeze", 1.25) },
    hits: 2,
    hit(f, n) {
      if (!f.target) return;
      f.blow(f.target, f.pow(n.damage), {
        ...ARTS,
        struck: (foe) => {
          if (f.left(foe, "cold") > 0) f.stun(foe, n.freeze);
          f.buff(foe, "cold", { speed: -share(n.slow) }, n.time);
        },
      });
    },
  },
  hypothermia: {
    text: "For {time}, casts at 2 enemies {shots} times for {damage} arts damage each and chills them, {slow} [speed] slower. Then every chilled enemy within range takes {burst} arts damage and freezes for {freeze}.",
    numbers: { time: seconds("Lasts", 2.4), shots: count("Times", 4), damage: power("Damage", 25), slow: percent("Slow", 30), burst: power("Last damage", 60), freeze: seconds("Freeze", 0.5) },
    open(f, n) {
      f.glow(f.self, n.time + 0.5);
    },
    hold: (n) => n.time,
    every: (n) => n.time / n.shots,
    tick(f, n) {
      if (!f.target) return;
      for (const foe of beside(f, f.target).slice(0, 2))
        f.blow(foe, f.pow(n.damage), { ...ARTS, struck: (hit) => f.buff(hit, "cold", { speed: -share(n.slow) }, 6) });
    },
    hit(f, n) {
      for (const foe of f.foes(f.self.range + 1))
        if (f.left(foe, "cold") > 0) f.blow(foe, f.pow(n.burst), { type: "arts", burst: true, struck: (hit) => f.stun(hit, n.freeze) });
    },
  },
  derision: {
    text: "Cuts {cuts} times at up to {targets} enemies within 1 tile, for {damage} each time.",
    numbers: { cuts: count("Cuts", 8), targets: count("Enemies", 6), damage: attack("Damage of each cut", 50) },
    hits: 8,
    hit(f, n, index) {
      if (index < n.cuts) for (const foe of f.foes(1).slice(0, n.targets)) f.blow(foe, f.atk(n.damage));
    },
  },
  returntosilence: {
    text: "Cuts {cuts} times over {time} at everyone within 1 tile for {damage} each, dragging in enemies within 2 tiles. Then one last cut deals {last}.",
    numbers: { cuts: count("Cuts", 7), time: seconds("Lasts", 2.4), damage: attack("Damage of each cut", 42), last: attack("Last cut", 145) },
    hold: (n) => n.time,
    every: (n) => n.time / n.cuts,
    tick(f, n, index) {
      if (index % 2 === 0) for (const foe of f.foes(2)) f.pull(foe, f.self, 1);
      for (const foe of f.foes(1)) f.blow(foe, f.atk(n.damage));
    },
    hit(f, n) {
      for (const foe of f.foes(1)) f.blow(foe, f.atk(n.last), { burst: true });
    },
  },
};
