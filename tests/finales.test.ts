// What the dearest units do at three stars in place of their skill.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Fight, STEP, type Cue, type Entrant, type Fighter } from "../lib/game/combat.ts";
import { distance, toArena } from "../lib/game/hex.ts";
import { Rng } from "../lib/game/rng.ts";
import { SURGE } from "../lib/game/rules.ts";
import { ALL_UNITS, baseOf, formsOf, unitDef, type UnitDef } from "../lib/game/set.ts";
import { describeSkill, finaleOf, scaling, skillName, skillNumbers, SKILLS, skillOf } from "../lib/game/skills.ts";

type Seen = Cue & { at: number };
type Spot = [col: number, row: number];
/** Whoever can have three stars. Wiš'adel never does. */
const DEAREST = ALL_UNITS.filter(({ id, cost, takenBy }) => cost === 5 && !takenBy && !formsOf(id).length);
const might = (star: number) => ({ attack: 100, power: 1, star });

const tileOf = (side: 0 | 1, [col, row]: Spot) =>
  Array.from({ length: 28 }, (_, tile) => tile).find((tile) => {
    const hex = toArena(tile, side);
    return hex.col === col && hex.row === row;
  })!;

/** One unit against foes who do nothing and last, unless told otherwise. */
function stage(id: string, { foes = [[3, 3], [1, 2], [5, 1], [0, 0]] as Spot[], allies = [] as Spot[], at = [3, 4] as Spot, star = 3, hp = 1e9, idle = true } = {}) {
  const place = (unit: string, spot: Spot, side: 0 | 1, uid: number, stars = 1): Entrant => ({ uid, defId: unit, star: stars, items: [], tile: tileOf(side, spot) });
  const fight = new Fight(
    [place(id, at, 0, 0, star), ...allies.map((spot, index) => place("zima", spot, 0, index + 1))],
    foes.map((spot, index) => place("damazti", spot, 1, index + 50)), 1,
  );
  const [me] = fight.fighters;
  const mates = fight.fighters.filter((one) => one.side === 0 && one !== me);
  const enemies = fight.fighters.filter((one) => one.side === 1);
  for (const one of fight.fighters) one.rescue = 0;
  for (const one of enemies) {
    one.maxHp = one.hp = hp;
    one.base.armor = one.base.resist = 0;
  }
  me.crit = 0;
  const seen: Seen[] = [];
  const step = () => {
    if (idle) for (const one of [...mates, ...enemies]) one.stunned = 99;
    const from = fight.cues.length;
    fight.step();
    for (const cue of fight.cues.slice(from)) seen.push({ ...cue, at: fight.time });
  };
  const run = (seconds: number) => {
    for (let count = Math.round(seconds / STEP); count > 0 && !fight.result; count--) step();
  };
  const begin = () => {
    me.sp = me.maxSp;
    if (me.reloads) me.rounds = 0;
    for (let guard = 0; !seen.some((cue) => cue.kind === "cast"); guard++) {
      assert.ok(guard < 200, `${id} never uses its skill`);
      step();
    }
    // Its opening comes a moment after.
    step();
  };
  const hits = (target?: Fighter, since = 0) =>
    seen.filter((cue): cue is Extract<Seen, { kind: "hit" }> => cue.kind === "hit" && cue.type !== "heal" && cue.source === me.id && cue.at >= since && (!target || cue.target === target.id));
  const of = <Kind extends Cue["kind"]>(kind: Kind) => seen.filter((cue) => cue.kind === kind) as Extract<Seen, { kind: Kind }>[];
  return { fight, me, mates, enemies, seen, step, run, begin, hits, of };
}

// ---- Which skill it is ------------------------------------------------------

