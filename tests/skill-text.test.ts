import assert from "node:assert/strict";
import { test } from "node:test";
import { AUGMENTS } from "../lib/game/augments/list.ts";
import { LENT } from "../lib/game/items.ts";
import { describeBoss } from "../lib/game/mob-boss.ts";
import { MARK_TWO } from "../lib/game/modules.ts";
import { ALL_UNITS, TRAITS, UNITS, type UnitDef } from "../lib/game/set.ts";
import { SUI_REROLL, SURGE } from "../lib/game/rules.ts";
import { describeSkill, fromNames, inWords, scaling, skillNumbers, SKILLS, splitStats, STATS, toNames } from "../lib/game/skills.ts";
import { TRAIT_CODE } from "../lib/game/trait-code.ts";
import { describeLent, describeTrait } from "../lib/game/traits.ts";

const chen = UNITS.find(({ id }) => id === "chen")!;
const unit = (code: string, texts?: UnitDef["texts"]): UnitDef => ({ ...chen, texts, skill: { code, name: "", numbers: {}, clips: {} } });
const read = (def: UnitDef) => describeSkill(def, { attack: 100, power: 1, star: 1 }).map(({ text }) => text).join("");

test("a description written in the editor takes the place of the usual one, for that skill only", () => {
  const { value } = SKILLS.sheathed.numbers.damage;
  const texts = { sheathed: "Draws for {damage}." };
  assert.equal(read(unit("sheathed", texts)), `Draws for ${value}.`);
  assert.equal(read(unit("unsheath", texts)), read(unit("unsheath")));
});

test("a number no skill has stays as it was typed", () => {
  assert.equal(read(unit("sheathed", { sheathed: "Has {luck} and {constructor}." })), "Has {luck} and {constructor}.");
});

test("the editor shows numbers by name, and reads them back", () => {
  for (const [code, skill] of Object.entries(SKILLS)) {
    const shown = toNames(skill, skill.text);
    assert.equal(fromNames(skill, shown), skill.text, code);
    for (const [, name] of shown.matchAll(/\{([^{}]*)\}/g)) assert.ok(Object.values(skill.numbers).some(({ label }) => label === name), `${code}: ${name}`);
  }
  const { sheathed } = SKILLS;
  assert.equal(fromNames(sheathed, "{ damage } {Luck}"), "{damage} {Luck}");
});

test("a stat in square brackets is named, and told apart from a number that grows with one", () => {
  const pieces = describeSkill(unit("sheathed", { sheathed: "Deals {damage}, ignores [resist] and [luck]." }), { attack: 200, power: 1, star: 1 });
  const { value } = SKILLS.sheathed.numbers.damage;
  assert.deepEqual(pieces, [
    { text: "Deals " }, { text: String(2 * value), as: "attack", stat: "attack" }, { text: ", ignores " },
    { text: "resistance", stat: "resist" }, { text: " and " }, { text: "[luck]" }, { text: "." },
  ]);
});

test("every stat a skill's text speaks of exists", () => {
  for (const [code, { text }] of Object.entries(SKILLS))
    assert.ok(!describeSkill(unit(code), { attack: 100, power: 1, star: 1 }).some((piece) => /[[\]{}]/.test(piece.text)), `${code}: ${text}`);
});

test("scaling shows a number at each star, from the bonuses a unit has now", () => {
  const cheap = { ...unit("sheathed"), cost: 3 } as UnitDef;
  const { value } = SKILLS.sheathed.numbers.damage;
  // 150 attack at two stars is 100 at one and 225 at three.
  const [damage, ...rest] = scaling(cheap, { attack: 150, power: 1.5, star: 2 });
  assert.deepEqual([damage.stat, damage.share, damage.values], ["attack", value, [value, 1.5 * value, 2.25 * value].map((one) => String(Math.round(one)))]);
  assert.deepEqual(rest, [], "a stun that stays the same is not listed");
});

test("at three stars, only the dearest units surge", () => {
  const { value } = SKILLS.sheathed.numbers.damage;
  const at = (cost: number, star: number) => skillNumbers({ ...unit("sheathed"), cost } as UnitDef, star);
  for (const cost of [1, 2, 3]) assert.deepEqual(at(cost, 3), at(cost, 1));
  for (const cost of [4, 5] as const) {
    assert.deepEqual(at(cost, 2), at(cost, 1));
    assert.equal(at(cost, 3).damage, value * SURGE[cost]!);
    assert.equal(at(cost, 3).stun, at(cost, 1).stun, "time does not grow by itself");
  }
  assert.equal(skillNumbers({ ...unit("honesta"), cost: 4 }, 3).shots, SKILLS.honesta.numbers.shots.grand);
  assert.equal(skillNumbers({ ...unit("honesta"), cost: 3 }, 3).shots, SKILLS.honesta.numbers.shots.value);
});

