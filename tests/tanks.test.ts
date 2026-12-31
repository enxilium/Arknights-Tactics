// Tanks: their abilities keep them standing, and leave the damage to others.
import assert from "node:assert/strict";
import { test } from "node:test";
import { distance } from "../lib/game/hex.ts";
import { kindOf } from "../lib/game/roles.ts";
import { ALL_UNITS, unitDef } from "../lib/game/set.ts";
import { skillNumbers } from "../lib/game/skills.ts";
import { Fight, type Fighter } from "../lib/game/combat.ts";
import { emblem, near, stage, unit, type Options } from "./stage.ts";

const TANKS = ALL_UNITS.filter(({ job, takenBy }) => !takenBy && kindOf(job) === "tank");
const numbersOf = (id: string) => skillNumbers(unitDef(id));
/** Uses the ability from half health, and tells what became of its user. */
function used(id: string, options: Options = {}) {
  const scene = stage(id, options);
  const { me, begin, finish } = scene;
  const max = me.maxHp;
  me.hp = max / 2;
  begin();
  finish();
  return { ...scene, max, shield: (100 * me.shield) / max, healed: (100 * (me.hp - max / 2)) / max };
}

// ---- All of them --------------------------------------------------------------

test("no tank's ability deals a fighter's damage", () => {
  const most = { 1: 10, 2: 10, 3: 10, 4: 20, 5: 25 };
  for (const { id, cost } of TANKS) {
    const { me, enemies: [foe], begin, finish, fight } = stage(id, { star: 2 });
    const { attack, speed, maxHp } = me;
    begin();
    const from = fight.time;
    finish();
    const extra = (100 * (foe.taken - attack * speed * (fight.time - from))) / maxHp;
    assert.ok(extra <= most[cost], `${id}: ${extra.toFixed(0)}% of its own health beyond plain attacks`);
  }
});

test("every tank's ability shields, heals or toughens it by its own max health, which damage modules leave alone", () => {
  for (const { id } of TANKS) {
    const [plain, armed] = [undefined, 3].map((bonus) => {
      const scene = stage(id, { star: 2, foes: [[3, 3], [2, 3]] });
      const { me, begin, finish } = scene;
      if (bonus) me.base.attackBonus = me.base.powerBonus = bonus;
      me.hp = me.maxHp / 2;
      const max = me.maxHp;
      let [least, toughest] = [me.hp, 0];
      begin();
      for (let guard = 0; me.using && guard < 800; guard++) {
        scene.step();
        for (const { mods } of me.buffs.values()) toughest = Math.max(toughest, mods.less ?? 0);
        least = Math.max(least, me.hp);
      }
      finish();
      return { kept: (100 * (me.shield + least - max / 2)) / max, toughest };
    });
    assert.ok(plain.kept + 100 * plain.toughest >= 15, `${id}: ${plain.kept.toFixed(0)}%`);
    // What Shu heals the most injured ally for follows arts, and at times that is herself.
    if (id !== "shu") near(armed.kept, plain.kept, id);
  }
});

test("taking less damage works on every kind of damage, and ends with what gave it", () => {
  const { me, enemies: [foe], hurt, step } = stage("miksaparato");
  me.base.armor = me.base.resist = 0;
  step();
  const lost = (type: "physical" | "arts" | "true") => {
    const { hp } = me;
    hurt(foe, me, 100, type);
    return hp - me.hp;
  };
  for (const type of ["physical", "arts", "true"] as const) near(lost(type), 100);
  me.buffs.set("test", { mods: { less: 0.25 }, left: 99, health: 0 });
  for (const type of ["physical", "arts", "true"] as const) near(lost(type), 75);
  me.buffs.delete("test");
  near(lost("true"), 100);
});

// ---- One by one ----------------------------------------------------------------

test("Damazti copies armor and resistance, and no attack", () => {
  const n = numbersOf("damazti");
  const { me, shield, step } = used("damazti", { armor: true });
  step();
  near(shield, n.shield);
  near(me.attack, me.base.attack);
  near(me.armor, me.base.armor * (1 + n.copy / 100));
  near(me.resist, me.base.resist * (1 + n.copy / 100));
});

