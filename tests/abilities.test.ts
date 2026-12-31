import assert from "node:assert/strict";
import { test } from "node:test";
import { Fight, STEP, type Cue, type Entrant, type Fighter } from "../lib/game/combat.ts";
import { COLS, distance, hexIndex, ROWS, toArena } from "../lib/game/hex.ts";
import { TIME } from "../lib/game/rules.ts";
import { UNITS, unitDef, type UnitDef } from "../lib/game/set.ts";
import { describeSkill, skillNumbers, SKILLS, skillOf } from "../lib/game/skills.ts";
import { attackTiming, openTiming, strikeTiming } from "../lib/game/timing.ts";

type Seen = Cue & { at: number };
type Spot = [col: number, row: number];

const tileOf = (side: 0 | 1, [col, row]: Spot) =>
  Array.from({ length: 28 }, (_, tile) => tile).find((tile) => {
    const hex = toArena(tile, side);
    return hex.col === col && hex.row === row;
  })!;

/**
 * One unit at the front, facing tough enemies who do nothing. Rows 0 to 3 are the enemy's
 * half and 4 to 7 its own. Everyone else's armor is gone, so damage is easy to check.
 */
function stage(id: string, { foes = [[3, 3]] as Spot[], allies = [] as Spot[], at = [3, 4] as Spot, seed = 1, foe = "damazti" } = {}) {
  const place = (unit: string, spot: Spot, side: 0 | 1, uid: number): Entrant => ({
    uid, defId: unit, star: 1, items: [], tile: tileOf(side, spot),
  });
  const fight = new Fight(
    [place(id, at, 0, 0), ...allies.map((spot, index) => place("zima", spot, 0, index + 1))],
    foes.map((spot, index) => place(foe, spot, 1, index + 50)),
    seed,
  );
  const [me] = fight.fighters;
  const others = fight.fighters.slice(1);
  const enemies = fight.fighters.filter((one) => one.side === 1);
  for (const one of fight.fighters) one.rescue = 0;
  for (const one of enemies) one.maxHp = one.hp = 1e6;
  for (const one of enemies) one.base.armor = one.base.resist = 0;
  me.crit = 0;
  const seen: Seen[] = [];
  const step = () => {
    for (const one of others) one.stunned = 99;
    const from = fight.cues.length;
    fight.step();
    for (const cue of fight.cues.slice(from)) seen.push({ ...cue, at: fight.time });
  };
  const run = (seconds: number) => {
    for (let count = Math.round(seconds / STEP); count > 0 && !fight.result; count--) step();
  };
  /** Starts the skill at once. */
  const begin = () => {
    me.sp = me.maxSp;
    for (let guard = 0; !seen.some((cue) => cue.kind === "cast"); guard++) {
      assert.ok(guard < 200, `${id} never uses its skill`);
      step();
    }
    return seen.find((cue) => cue.kind === "cast") as Extract<Seen, { kind: "cast" }>;
  };
  /** Until the skill and its stance are over. */
  const finish = () => {
    for (let guard = 0; me.using; guard++) {
      assert.ok(guard < 400, `${id}'s skill never ends`);
      step();
    }
  };
  const hits = (target?: Fighter) =>
    seen.filter((cue): cue is Extract<Seen, { kind: "hit" }> => cue.kind === "hit" && cue.source === me.id && (!target || cue.target === target.id));
  const values = skillNumbers(unitDef(id));
  return { fight, me, enemies, others, seen, step, run, begin, finish, hits, n: values };
}
const near = (actual: number, expected: number, what = "") =>
  assert.ok(Math.abs(actual - expected) <= Math.max(1, Math.abs(expected) * 0.01), `${what} ${actual} is not ${expected}`);

// ---- Timing ------------------------------------------------------------------

test("clips are fitted without losing the spacing of their hits", () => {
  const clip = { name: "a", duration: 3, hits: [1, 1.2, 1.4] };
  const strike = strikeTiming(clip, 3);
  assert.deepEqual([strike.from, strike.rate, strike.beats], [0.5, 1, [0.5, 0.7, 0.9]]);
  assert.equal(strikeTiming(clip, 5).beats.length, 5, "missing hits are added");
  assert.equal(strikeTiming({ ...clip, hits: [] }, 1).beats.length, 1);
  const long = strikeTiming({ name: "b", duration: 9, hits: [1, 7] }, 2);
  assert.ok(long.time < 3.5, `took ${long.time}`);
  const attack = attackTiming(clip, 0.25, 3);
  near(attack.beats[0], 0.25);
  assert.ok(openTiming({ name: "c", duration: 4, hits: [] }).time <= 1.2);
});

// ---- All skills ----------------------------------------------------------------

test("every skill's text and numbers agree", () => {
  for (const [code, skill] of Object.entries(SKILLS)) {
    const named = new Set([...skill.text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]));
    assert.deepEqual([...named].sort(), Object.keys(skill.numbers).sort(), code);
    assert.ok(skill.hit || skill.tick || skill.stance || skill.open || skill.always, code);
  }
  for (const def of UNITS) {
    const text = describeSkill(def, { attack: 50, power: 1, star: 1 }).map((piece) => piece.text).join("");
    assert.ok(!/[{}[\]]|NaN|undefined/.test(text), `${def.id}: ${text}`);
  }
});