test("scaling lists damage first, and keeps other values short", () => {
  const rows = scaling({ ...unit("honesta"), cost: 4 } as UnitDef, { attack: 100, power: 1, star: 1 });
  assert.deepEqual(rows.map(({ key }) => key), ["damage", "aim", "shots"]);
  const { aim, shots } = SKILLS.honesta.numbers;
  assert.deepEqual(rows[1].values, [`${aim.value}s`, `${aim.value}s`, `${aim.grand}s`]);
  assert.deepEqual(rows[2].values, [shots.value, shots.value, shots.grand].map(String));
});

/** Every text about traits, items and augments that the code writes. */
const texts = (): [string, string][] => [
  ...Object.entries(TRAIT_CODE).map(([id, { text }]): [string, string] => [id, text]),
  ...MARK_TWO.map(({ id, text }): [string, string] => [id, text]),
  ...LENT.flatMap(({ id, text }) => text.map((_, index): [string, string] => [id, describeLent({ uid: 0, parts: [id], level: index + 1 })!])),
  ...AUGMENTS.map(({ id, text }): [string, string] => [id, text]),
  ...UNITS.map(({ id }): [string, string] => [id, describeBoss(id).text]),
];

test("traits, items and augments name the stats they change by their symbols", () => {
  for (const [id, text] of texts()) {
    for (const [, name] of text.matchAll(/\[([^\]]*)\]/g)) assert.ok(Object.hasOwn(STATS, name), `${id}: [${name}]`);
    assert.doesNotMatch(text, /\b(ATK|HP|DEF|RES|armor|resistance|attack speed|critical chance|max health|max SP)\b(?![\]}])/, id);
    assert.doesNotMatch(text, /[\d}]%? (more |extra )?(attack|power|SP|range)\b/, `${id}: ${text}`);
    assert.doesNotMatch(inWords(text), /[[\]\u00a0]/, id);
  }
  // What the editor writes is free, as long as each symbol exists.
  for (const trait of TRAITS)
    trait.tiers.forEach((_, index) => assert.doesNotMatch(inWords(describeTrait(trait, index + 1)), /[[\]]/, trait.id));
});

test("a text splits at its stats, each on the line of the words before it", () => {
  assert.deepEqual(splitStats("Gain 5% [attack] and [power]. [odd]"), [{ text: "Gain 5%\u00a0" }, { text: "attack", stat: "attack" }, { text: " and\u00a0" }, { text: "arts", stat: "power" }, { text: ".\u00a0" }, { text: "[odd]" }]);
  assert.equal(inWords("Gain 5% [speed], or 2 [range]."), "Gain 5% attack speed, or 2 range.");
});

test("a unit's role names a stat that its skill grows with", () => {
  for (const def of ALL_UNITS) {
    const grows = new Set(scaling(def, { attack: 100, power: 1, star: 1 }).flatMap(({ stat }) => stat ?? []));
    // Some skills only raise the unit's own stats.
    if (!grows.size) continue;
    assert.ok(grows.has(def.job.startsWith("arts") ? "power" : "attack"), `${def.id} is called ${def.job}`);
  }
});

test("what charges a skill is called SP, as in Arknights", () => {
  assert.equal((STATS as Record<string, string>).sp, "SP");
  const all: [string, string][] = [
    ...texts(),
    ...Object.entries(SKILLS).flatMap(([id, { text, numbers }]) => [text, ...Object.values(numbers).map(({ label }) => label)].map((one): [string, string] => [id, one])),
    ...TRAITS.flatMap((trait) => trait.tiers.map((_, index): [string, string] => [trait.id, describeTrait(trait, index + 1)])),
  ];
  for (const [id, text] of all) assert.doesNotMatch(inWords(text), /mana/i, id);
});

test("Sui's text names the star levels each free reroll takes", () => {
  const said = TRAITS.find(({ id }) => id === "sui")!.effects.flatMap((text) => [...text.matchAll(/reroll for every (\d+) star levels/g)].map(([, levels]) => Number(levels)));
  assert.deepEqual(said, [SUI_REROLL]);
});

test("Abyssal Hunters say at which levels their tools are stronger", () => {
  const { effects, numbers = {} } = TRAITS.find(({ id }) => id === "abyssal")!;
  for (let level = 1; level < effects.length; level++) {
    const grows = ["harpoon", "anchor", "saw", "staff"].filter((key) => numbers[key][level] > numbers[key][level - 1]);
    assert.equal(/stronger/.test(effects[level]), grows.length > 0, `level ${level + 1}: ${grows}`);
  }
});