test("Ashlock shells whoever she fights, never someone behind", () => {
  const n = numbersOf("ashlock");
  const { me, enemies: [close, beside, far], begin, run, hits } = stage("ashlock", { foes: [[3, 3], [2, 3], [3, 0]] });
  begin();
  run(0.1);
  near(me.shield, (me.maxHp * n.shield) / 100);
  run(1.5);
  assert.equal(me.range, 1);
  near(hits(close)[0].amount, (me.attack * n.damage) / 100);
  near(hits(beside)[0].amount, (me.attack * n.damage * n.edge) / 1e4);
  assert.equal(hits(far).length, 0);
  near(close.speed * 100, close.base.speed * (100 - n.slow));
});

for (const id of ["liskarm", "nian", "penance", "shu", "gladiia", "waaifu", "zima", "swire", "enforcer", "degenbrecher", "mon3tr"])
  test(`${unitDef(id).name} is shielded first`, () => {
    const { me, begin, run } = stage(id);
    begin();
    run(0.1);
    near(me.shield, (me.maxHp * numbersOf(id).shield) / 100);
  });

test("Penance fights on with plain attacks", () => {
  const { me, enemies: [foe], begin, run, hits } = stage("penance");
  begin();
  run(4);
  assert.ok(hits(foe).length > 0);
  for (const { amount } of hits(foe)) near(amount, me.attack);
});

test("Mudrock heals in her stone, then stuns and strikes once", () => {
  const n = numbersOf("mudrock");
  const { me, enemies: [foe], hits, healed, seen } = used("mudrock");
  near(healed, n.heal);
  assert.equal(hits(foe).length, 1);
  near(hits(foe)[0].amount, (me.attack * n.damage) / 100);
  assert.ok(seen.some((cue) => cue.kind === "status" && cue.target === foe.id && cue.time === n.stun));
  assert.ok(!me.stance);
});

test("Hoederer burns none of his own health, and takes less damage", () => {
  const n = numbersOf("hoederer");
  const { me, begin, run, step } = stage("hoederer");
  let least = (me.hp = me.maxHp / 2);
  begin();
  run(2.5);
  assert.equal(me.buffs.get("stance")?.mods.less, n.less / 100);
  assert.equal(me.range, 1);
  for (let count = 0; count < 60; count++) {
    step();
    assert.ok(me.hp >= least);
    least = me.hp;
  }
});

test("Blemishine's attacks heal herself and an ally", () => {
  const { me, friends: [ally], begin, run, step } = stage("blemishine", { allies: [{ at: [2, 5] }] });
  step();
  me.hp = me.maxHp / 2;
  ally.hp = 10;
  begin();
  run(2.5);
  assert.ok(me.hp > me.maxHp / 2 && ally.hp > 10);
});

test("Miksaparato's attacks heal him", () => {
  const n = numbersOf("miksaparato");
  const { me, hits, healed, enemies: [foe] } = used("miksaparato");
  const saws = hits(foe).filter(({ amount }) => Math.abs(amount - (me.attack * n.damage) / 100) <= 1).length;
  assert.ok(saws >= 3);
  near(healed, saws * n.heal);
});

test("Hoshiguma turns whoever can reach her onto herself, and heals while she saws", () => {
  const n = numbersOf("hoshiguma");
  // The second is beside her, the third too far to reach her with its fists.
  const { me, friends: [ally], enemies: [front, beside, away], begin, finish } = stage("hoshiguma", { foes: [[3, 3], [2, 3], [3, 2]], allies: [{ at: [1, 4] }] });
  for (const foe of [front, beside, away]) foe.target = ally.id;
  me.hp = me.maxHp / 2;
  begin();
  finish();
  assert.deepEqual([front, beside, away].map(({ hex }) => distance(hex, me.hex)), [1, 1, 2]);
  assert.deepEqual([front, beside, away].map(({ target }) => target), [me.id, me.id, ally.id]);
  near(me.hp - me.maxHp / 2, (me.maxHp * n.heal) / 100);
});

test("Nearl stuns everyone near and fights on where she stands", () => {
  const n = numbersOf("nearl");
  const { me, enemies: [foe, second], begin, run, hits, seen } = stage("nearl", { foes: [[3, 3], [2, 2]] });
  begin();
  run(0.1);
  near(me.shield, (me.maxHp * n.shield) / 100);
  for (const one of [foe, second]) assert.ok(seen.some((cue) => cue.kind === "status" && cue.target === one.id && cue.time === n.stun));
  run(3);
  assert.equal(me.range, 1);
  near(hits(foe).at(-1)!.amount, me.attack);
  assert.equal(hits(foe).at(-1)!.type, "physical");
});