test("each unit's skill begins with its clips, does something and ends", () => {
  for (const { id, skill } of UNITS) {
    const { me, seen, begin, run, fight, hits } = stage(id, { foes: [[3, 3], [2, 3], [4, 2]], allies: [[2, 5]] });
    for (const ally of fight.fighters) if (ally.side === 0) ally.hp = ally.maxHp * 0.5;
    const begun = begin();
    const wanted = [skill.clips.open, skill.clips.hold, skill.clips.strike].flatMap((clip) => (clip ? [clip.name] : []));
    assert.deepEqual(begun.steps.map((step) => step.clip), wanted, id);
    run(9);
    assert.ok(hits().length > 0 || me.casts > 1, `${id} does nothing`);
    assert.ok(me.casts > 0 && me.hp > 0 && Number.isFinite(me.hp), id);
    // Shuo takes his stance on a later use. Mudrock's clip is left from a stance she no longer has.
    if (skill.clips.attack && SKILLS[skill.code].stance && id !== "shuo") assert.ok(seen.some((cue) => cue.kind === "attack" && cue.step?.clip === skill.clips.attack!.name), id);
    assert.ok(begun.time < 5.5, `${id} is busy for ${begun.time}`);
  }
});

test("the plain skills work for any unit", () => {
  const def = unitDef("degenbrecher");
  const own = def.skill;
  for (const code of Object.keys(SKILLS).filter((key) => key.startsWith("plain-"))) {
    (def as UnitDef).skill = { code, name: code, numbers: {}, clips: {} };
    const { me, begin, finish, hits } = stage("degenbrecher");
    me.hp = 100;
    begin();
    finish();
    assert.ok(hits().length || me.hp > 100 || me.shield > 0, code);
  }
  def.skill = own;
});

test("a stun ends a skill but not a stance, and wastes no SP before the first effect", () => {
  const early = stage("w");
  early.begin();
  early.me.stunned = 0.5;
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
  (early.fight as any).stun(early.me, 0.5);
  assert.equal(early.me.using, null);
  assert.equal(early.me.sp, early.me.maxSp);

  const late = stage("patriot");
  late.begin();
  late.run(2);
  assert.ok(late.me.stance);
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
  (late.fight as any).stun(late.me, 0.5);
  assert.ok(late.me.stance && late.me.using);
  late.finish();
  assert.ok(!late.me.stance && !late.me.buffs.size);
});

/* eslint-disable @typescript-eslint/no-explicit-any */
test("an opening that has done nothing to anyone costs no SP when a stun cuts it short", () => {
  for (const id of ["talulah", "ling", "jieyun", "hoshiguma", "mlynar", "vigil"]) {
    const { fight, me, begin, run } = stage(id);
    begin();
    run(2 * STEP);
    assert.equal(me.action?.kind, "cast", id);
    (fight as any).stun(me, 0.5);
    assert.equal(me.using, null, id);
    assert.equal(me.sp, me.maxSp, id);
    assert.equal(me.casts, 0, id);
    // It is used in full once the stun ends, and paid for once.
    run(4);
    assert.equal(me.casts, 1, id);
    assert.ok(me.sp < me.maxSp, id);
  }
});

test("an opening that has already helped or hurt someone is paid for", () => {
  const { fight, me, begin, run } = stage("patriot");
  begin();
  run(2 * STEP);
  assert.equal(me.action?.kind, "cast");
  assert.ok(me.shield > 0);
  (fight as any).stun(me, 0.5);
  assert.equal(me.sp, 0);
  assert.equal(me.casts, 1);
});

test("a skill that only has to be held is paid for as soon as it is held", () => {
  const { fight, me, begin, run } = stage("nian");
  const { time } = begin();
  run(time - 1);
  assert.equal(me.action?.kind, "cast");
  (fight as any).stun(me, 0.5);
  assert.equal(me.casts, 1);
  assert.ok(me.sp < me.maxSp);
});

test("being pushed adds nothing to the stun that comes with it", () => {
  const { fight, me, enemies, run, seen } = stage("zima");
  run(1);
  const from = me.hex;
  (fight as any).shove(me, enemies[0], 2, 1);
  (fight as any).stun(me, 1.25);
  assert.equal(distance(from, me.hex), 2);
  const start = fight.time;
  run(3);
  const walk = seen.find((cue) => cue.kind === "move" && cue.id === me.id && !cue.thrown && cue.at > start)!;
  assert.ok(Math.abs(walk.at - start - 1.25) < 2 * STEP, `it stood still for ${(walk.at - start).toFixed(2)} s`);
});
/* eslint-enable @typescript-eslint/no-explicit-any */

test("no SP is gained until a skill is over", () => {
  const { me, begin, run } = stage("exusiai");
  begin();
  run(2);
  assert.ok(me.stance);
  assert.equal(me.sp, 0);
  run(4);
  assert.ok(!me.stance && me.sp > 0);
});

test("a skill moves on when its target falls", () => {
  const { enemies, begin, finish, hits, n } = stage("chen", { foes: [[3, 3], [2, 3]] });
  enemies[0].hp = enemies[0].maxHp = 60;
  begin();
  finish();
  assert.ok(!enemies[0].alive);
  assert.equal(hits().length, 10);
  assert.ok(enemies[1].stunned > 0 && n.stun > 0);
});

