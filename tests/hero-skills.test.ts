// What a fight does for heroes and Wiš'adel, and their abilities.
import assert from "node:assert/strict";
import { test } from "node:test";
import { unitStats, type Fighter } from "../lib/game/combat.ts";
import type { Item } from "../lib/game/items.ts";
import { moduleById } from "../lib/game/modules.ts";
import { SP_PER_ROUND } from "../lib/game/rules.ts";
import { unitDef } from "../lib/game/set.ts";
import { skillNumbers, type Skill } from "../lib/game/skills.ts";
import { SHOT } from "../lib/game/skills/kit.ts";
import { emblem, lend, near, wearing, stage, type Hit } from "./stage.ts";

// ---- What a unit always does when it attacks ---------------------------------

test("what a unit always does takes the place of its plain attack, and still counts as one", () =>
  lend("zima", { text: "", numbers: {}, always: (f, _, target) => f.blow(target, 7) }, () => {
    const { me, seen, run, hits } = stage("zima");
    me.maxSp = 0;
    run(3);
    assert.ok(hits().length >= 2);
    assert.ok(hits().every(({ amount }) => amount === 7));
    assert.ok(seen.filter((cue) => cue.kind === "land").every((cue) => cue.kind === "land" && cue.by === "attack"));
    assert.ok(seen.filter((cue) => cue.kind === "attack").every((cue) => cue.kind === "attack" && cue.by === "attack"));
  }));

test("a stance's own attack comes before it", () =>
  lend("zima", { text: "", numbers: {}, hit() {}, stance: () => ({ time: Infinity }), always: (f, _, target) => f.blow(target, 7), attack: (f, _, target) => f.blow(target, 11) }, () => {
    const { begin, me, run, hits, until } = stage("zima");
    begin();
    until(() => me.stance, "no stance");
    const before = hits().length;
    run(3);
    assert.ok(hits().slice(before).length >= 2);
    assert.ok(hits().slice(before).every(({ amount }) => amount === 11));
  }));

// ---- A magazine --------------------------------------------------------------

/** Fires five rounds for 3 damage each, or one plain shot for 1. */
const MAGAZINE: Skill = {
  text: "", numbers: {},
  magazine: () => ({ size: 20, start: 10, cost: 5, load: ({ traits }) => (traits.includes("laterano") ? 2 : 1) }),
  always(f, _, target) {
    if (f.fire()) for (let shot = 0; shot < 5; shot++) f.blow(target, 3, SHOT);
    else f.blow(target, 1, SHOT);
  },
};
const armed = (run: () => void) => lend("exusiai", MAGAZINE, run);

test("a magazine takes the place of SP: it empties, and nothing is ever cast", () => armed(() => {
  const { me, run, hits, count } = stage("exusiai");
  assert.deepEqual([me.maxSp, me.sp, me.rounds, me.magazine], [0, 0, 10, 20]);
  run(20);
  assert.equal(count("cast"), 0);
  assert.deepEqual([me.sp, me.rounds], [0, 0]);
  const amounts = hits().map(({ amount }) => amount);
  assert.deepEqual(amounts.slice(0, 10), Array(10).fill(3));
  assert.ok(amounts.length > 12 && amounts.slice(10).every((amount) => amount === 1));
  const shown = unitStats("exusiai", 1, []);
  assert.deepEqual([shown.maxSp, shown.rounds, shown.magazine], [0, 10, 20]);
  assert.deepEqual([unitStats("w", 1, []).rounds, unitStats("w", 1, []).magazine], [0, 0]);
}));

