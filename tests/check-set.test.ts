import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { checkSet } from "../lib/game/check-set.ts";
import { setText } from "../lib/game/set-text.ts";
import type { SetData } from "../lib/game/set.ts";
import { TRAIT_CODE } from "../lib/game/trait-code.ts";

const text = readFileSync(new URL("./set.json", import.meta.url), "utf8");
const fresh = (): SetData => JSON.parse(text);
/** The problems of the frozen set after a change. */
const after = (change: (set: SetData) => unknown) => {
  const set = fresh();
  change(set);
  return checkSet(set).problems;
};
/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
const chen = (set: SetData): any => set.units.find(({ id }) => id === "chen")!;
/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
const marksman = (set: SetData): any => set.traits.find(({ id }) => id === "marksman")!;

test("the frozen set has no problems and is written back as it was", () => {
  const { set, problems } = checkSet(fresh());
  assert.deepEqual(problems, []);
  assert.deepEqual(set, fresh());
  assert.equal(setText(set), text);
});

test("the numbers of a trait that follows stars are for 1, 2 and 3 of them", () => {
  const starred = (values: number[]) => {
    TRAIT_CODE["test-stars"] = { name: "Test", text: "", numbers: { cut: { label: "Cut", value: 5, as: "percent" } }, byStar: true };
    try {
      return after((set) => set.traits.push({ id: "test-stars", name: "Test", kind: "class", tiers: [1], effects: ["{cut}"], code: "test-stars", numbers: { cut: values } }));
    } finally {
      delete TRAIT_CODE["test-stars"];
    }
  };
  assert.deepEqual(starred([7, 15, 100]), []);
  assert.match(starred([7])[0]?.text ?? "", /numbers do not fit/);
});

test("each problem names the unit it is about", () => {
  const changes: [RegExp, (unit: ReturnType<typeof chen>) => void][] = [
    [/name/, (unit) => (unit.name = "  ")],
    [/cost/, (unit) => (unit.cost = 6)],
    [/cost/, (unit) => (unit.cost = 2.5)],
    [/base stats/, (unit) => (unit.role = "toString")],
    [/role/, (unit) => (unit.job = "toString")],
    [/role/, (unit) => delete unit.job],
    [/range/, (unit) => (unit.range = 0)],
    [/trait/, (unit) => unit.traits.push("nobody")],
    [/twice/, (unit) => unit.traits.push("yan")],
    [/skill/, (unit) => (unit.skill.code = "constructor")],
    [/skill/, (unit) => delete unit.skill],
    [/number/, (unit) => (unit.skill.numbers.damage = -4)],
    [/number/, (unit) => (unit.skill.numbers.damage = "90")],
    [/number/, (unit) => (unit.skill.numbers.unheard = 4)],
    [/clip/, (unit) => (unit.skill.clips.strike.duration = 0)],
    [/clip/, (unit) => (unit.skill.clips.strike.hits = [2, 1])],
    [/stat/, (unit) => (unit.stats = { hp: 0 })],
    [/stat/, (unit) => (unit.stats = { luck: 4 })],
    [/SP/, (unit) => (unit.stats = { sp: 90, maxSp: 60 })],
    [/SP/, (unit) => (unit.stats = { maxSp: 10 })],
    [/sprite/, (unit) => (unit.sprite.asset = "../../etc")],
    [/sprite/, (unit) => (unit.sprite.source = "elsewhere")],
    [/battle effects/, (unit) => (unit.effects = { attack: {} })],
    [/battle effects/, (unit) => (unit.effects = { attack: { unheard: [] }, skills: {} })],
    [/battle effects/, (unit) => (unit.effects = { attack: { start: [{ effect: "a", with: "later" }] }, skills: {} })],
    [/battle effects/, (unit) => (unit.effects = { attack: {}, skills: { skill1: { aura: "chen_aura" } } })],
    [/pick from/, (unit) => (unit.choices = [{ look: "skill1", name: "", clips: {} }])],
    [/pick from/, (unit) => (unit.choices = [{ look: "skill1", name: "One", clips: { strike: { name: "a", duration: 0, hits: [] } } }])],
    [/look/, (unit) => (unit.skill.look = "../x")],
    [/description/, (unit) => (unit.texts = { [unit.skill.code]: "" })],
    [/description/, (unit) => (unit.texts = { "../x": "Hits." })],
    [/description/, (unit) => (unit.texts = "Hits.")],
    [/no number called "luck"/, (unit) => (unit.texts = { [unit.skill.code]: "Hits for {luck}." })],
  ];
  for (const [about, change] of changes) {
    const problems = after((set) => change(chen(set)));
    assert.equal(problems.length, 1, `${change}: ${JSON.stringify(problems)}`);
    assert.equal(problems[0].unit, "chen");
    assert.match(problems[0].text, about);
  }
});