// ---- One by one ----------------------------------------------------------------

const FULL = TIME.combat;
const CHECKS: Record<string, () => void> = {
  talulah() {
    const { me, enemies, others, step, begin, hits, n } = stage("talulah", { foes: [[3, 3], [2, 3], [3, 0]] });
    begin();
    others.forEach((one) => (one.stunned = 0));
    while (hits().length < 2) step();
    near(hits(enemies[0])[0].amount, me.power * n.damage);
    near(hits(enemies[1])[0].amount, (me.power * n.damage * n.edge) / 100);
    assert.equal(hits(enemies[2]).length, 0);
  },
  patriot() {
    const { me, begin, run, hits, n } = stage("patriot");
    const armor = me.armor;
    begin();
    run(0.1);
    assert.ok(me.shield > 0);
    run(2.1);
    near(me.armor, armor * (1 + n.guard / 100));
    near(hits().at(-1)!.amount, (me.attack * n.damage) / 100);
    assert.ok(hits().length >= 4);
  },
  raidian() {
    const { enemies, begin, run } = stage("raidian");
    const speed = enemies[0].speed;
    begin();
    run(2);
    near(enemies[0].speed * 100, speed * 75);
  },
  frostnova() {
    const { enemies, begin, finish, run } = stage("frostnova", { foes: [[3, 3], [2, 3]] });
    begin();
    finish();
    run(0.5);
    assert.ok(enemies.every((foe) => foe.buffs.has("chill")));
  },
  crownslayer() {
    const { me, begin, run } = stage("crownslayer");
    const attack = me.attack;
    begin();
    run(0.5);
    near(me.attack, attack * 1.9);
  },
  faust() {
    const { me, enemies, begin, finish, run, hits, n } = stage("faust");
    enemies[0].base.armor = 300;
    begin();
    finish();
    run(0.5);
    near(hits()[0].amount, (me.attack * n.damage) / 100);
  },
  zima() {
    const { me, others, begin, run } = stage("zima", { allies: [[2, 4], [6, 7]] });
    const [mine, beside, apart] = [me, others[0], others[1]].map((one) => one.armor);
    begin();
    run(0.3);
    near(me.armor, mine * 1.4);
    near(others[0].armor, beside * 1.2);
    near(others[1].armor, apart);
  },
  mephisto() {
    const { others, begin, finish } = stage("mephisto", { allies: [[2, 6], [3, 6], [4, 6], [5, 6]] });
    const team = others.slice(0, 4);
    team.forEach((ally, index) => (ally.hp = ally.maxHp * (0.1 + index * 0.1)));
    const before = team.map((ally) => ally.hp);
    begin();
    finish();
    assert.deepEqual(team.map((ally, index) => ally.hp > before[index]), [true, true, true, false]);
  },
  reed() {
    const { me, enemies, begin, finish, run, hits, n } = stage("reed", { foes: [[3, 3], [2, 3], [4, 3]], allies: [[2, 5]] });
    begin();
    run(2.5);
    const lit = enemies.filter((foe) => hits(foe).length);
    assert.equal(lit.length, n.targets, "two are struck and set alight");
    const apart = enemies.find((foe) => !lit.includes(foe))!;
    const before = hits(apart).length;
    lit[0].hp = 1;
    run(1);
    assert.ok(!lit[0].alive);
    assert.ok(hits(lit[1]).length || hits(apart).length > before, "the explosion reaches others");
    finish();
    const [left] = enemies.filter((foe) => foe.alive);
    me.stunned = 99;
    run(1.5);
    const { hp } = left;
    run(2);
    assert.equal(left.hp, hp, "the fire dies with the skill");
  },
  theresis() {
    const { enemies, begin, finish, hits } = stage("theresis", { foes: [[3, 3], [2, 3], [3, 2], [6, 0]] });
    begin();
    finish();
    assert.deepEqual(enemies.map((foe) => hits(foe).length), [1, 1, 1, 0]);
  },
  closure() {
    const { enemies, begin, run, hits } = stage("closure", { foes: [[3, 3], [2, 3]] });
    begin();
    run(4.5);
    assert.ok(hits(enemies[1]).length > 0 && hits(enemies[1]).length < hits(enemies[0]).length);
    assert.ok(enemies[0].buffs.get("qed")!.mods.speed! >= -0.6);
  },
  logos() {
    const { enemies, begin, run, hits } = stage("logos", { foes: [[3, 3], [2, 3], [4, 3], [3, 2], [2, 2]] });
    begin();
    run(1.8);
    assert.equal(enemies.filter((foe) => hits(foe).length).length, 4);
  },
  warfarin() {
    const { me, others, begin, finish, n } = stage("warfarin", { allies: [[2, 6]] });
    others[0].hp = 10;
    begin();
    finish();
    near(others[0].hp - 10, (me.power * n.heal + (others[0].maxHp * n.bonus) / 100) * 1.5);
  },
  mudrock() {
    const { fight, me, enemies, begin, run, hits } = stage("mudrock", { foes: [[3, 3], [2, 3]] });
    begin();
    run(1);
    /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
    assert.equal((fight as any).damage(enemies[0], me, 100, "physical", false, "attack"), false);
    assert.ok(enemies[0].buffs.has("stone"));
    run(2);
    assert.ok(hits(enemies[1]).length > 0 && enemies[1].stunned > 0);
    /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
    assert.equal((fight as any).damage(enemies[0], me, 100, "physical", false, "attack"), true);
  },
  ines() {
    const { fight, me, enemies, others, begin, run } = stage("ines", { allies: [[4, 4]] });
    const speed = me.speed;
    begin();
    run(3);
    assert.ok(me.speed > speed && enemies[0].speed < enemies[0].base.speed);
    /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
    assert.equal((fight as any).nearestEnemy(enemies[0]), others[0]);
  },
  w() {
    const { me, enemies, begin, finish, run, hits, n } = stage("w", { foes: [[3, 3], [2, 3]] });
    begin();
    finish();
    run(0.5);
    near(hits(enemies[0])[0].amount, (me.attack * n.damage) / 100);
    assert.equal(hits(enemies[1]).length, 1);
  },
  hoederer() {
    const { me, begin, run, hits, n } = stage("hoederer");
    me.hp = me.maxHp / 2;
    begin();
    run(7);
    near(hits()[0].amount, (me.attack * n.damage) / 100);
    assert.ok(hits().length > 2 && me.hp > me.maxHp / 2);
  },
  damazti() {
    const { me, enemies, begin, finish, step, n } = stage("damazti");
    enemies[0].base.armor = 100;
    const { armor } = me;
    begin();
    finish();
    step();
    near(me.armor, armor + n.copy);
    near(me.shield, (me.maxHp * n.shield) / 100);
  },
  nightingale() {
    const { others, begin, finish, seen, n } = stage("nightingale", { allies: [[2, 6], [3, 6], [4, 6]] });
    others.slice(0, 3).forEach((ally) => (ally.hp = ally.maxHp / 2));
    begin();
    finish();
    assert.ok(others.slice(0, 3).every((ally) => ally.shield > 0 && ally.hp > ally.maxHp / 2 && ally.buffs.has("arts-shield")));
    assert.equal(seen.filter((cue) => cue.kind === "glow").length, n.targets);
  },
  stormeye() {
    const { enemies, begin, run, hits } = stage("stormeye", { foes: [[3, 3], [2, 3], [4, 3]] });
    begin();
    run(1.2);
    assert.ok(hits(enemies[0]).length >= 2);
    assert.equal(enemies.filter((foe) => hits(foe).length).length, 2);
  },
  shu() {
    const { me, others, begin, run } = stage("shu", { allies: [[2, 4]] });
    others[0].hp = 100;
    const attack = others[0].attack;
    begin();
    run(3);
    assert.ok(others[0].hp > 100);
    near(others[0].attack, attack * 1.15);
    assert.ok(me.stance);
  },
  dusk() {
    const { enemies, begin, run, hits } = stage("dusk", { foes: [[3, 3], [3, 1]] });
    begin();
    run(2);
    assert.ok(hits(enemies[1]).length > 0, "reaches 2 tiles around");
  },
  nian() {
    const { fight, me, enemies, seen, begin, run, hits, n } = stage("nian");
    const armor = me.armor;
    begin();
    run(1);
    near(me.armor, armor * (1 + n.guard / 100));
    /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
    (fight as any).damage(enemies[0], me, 100, "physical", false, "attack");
    assert.ok(enemies[0].silenced > 0);
    run(0.1);
    assert.equal(fight.cues.filter((cue) => cue.kind === "hit" && cue.source === me.id).length, 1);
    assert.ok(!seen.some((cue) => cue.kind === "attack" && cue.id === me.id) && hits().length <= 1);
  },
  wang() {
    const { enemies, begin, finish, run, hits } = stage("wang", { foes: [[0, 1], [2, 3], [5, 3], [6, 0]] });
    begin();
    finish();
    run(0.6);
    assert.ok(enemies.filter((foe) => hits(foe).length).length >= 3);
  },
  shuo() {
    const { me, begin, finish, step } = stage("shuo", { foes: [[3, 3]] });
    begin();
    finish();
    assert.ok(!me.stance);
    for (let count = 0; count < 2; count++) {
      me.sp = me.maxSp;
      const { casts } = me;
      while (me.casts === casts || me.action?.kind === "cast") step();
    }
    assert.equal(me.casts, 3);
    assert.ok(me.stance);
    step();
    assert.equal(me.range, 2);
    me.sp = me.maxSp;
    while (me.casts < 4) step();
    assert.ok(me.stance, "it lasts while he uses the skill again");
  },
  ling() {
    const { enemies, begin, finish, run, hits, n } = stage("ling", { foes: [[3, 3], [2, 3], [4, 3]] });
    begin();
    finish();
    run(0.8);
    assert.equal(enemies.filter((foe) => hits(foe).some((hit) => hit.type === "arts")).length, n.targets);
  },
  yu() {
    const { me, enemies, begin, run, n } = stage("yu", { foes: [[3, 2], [3, 3]] });
    const { maxHp } = me;
    begin();
    run(1);
    near(me.maxHp, maxHp * (1 + n.hp / 100));
    assert.ok(distance(enemies[0].hex, me.hex) <= 1);
    run(9);
    assert.ok(me.stance || Math.abs(me.maxHp - maxHp) < 1, "the health goes with the stance");
  },
  zuole() {
    const { me, enemies, begin, finish, hits } = stage("zuole", { foes: [[3, 3], [2, 3]] });
    begin();
    finish();
    const list = hits(enemies[0]);
    assert.equal(list.length, 7);
    near(list[6].amount, list[0].amount * 2);
    assert.ok(me.shield > 0);
  },
  leizi() {
    const { enemies, seen, begin, run, hits } = stage("leizi", { foes: [[3, 3], [3, 1], [3, 0]] });
    begin();
    run(2);
    assert.ok(enemies.every((foe) => hits(foe).length > 0));
    assert.ok(seen.some((cue) => cue.kind === "launch" && cue.from === enemies[0].id), "leaps from enemy to enemy");
  },
  lemuen() {
    const { me, enemies, begin, finish, run, hits, n } = stage("lemuen", { foes: [[3, 3], [0, 0]] });
    enemies[1].hp = enemies[1].maxHp = 2e6;
    begin();
    finish();
    run(1);
    near(hits(enemies[1])[0].amount, (me.attack * n.damage) / 100);
  },
  exusiai() {
    const { begin, run, hits, seen } = stage("exusiai");
    begin();
    run(3);
    const attacks = seen.filter((cue) => cue.kind === "attack" && cue.by === "ability").length;
    assert.ok(hits().length >= (attacks - 1) * 5);
  },
  miksaparato() {
    const { fight, me, enemies, begin, run, n } = stage("miksaparato");
    begin();
    run(1.5);
    /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
    const strike = () => (fight as any).damage(enemies[0], me, 1e6, "physical", false, "attack");
    strike();
    near(me.hp, (me.maxHp * n.revive) / 100);
    strike();
    assert.ok(!me.alive);
  },
  enforcer() {
    const { me, enemies, begin, finish, run } = stage("enforcer", { foes: [[3, 3]] });
    begin();
    finish();
    run(0.2);
    assert.equal(distance(enemies[0].hex, me.hex), 2);
  },
  "executor-the-ex-foedere"() {
    const { me, begin, finish, run } = stage("executor-the-ex-foedere");
    const { armor, attack } = me;
    begin();
    run(1);
    near(me.armor, armor * 1.8);
    near(me.attack, attack * 1.8);
    assert.equal(me.buffs.get("stance")?.mods.dodge, 0.25);
    finish();
    run(0.1);
    near(me.armor, armor);
  },
  andoain() {
    const { begin, finish, run, hits, n } = stage("andoain", { foes: [[3, 3], [2, 2]] });
    begin();
    finish();
    run(3);
    const bounces = hits().slice(0, n.bounces + 1);
    near(bounces[1].amount, bounces[0].amount * 0.85);
  },
  arene() {
    const { me, seen, begin, run, hits, n } = stage("arene");
    begin();
    run(4);
    const attacks = seen.filter((cue) => cue.kind === "attack" && cue.by === "ability").length;
    assert.ok(attacks >= 3 && hits().length >= (attacks - 1) * 2, `${hits().length} strikes in ${attacks} attacks`);
    for (const { amount } of hits()) near(amount, (me.attack * n.damage) / 100);
  },
  mostima() {
    const { enemies, begin, run } = stage("mostima", { foes: [[3, 3], [2, 3]] });
    begin();
    run(2.5);
    assert.ok(enemies.every((foe) => foe.buffs.has("ripple")));
  },
  chen() {
    const { me, enemies, begin, finish, hits, n } = stage("chen");
    const { windup } = begin();
    finish();
    assert.equal(hits().length, 10);
    near(hits(enemies[0])[0].amount, (me.attack * n.damage) / 100);
    assert.ok(windup <= 0.55 && new Set(hits().map((hit) => hit.at)).size >= 8, "the slashes are spread out");
  },
  lin() {
    const { me, enemies, begin, run, hits } = stage("lin", { foes: [[3, 3], [3, 2]] });
    begin();
    run(0.5);
    enemies[0].hp = 10;
    enemies[0].maxHp = 10;
    me.shield = 0;
    run(2);
    assert.ok(!enemies[0].alive);
    assert.ok(me.shield > 0 && hits(enemies[1]).length > 0);
  },
  swire() {
    const { others, begin, run } = stage("swire", { allies: [[2, 4]] });
    const { attack } = others[0];
    begin();
    run(0.3);
    near(others[0].attack, attack * 1.18);
  },
  waaifu() {
    const { enemies, begin, finish } = stage("waaifu", { foes: [[3, 3], [2, 3]] });
    begin();
    finish();
    assert.ok(enemies.every((foe) => foe.silenced > 0));
  },
  jaye() {
    const { others, begin, run } = stage("jaye", { allies: [[2, 4]] });
    others[0].hp = 100;
    begin();
    run(3);
    assert.ok(others[0].hp > 100);
  },
  hoshiguma() {
    const { enemies, begin, finish, hits, n } = stage("hoshiguma", { foes: [[3, 3], [2, 3]] });
    begin();
    finish();
    assert.equal(hits(enemies[0]).length, n.time * 2);
  },
  gladiia() {
    const { me, enemies, begin, finish, hits, n } = stage("gladiia", { foes: [[3, 3], [3, 1]] });
    begin();
    finish();
    assert.equal(hits(enemies[0]).length, n.time * 2);
    assert.ok(enemies.every((foe) => distance(foe.hex, me.hex) <= 1));
  },
  ulpianus() {
    const { me, enemies, begin, run, hits } = stage("ulpianus", { foes: [[3, 3], [3, 0]] });
    begin();
    run(1.2);
    assert.equal(distance(me.hex, enemies[1].hex), 1);
    assert.ok(hits(enemies[1]).length > 0);
  },
  skadi() {
    const { me, begin, run, n } = stage("skadi");
    const more = 1 + n.bonus / 100;
    const { attack, armor, maxHp } = me;
    begin();
    run(0.5);
    near(me.attack, attack * more);
    near(me.armor, armor * more);
    near(me.maxHp, maxHp * more);
  },
  specter() {
    const { fight, me, enemies, begin, run, finish } = stage("specter");
    begin();
    run(0.5);
    for (let count = 0; count < 5; count++)
      /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
      (fight as any).damage(enemies[0], me, 1e6, "physical", false, "attack");
    assert.ok(me.alive && me.hp === 1);
    finish();
    assert.ok(me.hp > me.maxHp * 0.19 && !me.stunned);
  },
  silverash() {
    const { me, enemies, begin, run, hits } = stage("silverash", { foes: [[3, 3], [2, 3], [3, 2]] });
    const { armor } = me;
    begin();
    run(1.5);
    assert.ok(enemies.every((foe) => hits(foe).length > 0) && me.armor < armor);
  },
  cliffheart() {
    const { me, enemies, begin, finish } = stage("cliffheart", { foes: [[3, 3], [3, 1], [1, 2]] });
    begin();
    finish();
    assert.ok(enemies.every((foe) => distance(foe.hex, me.hex) <= 2));
  },
  pramanix() {
    const { enemies, begin, run, hits } = stage("pramanix", { foes: [[3, 3], [2, 2]] });
    enemies.forEach((foe) => (foe.base.armor = 100));
    begin();
    run(1);
    assert.ok(enemies.every((foe) => foe.armor === 50 && hits(foe).length > 0));
  },
  gnosis() {
    const { enemies, begin, finish, run, step, me, fight } = stage("gnosis", { foes: [[3, 3], [2, 2]] });
    begin();
    finish();
    run(0.6);
    assert.ok(enemies.every((foe) => foe.buffs.has("cold")));
    const froze: number[] = [];
    /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
    const inside = fight as any;
    const stun = inside.stun.bind(fight);
    inside.stun = (target: Fighter, time: number) => (froze.push(target.id), stun(target, time));
    me.sp = me.maxSp;
    while (me.casts < 2 || froze.length < 2) step();
    assert.deepEqual(froze.sort(), enemies.map((foe) => foe.id));
  },
  degenbrecher() {
    const { enemies, begin, finish, hits } = stage("degenbrecher", { foes: [[3, 3], [2, 3]] });
    begin();
    finish();
    assert.deepEqual(enemies.map((foe) => hits(foe).length), [2, 2]);
  },
  ashlock() {
    const { me, enemies, begin, run, hits, n } = stage("ashlock", { foes: [[3, 3], [2, 3]] });
    begin();
    run(1.5);
    near(hits(enemies[0])[0].amount, (me.attack * n.damage) / 100);
    near(hits(enemies[1])[0].amount, (me.attack * n.damage * n.edge) / 1e4);
  },
  gravel() {
    const { me, begin, run, n } = stage("gravel");
    const { attack } = me;
    begin();
    run(0.1);
    near(me.shield, (me.maxHp * n.shield) / 100);
    near(me.attack, attack * (1 + n.atk / 100));
  },
  flametail() {
    const { me, begin, run, n } = stage("flametail");
    const { attack, speed } = me;
    begin();
    run(0.5);
    near(me.attack, attack * (1 + n.atk / 100));
    near(me.speed * 100, speed * (100 + n.speed));
    near(me.buffs.get("stance")!.mods.dodge!, n.dodge / 100);
  },
  fartooth() {
    const { me, enemies, begin, run, hits, n } = stage("fartooth", { at: [3, 7], foes: [[3, 3], [3, 0]] });
    begin();
    run(3);
    near(hits(enemies[1])[0].amount, ((me.attack * n.damage) / 100) * (1 + n.far / 100));
    assert.equal(hits(enemies[0]).length, 0);
  },
  blemishine() {
    const { me, others, enemies, begin, run, hits, n } = stage("blemishine", { allies: [[2, 5]] });
    others[0].hp = 10;
    const { armor } = me;
    begin();
    run(2);
    near(me.armor, armor * (1 + n.guard / 100));
    near(hits(enemies[0])[0].amount, (me.attack * n.damage) / 100);
    assert.ok(others[0].hp > 10);
  },
  nearl() {
    const { me, enemies, begin, run, hits, n } = stage("nearl", { foes: [[3, 3], [2, 2]] });
    for (const foe of enemies) foe.base.armor = 100;
    begin();
    run(0.1);
    for (const foe of enemies) near(hits(foe)[0].amount, (me.attack * n.burst) / 100, "armor does not matter");
  },
  mlynar() {
    const { me, enemies, begin, run, hits, n } = stage("mlynar", { foes: [[3, 3], [2, 3], [3, 1]] });
    begin();
    run(1.5);
    for (const foe of enemies) {
      near(hits(foe)[0].amount, me.power * n.damage);
      assert.equal(hits(foe)[0].type, "arts");
      near(hits(foe)[1].amount, me.power * n.pure);
    }
  },
  suzuran() {
    const { enemies, others, begin, run, n } = stage("suzuran", { at: [3, 5], allies: [[3, 6]] });
    others[0].hp = 10;
    const { speed } = enemies[0];
    begin();
    run(2.5);
    near(enemies[0].speed * 100, speed * (100 - n.slow));
    near(enemies[0].buffs.get("haze")!.mods.artsTaken!, n.weak / 100);
    assert.ok(others[0].hp > 10);
  },
  aosta() {
    const { me, enemies, begin, run, hits, n } = stage("aosta", { at: [3, 4], foes: [[3, 3], [3, 1], [3, 0]] });
    begin();
    run(4);
    near(hits(enemies[1])[0].amount, (me.attack * n.damage) / 100);
    near(hits(enemies[2])[0].amount, (me.attack * n.damage * n.edge) / 1e4);
    assert.equal(hits(enemies[0]).length, 0, "he shoots past whoever is closest");
  },
  vulpisfoglia() {
    const { me, enemies, begin, finish, hits, run, n } = stage("vulpisfoglia", { foes: [[3, 3], [2, 3]] });
    const { speed } = enemies[1];
    begin();
    finish();
    for (const foe of enemies) near(hits(foe)[0].amount, (me.attack * n.damage) / 100);
    near(enemies[1].speed * 100, speed * (100 - n.slow));
    enemies[1].stunned = 0;
    me.sp = me.maxSp;
    const casts = me.casts;
    while (me.casts === casts) run(0.05);
    finish();
    assert.ok(enemies[0].stunned > 0);
  },
  vigil() {
    const { me, enemies, seen, begin, run, hits, n } = stage("vigil", { at: [3, 6], allies: [[3, 4]] });
    begin();
    run(4);
    const shots = seen.filter((cue) => cue.kind === "attack" && cue.id === me.id).length;
    assert.ok(hits(enemies[0]).length >= (shots - 1) * 6, "three shots with as much arts damage, for an ally's prey");
    near(hits(enemies[0])[0].amount, ((me.attack * n.damage) / 100) * (1 + me.amp));
  },
  penance() {
    const { fight, me, enemies, begin, run, n } = stage("penance");
    begin();
    run(0.5);
    near(me.shield, (me.maxHp * n.shield) / 100);
    const before = enemies[0].hp;
    /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
    (fight as any).damage(enemies[0], me, 1, "physical", false, "attack");
    near(before - enemies[0].hp, (me.attack * n.thorns) / 100);
  },
  lappland() {
    const { me, enemies, begin, run, hits, n } = stage("lappland", { at: [3, 7], foes: [[3, 3], [0, 0], [6, 0]] });
    begin();
    run(2);
    for (const foe of enemies) near(hits(foe)[0].amount, me.power * n.damage);
    enemies[1].hp = 1;
    run(6);
    const alone = Math.floor(n.time);
    assert.ok(!enemies[1].alive && hits(enemies[0]).length + hits(enemies[2]).length > 2 * alone, "her drones find the next enemy");
  },
  jieyun() {
    const { me, enemies, begin, finish, hits, n } = stage("jieyun", { at: [3, 6], foes: [[3, 3], [2, 3], [6, 0]] });
    begin();
    finish();
    assert.ok(hits(enemies[0]).length >= Math.floor(n.time / 0.5));
    near(hits(enemies[1])[0].amount, (me.attack * n.damage) / 100);
    assert.equal(hits(enemies[2]).length, 0);
  },
  qiubai() {
    const { me, enemies, begin, run, hits, n } = stage("qiubai", { foes: [[3, 3], [2, 3], [4, 3], [3, 2]] });
    const { speed } = me;
    begin();
    run(5);
    assert.ok(me.speed > speed * (1 + (2 * n.speed) / 100));
    near(hits(enemies[0])[0].amount, (me.attack * n.damage) / 100);
    assert.equal(enemies.filter((foe) => hits(foe).length).length, 3);
  },
  lee() {
    const { me, enemies, begin, finish, hits, n } = stage("lee", { foes: [[3, 3], [2, 3]] });
    begin();
    finish();
    const lost = hits(enemies[0]).slice(0, -1).reduce((sum, { amount }) => sum + amount, 0);
    near(hits(enemies[1])[0].amount / (((me.attack * n.damage) / 100 + lost * n.more / 100) || 1), 1);
  },
};

