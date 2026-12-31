import assert from "node:assert/strict";
import { test } from "node:test";
import { carried, COMPONENTS, CORE, emblemParts, itemGains, itemName, itemStats, joined, moduleOf, suits, tierOf, type Item } from "../lib/game/items.ts";
import { MARK_THREE, MARK_TWO, markThreeFor, markTwoFor, MODULES, recommended, wholeText } from "../lib/game/modules.ts";
import { JOBS, type Job } from "../lib/game/set.ts";

const ids = COMPONENTS.map(({ id }) => id);
const item = (...parts: string[]): Item => ({ uid: 0, parts: parts as Item["parts"] });

test("every pair of Mark I makes its own Mark II, whichever comes first", () => {
  const made = new Set(ids.flatMap((a) => ids.map((b) => markTwoFor(a, b).id)));
  assert.deepEqual([MARK_TWO.length, made.size], [36, 36]);
  for (const a of ids) for (const b of ids) assert.equal(markTwoFor(a, b), markTwoFor(b, a));
});

test("every three different components make exactly one Mark III, and repeats make none", () => {
  const made = new Map<string, number>();
  for (const [i, a] of ids.entries()) for (const [j, b] of ids.entries()) for (const [k, c] of ids.entries()) {
    const found = markThreeFor([a, b, c]);
    if (new Set([a, b, c]).size < 3) assert.equal(found, undefined, `${a} ${b} ${c}`);
    else if (i < j && j < k) made.set(found!.id, (made.get(found!.id) ?? 0) + 1);
  }
  assert.equal(made.size, 14);
  assert.ok([...made.values()].every((recipes) => recipes === 4));
  for (const three of ids.flatMap((a) => ids.flatMap((b) => ids.map((c) => [a, b, c]))))
    assert.ok(MARK_THREE.filter(({ parts }) => new Set(three).size === 3 && three.every((id) => (parts as readonly string[]).includes(id))).length <= 1);
});

test("modules have their own names, and texts without gaps", () => {
  assert.equal(new Set(MODULES.map(({ id }) => id)).size, 50);
  assert.equal(new Set(MODULES.map(({ name }) => name)).size, 50);
  for (const one of MODULES) {
    assert.doesNotMatch(wholeText(one), /[{}]|undefined|NaN/, one.id);
    assert.equal(!!one.feat, one.tier === 3, one.id);
  }
});

test("a Mark II has the stats of both, a Mark III three quarters of each of its four", () => {
  assert.deepEqual(itemStats(item("health", "health")), { hp: 180 });
  assert.deepEqual(itemStats(item("attack", "crit")), { attack: 0.12, crit: 0.25 });
  assert.deepEqual(itemStats(item("final-aria")), { attack: 0.09, power: 15, sp: 0.75, crit: 0.1875 });
  assert.deepEqual(itemGains(item("final-aria")).map(({ amount }) => amount), ["+9%", "+15", "+0.75", "+19%"]);
  assert.deepEqual([itemStats(item(CORE)), itemStats(item("kingpin"))], [{}, {}]);
});

test("an item tells what it is", () => {
  const kinds = [item("sp"), item(CORE, "sp"), item("sp", "crit"), item("final-aria"), item(CORE), item("kingpin"), item(...emblemParts("sui"))];
  assert.deepEqual(kinds.map(tierOf), [1, 1, 2, 3, null, null, null]);
  assert.deepEqual(kinds.map((one) => moduleOf(one)?.id), [undefined, undefined, "coin-toss", "final-aria", undefined, undefined, undefined]);
  assert.deepEqual(kinds.slice(0, 5).map(itemName), ["SP", "Charged SP", "Coin Toss", "Final Aria", "Fusion Core"]);
});

test("items join only where they make something", () => {
  const makes = (a: Item, b: Item) => {
    assert.equal(joined(a, b)?.length, joined(b, a)?.length);
    return joined(a, b)?.join("+");
  };
  assert.equal(makes(item("arts"), item("attack")), "attack+arts");
  assert.equal(makes(item(CORE), item("attack")), "core+attack");
  assert.equal(makes(item(CORE, "crit"), item("attack", "arts")), "final-aria");
  for (const [a, b] of [
    [item(CORE), item(CORE)], [item(CORE), item("attack", "arts")], [item(CORE), item(CORE, "arts")], [item(CORE), item("kingpin")],
    [item(CORE, "crit"), item("arts")], [item(CORE, "crit"), item(CORE, "arts")], [item(CORE, "attack"), item("attack", "arts")],
    [item(CORE, "arts"), item("attack", "attack")], [item(CORE, "crit"), item("final-aria")], [item("crit"), item("attack", "arts")],
  ]) assert.equal(makes(a, b), undefined, `${a.parts} and ${b.parts}`);
});

test("a unit keeps one Mark III, one Mark I, and nothing with a core", () => {
  const items = [item(CORE), item("final-aria"), item("prism-cannon"), item(CORE, "sp"), item("sp"), item("arts"), item("sp", "sp")]
    .map((one, uid) => ({ ...one, uid }));
  assert.deepEqual(carried("zima", items).map(({ uid }) => uid), [1, 4, 6]);
});

test("items know which roles they suit", () => {
  assert.ok(suits(item("arts", "arts"), "caster") && !suits(item("arts", "arts"), "tank"));
  assert.ok(suits(item("attack", "arts"), "marksman") && !suits(item("attack", "arts"), "healer"));
  assert.ok(suits(item("health"), "tank") && !suits(item(CORE), "tank"));
  assert.ok(suits(item(CORE, "armor"), "tank") && !suits(item("ghost-signal"), "fighter"));
});

test("every job has five Mark II and one Mark III recommended", () => {
  for (const job of Object.keys(JOBS) as Job[]) {
    const list = recommended(job);
    assert.deepEqual(list.map(({ tier }) => tier), [2, 2, 2, 2, 2, 3], job);
    assert.equal(new Set(list).size, 6, job);
  }
});