test("a unit keeps the descriptions written for its skills", () => {
  const edited = fresh();
  const texts = { sheathed: "Draws for {damage}.", unsheath: "Cuts." };
  chen(edited).texts = texts;
  const { set, problems } = checkSet(edited);
  assert.deepEqual(problems, []);
  assert.deepEqual(chen(set).texts, texts);
});

test("a unit keeps the battle effects it was added with", () => {
  const effects = { attack: { start: [{ effect: "chen_attack", with: "clip" }], hit: ["chen_hit"] }, skills: { skill1: { aura: ["chen_aura"], line: "chen_line", burst: ["chen_end"], tick: [{ effect: "chen_beat", with: "hit" }] } } };
  const { set, problems } = checkSet((() => {
    const edited = fresh();
    chen(edited).effects = effects;
    return edited;
  })());
  assert.deepEqual(problems, []);
  assert.deepEqual(chen(set).effects, effects);
});

test("a unit keeps the skills it can pick from, and the one picked", () => {
  const choices = [{ look: "skill1", name: "One", clips: {} }, { look: "skill2", name: "Two", clips: { strike: { name: "Skill_2", duration: 1, hits: [0.5] } } }];
  const edited = fresh();
  Object.assign(chen(edited), { choices });
  chen(edited).skill.look = "skill2";
  const { set, problems } = checkSet(edited);
  assert.deepEqual(problems, []);
  assert.deepEqual([chen(set).choices, chen(set).skill.look], [choices, "skill2"]);
});

test("each problem names the trait it is about", () => {
  const changes: [RegExp, (trait: ReturnType<typeof marksman>) => void][] = [
    [/name/, (trait) => (trait.name = "")],
    [/breakpoint/, (trait) => (trait.tiers = [2, 2, 6])],
    [/breakpoint/, (trait) => (trait.tiers = [0, 4, 6])],
    [/text/, (trait) => trait.effects.pop()],
    [/effect/, (trait) => (trait.code = "toString")],
    [/number/, (trait) => trait.numbers.attack.pop()],
    [/number/, (trait) => (trait.numbers.attack[0] = NaN)],
    [/icon/, (trait) => (trait.icon = { from: "fexli", source: "../secret" })],
  ];
  for (const [about, change] of changes) {
    const problems = after((set) => change(marksman(set)));
    assert.equal(problems.length, 1, `${change}: ${JSON.stringify(problems)}`);
    assert.equal(problems[0].trait, "marksman");
    assert.match(problems[0].text, about);
  }
});

test("removing a trait that units still have is reported for each of them", () => {
  const problems = after((set) => (set.traits = set.traits.filter(({ id }) => id !== "vanguard")));
  const having = fresh().units.filter(({ traits }) => traits.includes("vanguard")).map(({ id }) => id);
  assert.deepEqual(problems.map(({ unit }) => unit), having);
});

test("ids are plain words and used once", () => {
  assert.match(after((set) => set.units.push(chen(set)))[0].text, /id/);
  for (const id of ["../x", "constructor", "__proto__", "", "Big Name", 4]) {
    assert.match(after((set) => (chen(set).id = id))[0].text, /id/, String(id));
    assert.match(after((set) => (marksman(set).id = id))[0].text, /id/, String(id));
  }
});

test("a match needs units that cost 1", () => {
  assert.match(after((set) => (set.units = set.units.filter(({ cost }) => cost !== 1)))[0].text, /cost 1/);
});

test("anything that is not a set is refused, and unknown fields are dropped", () => {
  for (const value of [null, 4, [], {}, { units: 4, traits: [] }, { units: [null], traits: [4] }])
    assert.ok(checkSet(value).problems.length, JSON.stringify(value));
  const set = fresh();
  chen(set).extra = true;
  chen(set).skill.extra = { deep: 1 };
  assert.deepEqual(checkSet(set).set, fresh());
});