for (const { id } of UNITS)
  test(`${id}: ${unitDef(id).skill.name}`, () => {
    assert.ok(CHECKS[id], "it has a check of its own");
    CHECKS[id]();
  });

test("moving skills never stack units or leave the board", () => {
  const movers = ["yu", "enforcer", "gladiia", "ulpianus", "cliffheart", "lee"];
  for (let seed = 0; seed < 20; seed++) {
    const team = movers.map((defId, index): Entrant => ({ uid: index, defId, star: 1, tile: index * 3, items: [] }));
    const fight = new Fight(team, team, seed);
    while (!fight.result && fight.time < FULL * 2) {
      fight.step();
      const alive = fight.fighters.filter((one) => one.alive);
      assert.equal(new Set(alive.map((one) => hexIndex(one.hex))).size, alive.length);
    }
  }
});

test("skills are looked up by the code the set names", () => {
  assert.throws(() => skillOf({ ...unitDef("w"), skill: { ...unitDef("w").skill, code: "nothing" } }), /not written/);
});

/** Gives a unit another skill for the length of a test. Its clips stay, which is enough to run it. */
function using(id: string, code: string, check: () => void) {
  const def = unitDef(id) as { skill: UnitDef["skill"] };
  const own = def.skill;
  def.skill = { ...own, code, numbers: {} };
  try {
    check();
  } finally {
    def.skill = own;
  }
}

