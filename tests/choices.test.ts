import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { allMoves, RECIPES } from "../lib/effects/recipes.ts";
import { CHOICES, choicesOf, lookOf } from "../lib/game/choices.ts";
import { Fight, STEP, type Entrant } from "../lib/game/combat.ts";
import { ALL_UNITS, type UnitDef } from "../lib/game/set.ts";
import { SKILLS } from "../lib/game/skills.ts";
import type { Clip, SkillClips } from "../lib/game/timing.ts";
import { clipsOf } from "../lib/set-file.ts";

/** Units with one ability of their own. */
const SINGLE = ["mephisto", "stormeye", "theresis", "liskarm", "vanilla", "jessica", "franka", "ebenholz", "kaltsit", "mon3tr"];
const every = Object.entries(CHOICES).flatMap(([id, list]) => list.map((choice) => ({ id, ...choice })));

test("every unit can pick from its own skills, and has picked one of them", () => {
  for (const { id, skill, choices, formOf } of ALL_UNITS) {
    // A form is picked in the match, and has one skill.
    if (choices || formOf || SINGLE.includes(id)) continue;
    assert.ok(CHOICES[id]?.length >= 2, `${id} has nothing to pick from`);
    assert.ok(CHOICES[id].some(({ code }) => code === skill.code) || skill.code.startsWith("plain-"), `${id}: ${skill.code}`);
  }
});

test("every choice has its own code, look and clips", () => {
  for (const [id, list] of Object.entries(CHOICES)) {
    assert.equal(new Set(list.map(({ code }) => code)).size, list.length, id);
    assert.deepEqual(Object.keys(RECIPES[id].skills!), list.map(({ code }) => code), id);
    assert.equal(new Set(list.map(({ name }) => name)).size, list.length, id);
  }
  for (const { id, code, clips, numbers = {} } of every) {
    const skill = SKILLS[code];
    assert.ok(skill, `${id}: ${code} has no code`);
    // A clip that the skill never plays would be a mistake, and so would a missing one.
    const want = (slot: keyof SkillClips, needed: unknown) => assert.equal(slot in clips, Boolean(needed), `${id}: ${code} and its ${slot} clip`);
    want("hold", skill.hold);
    want("strike", skill.hit);
    if (!skill.stance) want("attack", false);
    for (const key of Object.keys(numbers)) assert.ok(key in skill.numbers, `${id}: ${code} has no number called ${key}`);
  }
  // Two skills of one unit never look the same.
  for (const [id, { skills = {} }] of Object.entries(RECIPES)) {
    const looks = Object.entries(skills).map(([code, moves]) => JSON.stringify([moves, CHOICES[id]?.find((one) => one.code === code)?.clips]));
    assert.equal(new Set(looks).size, looks.length, id);
  }
});

test("a burst, a beat or a summon is only given to skills that use one", () => {
  for (const { id, code } of every) {
    const moves = RECIPES[id].skills![code];
    const text = Object.values(SKILLS[code]).map(String).join("\n");
    assert.equal(Boolean(moves.burst), text.includes("burst: true"), `${id}: ${code} and its burst`);
    if (moves.tick) assert.ok(SKILLS[code].tick, `${id}: ${code} never ticks`);
    assert.equal(Boolean(moves.summon), text.includes("summon("), `${id}: ${code} and its summon`);
  }
});

test("a unit from the editor lists its own choices", () => {
  const clip = { name: "Skill_2", duration: 1, hits: [0.5] };
  const unit = { id: "new", skill: { code: "plain-blow", look: "skill2" }, choices: [{ look: "skill1", name: "One", clips: {} }, { look: "skill2", name: "Two", clips: { strike: clip } }] } as unknown as UnitDef;
  assert.deepEqual(choicesOf(unit, []).map(({ look, code }) => [look, code]), [["skill1", "plain-blow"], ["skill2", "plain-blow"]]);
  assert.equal(lookOf(unit), "skill2");
  assert.equal(lookOf(ALL_UNITS[0]), ALL_UNITS[0].skill.code);
});

const art = existsSync("public/set/manifest.json") || existsSync("public/set/sprites.json");
test("every clip a choice names is in its sprite", { skip: !art && "no sprites here" }, () => {
  for (const [id, list] of Object.entries(CHOICES)) {
    const clips = clipsOf(id);
    if (!clips) continue;
    choicesOf({ id, skill: { code: "" } } as unknown as UnitDef, clips).forEach((option, index) =>
      assert.deepEqual(Object.keys(option.clips), Object.keys(list[index].clips), `${id}: ${option.code}`));
  }
});

