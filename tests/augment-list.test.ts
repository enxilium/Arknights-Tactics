import assert from "node:assert/strict";
import { test } from "node:test";
import { AUGMENTS, augment, nameOf, progressOf, textOf, type AugmentRound, type Rarity } from "../lib/game/augments/list.ts";
import { COMPANIONS, companions, KIN, kinOf, STARTER_KITS, versionsOf } from "../lib/game/augments/versions.ts";
import { checkSet } from "../lib/game/check-set.ts";
import { COMPONENTS, EMBLEM_TRAITS, LENT } from "../lib/game/items.ts";
import { HOLDER_ROLES, MARK_TWO, markTwoFor, MODULES, wholeText } from "../lib/game/modules.ts";
import { AUGMENT_ROUNDS } from "../lib/game/rules.ts";
import { TRAITS, UNIT_BY_ID, unitDef, UNITS } from "../lib/game/set.ts";
import { TRAIT_CODE } from "../lib/game/trait-code.ts";
import { countTraits } from "../lib/game/traits.ts";
import set from "../lib/game/set.json" with { type: "json" };

/** Everything that can be on a card. */
const cards = AUGMENTS.flatMap(({ id }) => {
  const versions = id === "sworn-kin" ? ["ursus"] : versionsOf(id);
  return versions.length ? versions.map((version) => ({ id, version, count: 0 })) : [{ id, count: 0 }];
});
/** The same, as each stage words it. */
const staged = cards.flatMap((card) => augment(card.id).rounds.map((at) => ({ ...card, at })));

test("there are 92 augments", () => {
  const many = (rarity: Rarity) => AUGMENTS.filter((one) => one.rarity === rarity).length;
  assert.deepEqual([many("silver"), many("gold"), many("prismatic")], [26, 43, 23]);
  for (const key of ["id", "name"] as const) assert.equal(new Set(AUGMENTS.map((one) => one[key])).size, 92, key);
  for (const { name } of AUGMENTS) assert.ok(!MARK_TWO.some((module) => module.name === name), name);
});

test("every number of an augment is on its card, and every gap is filled", () => {
  for (const { id, text, numbers, stages = {} } of AUGMENTS)
    for (const { text: words = text, numbers: given } of [{ numbers }, ...Object.values(stages)] as { text?: string; numbers: object }[])
      for (const key of Object.keys(given)) assert.ok(words.includes(`{${key}}`), `${id} never mentions ${key}`);
  for (const card of [...cards, ...staged]) {
    assert.doesNotMatch(`${nameOf(card)} ${textOf(card)}`, /[{}]|undefined|NaN/, card.id);
    assert.match(textOf(card), /\.$/, card.id);
  }
  assert.equal(new Set(cards.map(nameOf)).size, cards.length);
});

test("a card only has numbers for stages that offer it", () => {
  for (const { id, rounds, stages = {} } of AUGMENTS) for (const at of Object.keys(stages)) assert.ok(rounds.includes(at as AugmentRound), `${id} at ${at}`);
});

test("cards that change with the stage say so", () => {
  const says = (id: string, version?: string) => augment(id).rounds.map((at) => `${at}: ${textOf({ id, version, at, count: 0 })}`);
  assert.deepEqual(says("emergency-funds"), ["2-1: Gain 8 gold.", "3-2: Gain 14 gold.", "4-2: Gain 20 gold."]);
  assert.deepEqual(says("emergency-funds-2"), ["3-2: Gain 21 gold.", "4-2: Gain 28 gold."]);
  assert.deepEqual(says("field-training"), ["2-1: Gain 10 EXP.", "4-2: Gain 20 EXP."]);
  assert.deepEqual(says("quartermaster"), [["2-1", 3], ["3-2", 7], ["4-2", 10]].map(([at, gold]) => `${at}: Choose 1 of 4 Mark I modules. Gain ${gold} gold.`));
  assert.deepEqual(says("transfer-papers"), ["2-1: Gain a random emblem.", "3-2: Gain a random emblem and 4 gold."]);
  assert.deepEqual(says("daily-recruitment"), ["2-1: Gain a free reroll every round. Gain 2 gold.", "3-2: Gain a free reroll every round. Gain 8 gold."]);
  assert.deepEqual(says("borrowed-time"), ["2-1: Gain 24 gold. Your next augment is one rarity lower.", "3-2: Gain 33 gold. Your next augment is one rarity lower."]);
  assert.deepEqual(says("foreign-postings"), ["2-1: Gain a random emblem now and another after 3 player combats.", "3-2: Gain 2 random emblems and 2 gold."]);
  assert.deepEqual(says("salvage-yard").map((text) => text.match(/after (\d) player/)![1]), ["8", "4", "4"]);
  assert.deepEqual(says("full-potential"), ["2-1: Gain a random 3-star 1-cost unit and 9 gold."]);
  assert.deepEqual(says("crown", "sui"), ["2-1: Gain a Sui Emblem, Crown Furnace and Dusk.", "3-2: Gain a Sui Emblem, an Arts module and Dusk.", "4-2: Gain a Sui Emblem, an Arts module and Dusk."]);
});