test("a wave sweeps every row from edge to edge, towards the target", () => {
  using("talulah", "corona", () => {
    for (const [foe, way] of [[[3, 3], 1], [[2, 3], -1]] as [Spot, number][]) {
      const { begin, run, seen } = stage("talulah", { foes: [foe] });
      begin();
      run(6);
      const crossed = seen.flatMap((cue) => (cue.kind === "cross" ? [cue] : []));
      const stopped = seen.flatMap((cue) => (cue.kind === "stop" ? [cue] : []));
      const first = crossed.slice(0, ROWS);
      assert.equal(new Set(first.map((cue) => cue.from.y)).size, ROWS, "one along each row");
      for (const { shot, from, to } of first) {
        assert.equal(Math.sign(to.x - from.x), way);
        assert.ok(Math.min(from.x, to.x) < 0 && Math.max(from.x, to.x) > COLS - 0.5, "from edge to edge");
        assert.equal(stopped.filter((cue) => cue.shot === shot).length, 1);
      }
    }
  });
});

test("a wave hits every enemy once, wherever it stands", () => {
  using("talulah", "corona", () => {
    const { me, begin, finish, run, enemies, hits, seen } = stage("talulah", { foes: [[3, 3], [4, 3], [0, 0], [6, 1], [0, 2]] });
    begin();
    finish();
    me.stunned = 99;
    run(2);
    const waves = seen.filter((cue) => cue.kind === "cross").length / ROWS;
    const counts = enemies.map((foe) => hits(foe).filter(({ type }) => type === "arts").length);
    assert.ok(waves >= 2);
    assert.equal(counts[0], waves);
    assert.deepEqual(counts, counts.map(() => counts[0]));
  });
});