test("a finale takes the place of a skill at three stars, for the dearest only", () => {
  for (const def of DEAREST) {
    const finale = finaleOf(def, 3);
    assert.ok(finale, `${def.id} has none`);
    assert.equal(skillOf(def, 3), finale);
    assert.notEqual(skillName(def, 3), def.skill.name);
    for (const star of [1, 2]) {
      assert.equal(finaleOf(def, star), undefined);
      assert.equal(skillOf(def, star), SKILLS[def.skill.code]);
      assert.equal(skillName(def, star), def.skill.name);
    }
    assert.equal(finaleOf({ ...def, cost: 4 } as UnitDef, 3), undefined);
  }
});

test("a finale has its own numbers and text", () => {
  for (const def of DEAREST) {
    const finale = finaleOf(def, 3)!;
    assert.deepEqual(skillNumbers(def, 3), Object.fromEntries(Object.entries(finale.numbers).map(([key, { value }]) => [key, value])));
    const text = (star: number) => describeSkill(def, might(star)).map((piece) => piece.text).join("");
    assert.ok(!/[[\]{}]/.test(text(3)), `${def.id}: ${text(3)}`);
    assert.notEqual(text(3), text(1));
    for (const key of Object.keys(finale.numbers)) assert.ok(finale.text.includes(`{${key}}`), `${def.id} never speaks of ${key}`);
  }
});

test("the table of a dear unit's numbers has all three stars, whichever it has now", () => {
  for (const def of DEAREST) {
    const finale = finaleOf(def, 3)!;
    const tables = [1, 2, 3].map((star) => scaling(def, might(star)));
    for (const table of tables) {
      for (const { values } of table) assert.equal(values.length, 3);
      assert.deepEqual(table.map(({ key }) => key), tables[0].map(({ key }) => key), def.id);
      // Every star has its damage in it.
      for (const index of [0, 1, 2]) assert.ok(table.some(({ stat, values }) => stat && values[index] !== "–"), `${def.id} at ${index + 1}`);
    }
    for (const { key, values } of tables[0]) assert.equal(values[2] === "–", !Object.hasOwn(finale.numbers, key), `${def.id}: ${key}`);
    // What does not grow with a stat is only compared where every star has it.
    for (const { stat, values } of tables[0]) if (!stat) assert.ok(!values.includes("–") && new Set(values).size > 1);
  }
  const burn = scaling(unitDef("talulah"), might(1)).find(({ key }) => key === "burn")!;
  assert.deepEqual(burn.values.slice(0, 2), ["–", "–"]);
  assert.equal(burn.share, undefined);
  // He walks for these seconds, and at fewer stars his ability lasts as long: two different things.
  assert.ok(!scaling(unitDef("mlynar"), might(1)).some(({ key }) => key === "time"));
});

test("another skill of a dear unit still grows as before", () => {
  const def = { ...unitDef("chen"), skill: { ...unitDef("chen").skill, code: "sheathed", numbers: {} } };
  assert.equal(finaleOf(def, 3), undefined);
  assert.equal(skillNumbers(def, 3).damage, SKILLS.sheathed.numbers.damage.value * SURGE[5]!);
});

// ---- Every finale -----------------------------------------------------------

for (const { id } of DEAREST) {
  test(`${id}: nothing stops a finale once it has begun`, () => {
    const { fight, me, begin, run, enemies, of } = stage(id);
    begin();
    assert.equal(of("finale").length, 1);
    const inside = fight as unknown as { stun(who: Fighter, time: number): void; shove(who: Fighter, to: Fighter, tiles: number, way: 1 | -1): void };
    const { hex } = me;
    inside.stun(me, 5);
    inside.shove(me, enemies[0], 2, 1);
    assert.equal(me.stunned, 0);
    assert.deepEqual(me.hex, hex);
    run(1);
    inside.stun(me, 5);
    assert.equal(me.stunned, 0);
  });

  // The guard fells them in turn, and the medic wins by standing with her own.
  if (id !== "amiya-guard" && id !== "amiya-medic") test(`${id}: it reaches every enemy, however far`, () => {
    const { begin, run, enemies, hits } = stage(id);
    begin();
    run(9);
    for (const foe of enemies) assert.ok(hits(foe).length, `${foe.hex.col},${foe.hex.row} is never hurt`);
  });

  test(`${id}: it is over when its user falls`, () => {
    const { fight, me, begin, run, hits } = stage(id, { allies: [[0, 7]] });
    begin();
    run(2);
    (fight as unknown as { fall(who: Fighter, by: Fighter): void }).fall(me, me);
    // What is in the air still lands.
    run(1);
    const { time } = fight;
    run(4);
    assert.deepEqual(hits(undefined, time), []);
  });

  test(`${id}: it is not there at two stars`, () => {
    const { begin, run, of } = stage(id, { star: 2 });
    begin();
    run(3);
    assert.equal(of("finale").length, 0);
  });
}

