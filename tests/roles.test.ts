// What a unit gains SP from, and what it is good at, by its role.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Fight, STEP, unitStats, usualStats, type Fighter } from "../lib/game/combat.ts";
import { moduleById } from "../lib/game/modules.ts";
import { ALL_UNITS, FURNACE_THERESA, unitDef, type Job } from "../lib/game/set.ts";
import { describeRole, kindOf, ROLE_RULES, type Kind } from "../lib/game/roles.ts";
import { lend, wearing, stage } from "./stage.ts";

/** One unit of each kind, and what it should have. */
const ROWS: [kind: Kind, id: string, attack: number, second: number, bar: number][] = [
  ["tank", "patriot", 5, 1, 80],
  ["fighter", "shuo", 10, 1, 50],
  ["assassin", "ines", 10, 1, 45],
  ["marksman", "stormeye", 10, 1, 70],
  ["caster", "talulah", 7, 3, 45],
  ["support", "suzuran", 0, 8, 60],
];
const same = (actual: number, expected: number, what: string) =>
  assert.ok(Math.abs(actual - expected) < 1e-6, `${what}: ${actual} is not ${expected}`);

/** Runs until it has attacked once more, and returns the SP that its attack gave. */
function attackOnce(me: Fighter, step: () => void, passive: number): number {
  const { attacks } = me;
  for (let guard = 0; guard < 400; guard++) {
    const { sp } = me;
    step();
    if (me.attacks > attacks) return me.sp - sp - passive * STEP;
  }
  throw new Error("It never attacks");
}

test("the table covers one unit of each kind", () => {
  for (const [kind, id] of ROWS) assert.equal(kindOf(unitDef(id).job), kind, id);
});

test("one attack gives the SP of the role", () => {
  for (const [, id, attack, second] of ROWS) {
    const { me, step } = stage(id);
    same(attackOnce(me, step, second), attack, id);
  }
});

test("a second gives the SP of the role, without attacking or being hit", () => {
  for (const [, id, , second] of ROWS) {
    const { me, run } = stage(id);
    me.stunned = 99;
    const { sp } = me;
    run(1);
    same(me.sp - sp, second, id);
  }
});

test("only tanks gain SP from damage", () => {
  for (const [kind, id] of ROWS) {
    const { me, enemies: [foe], hurt } = stage(id);
    me.maxHp = me.hp = 1e5;
    const { sp } = me;
    hurt(foe, me, 500);
    if (kind === "tank") assert.ok(me.sp - sp > 0 && me.sp - sp <= 20, id);
    else assert.equal(me.sp - sp, 0, id);
  }
});

test("bars are as long as the role asks, and never start full", () => {
  for (const [, id, , , bar] of ROWS) assert.equal(unitStats(id, 1, []).maxSp, bar, id);
  assert.equal(kindOf(unitDef("lemuen").job), "caster");
  assert.equal(unitStats("lemuen", 1, []).maxSp, 65);
  for (const [, id] of ROWS) assert.ok(unitStats(id, 1, [wearing(["sp", "sp"]), wearing(["sp", "sp"])]).sp <= unitStats(id, 1, []).maxSp - 10, id);
});

test("items and allies still add SP", () => {
  const { me, step } = stage("suzuran", { items: [wearing(["attack", "sp"])] });
  me.spRegen = 0;
  same(attackOnce(me, step, 8), 5, "Tempo Drive on Suzuran");
  lend("frostnova", { text: "", numbers: {}, hit: (f) => f.allies().forEach((ally) => f.charge(ally, 15)) }, () => {
    const { me: one, friends: [ally], until } = stage("shuo", { allies: [{ id: "frostnova", at: [3, 5] }], idle: false });
    one.stunned = 999;
    ally.sp = ally.maxSp;
    let before = 0;
    until(() => {
      if (!ally.casts) before = one.sp;
      return ally.casts === 1;
    }, "the ally never uses its ability");
    same(one.sp - before - STEP, 15, "charge");
  });
});

test("silenced or using its ability, no role gains SP", () => {
  for (const [kind, id] of ROWS) {
    const { me, enemies: [foe], run, hurt } = stage(id);
    me.silenced = 99;
    me.maxHp = me.hp = 1e5;
    const { sp } = me;
    run(4);
    hurt(foe, me, 500);
    assert.ok(me.attacks > 0, id);
    assert.equal(me.sp, sp, `${kind} silenced`);
  }
  lend("patriot", { text: "", numbers: {}, hit() {}, stance: () => ({ time: 3 }) }, () => {
    const { me, enemies: [foe], begin, until, run, hurt } = stage("patriot");
    begin();
    until(() => me.stance, "no stance");
    run(2);
    hurt(foe, me, 500);
    assert.equal(me.sp, 0);
  });
});