test("a wave weakens with each enemy it has passed in a row", () => {
  using("talulah", "corona", () => {
    const { me, begin, run, enemies, hits, n } = stage("talulah", { foes: [[3, 3], [4, 3], [5, 3], [3, 0]] });
    begin();
    run(3);
    const first = enemies.map((foe) => hits(foe).filter(({ type }) => type === "arts")[0].amount);
    [1, 0.9, 0.8, 1].forEach((share, index) => near(first[index], me.power * n.damage * share, `enemy ${index}`));
  });
});

test("the last rounds of the new Executor hit harder, and then everyone he hit", () => {
  using("executor-the-ex-foedere", "damnatus", () => {
    const { me, enemies, begin, finish, run, hits, n } = stage("executor-the-ex-foedere");
    begin();
    finish();
    run(0.2);
    const own = hits(enemies[0]).map(({ amount }) => amount);
    assert.equal(own.length, n.shots + 1);
    near(own[0], (me.attack * n.damage) / 100);
    near(own[n.shots - 1], (me.attack * n.damage * (1 + ((n.shots - 1) * n.more) / 100)) / 100);
    near(own[n.shots], (me.attack * n.last) / 100);
  });
});

test("a band joins the two ends of linked stars, and none is drawn for one enemy", () => {
  using("wang", "linkedstars", () => {
    const many = stage("wang", { foes: [[3, 3], [3, 1]] });
    many.begin();
    many.finish();
    const band = many.seen.find((cue) => cue.kind === "link");
    assert.deepEqual(band?.kind === "link" && band.ends, many.enemies.map(({ id }) => id));
    const one = stage("wang");
    one.begin();
    one.finish();
    assert.ok(!one.seen.some((cue) => cue.kind === "link"));
  });
});

test("the last blow of a full charge stands out", () => {
  using("shuo", "abundant", () => {
    const { me, seen, begin, finish, step } = stage("shuo");
    begin();
    finish();
    const bursts = () => seen.filter((cue) => cue.kind === "land" && cue.by === "ability" && cue.burst).length;
    assert.equal(bursts(), 0);
    for (let guard = 0; me.casts < 3 && guard < 4000; guard++) {
      if (!me.using) me.sp = me.maxSp;
      step();
    }
    for (let guard = 0; guard < 60; guard++) step();
    assert.equal(bursts(), 3);
  });
});
