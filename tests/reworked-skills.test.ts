// The abilities that changed with the trait web of 29 December 2026.
import assert from "node:assert/strict";
import { test } from "node:test";
import { distance } from "../lib/game/hex.ts";
import { unitDef, UNITS } from "../lib/game/set.ts";
import { skillNumbers } from "../lib/game/skills.ts";
import { near, stage } from "./stage.ts";

const numbersOf = (id: string) => skillNumbers(unitDef(id));

test("Ulpianus hurls his anchor at the furthest enemy of all, and fights on there", () => {
  const n = numbersOf("ulpianus");
  const { me, enemies: [close, far, beside], begin, until, run, hits, seen } = stage("ulpianus", { foes: [[3, 3], [0, 0], [1, 0]] });
  const { maxHp } = me;
  begin();
  until(() => hits(far).length > 0, "he never throws");
  assert.equal(distance(me.hex, far.hex), 1);
  for (const foe of [far, beside]) near(hits(foe)[0].amount, (me.attack * n.burst) / 100);
  assert.equal(hits(close).length, 0);
  const stunned = seen.filter((cue) => cue.kind === "status").map((cue) => cue.kind === "status" && cue.target);
  assert.deepEqual([...stunned].sort(), [far.id, beside.id].sort());
  run(2);
  assert.equal(me.target, far.id);
  assert.equal(me.maxHp, maxHp);
  near(hits(far)[1].amount, (me.attack * n.damage) / 100, "an attack");
});

test("he throws again when whom he threw it at falls, and at no one when no one is left", () => {
  const { me, enemies: [close, far], begin, until, run, hits, fight } = stage("ulpianus", { foes: [[3, 3], [0, 0]] });
  begin();
  until(() => me.stance, "no stance");
  const before = hits(close).length;
  far.hp = 1;
  until(() => !far.alive, "he never fells it");
  run(0.5);
  assert.ok(hits(close).length > before, "no second throw");
  assert.equal(distance(me.hex, close.hex), 1);
  close.hp = 1;
  until(() => !!fight.result, "the fight goes on");
  assert.equal(fight.result!.winner, 0);
});

test("he passes over whom he cannot see, unless there is no one else", () => {
  const scene = (foes: [number, number][]) => {
    const { me, enemies, begin, until, hits } = stage("ulpianus", { foes });
    enemies.at(-1)!.buffs.set("hidden", { mods: { hidden: true }, left: 99, health: 0 });
    begin();
    until(() => hits().length > 0, "he never throws");
    return { me, enemies, hits };
  };
  const { enemies: [, seen, unseen], hits } = scene([[3, 3], [6, 1], [0, 0]]);
  assert.deepEqual([hits(seen).length > 0, hits(unseen).length], [true, 0]);
  const only = scene([[0, 1]]);
  assert.equal(distance(only.me.hex, only.enemies[0].hex), 1);
});

test("Gladiia's whirlpool turns around herself, and shields her while it does", () => {
  const n = numbersOf("gladiia");
  const { me, enemies: [one, three, five], begin, until, step, hits } = stage("gladiia", { foes: [[3, 3], [3, 1], [6, 0]] });
  const from = five.hex;
  assert.deepEqual([one, three].map((foe) => distance(me.hex, foe.hex)), [1, 3]);
  assert.ok(distance(me.hex, five.hex) > 3);
  const { armor, resist } = me;
  begin();
  until(() => hits(one).length > 1, "it never turns");
  assert.ok(Math.abs(me.armor - armor * (1 + n.guard / 100)) < 0.01 && Math.abs(me.resist - resist * (1 + n.guard / 100)) < 0.01);
  near(hits(one)[0].amount, (me.attack * n.damage) / 100);
  assert.equal(hits(one)[0].type, "arts");
  until(() => !me.using, "it never ends");
  assert.equal(distance(me.hex, three.hex), 1);
  assert.deepEqual([five.hex, hits(five).length], [from, 0]);
  assert.equal(hits(three).length, hits(one).length, "dragged into reach at once");
  for (let count = 0; count < 14; count++) step();
  assert.ok(Math.abs(me.armor - armor) < 0.01);
});

test("the Blazing Sun shields Nearl", () => {
  const n = numbersOf("nearl");
  const { me, begin, until } = stage("nearl");
  assert.equal(me.shield, 0);
  begin();
  until(() => me.shield > 0, "no shield");
  near(me.shield, (me.maxHp * n.shield) / 100);
});

// Ashlock's old cannon, from the tank rework of 30 December 2026.
test("Aosta's shots find the furthest enemy he can reach, and burst on those beside it", () => {
  const n = numbersOf("aosta");
  // The target, the furthest in range, one beside that but out of range, and one far away from all.
  const { me, enemies: [target, prey, beside, away], begin, until, run, hits } = stage("aosta", { at: [3, 5], foes: [[3, 3], [3, 1], [3, 0], [6, 0]] });
  const { range, speed } = me;
  begin();
  until(() => hits(prey).length > 0, "he never hits it");
  assert.equal(distance(me.hex, prey.hex), range, "he reaches no further than before");
  near(me.speed, speed * (1 + n.speed / 100), "attack speed");
  run(2);
  near(hits(prey)[0].amount, (me.attack * n.damage) / 100);
  near(hits(beside)[0].amount, (me.attack * n.damage * n.edge) / 1e4, "beside it");
  assert.equal(hits(target).filter(({ amount }) => amount > me.attack * 1.01).length, 0, "the nearest one is left alone");
  assert.equal(hits(away).length, 0);
});

test("Aosta turns to the next furthest once his prey has fallen, and shoots at a lone target too", () => {
  const { me, enemies: [target, prey], begin, until, hits } = stage("aosta", { at: [3, 5], foes: [[3, 3], [3, 1]] });
  begin();
  until(() => hits(prey).length > 0, "he never hits it");
  const { length } = hits(target);
  prey.hp = 1;
  until(() => !prey.alive, "it never falls");
  until(() => hits(target).length > length, "he does not turn");
  assert.ok(me.using, "he turns while his ability lasts");
});

test("no two units of the shop share an ability", () => {
  const codes = UNITS.map(({ skill }) => skill.code);
  assert.deepEqual(codes.filter((code, index) => codes.indexOf(code) !== index), []);
});