// ---- The eleven -------------------------------------------------------------

test("Talulah: three huge dragons cross back and forth for good, and what they touch burns", () => {
  const { me, begin, run, enemies, of, hits, fight } = stage("talulah");
  begin();
  run(12);
  const crossings = of("cross");
  assert.ok(crossings.length >= 9, `${crossings.length} crossings`);
  assert.ok(crossings.every(({ scale }) => scale! > 1));
  assert.deepEqual(new Set(crossings.map(({ from, to }) => Math.sign(to.x - from.x))), new Set([1, -1]));
  assert.equal(new Set(crossings.map(({ from }) => from.y)).size, 3);
  assert.equal(me.action?.kind === "cast", false, "she is free to act");
  assert.equal(me.casts, 1);
  // Burning goes on between passes.
  assert.ok(hits(enemies[3], fight.time - 1).length >= 2);
});

test("Ch'en: time stops for every enemy, and all her wounds land at once", () => {
  const { me, begin, step, enemies, of, hits, fight } = stage("chen", { idle: false });
  begin();
  while (me.action?.kind === "cast") {
    if (!hits().length) for (const foe of enemies) assert.ok(foe.stunned > 0, "no one moves before the end");
    step();
  }
  assert.equal(of("status").every(({ status }) => status === "frozen"), true);
  for (const foe of enemies) assert.equal(hits(foe).length, 1);
  assert.equal(new Set(hits().map(({ at }) => at)).size, 1);
  assert.ok(of("dash").length >= 5);
  assert.ok(fight.time > 2);
});

test("Młynar: nothing harms him as he walks, and one swing crosses the field", () => {
  const { me, begin, run, enemies, of, hits, fight } = stage("mlynar", { at: [3, 7], foes: [[3, 4], [1, 1], [5, 0]], idle: false });
  me.hp = me.maxHp = 5000;
  // Close enough to begin from where he stands.
  me.base.range = 9;
  const from = me.hex;
  begin();
  const { hp } = me;
  me.base.range = 1;
  run(1.5);
  assert.equal(me.hp, hp);
  assert.deepEqual(hits(), []);
  assert.ok(distance(from, me.hex) >= 1, "he walks");
  run(3);
  assert.equal(of("cross").length, 1);
  for (const foe of enemies) assert.deepEqual(hits(foe).slice(0, 2).map(({ type }) => type).sort(), ["arts", "true"], "everyone is hit twice");
  assert.ok(fight.time > 0);
});

test("Wang: stones fill the enemy's side, and then all of it goes off", () => {
  const { begin, run, enemies, of, hits } = stage("wang");
  begin();
  run(6);
  const stones = of("stone").slice(0, 28);
  assert.equal(new Set(stones.map(({ hex }) => hex.row * 7 + hex.col)).size, 28);
  assert.ok(stones.every(({ hex }) => hex.row < 4));
  const last = Math.max(...stones.map(({ at }) => at));
  const blasts = hits().filter(({ amount }) => amount > 1000);
  assert.equal(blasts.filter(({ at }) => at < last).length, 0);
  for (const foe of enemies) assert.ok(blasts.some(({ target }) => target === foe.id));
});