test("strength that asks for nothing waits until 3-2, and every offer has enough to choose from", () => {
  for (const id of ["second-phase-2", "field-dressing", "colossus", "fatal-precision", "glass-cannon", "extra-dormitory"]) assert.deepEqual(augment(id).rounds, ["3-2", "4-2"], id);
  for (const id of ["cash-in-hand", "lungmen-investor", "fast-track", "supply-line", "rising-tempo"]) assert.deepEqual(augment(id).rounds, ["2-1"], id);
  for (const round of AUGMENT_ROUNDS)
    for (const rarity of ["silver", "gold", "prismatic"] as const) {
      const open = AUGMENTS.filter((one) => one.rarity === rarity && one.rounds.includes(round) && !one.origin);
      assert.ok(open.filter(({ kind }) => kind !== "combat").length >= 5, `${rarity} goods at ${round}`);
      assert.ok(open.length >= 11, `${rarity} at ${round}`);
    }
});

test("nothing speaks of items by the names they had before modules", () => {
  const told = [
    ...cards.flatMap((card) => [nameOf(card), textOf(card)]),
    ...Object.values(TRAIT_CODE).map(({ text }) => text),
    ...LENT.map(({ name, text }) => `${name} ${text}`),
    ...MODULES.map((module) => `${module.name} ${wholeText(module)}`),
  ];
  const OLD = /\b(components?|relics?|oriron|grindstone|originium shard|sugar pack|orirock|polyester|loxic|integrated device|mana)\b/i;
  for (const text of told) assert.doesNotMatch(text, OLD);
});

test("versions of one augment", () => {
  assert.deepEqual(["crest", "crown", "starter-kit", "specialist-workshop", "stockpile", "emergency-funds"].map((id) => versionsOf(id).length), [22, 22, 4, COMPONENTS.length, 4, 0]);
  assert.deepEqual([augment("crest").weight, augment("crown").weight, augment("sworn-kin").weight], [3, 3, undefined]);
  for (const { made, parts } of Object.values(STARTER_KITS)) {
    assert.equal(markTwoFor(parts[0], parts[1]).name, made);
  }
});

test("Crests and Crowns give units of their trait, and Crowns a module made for them", () => {
  assert.deepEqual(Object.keys(KIN).sort(), EMBLEM_TRAITS().map(({ id }) => id).sort());
  for (const [trait, { crest, crown, module }] of Object.entries(KIN)) {
    for (const id of [crest, crown]) assert.ok(UNIT_BY_ID.get(id)?.traits.includes(trait), `${id} is no ${trait}`);
    assert.deepEqual(kinOf(trait, false), { unit: crest });
    assert.deepEqual(kinOf(trait, true), { unit: crown, module });
    const { holder } = MARK_TWO.find(({ id }) => id === module)!;
    assert.ok(HOLDER_ROLES[holder].includes(unitDef(crown).role), `${module} does not suit ${crown}`);
  }
});

test("a unit that leaves its trait is replaced and noted, and the set can still be saved", () => {
  assert.deepEqual(checkSet(set).notes, []);
  const unit = unitDef(KIN.ursus.crown);
  const kept = unit.traits;
  try {
    unit.traits = kept.filter((id) => id !== "ursus");
    const { unit: other, module } = kinOf("ursus", true);
    assert.ok(unitDef(other!).traits.includes("ursus") && unitDef(other!).cost <= 3);
    assert.ok(HOLDER_ROLES[MARK_TWO.find(({ id }) => id === module)!.holder].includes(unitDef(other!).role));
  } finally {
    unit.traits = kept;
  }
  const changed = { ...set, units: set.units.map((one) => (one.id === unit.id ? { ...one, traits: one.traits.filter((id) => id !== "ursus") } : one)) };
  const { notes, problems } = checkSet(changed);
  assert.deepEqual(problems, []);
  assert.equal(notes.length, 1);
  assert.match(notes[0].text, new RegExp(`${unit.name}.*${TRAITS.find(({ id }) => id === "ursus")!.name}|Ursus.*${unit.name}`));
});