test("allies load it as they attack, its own kin twice as much, and never past its size", () => armed(() => {
  const loads = (id: string, items: Item[] = []) => {
    const { me, friends: [ally], step, until } = stage("exusiai", { allies: [{ id, at: [2, 4], items }], idle: false });
    me.base.speed = 0;
    me.stunned = 999;
    const before = me.rounds;
    until(() => ally.attacks === 1, "the ally never attacks");
    const once = me.rounds - before;
    // The second strike of the same attack.
    for (let more = 0; more < 6; more++) step();
    const twice = me.rounds - before;
    until(() => ally.attacks === 20, "the ally stops attacking");
    return [once, twice, me.rounds];
  };
  assert.deepEqual(loads("damazti"), [1, 1, 20]);
  assert.deepEqual(loads("damazti", [emblem("laterano")]), [2, 2, 20]);
  assert.deepEqual(loads("damazti", [emblem("swordmaster"), emblem("laterano")])[1], 2);
}));

test("whatever gives SP gives rounds, but what everyone gains by itself does not", () => armed(() => {
  assert.equal(SP_PER_ROUND, 5);
  const start = (items: Item[]) => stage("exusiai", { items }).me.rounds;
  assert.equal(start([]), 10);
  assert.equal(start([wearing(["sp", "armor"])]), 10 + moduleById("opening-guard").power.startSp! / SP_PER_ROUND);
  // Tempo Drive: 5 SP with each attack is 1 round.
  const { me, until } = stage("exusiai", { items: [wearing(["attack", "sp"])] });
  me.spRegen = 0;
  until(() => me.attacks === 1, "she never attacks");
  assert.equal(me.rounds, 10 - 5 + 1);
  // SP each second.
  const slow = stage("exusiai");
  slow.me.stunned = 99;
  slow.me.spRegen = 2.5;
  slow.run(4);
  near(slow.me.rounds, 12);
  // A silence holds back what comes from SP.
  slow.me.silenced = 99;
  slow.run(4);
  near(slow.me.rounds, 12);
}));

test("an ally who gives SP gives rounds", () => armed(() =>
  lend("frostnova", { text: "", numbers: {}, hit: (f) => f.allies().forEach((ally) => f.charge(ally, 10)) }, () => {
    const { me, friends: [ally], fight, until } = stage("exusiai", { allies: [{ id: "frostnova", at: [3, 5] }], idle: false });
    me.stunned = 999;
    ally.sp = ally.maxSp;
    until(() => ally.casts === 1, "the ally never uses its ability");
    fight.step();
    assert.equal(me.rounds, 10 + ally.attacks + 2);
  })));

test("a second strike spends no more rounds, and bursts like the first", () => armed(() => {
  const { me, until, hits, run } = stage("exusiai", { items: [emblem("swordmaster")], allies: [{ id: "zuole", at: [0, 7] }, { id: "zima", at: [1, 7] }] });
  assert.ok(me.twin > 0, "two Swordmasters strike twice");
  until(() => me.attacks === 1, "she never attacks");
  assert.equal(me.rounds, 5);
  run(0.6);
  assert.equal(me.rounds, 5);
  assert.equal(hits().length, 10);
  assert.equal(new Set(hits().map(({ amount }) => amount)).size, 1);
}));

test("each of two such units remembers its own shot", () => armed(() => {
  const twin = [emblem("swordmaster")];
  const { me, friends, fight, until, hits, run } = stage("exusiai", { items: twin, idle: false, allies: [{ id: "exusiai", at: [2, 4], items: twin }, { id: "zuole", at: [0, 7] }, { id: "zima", at: [1, 7] }] });
  // They strike a moment apart, and only the first has the rounds.
  friends[0].stunned = 0.05;
  friends[1].stunned = friends[2].stunned = 99;
  until(() => me.attacks === 1, "she never attacks");
  friends[0].rounds = 0;
  until(() => friends[0].attacks === 1, "the other never attacks");
  run(0.5);
  assert.equal(hits().length, 10);
  assert.ok(fight.time < 3);
}));

test("an Aid Pack's SP is in the first rounds", () => armed(() => {
  const aided = stage("exusiai", { items: [wearing(["aid"])], allies: [{ id: "mephisto", at: [0, 7] }, { id: "blemishine", at: [1, 7] }, { id: "warfarin", at: [2, 7] }] });
  assert.equal(aided.me.rounds, 16);
}));