test("time and attacks load no rounds, and what is summoned has no SP", () => {
  const { me, run } = stage("exusiai-covenant");
  me.stunned = 99;
  run(5);
  assert.equal(me.rounds, 10);
  const one = (defId: string, tile: number) => ({ uid: tile + 1, defId, npc: true, star: 1, tile, items: [] });
  const fight = new Fight([one("slug", 3)], [one(FURNACE_THERESA.id, 3)], 1);
  for (let count = 0; count < 5 / STEP && !fight.result; count++) fight.step();
  for (const { sp, maxSp, defId } of fight.fighters) assert.deepEqual([sp, maxSp], [0, 0], defId);
});

// ---- What each role is good at -------------------------------------------------

/** One unit that can only walk and look, against foes of its choice. */
function facing(foes: { id: string; at: [number, number] }[]) {
  const scene = stage("shuo", { at: [3, 4], foes: foes.map(({ at }) => at) });
  scene.enemies.forEach((foe, index) => {
    foe.rule = ROLE_RULES[kindOf(unitDef(foes[index].id).job)];
  });
  return scene;
}

test("at equal distance a tank is attacked first", () => {
  const plain = facing([{ id: "stormeye", at: [2, 3] }, { id: "patriot", at: [3, 3] }]);
  plain.step();
  assert.equal(plain.me.target, plain.enemies[1].id);
  const nearer = facing([{ id: "stormeye", at: [2, 3] }, { id: "patriot", at: [5, 3] }]);
  nearer.step();
  assert.equal(nearer.me.target, nearer.enemies[0].id);
  // Someone in reach keeps its attention.
  const busy = facing([{ id: "stormeye", at: [2, 3] }, { id: "patriot", at: [3, 3] }]);
  busy.me.target = busy.enemies[0].id;
  busy.run(2);
  assert.equal(busy.me.target, busy.enemies[0].id);
});

test("fighters heal for 10% of what they deal, and nobody else does", () => {
  const healed = (id: string, via: "attack" | "ability" | "item") => {
    const { me, enemies: [foe], hurt } = stage(id);
    me.maxHp = 1e4;
    me.hp = 5000;
    hurt(me, foe, 1000, "true", via);
    return me.hp - 5000;
  };
  same(healed("shuo", "attack"), 100, "attack");
  same(healed("shuo", "ability"), 100, "ability");
  same(healed("shuo", "item"), 0, "item");
  for (const [kind, id] of ROWS) if (kind !== "fighter") same(healed(id, "attack"), 0, id);
});

test("assassins take 15% less from everyone but their target", () => {
  const { me, enemies: [target, other], step, hurt } = stage("ines", { foes: [[3, 3], [6, 0]] });
  me.maxHp = me.hp = 1e4;
  step();
  assert.equal(me.target, target.id);
  hurt(target, me, 100);
  same(1e4 - me.hp, 100, "from the target");
  hurt(other, me, 100);
  same(1e4 - me.hp, 185, "from another");
});

test("the panel says what a role does", () => {
  assert.deepEqual(Object.fromEntries((Object.keys(ROLE_RULES) as Kind[]).map((kind) => [kind, describeRole(`attack-${kind}` as Job)])), {
    tank: "Gains 5 [sp] with each attack, 1 a second and more from taking damage. Enemies at equal distance attack it first.",
    fighter: "Gains 10 [sp] with each attack and 1 a second. Heals for 10% of the damage it deals.",
    assassin: "Gains 10 [sp] with each attack and 1 a second. Takes 15% less damage from everyone but its target.",
    marksman: "Gains 10 [sp] with each attack and 1 a second.",
    caster: "Gains 7 [sp] with each attack and 3 a second.",
    support: "Gains 8 [sp] a second, and none from attacks.",
    specialist: "Uses no [sp].",
  });
});

test("the usual stats of a unit, which the set editor shows, are those it fights with", () => {
  for (const [kind, id, , , bar] of ROWS) assert.equal(usualStats(unitDef(id)).maxSp, bar, kind);
  for (const unit of ALL_UNITS) {
    const { maxSp, magazine } = unitStats(unit.id, 1, []);
    if (!magazine) assert.equal(maxSp, unit.stats?.maxSp ?? usualStats(unit).maxSp, unit.id);
  }
});

test("a module that starts with SP gives everyone who uses it all that it promises", () => {
  const { parts, power } = moduleById("opening-guard");
  for (const { id } of ALL_UNITS) {
    const plain = unitStats(id, 1, []);
    if (!plain.magazine) assert.equal(unitStats(id, 1, [wearing([parts[0], parts[1]])]).sp - plain.sp, power.startSp, id);
  }
});
