// What modules do in a fight beyond numbers that are always on, by module. Each item has its own from the moment it is
// worn. The numbers and texts are in modules.ts.
import { AURA_RANGE, STEP, type DamageKind, type Fighter, type Move } from "./combat.ts";
import type { Mods } from "./skills/kit.ts";
import type { TraitField } from "./trait-kit.ts";

/** `raw` is after a crit and before armor. `by` tells an ability from an attack, also for the attacks of its stance. */
/** `saved` is whether the target would have fallen to it, and did not. */
export type Hit = { raw: number; dealt: number; type: DamageKind; via: Move; by: Move; crit: boolean; saved: boolean };

/** Nothing here answers to what modules and traits deal themselves. */
export type ModuleHooks = {
  /** Runs this often, in seconds, counted from when the module was put on. */
  every?: number;
  tick?(): void;
  /** Extra damage dealt, and how much less is taken, as shares. */
  more?(target: Fighter, by: Move): number;
  less?(source: Fighter): number;
  /** The first strike of each attack. */
  attacked?(target: Fighter): void;
  /** The holder used its ability: its first effect is about to come. */
  used?(): void;
  /** An enemy did. */
  provoked?(foe: Fighter): void;
  /** The clip of its ability is over. */
  done?(): void;
  /** The holder landed an attack or ability, or lost health or shield to one. */
  hit?(target: Fighter, hit: Hit): void;
  struck?(source: Fighter, dealt: number): void;
  /** Someone fell, on either side. Also runs after the holder has fallen itself. */
  fell?(who: Fighter, by: Fighter): void;
  /** The share of health it returns with instead of falling. 0 lets it fall. */
  saves?(by: Fighter): number;
};

/** What a module can see and do on behalf of its holder. The fight provides it. */
export type ModuleField = Pick<TraitField, "allies" | "foes" | "chance" | "pick" | "far" | "hurt" | "heal" | "shield" | "after"> & {
  me: Fighter;
  /** False if it was put on in the middle of the fight. */
  opening: boolean;
  /** Seconds since the fight began. */
  now(): number;
  /** Named for this item alone, and gone with it. */
  buff(target: Fighter, name: string, mods: Mods, seconds: number): void;
  /** Sets someone on fire with the module's `burn`, `cut` and `time`. */
  burn(target: Fighter): void;
  /** Gives the holder SP, also while it uses its ability. A share is one of its whole bar. */
  sp(amount: number): void;
  refund(share: number): void;
  /** Someone falls at once, unless something keeps it from falling. */
  finish(target: Fighter): void;
};

type Code = (f: ModuleField, n: Record<string, number>) => ModuleHooks;

/** The rest of the fight. */
const LASTING = Infinity;

/** Adds up for the rest of the fight, up to so many times. */
function stacks(f: ModuleField, name: string, mods: (count: number) => Mods, most = LASTING) {
  let count = 0;
  return () => {
    if (count < most) f.buff(f.me, name, mods(++count), LASTING);
    return count;
  };
}

const coil = (f: ModuleField, gain: number) => stacks(f, "coil", (count) => ({ speed: gain * count }));

/** Answers once, to the first blow that leaves the holder below a share of its health. */
function below(f: ModuleField, share: number, run: () => void): ModuleHooks {
  let done = false;
  return {
    struck() {
      if (done || f.me.hp >= f.me.maxHp * share) return;
      done = true;
      run();
    },
  };
}

/** A shield, or a moment in which nothing hurts, for whoever is about to fall. */
const ward: Code = (f, n) => below(f, n.below, () => f.shield(f.me, f.me.maxHp * n.ward));
const untouched: Code = (f, n) => below(f, n.below, () => f.buff(f.me, "untouched", { immune: true }, n.time));

/** Whoever is hurt loses armor or resistance for a while. */
const thins = (key: "thinArmor" | "thinResist"): Code => (f, n) => ({ hit: (target) => f.buff(target, key, { [key]: n.thin }, n.time) });