test("rounds stay within the magazine whatever happens", () => armed(() => {
  const { me, friends, step } = stage("exusiai", { idle: false, items: [wearing(["sp", "sp"])], allies: [{ at: [2, 4] }, { at: [4, 4], items: [emblem("laterano")] }] });
  for (let count = 0; count < 600; count++) {
    if (count % 40 === 0) me.stunned = 0.5;
    if (count % 60 === 0) friends[0].silenced = me.silenced = 1;
    step();
    assert.ok(me.rounds >= 0 && me.rounds <= 20, `${me.rounds}`);
    assert.equal(me.sp, 0);
  }
}));

// ---- Healing for damage dealt ------------------------------------------------

test("a buff can heal its user for a share of the damage it deals", () =>
  lend("zima", { text: "", numbers: {}, always: (f, _, target) => {
    f.buff(f.self, "drain", { drain: 0.15 }, 9);
    f.blow(target, 100, { blast: 1, edge: 0.5 });
  } }, () => {
    const { me, until, enemies } = stage("zima", { foes: [[3, 3], [4, 3]] });
    me.maxSp = 0;
    me.maxHp = 1000;
    me.hp = 500;
    until(() => me.attacks === 1, "she never attacks");
    assert.equal(enemies.reduce((sum, foe) => sum + 1e7 - foe.hp, 0), 150);
    near(me.hp, 500 + 150 * (0.15 + me.rule.drain));
  }));

// ---- The four of them --------------------------------------------------------

const HEROES = ["exusiai-covenant", "zima-tide", "skadi-heart", "wisadel"];
const numbersOf = (id: string) => skillNumbers(unitDef(id));

test("the New Covenant fires five shots while she has the rounds, and one without", () => {
  const n = numbersOf("exusiai-covenant");
  const { me, hits, until, run } = stage("exusiai-covenant");
  assert.deepEqual([me.magazine, me.rounds], [n.size, n.start]);
  const { attack } = me;
  until(() => me.rounds < n.cost && me.attacks === n.start / n.cost + 1, "she never empties it");
  run(1);
  const amounts = hits().map(({ amount }) => amount);
  const burst = n.start;
  assert.ok(amounts.length > burst);
  for (const amount of amounts.slice(0, burst)) near(amount, (attack * n.damage) / 100, "a shot");
  for (const amount of amounts.slice(burst)) near(amount, attack, "a plain shot");
  const loaded = (id: string) => {
    const { me: one, friends: [ally], until: wait } = stage("exusiai-covenant", { allies: [{ id, at: [2, 4] }], idle: false });
    one.stunned = 999;
    wait(() => ally.attacks === 1, "the ally never attacks");
    return one.rounds - n.start;
  };
  assert.deepEqual([loaded("damazti"), loaded("miksaparato")], [n.load, n.kin]);
});

test("what makes an ability stronger makes her burst stronger, and not her plain shots", () => {
  const n = numbersOf("exusiai-covenant");
  const { me, hits, run } = stage("exusiai-covenant");
  me.craft = 0.2;
  run(8);
  const { attack } = me;
  const amounts = hits().map(({ amount }) => amount);
  for (const amount of amounts.slice(0, n.start)) near(amount, (attack * n.damage * 1.2) / 100, "a shot of the burst");
  assert.ok(amounts.length > n.start);
  for (const amount of amounts.slice(n.start)) near(amount, attack, "a plain shot");
});

test("a loaded attack plays the burst's clip, and a plain one the usual clip", () => {
  const { seen, until, me } = stage("exusiai-covenant");
  until(() => me.attacks === 4, "she never attacks");
  const clips = seen.flatMap((cue) => (cue.kind === "attack" && cue.id === me.id ? [cue.step?.clip] : [])).slice(0, 4);
  assert.deepEqual(clips, ["Skill_3_Loop", "Skill_3_Loop", undefined, undefined]);
});