// ---- In a fight ----------------------------------------------------------------

const real = (id: string): readonly Clip[] | null => (art ? clipsOf(id) : null);

function fightWith(id: string, code: string, seed = 5) {
  const def = ALL_UNITS.find((unit) => unit.id === id)! as UnitDef;
  const own = def.skill;
  const choice = CHOICES[id].find((one) => one.code === code)!;
  const clips = Object.fromEntries(Object.entries(choice.clips).map(([slot, name]) =>
    [slot, real(id)?.find((one) => one.name === name) ?? { name, duration: 1.2, hits: [0.5] }]));
  def.skill = { code, name: choice.name, numbers: {}, clips };
  try {
    const entrant = (unit: string, tile: number, uid: number): Entrant => ({ uid, defId: unit, star: 2, items: [], tile });
    const fight = new Fight([entrant(id, def.range > 1 ? 10 : 3, 0), entrant("zima", 2, 1)], [3, 2, 4, 17].map((tile, index) => entrant("zima", tile, 50 + index)), seed);
    const [me, friend, ...foes] = fight.fighters;
    for (const foe of foes) foe.maxHp = foe.hp = 1e6;
    // One stays away, for what is thrown.
    const step = () => {
      foes[3].stunned = 99;
      fight.step();
    };
    for (const one of [me, friend]) {
      one.maxHp = 1e6;
      one.hp = 5e5;
    }
    return { fight, me, foes, run: (seconds: number) => { for (let count = seconds / STEP; count > 0; count--) step(); } };
  } finally {
    // The fighters keep their own copy from the start, or look it up as they cast.
    restore.push(() => (def.skill = own));
  }
}
const restore: (() => void)[] = [];

test("every choice does something in a fight, ends, and can be used again", () => {
  const unseen: string[] = [];
  // Skills stay on file for units that have left the set.
  for (const { id, code } of every.filter(({ id }) => ALL_UNITS.some((unit) => unit.id === id))) {
    const { fight, me, run } = fightWith(id, code);
    run(1.5);
    let casts = 0;
    for (; casts < 3 && fight.time < 90; run(0.5)) {
      if (!me.using) me.sp = me.maxSp;
      casts = me.casts;
    }
    const what = `${id}: ${code}`;
    const moves = RECIPES[id].skills![code];
    const mine = new Set(fight.cues.flatMap((cue) => ("source" in cue && cue.source === me.id && !("by" in cue && cue.by === "attack") ? [cue.kind] : [])));
    if (moves.aura && !mine.has("glow")) unseen.push(`${what} never marks anyone`);
    // Whoever pulls its enemies in may never have to throw.
    if (moves.trail && !String(SKILLS[code].attack).includes("pull(") && !mine.has("launch") && !mine.has("cross")) unseen.push(`${what} never throws anything`);
    if (moves.link && !mine.has("link")) unseen.push(`${what} never joins anyone`);
    if (moves.mend?.length && !mine.has("mend")) unseen.push(`${what} never heals`);
    if (!moves.trail && mine.has("launch") && ALL_UNITS.find((unit) => unit.id === id)!.range === 1) unseen.push(`${what} throws something without a look`);
    assert.ok(casts >= 3, `${what} was used ${casts} times`);
    const seen = fight.cues.filter((cue) => ("source" in cue && cue.source === me.id));
    assert.ok(seen.some((cue) => cue.kind === "hit" || cue.kind === "glow"), `${what} does nothing`);
    for (const one of fight.fighters) assert.ok([one.hp, one.shield, one.sp, one.maxHp].every(Number.isFinite), what);
    for (const undo of restore.splice(0)) undo();
  }
  assert.deepEqual(unseen, []);
});

test("every effect a choice names was imported", { skip: !existsSync("public/set/effects/index.json") && "no effects here" }, async () => {
  const { readFile } = await import("node:fs/promises");
  const { namedEffects } = await import("../lib/effects/recipes.ts");
  for (const [id, recipe] of Object.entries(RECIPES)) {
    const pack = JSON.parse(await readFile(`public/set/effects/${id}.json`, "utf8"));
    for (const name of allMoves(recipe).flatMap(namedEffects).filter((one) => one.includes("_"))) assert.ok(pack.effects[name], `${id}: ${name}`);
  }
});