test("Specter cannot fall while Bone Fracture lasts, then heals and is not stunned", () => {
  const n = numbersOf("specter");
  const { me, enemies: [foe], begin, finish, run, hurt } = stage("specter");
  begin();
  run(0.5);
  near(me.attack, me.base.attack);
  hurt(foe, me, 1e6);
  assert.equal(me.hp, 1);
  me.sp = 0;
  finish();
  near(me.hp, 1 + (me.maxHp * n.heal) / 100);
  assert.equal(me.stunned, 0);
  assert.ok(me.sp < 10, `she gained ${me.sp} SP while it lasted`);
});

test("Waai Fu kicks whoever is beside her, and they gain no SP for a while", () => {
  const n = numbersOf("waaifu");
  const { me, enemies: [front, beside, away], begin, finish, hits } = stage("waaifu", { foes: [[3, 3], [2, 3], [3, 2]] });
  begin();
  finish();
  for (const foe of [front, beside]) {
    near(hits(foe)[0].amount, (me.attack * n.damage) / 100);
    assert.ok(foe.silenced > 0);
  }
  assert.equal(hits(away).length, 0);
});

test("Degenbrecher shields the nearest ally who is no tank", () => {
  const n = numbersOf("degenbrecher");
  const { me, friends: [tank, close, far], enemies: [foe], begin, finish, hits } =
    stage("degenbrecher", { allies: [{ id: "damazti", at: [2, 4] }, { id: "exusiai", at: [3, 6] }, { id: "gnosis", at: [3, 7] }] });
  begin();
  finish();
  near(close.shield, (me.maxHp * n.guard) / 100);
  assert.deepEqual([tank.shield, far.shield], [0, 0]);
  assert.equal(hits(foe).length, 2);
});

test("without anyone else to guard, Degenbrecher shields only herself", () => {
  const n = numbersOf("degenbrecher");
  const { me, friends: [tank], begin, run } = stage("degenbrecher", { allies: [{ id: "damazti", at: [2, 4] }] });
  begin();
  run(0.1);
  near(me.shield, (me.maxHp * n.shield) / 100);
  assert.equal(tank.shield, 0);
});

test("Zima's roar toughens her neighbours and herself twice as much, and gives no attack", () => {
  const n = numbersOf("zima");
  const { me, friends: [beside, away], begin, run } = stage("zima", { allies: [{ at: [2, 4] }, { at: [6, 7] }] });
  begin();
  run(0.3);
  for (const [one, times] of [[me, 2], [beside, 1], [away, 0]] as const) {
    near(one.armor, one.base.armor * (1 + (times * n.guard) / 100));
    near(one.resist, one.base.resist * (1 + (times * n.guard) / 100));
    near(one.attack, one.base.attack);
  }
});

test("Swire's neighbours gain attack and power, and she gains neither", () => {
  const n = numbersOf("swire");
  const { me, friends: [beside, away], begin, run } = stage("swire", { allies: [{ id: "ines", at: [2, 4] }, { id: "ines", at: [6, 7] }] });
  const [before, plain, other] = [me, beside, away].map(({ attack, power }) => ({ attack, power }));
  begin();
  run(0.3);
  near(beside.attack, plain.attack * (1 + n.share / 100));
  near(beside.power * 100, plain.power * (100 + n.share));
  assert.deepEqual([me, away].map(({ attack, power }) => ({ attack, power })), [before, other]);
});

test("Enforcer pushes and stuns whoever is beside him, by one tile", () => {
  const n = numbersOf("enforcer");
  const { me, enemies: [front, away], begin, until, hits, seen } = stage("enforcer", { foes: [[3, 3], [3, 1]] });
  begin();
  until(() => hits(front).length > 0, "he never fires");
  assert.equal(distance(front.hex, me.hex), 2);
  near(hits(front)[0].amount, n.damage * me.power);
  assert.equal(hits(front)[0].type, "arts");
  assert.ok(seen.some((cue) => cue.kind === "status" && cue.target === front.id && cue.time === n.stun));
  assert.equal(hits(away).length, 0);
});