test("Gladiia: the whirlpool drags everyone in and never closes", () => {
  const { begin, run, enemies, of, hits, fight } = stage("gladiia", { foes: [[0, 0], [6, 0], [3, 3]] });
  const middle = { col: 3, row: 3 };
  begin();
  const before = enemies.map((foe) => distance(foe.hex, middle));
  run(10);
  assert.equal(of("whirl").length, 1);
  enemies.forEach((foe, index) => {
    assert.ok(distance(foe.hex, middle) <= Math.min(2, before[index]));
    assert.ok(hits(foe, fight.time - 1).length, "it still hurts");
  });
});

test("Andoain: once the scan is over he fires at everyone, again and again, and never stops", () => {
  const { me, begin, run, hits, fight, enemies } = stage("andoain", { foes: [[3, 3], [1, 2], [5, 1], [0, 0], [6, 0], [2, 0], [4, 1]] });
  begin();
  run(8);
  assert.equal(skillName(unitDef("andoain"), 3), "Dust Without End");
  assert.equal(me.casts, 1);
  for (const foe of enemies) {
    const blows = hits(foe).filter(({ amount }) => amount > me.attack * 1.05);
    assert.ok(blows.filter(({ at }) => at > fight.time - 3).length >= 2, "each is still hit at the end");
  }
});

test("Andoain: one enemy left is still hit again and again", () => {
  const { begin, run, hits, fight } = stage("andoain", { foes: [[3, 2]] });
  begin();
  run(6);
  assert.ok(hits(undefined, fight.time - 2).length > 1);
});

test("Lappland: a drone for every enemy, and two more for each that falls", () => {
  const { begin, run, enemies, of } = stage("lappland");
  const preys = () => new Set(of("launch").filter(({ by }) => by === "ability").map(({ target }) => target)).size;
  begin();
  run(2);
  assert.equal(preys(), enemies.length);
  const count = (from: number) => of("land").filter(({ by, at }) => by === "ability" && at > from).length;
  const one = stage("lappland");
  one.begin();
  one.run(2);
  const before = one.of("land").filter(({ by, at }) => by === "ability" && at > one.fight.time - 1).length;
  one.enemies[3].hp = 1;
  one.run(3);
  assert.equal(one.enemies[3].alive, false);
  const after = one.of("land").filter(({ by, at }) => by === "ability" && at > one.fight.time - 1).length;
  assert.ok(after > before, `${before} bites a second, then ${after}`);
  assert.ok(count(0) > 0);
});

test("Reed: everyone burns for good, and one who falls sets off those near", () => {
  const { begin, run, enemies, hits, fight, of } = stage("reed", { foes: [[3, 3], [4, 3], [0, 0]] });
  begin();
  run(4);
  for (const foe of enemies) assert.ok(hits(foe, fight.time - 1).length >= 2, "still burning");
  const beside = enemies[1];
  const { time } = fight;
  const usual = Math.max(...hits(beside).map(({ amount }) => amount));
  enemies[0].hp = 1;
  run(1.5);
  assert.equal(enemies[0].alive, false);
  assert.ok(of("land").some(({ burst, target }) => burst && target === enemies[0].id));
  assert.ok(Math.max(...hits(beside, time).map(({ amount }) => amount)) > usual);
});

test("Amiya the caster: the rows shatter faster, erase whoever is on them, and never mend", () => {
  const { me, begin, run, enemies, of } = stage("amiya-caster", { hp: 4000 });
  const [first, late] = enemies;
  late.hp = late.maxHp = 1e9;
  begin();
  run(4);
  const rows = of("shatter");
  assert.deepEqual(rows.map(({ row }) => row), [7, 6, 5, 4, 3, 2, 1, 0]);
  assert.ok(rows.every(({ time }) => time === Infinity));
  assert.ok(rows[7].at - rows[0].at < 2.6);
  assert.deepEqual(enemies.filter(({ alive }) => alive), [late]);
  assert.ok(!first.alive && me.alive);
  // Long after, it still takes whoever is left.
  run(6);
  late.hp = 100;
  run(1);
  assert.equal(late.alive, false);
});

