// Ebenholz: the notes his allies' abilities leave him, and what he makes of them.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Fight, type Entrant, type Fighter } from "../lib/game/combat.ts";
import { TRAIT_BY_ID, unitDef } from "../lib/game/set.ts";
import { skillNumbers } from "../lib/game/skills.ts";
import { near, stage, type Options } from "./stage.ts";

const MOST = TRAIT_BY_ID.get("echoes")?.numbers?.most[0] ?? 0;
const n = () => skillNumbers(unitDef("ebenholz"));

/** Has someone use its ability at once, as often as wanted. */
function use(fight: Fight, who: Fighter, times = 1): void {
  for (let count = 0; count < times; count++) {
    const { casts } = who;
    for (let guard = 0; who.casts === casts; guard++) {
      assert.ok(guard < 400, `${who.defId} never uses its ability`);
      who.sp = who.maxSp;
      who.stunned = 0;
      fight.step();
    }
  }
}
const quiet = (fight: Fight, ...list: Fighter[]) => {
  for (const one of list) {
    one.maxHp = one.hp = 1e7;
    one.base.speed = one.spRegen = 0;
  }
};

test("each ability of an ally stores one note, up to the most, and no one else's does", () => {
  const team = (ids: string[]): Entrant[] => ids.map((defId, uid) => ({ uid, defId, star: 1, items: [], tile: 21 + uid }));
  const fight = new Fight(team(["ebenholz", "gnosis", "zima"]), team(["gnosis", "ebenholz"]), 1);
  const [me, ally, other, enemy, theirs] = fight.fighters;
  quiet(fight, me, ally, other, enemy, theirs);
  for (const one of fight.fighters) one.sp = 0;
  assert.equal(me.notes, 0);
  use(fight, ally);
  assert.deepEqual([me.notes, theirs.notes, ally.notes], [1, 0, 0]);
  use(fight, enemy);
  assert.deepEqual([me.notes, theirs.notes], [1, 1]);
  use(fight, ally, MOST + 1);
  assert.equal(me.notes, MOST);
});

/** What his ability fires with so many notes. */
function play(notes: number, options: Options = {}, during?: (scene: ReturnType<typeof stage>) => void) {
  const scene = stage("ebenholz", { at: [3, 5], foes: [[3, 3], [2, 3], [4, 2], [0, 0]], ...options });
  scene.me.notes = notes;
  scene.begin();
  const shots = () => scene.seen.filter((cue) => cue.kind === "launch" && cue.source === scene.me.id);
  scene.until(() => shots().length > 0, "no bolt");
  during?.(scene);
  scene.me.sp = 0;
  scene.me.base.speed = 0;
  scene.run(2.5);
  return { ...scene, shots };
}

test("his ability fires a bolt at his target and one for each note, all at enemies in range", () => {
  const { me, enemies, hits } = play(3);
  assert.equal(me.notes, 0);
  const all = hits().filter(({ type }) => type === "arts");
  const { damage, note } = n();
  const [first] = all;
  near(first.amount, me.power * damage);
  assert.equal(all.filter(({ amount }) => Math.abs(amount - me.power * note) <= 1).length, 3);
  assert.equal(all.length, 4);
  assert.equal(hits(enemies[3]).length, 0, "one is out of range");
  assert.equal(play(0).hits().filter(({ type }) => type === "arts").length, 1);
});

test("notes stored once the first bolt has left wait for the next ability", () => {
  const { me } = play(2, {}, ({ me }) => { me.notes = 4; });
  assert.equal(me.notes, 4);
});

test("notes stored while he winds up wait too, and a stun before the first bolt costs none", () => {
  const scene = stage("ebenholz", { at: [3, 5], foes: [[3, 3], [2, 3], [4, 2]] });
  const { me, begin, until, step, run, hits } = scene;
  me.notes = 2;
  begin();
  until(() => !!me.using, "no cast");
  step();
  assert.equal(hits().length, 0);
  me.notes = 3;
  until(() => me.casts > 0, "no bolt");
  me.sp = me.base.speed = 0;
  run(2.5);
  assert.equal(hits().filter(({ type }) => type === "arts").length, 3);
  assert.equal(me.notes, 1);

  const stunned = stage("ebenholz", { at: [3, 5], foes: [[3, 3]] });
  stunned.me.notes = 2;
  stunned.begin();
  stunned.until(() => !!stunned.me.using, "no cast");
  stunned.me.stunned = 1;
  stunned.run(0.2);
  assert.deepEqual([stunned.me.casts, stunned.me.notes], [0, 2]);
});

test("two of him store each other's, and never their own", () => {
  const team: Entrant[] = [0, 1].map((uid) => ({ uid, defId: "ebenholz", star: 1, items: [], tile: 21 + uid }));
  const fight = new Fight(team, [{ uid: 0, defId: "zima", star: 1, items: [], tile: 21 }], 1);
  const [one, two] = fight.fighters;
  quiet(fight, ...fight.fighters);
  one.sp = two.sp = 0;
  use(fight, one);
  assert.deepEqual([one.notes, two.notes], [0, 1]);
});

test("no more bolts leave once he falls, and none without anyone in range", () => {
  const fallen = play(8, {}, ({ me, enemies, hurt }) => void hurt(enemies[0], me, 1e9));
  assert.ok(!fallen.me.alive);
  assert.ok(fallen.shots().length <= 2, `${fallen.shots().length} bolts`);
  const alone = play(8, {}, ({ me, enemies, hurt }) => {
    for (const foe of enemies.slice(0, 3)) hurt(me, foe, 1e9);
    // He stays where he is.
    me.stunned = 99;
  });
  assert.equal(alone.hits(alone.enemies[3]).length, 0);
  assert.equal(alone.me.notes, 0);
});