/** Grows with every attack made and every blow taken. `full` is what it brings besides once it is full. */
function momentum(f: ModuleField, n: Record<string, number>, full: Mods = {}): ModuleHooks {
  const grow = stacks(f, "momentum", (count) => ({ atk: n.gain * count, ...(count === n.most ? full : {}) }), n.most);
  return { attacked: () => void grow(), struck: () => void grow() };
}

const nearby = (f: ModuleField, centre = f.me) => f.foes().filter((foe) => f.far(centre, foe) <= AURA_RANGE);
/** Living enemies but for one, those closest to a place first. */
const others = (f: ModuleField, from: Fighter, but: Fighter) =>
  f.foes().filter((foe) => foe !== but).sort((a, b) => f.far(from, a) - f.far(from, b));

const burns: Code = (f) => ({ hit: (target) => f.burn(target) });

export const MODULE_CODE: Record<string, Code> = {
  // Tank
  "ion-emitter": (f, n) => ({
    // A moment later, so that no one falls in the middle of what they are doing.
    provoked: (foe) => void (f.far(f.me, foe) <= AURA_RANGE && f.after(0, () => f.hurt(f.me, foe, foe.maxSp * n.shock, "arts"))),
  }),
  "opening-guard": ward,
  "impact-damper": (f, n) => ({ less: () => (f.me.hp > f.me.maxHp / 2 ? n.high : n.less) }),
  "bastion-frame": (f, n) => {
    let before = 0;
    return {
      every: STEP,
      tick() {
        const count = f.foes().filter(({ target }) => target === f.me.id).length;
        if (count !== before) f.buff(f.me, "crowd", { points: n.points * count }, LASTING);
        before = count;
      },
    };
  },
  "slag-heart": (f, n) => ({
    every: n.every,
    tick() {
      const foes = nearby(f);
      const cold = foes.filter(({ fire }) => !fire);
      const target = f.pick(cold.length ? cold : foes);
      if (target) f.burn(target);
    },
  }),
  "dampening-field": (f, n) => {
    if (f.opening) f.buff(f.me, "field", { points: n.points }, n.time);
    return {};
  },
  // Fighter and assassin
  "phase-plate": untouched,
  "siphon-guard": ward,
  "last-stand-rig": (f, n) => below(f, n.below, () => f.buff(f.me, "stand", { hp: n.health, attack: n.might }, LASTING)),
  "coin-toss": (f, n) => {
    const heads = f.chance(0.5);
    f.buff(f.me, "toss", { atk: n.might * (heads ? 2 : 1), drain: n.heal * (heads ? 1 : 2) }, LASTING);
    return {};
  },
  "clear-signal": (f, n) => {
    if (!f.opening) return {};
    f.buff(f.me, "clear", { steady: true }, n.time);
    return { every: n.every, tick: stacks(f, "signal", (count) => ({ speed: n.gain * count }), Math.ceil(n.time / n.every) - 1) };
  },
  "breaker-arm": (f, n) => {
    let count = 0;
    let until = 0;
    return {
      more: () => (f.now() < until ? n.gain * count : 0),
      hit(_, { crit }) {
        if (!crit) return;
        count = Math.min(n.most, f.now() < until ? count + 1 : 1);
        until = f.now() + n.time;
      },
    };
  },
  "momentum-rig": (f, n) => momentum(f, n, { points: n.points }),
  afterburner: (f, n) => ({ done: () => f.buff(f.me, "burner", { speed: n.gain }, n.time) }),
  // Marksman
  "siege-breaker": (_, n) => ({ more: ({ role }) => (role === "tank" ? n.more : 0) }),
  "runaway-coil": (f, n) => ({ attacked: coil(f, n.gain) }),
  "rupture-relay": thins("thinResist"),
  "armor-piercer": thins("thinArmor"),
  "cinder-rounds": (f) => ({ hit: (target, { via }) => void (via === "attack" && f.burn(target)) }),
  "split-barrel": (f, n) => {
    let ready = false;
    return {
      attacked: () => void (ready = true),
      hit(target, { via, raw, type }) {
        if (via !== "attack" || !ready) return;
        ready = false;
        const [other] = others(f, f.me, target);
        if (other && f.far(f.me, other) <= f.me.range) f.hurt(f.me, other, raw * n.share, type);
      },
    };
  },
  // Caster
  "slow-burner": (f, n) => ({ every: n.every, tick: stacks(f, "heat", (count) => ({ power: n.gain * count })) }),
  "ablative-shell": (f, n) => {
    let whole = f.opening;
    return {
      struck() {
        if (!whole || f.me.shield > 0) return;
        whole = false;
        f.buff(f.me, "bare", { power: n.gain }, LASTING);
      },
    };
  },
  "blight-injector": burns,
  "loop-capacitor": (f, n) => ({ used: () => f.refund(n.refund) }),

  // Mark III
  "final-aria": (f, n) => {
    let ready = false;
    return {
      used: () => void (ready = true),
      hit(target, { by }) {
        if (by !== "ability" || target.alive || !ready) return;
        ready = false;
        f.refund(n.refund);
      },
    };
  },
  "deadeye-array": (f, n) => {
    const thin = thins("thinArmor")(f, n);
    return {
      hit(target, blow) {
        thin.hit!(target, blow);
        const other = blow.crit ? f.pick(f.foes().filter((foe) => foe !== target && f.far(f.me, foe) <= f.me.range)) : undefined;
        if (other) f.hurt(f.me, other, blow.raw * n.share, blow.type);
      },
    };
  },
  "binary-engine": thins("thinResist"),
  "meltdown-reactor": (f, n) => {
    const faster = coil(f, n.gain);
    let before = 0;
    let made = 0;
    let charged = 0;
    return {
      attacked: () => void (made = faster()),
      used() {
        // It holds until the next ability, since shots may still be flying or the holder's attacks may be the ability.
        charged = made - before;
        before = made;
        f.refund(n.refund);
      },
      more: (_, by) => (by === "ability" ? n.charge * charged : 0),
    };
  },
  "prism-cannon": (f, n) => ({
    hit(target, { by, crit, raw, type }) {
      if (by !== "ability" || !crit) return;
      for (const foe of others(f, target, target).slice(0, n.jumps)) f.hurt(f.me, foe, raw * n.share, type);
    },
  }),
  "plague-vector": (f, n) => ({
    ...burns(f, n),
    fell(who) {
      if (!who.fire || who.side === f.me.side) return;
      for (const foe of nearby(f, who)) f.burn(foe);
    },
  }),
  "blitz-harness": (f, n) => ({ ...momentum(f, n), done: () => f.buff(f.me, "blitz", { speed: n.haste }, n.time) }),
  "undying-oath": (f, n) => {
    let ready = true;
    return {
      saves() {
        if (!ready) return 0;
        ready = false;
        f.refund(1);
        return n.back;
      },
    };
  },
  "guillotine-frame": (f, n) => ({ hit: (target, { saved }) => void (!saved && target.alive && target.hp < target.maxHp * n.below && f.finish(target)) }),
  "hunger-engine": (f, n) => {
    let meals = 0;
    return {
      fell(who, by) {
        if (by !== f.me || who.side === f.me.side) return;
        f.buff(f.me, `meal-${++meals}`, { hp: (who.maxHp * n.share) / f.me.maxHp }, LASTING);
      },
    };
  },
  "ghost-signal": (f, n) => {
    if (f.opening) f.buff(f.me, "clear", { steady: true }, n.time);
    return {
      hit: (_, { crit }) => void (crit && f.sp(n.sp)),
      done: () => f.buff(f.me, "ghost", { elusive: true }, n.dodge),
    };
  },
  "citadel-protocol": untouched,
  "command-relay": (f, n) => {
    let count = 0;
    return {
      used() {
        if (count === n.most) return;
        count++;
        for (const ally of f.allies()) f.buff(ally, "relay", { atk: n.might * count }, LASTING);
      },
    };
  },
  "aegis-broadcast": (f, n) => ({ used: () => f.allies().forEach((ally) => f.shield(ally, ally.maxHp * n.ward)) }),
};