test("Amiya the guard: gone from sight, she takes the weakest first, one after another", () => {
  const { me, begin, run, enemies, of } = stage("amiya-guard", { hp: 3000 });
  enemies.forEach((foe, index) => (foe.hp = foe.maxHp = 3000 - index * 500));
  begin();
  assert.ok([...me.buffs.values()].some(({ mods }) => mods.gone && mods.immune));
  run(5);
  assert.deepEqual(of("death").map(({ id }) => id), [...enemies].reverse().map(({ id }) => id));
});

test("Amiya the medic: the fallen stand again at full health, and enemies near her cannot attack", () => {
  const { fight, me, mates, begin, run, enemies, of } = stage("amiya-medic", { allies: [[1, 6], [5, 6]] });
  const inside = fight as unknown as { fall(who: Fighter, by: Fighter): void };
  inside.fall(mates[0], enemies[0]);
  begin();
  run(2);
  assert.ok(mates[0].alive);
  assert.equal(mates[0].hp, mates[0].maxHp);
  inside.fall(mates[1], enemies[0]);
  run(2);
  assert.ok(mates[1].alive, "whoever falls later rises too");
  assert.ok(of("rise").length >= 2);
  assert.equal(new Set(fight.fighters.filter(({ alive }) => alive).map(({ hex }) => hex.row * 7 + hex.col)).size, fight.fighters.filter(({ alive }) => alive).length);
  assert.equal(of("field").length, 1);
  assert.ok(distance(me.hex, enemies[0].hex) <= 2);
  assert.ok([...enemies[0].buffs.values()].some(({ mods }) => mods.disarmed));
});

test("enemies near the medic do not attack at all", () => {
  const { begin, run, of, fight, enemies } = stage("amiya-medic", { foes: [[3, 3]], idle: false });
  begin();
  run(1.5);
  const { time } = fight;
  run(4);
  assert.equal(of("attack").filter(({ id, at }) => id === enemies[0].id && at > time).length, 0);
});

const HALF = 3;
/** Whom each swipe of Mon3tr struck, in turn. */
function swipes({ hits }: ReturnType<typeof stage>, enemies: Fighter[]): string[] {
  const byTime = new Map<number, number[]>();
  for (const { at, target } of hits()) byTime.set(at, [...(byTime.get(at) ?? []), enemies.findIndex(({ id }) => id === target)]);
  return [...byTime.values()].map((struck) => struck.sort().join(""));
}

test("Mon3tr: she tears across one half and then the other, for good, and the middle belongs to both", () => {
  const { every, damage } = skillNumbers(unitDef("mon3tr"), 3);
  const on = stage("mon3tr", { foes: [[HALF, 3], [1, 2], [5, 1], [0, 0]] });
  const { me, begin, run, enemies, of, hits } = on;
  begin();
  const from = me.hex;
  run(8);
  const list = swipes(on, enemies);
  assert.ok(list.length >= 8, `${list.length} swipes`);
  list.forEach((struck, index) => assert.equal(struck, index % 2 ? "02" : "013"));
  const [first, second] = [...new Set(hits().map(({ at }) => at))];
  assert.ok(Math.abs(second - first - every) <= STEP + 1e-6);
  assert.ok(hits().every(({ type, amount }) => type === "true" && Math.abs(amount - (me.attack * damage) / 100) < 1));
  assert.equal(of("quake").length, list.length);
  assert.deepEqual(of("swipe").slice(0, 2).map(({ hex }) => Math.sign(hex.col - HALF)), [-1, 1]);
  assert.deepEqual([me.hex, me.casts, of("attack").filter(({ id }) => id === me.id).length], [from, 1, 0]);
  assert.equal(me.sp, 0, "she needs no more SP");
});