test("the shots of a second strike are as weak as the strike", () => {
  const { me, until, hits, run } = stage("exusiai-covenant", { items: [emblem("swordmaster")], allies: [{ id: "zuole", at: [0, 7] }, { id: "zima", at: [1, 7] }] });
  assert.ok(me.twin > 0 && me.twin < 1);
  until(() => me.attacks === 1, "she never attacks");
  run(0.9);
  const shots = hits().slice(0, 10).map(({ amount }) => amount);
  for (const amount of shots) near(amount, (me.attack * me.twin * numbersOf("exusiai-covenant").damage) / 100);
});

test("the Raging Tide splashes with every attack, and with all of it during Never Bow", () => {
  const n = numbersOf("zima-tide");
  const { me, enemies: [target, beside, far], hits, until, begin, finish, step } = stage("zima-tide", { foes: [[3, 3], [4, 3], [6, 2]] });
  const { attack, speed } = me;
  until(() => me.attacks === 1, "she never attacks");
  near(hits(target)[0].amount, attack);
  near(hits(beside)[0].amount, (attack * n.splash) / 100);
  assert.equal(hits(far).length, 0);
  begin();
  until(() => me.stance, "no stance");
  me.maxHp = 1e6;
  me.hp = 1000;
  step();
  near(me.attack, attack * (1 + n.atk / 100));
  assert.ok(Math.abs(me.speed - speed * (1 + n.speed / 100)) < 0.01);
  const [before, others, dealt, health] = [hits(target).length, hits(beside).length, me.damageDealt, me.hp];
  until(() => hits(target).length > before, "she stops attacking");
  near(hits(target)[before].amount, me.attack);
  near(hits(beside)[others].amount, (me.attack * n.full) / 100);
  near(me.hp - health, (me.damageDealt - dealt) * (n.drain / 100 + me.rule.drain));
  const from = me.using!.stance!.left;
  assert.ok(from > n.time - 2 && from <= n.time);
  finish();
  step();
  near(me.attack, attack);
});

test("the Corrupting Heart's song grows with each wave, costs her health, and gives some back at the end", () => {
  const n = numbersOf("skadi-heart");
  const { me, enemies: [target, near4, far], hits, begin, finish, count } = stage("skadi-heart", { at: [3, 4], foes: [[3, 3], [3, 0], [6, 0]] });
  me.maxHp = 1000;
  me.hp = 700;
  me.base.speed = 0.0001;
  const { power } = me;
  begin();
  const before = me.damageDealt;
  finish();
  const waves = hits(target).filter(({ type }) => type === "arts").map(({ amount }) => amount);
  assert.equal(waves.length, n.time);
  waves.forEach((amount, index) => near(amount, power * n.damage * (1 + n.more / 100) ** index, `wave ${index + 1}`));
  assert.equal(hits(near4).filter(({ type }) => type === "arts").length, n.time, "4 tiles away");
  assert.equal(hits(far).length, 0, "further away");
  const cost = (1000 * n.cost * n.time) / 100;
  near(me.hp, Math.min(1000, 700 - cost + ((me.damageDealt - before) * n.back) / 100));
  assert.equal(count("cast"), 1);
});

test("her own song never takes her last health", () => {
  const { me, begin, run } = stage("skadi-heart");
  me.maxHp = 1000;
  me.hp = 50;
  begin();
  run(6);
  assert.ok(me.alive);
  assert.equal(me.hp, 1);
});

test("a stun ends the song, and nothing comes back", () => {
  const { me, begin, run, until, hits, fight } = stage("skadi-heart");
  me.maxHp = 1e6;
  me.hp = 5e5;
  begin();
  until(() => hits().length === 3, "she never sings");
  const { hp } = me;
  me.stunned = 2;
  me.action = null;
  me.using = null;
  run(1.5);
  assert.equal(hits().length, 3);
  assert.ok(me.hp <= hp && fight.time > 0);
});

