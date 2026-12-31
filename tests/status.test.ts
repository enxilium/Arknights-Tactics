import assert from "node:assert/strict";
import { test } from "node:test";
import { Fight, STEP, type Cue, type Entrant, type Fighter } from "../lib/game/combat.ts";
import { emblemParts } from "../lib/game/items.ts";
import { TRAITS, UNITS } from "../lib/game/set.ts";
import type { Mods } from "../lib/game/skills/kit.ts";
import { AILMENTS, BOOSTS, type StatusKind } from "../lib/game/status.ts";
import { traitNumbers } from "../lib/game/traits.ts";

const numbersOf = (trait: string, level: number) => traitNumbers(TRAITS.find(({ id }) => id === trait)!, level);
const from = (trait: string, count: number) => UNITS.filter(({ traits }) => traits.includes(trait)).map(({ id }) => id).slice(0, count);
const near = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} is not ${expected}`);

type Inside = {
  damage(source: Fighter, target: Fighter, raw: number, type: string, crit: boolean, via: string): boolean;
  buff(target: Fighter, name: string, mods: Mods, seconds: number): void;
  ignite(by: Fighter, target: Fighter, fire: { burn: number; cut: number; time: number }): void;
};
/** Two teams that stand still, so that only what a test does happens. */
function still(ids: string[], foes = ["damazti", "waaifu", "exusiai"], items: Record<number, string> = {}) {
  const team = (list: string[], start: number): Entrant[] =>
    list.map((defId, index) => ({
      uid: start + index, defId, star: 1, tile: index < 7 ? index : 14 + index,
      items: start === 0 && items[index] ? [{ uid: 900 + index, parts: [items[index]], level: 1 }] : [],
    }));
  const fight = new Fight(team(ids, 0), team(foes, 50), 3);
  const [mine, enemies] = [0, 1].map((side) => fight.fighters.filter((one) => one.side === side));
  const run = (seconds: number) => {
    for (let left = Math.round(seconds / STEP); left > 0; left--) {
      for (const one of fight.fighters) one.stunned = 99;
      fight.step();
    }
    for (const one of fight.fighters) one.stunned = 0;
  };
  const inside = fight as unknown as Inside;
  const strike = (source: Fighter, target: Fighter, raw: number, type = "true") => inside.damage(source, target, raw, type, false, "attack");
  const on = (one: Fighter, kind: StatusKind) => fight.statusesOf(one).find((status) => status.kind === kind);
  const kinds = (one: Fighter) => fight.statusesOf(one).map(({ kind }) => kind);
  const stirs = (what?: string) => fight.cues.filter((cue): cue is Extract<Cue, { kind: "stir" }> => cue.kind === "stir" && (!what || cue.what === what));
  run(STEP);
  return { fight, mine, enemies, run, strike, on, kinds, stirs, inside };
}

test("whatever slows, weakens or lays someone open is told apart, with its strength and the time left", () => {
  const { enemies: [foe], kinds, on, run, inside } = still(["damazti"]);
  assert.deepEqual(kinds(foe), []);
  const all: [StatusKind, Mods, number][] = [
    ["slow", { speed: -0.3 }, 0.3], ["armor", { armor: -0.4 }, 0.4], ["resist", { resist: -0.2 }, 0.2], ["weak", { atk: -0.25 }, 0.25],
    ["fragile", { artsTaken: 0.2 }, 0.2], ["armor", { thinArmor: 0.35 }, 0.35], ["resist", { thinResist: 0.35 }, 0.35], ["wound", { cut: 0.33 }, 0.33],
    ["disarmed", { disarmed: true }, 0], ["might", { power: 0.5 }, 0.5], ["guard", { less: 0.1 }, 0.1], ["haste", { speed: 0.6 }, 0.6], ["undying", { undying: true }, 0],
  ];
  for (const [kind, mods, amount] of all) {
    inside.buff(foe, "test", mods, 2);
    assert.deepEqual(kinds(foe), [kind]);
    near(on(foe, kind)!.amount, amount);
    run(0.5);
    near(on(foe, kind)!.left, 1.5);
    inside.buff(foe, "test", {}, 0);
  }
});

test("a slow and a rush at once are both told, and a trifle is not", () => {
  const { enemies: [foe], kinds, inside } = still(["damazti"]);
  inside.buff(foe, "a", { speed: -0.3 }, 2);
  inside.buff(foe, "b", { speed: 0.5 }, 2);
  assert.deepEqual(kinds(foe), ["slow", "haste"]);
  inside.buff(foe, "a", { speed: -0.01 }, 2);
  assert.deepEqual(kinds(foe), ["haste"]);
});

test("fire burns, and cuts healing for as long", () => {
  const { mine: [me], enemies: [foe], on, inside } = still(["damazti"]);
  inside.ignite(me, foe, { burn: 0.01, cut: 0.33, time: 5 });
  near(on(foe, "burn")!.left, 5);
  near(on(foe, "wound")!.amount, 0.33);
  near(on(foe, "wound")!.left, 5);
});

test("the Despot is told by its trait's level, burns after a third blow, and shows the SP it was reaved of", () => {
  for (const [count, level] of [[3, 1], [5, 2], [7, 3]]) {
    const { fight, mine, enemies, on, strike, run } = still(from("ursus", count));
    // Two of them may have as much health, and then either may be it.
    const despot = enemies.find(({ marked }) => marked)!;
    assert.equal(despot.maxHp, Math.max(...enemies.map(({ maxHp }) => maxHp)));
    const n = numbersOf("ursus", level);
    near(on(despot, "despot")!.amount, n.more / 100);
    assert.equal(despot.marked!.level, level);
    assert.equal(enemies.filter(({ marked }) => marked).length, 1);
    near(on(despot, "reaved")?.amount ?? 0, n.sp / 100);
    for (let blow = 0; blow < 3; blow++) strike(mine[0], despot, 1);
    assert.equal(on(despot, "burn") !== undefined, level >= 2);
    run(3.1);
    assert.equal(on(despot, "burn"), undefined);
    strike(mine[0], despot, 1e7);
    assert.equal(despot.marked, null);
    const next = enemies.find(({ marked }) => marked)!;
    near(on(next, "despot")!.amount, n.more / 100);
    const marks = fight.cues.filter((cue) => cue.kind === "mark").map(({ target, on: lit, level: at }) => [target, lit, at]);
    assert.deepEqual(marks, [[despot.id, true, level], [despot.id, false, 0], [next.id, true, level]]);
  }
});

test("Marks of Empathy tell how far they have grown, and when they are full or doubled", () => {
  const { mine, enemies, run, strike, stirs } = still([...from("laterano", 7), "damazti"], ["damazti"], { 0: "empathy", 1: "empathy", 2: "empathy", 7: emblemParts("laterano")[0] });
  const holders = mine.slice(0, 3);
  assert.deepEqual(mine.map(({ empathy }) => empathy !== null), [true, true, true, false, false, false, false, false]);
  assert.equal(holders[0].empathy!.grown, 0);
  enemies[0].hp = enemies[0].maxHp = 1e6;
  const hitter = holders.find(({ role }) => role !== "tank")!;
  strike(hitter, enemies[0], 5e5);
  run(0.5);
  assert.ok(hitter.empathy!.grown > 0 && hitter.empathy!.grown < 1);
  assert.equal(stirs("kindled").length, 0);
  enemies[0].hp = 1e6;
  for (let blow = 0; blow < 8; blow++) {
    strike(hitter, enemies[0], 5e5);
    enemies[0].hp = 1e6;
  }
  run(1);
  assert.equal(hitter.empathy!.grown, 1);
  assert.deepEqual(stirs("kindled").map(({ target }) => target).sort(), holders.map(({ id }) => id));
  strike(enemies[0], holders[0], 1e7);
  assert.equal(hitter.empathy!.heroic, true);
  assert.deepEqual(stirs("heroic").map(({ target }) => target).sort(), holders.slice(1).map(({ id }) => id));
});

test("Tacticians shield the front and arm the back once, as the fight begins", () => {
  const { mine, run, stirs } = still([...from("tactician", 3), "damazti", "waaifu", "exusiai", "jaye", "gravel", "lemuen"]);
  run(1);
  const told = new Map(stirs().map(({ target, what }) => [target, what]));
  assert.equal(stirs().length, mine.length);
  for (const one of mine) assert.equal(told.get(one.id), one.front ? "shielded" : "armed");
  assert.ok(new Set(told.values()).size === 2);
});

test("whoever holds the Supporters' buff is seen to gain it, to finish enemies off, and to earn gold", () => {
  const { fight, mine: [me, other], enemies: [foe, next], run, strike, stirs } = still(from("supporter", 5), undefined, { 0: "aid" });
  run(1);
  assert.deepEqual(stirs().map(({ target, what }) => [target, what]), [[me.id, "aided"]]);
  foe.hp = foe.maxHp * 0.09;
  strike(other, foe, 1);
  assert.ok(foe.alive);
  strike(me, foe, 1);
  assert.ok(!foe.alive);
  assert.deepEqual(stirs("finished").map(({ target, by }) => [target, by]), [[foe.id, me.id]]);
  me.items[0].defeats = 3;
  strike(me, next, 1e7);
  assert.deepEqual(fight.cues.filter(({ kind }) => kind === "find"), [{ kind: "find", id: me.id, what: "gold" }]);
  assert.equal(fight.gold[0], 1);
  assert.deepEqual(fight.found[0], { gold: 0, modules: 0 });
});

test("the fallen of Sui are seen to leave their strength to the rest", () => {
  const { mine, enemies: [foe], strike, stirs } = still(from("sui", 9));
  const [first] = mine;
  strike(foe, first, 1e7);
  const heirs = stirs("inherits");
  if (!numbersOf("sui", 2).share && !numbersOf("sui", 2).stats) return;
  assert.ok(heirs.length > 0);
  assert.ok(heirs.every(({ by, target }) => by === first.id && target !== first.id));
});

test("what a whole team has is the sum of its traits", () => {
  const { fight, run } = still(["talulah", ...UNITS.filter(({ traits }) => traits.includes("pathfinder")).map(({ id }) => id)]);
  run(0.1);
  assert.deepEqual([...fight.boons[0]], ["guard"]);
  assert.deepEqual([...fight.boons[1]], []);
});

test("the fallen and a finished fight show nothing", () => {
  const { fight, mine: [me], enemies, kinds, strike, inside } = still(["damazti"]);
  inside.buff(enemies[0], "test", { speed: -0.5 }, 9);
  strike(me, enemies[0], 1e7);
  assert.deepEqual(kinds(enemies[0]), []);
  inside.buff(me, "test", { speed: 0.5 }, 9);
  assert.deepEqual(kinds(me), ["haste"]);
  for (const foe of enemies.slice(1)) strike(me, foe, 1e7);
  fight.step();
  assert.deepEqual(kinds(me), []);
});

test("no kind is both an ailment and a help", () => {
  assert.equal(new Set([...AILMENTS, ...BOOSTS]).size, AILMENTS.length + BOOSTS.length);
});