test("Mon3tr: an empty half costs no swipe", () => {
  const on = stage("mon3tr", { foes: [[5, 3], [6, 1]] });
  on.begin();
  on.run(8);
  const list = swipes(on, on.enemies);
  assert.ok(list.length >= 8, `${list.length} swipes`);
  assert.ok(list.every((struck) => struck === "01"));
  assert.ok(on.of("swipe").every(({ hex }) => hex.col > HALF));
});

test("Mon3tr: her claws land when her sprite swings them", () => {
  const { of, begin, run, hits, me } = stage("mon3tr");
  begin();
  run(5);
  const [cast] = of("cast");
  const held = cast.steps.find(({ loop }) => loop)!;
  const clip = unitDef("mon3tr").skill.clips.attack!;
  assert.equal(held.clip, clip.name);
  for (const { at } of hits()) {
    const drawn = ((at - cast.at - held.at) * held.rate) % clip.duration;
    assert.ok(Math.abs(drawn - clip.hits[0]) <= 2 * STEP * held.rate, `${drawn.toFixed(2)} of ${clip.duration}`);
  }
  assert.ok(me.alive);
});

test("Mon3tr: once Command Link raises her, she may use it again", () => {
  const { fight, me, enemies, begin, run, of } = stage("mon3tr", { idle: false, allies: [[0, 7]] });
  begin();
  run(2);
  const inside = fight as unknown as { fall(who: Fighter, by: Fighter): void; raise(who: Fighter, share?: number): void };
  inside.fall(me, enemies[0]);
  inside.raise(me, 0.4);
  me.sp = me.maxSp;
  run(2);
  assert.equal(of("finale").length, 2);
});

/** Seconds from the cast to the win in even fights, with seven others beside it, from the shortest to the longest. */
function waits(unit: UnitDef): number[] {
  const others = ALL_UNITS.filter(({ id, cost, takenBy }) => cost >= 3 && !takenBy && !formsOf(id).length && baseOf(id) !== baseOf(unit.id));
  const list: number[] = [];
  for (let seed = 1; seed <= 24; seed++) {
    const rng = new Rng(seed);
    const picked = rng.shuffle(others);
    const team = (units: UnitDef[]): Entrant[] => {
      const [front, back] = [0, 21].map((first) => rng.shuffle(Array.from({ length: 7 }, (_, col) => first + col)));
      return units.map((one, uid) => ({
        uid, defId: one.id, star: one === unit ? 3 : 2, items: [], gold: 30, tile: ((one.range > 1 && back.length) || !front.length ? back : front).pop()!,
      }));
    };
    const fight = new Fight(team([unit, ...picked.slice(0, 7)]), team(picked.slice(7, 15)), seed);
    let cast: number | null = null;
    while (!fight.result) {
      fight.step();
      if (cast === null && fight.cues.some((cue) => cue.kind === "finale" && cue.id === fight.fighters[0].id)) cast = fight.time;
      fight.cues.length = 0;
    }
    if (cast !== null && fight.result.winner === 0) list.push(fight.time - cast);
  }
  return list.sort((a, b) => a - b);
}

for (const unit of DEAREST)
  test(`${unit.id}: the win comes soon after the cast, but not before it is seen`, () => {
    const list = waits(unit);
    assert.ok(list.length >= 20, `${list.length} of 24 won with it`);
    const middle = list[list.length >> 1];
    assert.ok(middle >= 1.5 && middle <= 5, `${middle.toFixed(1)} seconds`);
  });

test("two finales at once: neither stops the other", () => {
  const foe = { uid: 1, defId: "chen", star: 3, items: [], tile: 3 };
  const fight = new Fight([{ uid: 0, defId: "talulah", star: 3, items: [], tile: 3 }], [foe], 4);
  for (const one of fight.fighters) {
    one.hp = one.maxHp = 1e9;
    one.sp = one.maxSp;
  }
  for (let time = 0; time < 6; time += STEP) fight.step();
  assert.equal(fight.cues.filter(({ kind }) => kind === "finale").length >= 2, true);
  for (const one of fight.fighters) assert.ok(one.damageDealt > 0);
});