test("Explosive Dawn: six shells, who hits whom, whom they stun, and she is passed over until the last", () => {
  const n = numbersOf("wisadel");
  const { me, enemies: [target, close, far], friends: [ally], hits, seen, begin, until, finish, run } =
    stage("wisadel", { at: [3, 5], star: 2, foes: [[3, 3], [5, 3], [0, 0]], allies: [{ at: [3, 4] }] });
  until(() => hits().length === 1, "she never attacks");
  const { speed } = me;
  const plain = hits().length;
  begin();
  until(() => me.stance, "no stance");
  const shadows = () => seen.filter((cue) => cue.kind === "summon");
  assert.equal(shadows().length, 1);
  until(() => me.stanceAttacks === 1, "no shell");
  assert.ok(Math.abs(me.speed - speed * (1 - n.slow / 100)) < 0.01);
  assert.ok([...me.buffs.values()].some(({ mods }) => mods.hidden), "she is passed over");
  finish();
  assert.equal(me.stanceAttacks, n.shells);
  assert.deepEqual(shadows().map(({ time }) => time), [Infinity, 0], "her Shadows stay until the last shell, and no longer");
  assert.ok(![...me.buffs.values()].some(({ mods }) => mods.hidden));
  const casts = seen.findIndex(({ kind }) => kind === "cast");
  me.base.speed = 0.0001;
  run(1.5);
  const after = (foe: Fighter) => seen.slice(casts).filter((cue): cue is Hit => cue.kind === "hit" && cue.source === me.id && cue.target === foe.id).slice(0, n.shells);
  assert.ok(hits().length > plain && ally.alive);
  assert.equal(after(target).length, n.shells);
  for (const { amount } of after(target)) near(amount, (me.attack * n.damage) / 100, "a shell");
  for (const { amount } of after(close)) near(amount, (me.attack * n.damage * n.edge) / 10000, "beside it");
  assert.equal(after(close).length, n.shells);
  assert.equal(after(far).length, 0);
  const stuns = seen.filter((cue) => cue.kind === "status" && cue.target === target.id);
  assert.equal(stuns.length, n.shells - 1, "the first only leaves an afterimage");
});

test("no hero does anything for an ally", () => {
  for (const id of HEROES) {
    const { me, friends, seen, run } = stage(id, { star: id === "wisadel" ? 2 : 1, allies: [{ id: "zuole", at: [2, 4] }, { id: "zuole", at: [4, 4] }, { id: "zuole", at: [3, 5] }], foes: [[3, 3], [4, 3], [2, 3]] });
    me.maxHp = me.hp = 1e6;
    for (const ally of friends) ally.hp = 100;
    const buffs = friends.map(({ buffs }) => [...buffs.keys()].sort().join());
    me.sp = me.maxSp;
    run(16);
    assert.ok(me.damageDealt > 0, id);
    assert.ok(!me.maxSp || me.casts > 0, id);
    const mine = friends.map(({ id: ally }) => ally);
    for (const cue of seen) {
      if (cue.kind === "hit" && cue.source === me.id) assert.ok(!mine.includes(cue.target), `${id} touches an ally`);
      if (cue.kind === "mend" && cue.source === me.id) assert.equal(cue.target, me.id, id);
      if (cue.kind === "shield") assert.ok(!mine.includes(cue.target), `${id} shields an ally`);
    }
    assert.deepEqual(friends.map(({ buffs: now }) => [...now.keys()].sort().join()), buffs, id);
    assert.ok(friends.every(({ hp }) => hp <= 100), id);
  }
});

test("whoever falls in the middle of an ability does no more", () => {
  for (const id of HEROES) {
    const { me, enemies: [foe], hits, until, run } = stage(id, { star: id === "wisadel" ? 2 : 1, allies: [{ at: [0, 7] }] });
    me.sp = me.maxSp;
    until(() => (me.maxSp ? me.casts > 0 && hits().length > 0 : hits().length > 0), `${id} never begins`);
    me.alive = false;
    me.hp = 0;
    run(1.2);
    const landed = hits(foe).length;
    run(4);
    assert.equal(hits(foe).length, landed, id);
  }
});