test("counters show how far they are, and nothing once done", () => {
  assert.equal(progressOf({ id: "foreign-postings", count: 1 }), "1 of 3 combats");
  assert.equal(progressOf({ id: "foreign-postings", at: "3-2", count: 0 }), null, "both came at once");
  assert.equal(progressOf({ id: "salvage-yard", at: "2-1", count: 3 }), "3 of 8 combats");
  assert.equal(progressOf({ id: "foreign-postings", count: 3 }), null);
  assert.equal(progressOf({ id: "savings-account", count: 20 }), "20 of 50 gold");
  assert.equal(progressOf({ id: "emergency-funds", count: 0 }), null);
  assert.equal(progressOf({ id: "stockpile", version: "speed", count: 412 }), "412 of 600 attacks");
  assert.equal(progressOf({ id: "stockpile", version: "attack", count: 31200 }), "31,200 of 55,000 damage dealt");
  assert.equal(progressOf({ id: "stockpile", version: "sp", count: 5500 }), null);
  assert.equal(progressOf({ id: "production-line", count: 0 }), "Waits for a Mark II module");
  assert.equal(progressOf({ id: "production-line", count: 1 }), null);
  assert.equal(progressOf({ id: "salvage-yard", count: 3 }), "3 of 4 combats");
  assert.deepEqual([0, 1, 3, 4].map((count) => progressOf({ id: "closed-for-training", count })), ["0 of 3 rounds", "1 of 3 rounds", "3 of 3 rounds", null]);
  assert.equal(textOf({ id: "closed-for-training", count: 0 }).includes("Buy EXP"), true);
  assert.equal(progressOf({ id: "eternal-flame", count: 8 }), "12% now");
  assert.deepEqual([0, 1].map((count) => progressOf({ id: "family-reunion", count })), ["Waits for a 3-star Sui unit", null]);
  assert.equal(progressOf({ id: "title-sponsor", count: 10 }), "10 of 20 Glory");
  assert.deepEqual([0, 1].map((count) => progressOf({ id: "elite-induction", count })), ["Waits for a 4-cost unit", null]);
  assert.equal(progressOf({ id: "trust-fund", count: 7 }), "7 gold set aside");
  assert.equal(progressOf({ id: "trust-fund", count: -1 }), null, "it has paid out");
});

test("the four versions of Stockpile", () => {
  assert.deepEqual(versionsOf("stockpile").map((version) => textOf({ id: "stockpile", version, count: 0 })), [
    "Gain an Attack speed module. After your units attack 600 times, gain 2 more.",
    "Gain an Attack module. After your units deal 55,000 damage, gain 2 more.",
    "Gain an SP module. After your units spend 5,500 [sp], gain 2 more.",
    "Gain a Health module. After your units take 50,000 damage, gain 2 more.",
  ]);
  assert.equal(nameOf({ id: "stockpile", version: "speed", count: 0 }), "Stockpile: Attack speed");
});

test("the augment of an origin gives units of it, and another when one has left it", () => {
  assert.deepEqual(AUGMENTS.filter(({ origin }) => origin).map(({ id }) => id).sort(), Object.keys(COMPANIONS).sort());
  for (const [id, { origin, units }] of Object.entries(COMPANIONS)) {
    assert.equal(augment(id).origin, origin);
    assert.equal(TRAITS.find((trait) => trait.id === origin)?.kind, "origin");
    assert.deepEqual(companions(id), units);
    for (const unit of units) assert.ok(unitDef(unit).traits.includes(origin), `${unit} is no ${origin}`);
  }
  const zima = unitDef("zima");
  const kept = zima.traits;
  try {
    zima.traits = kept.filter((id) => id !== "ursus");
    const [first, second] = companions("blood-debt");
    assert.ok(second === "crownslayer" && !["zima", "crownslayer"].includes(first));
    assert.ok(unitDef(first).traits.includes("ursus") && unitDef(first).cost <= 3);
    assert.ok(textOf({ id: "blood-debt", count: 0 }).includes(`${unitDef(first).name} and ${unitDef(second).name}`));
  } finally {
    zima.traits = kept;
  }
  const changed = { ...set, units: set.units.map((one) => (one.id === "zima" ? { ...one, traits: one.traits.filter((id) => id !== "ursus") } : one)) };
  const { notes, problems } = checkSet(changed);
  assert.deepEqual(problems, []);
  assert.ok(notes.some(({ text }) => /Zima is no longer Ursus.*Blood Debt/.test(text)));
});

test("with Family Reunion, nine Sui units reach the last breakpoint at 23 star levels", () => {
  const sui = UNITS.filter(({ traits }) => traits.includes("sui"));
  const { tiers } = TRAITS.find(({ id }) => id === "sui")!;
  assert.deepEqual([sui.length, tiers.at(-1)], [9, 25]);
  const tier = (threes: number, reunion?: number) =>
    countTraits(sui.map(({ id }, index) => ({ id, star: index < threes ? 3 : 2, reunion: index ? undefined : reunion }))).find(({ def }) => def.id === "sui")!.tier;
  const { stars } = augment("family-reunion").numbers;
  assert.deepEqual([tier(5, stars), tier(4, stars), tier(6)], [tiers.length, tiers.length - 1, tiers.length - 1]);
});