/** Vigil with his shadows just called, and how much one of them takes. */
function shadows(more = 0) {
  const n = numbersOf("vigil");
  const scene = stage("vigil");
  scene.me.shield = more;
  scene.begin();
  scene.run(0.1);
  return { ...scene, n, foe: scene.enemies[0], each: (scene.me.maxHp * n.shield) / 100 };
}

test("Vigil's shadows shield him, and each bites whoever broke it", () => {
  const { me, foe, each, n, hurt } = shadows();
  near(me.shield, n.shadows * each);
  hurt(foe, me, each * 0.6);
  assert.equal(foe.taken, 0);
  hurt(foe, me, each * 0.6);
  near(foe.taken, me.attack * (n.bite / 100));
  hurt(foe, me, each * 0.9);
  near(foe.taken, 2 * me.attack * (n.bite / 100));
});

test("one huge hit breaks all of Vigil's shadows, and all of them bite if he stands", () => {
  const { me, foe, each, n, hurt } = shadows();
  hurt(foe, me, n.shadows * each + 1);
  assert.ok(me.alive);
  near(foe.taken, n.shadows * me.attack * (n.bite / 100));
  const late = shadows();
  late.hurt(late.foe, late.me, 1e7);
  assert.ok(!late.me.alive);
  assert.equal(late.foe.taken, 0);
});

test("another shield of Vigil's is used up after his shadows", () => {
  const { me, foe, each, n, hurt } = shadows(50);
  hurt(foe, me, n.shadows * each);
  near(me.shield, 50);
  near(foe.taken, n.shadows * me.attack * (n.bite / 100));
});

test("using it again brings back all of Vigil's shadows, and no more than that", () => {
  const { me, foe, each, n, hurt, finish, until } = shadows();
  hurt(foe, me, each * 1.5);
  finish();
  me.sp = me.maxSp;
  until(() => me.casts === 2, "he never uses it again");
  near(me.shield, n.shadows * each);
});

test("Vigil's wolf is seen until the last shadow breaks", () => {
  const { me, foe, each, n, hurt, fight } = shadows();
  const seen = () => fight.cues.flatMap((cue) => (cue.kind === "summon" && cue.id === me.id ? [cue.time] : []));
  assert.deepEqual(seen(), [Infinity]);
  hurt(foe, me, (n.shadows - 1) * each);
  assert.deepEqual(seen(), [Infinity]);
  hurt(foe, me, each * 1.01);
  assert.deepEqual(seen(), [Infinity, 0]);
});

test("a hit that Vigil's shadows take for a friend of Sui uses them up", () => {
  const fight = new Fight([{ ...unit("vigil", 3), items: [emblem("sui")] }, ...["nian", "dusk", "ling", "shu"].map((id, index) => unit(id, 21 + index, [], { star: 3 }))], [unit("damazti", 3)], 1);
  const inside = fight as unknown as { cast(self: Fighter, target: Fighter): void; act(self: Fighter): void; damage(...args: unknown[]): boolean };
  const [me, friend] = fight.fighters;
  const foe = fight.fighters.at(-1)!;
  for (const one of fight.fighters) one.rescue = one.crit = 0;
  foe.maxHp = foe.hp = 1e7;
  foe.armor = 0;
  const n = numbersOf("vigil");
  const use = () => {
    inside.cast(me, foe);
    while (me.using) inside.act(me);
  };
  use();
  const each = me.layers[0].left;
  inside.damage(foe, friend, me.shield, "true", false, "ability");
  assert.deepEqual([me.shield, me.layers.length], [0, 0]);
  near(foe.taken, n.shadows * me.attack * (n.bite / 100), "their bites");
  use();
  near(me.shield, n.shadows * each);
});

test("Vigil's shadows bite just as hard when a weak second strike breaks them", () => {
  const { fight, me, foe, each, n } = shadows();
  foe.twin = 0.5;
  foe.attack = each * n.shadows * 2.2;
  me.armor = 0;
  const before = foe.taken;
  (fight as unknown as { strike(self: Fighter, target: number): void }).strike(foe, me.id);
  near(foe.taken - before, n.shadows * me.attack * (n.bite / 100));
});
