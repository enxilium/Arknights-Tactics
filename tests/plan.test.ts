// The team planner, and which units a trait's tip shows.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Game } from "../lib/game/game.ts";
import { emblemParts } from "../lib/game/items.ts";
import { formsOf, TRAITS, unitDef, UNITS } from "../lib/game/set.ts";
import { membersOf } from "../lib/game/traits.ts";
import { PLAN_SIZE, readPlan, togglePlanned } from "../lib/plan.ts";

test("a plan takes ten units, each once, and gives them back", () => {
  let plan: string[] = [];
  for (const { id } of UNITS.slice(0, PLAN_SIZE + 2)) plan = togglePlanned(plan, id);
  assert.deepEqual(plan, UNITS.slice(0, PLAN_SIZE).map(({ id }) => id));
  plan = togglePlanned(plan, UNITS[3].id);
  assert.equal(plan.length, PLAN_SIZE - 1);
  assert.ok(!plan.includes(UNITS[3].id));
});

test("a form is planned as its unit", () => {
  const { id } = UNITS.find((unit) => formsOf(unit.id).length)!;
  assert.deepEqual(togglePlanned([], formsOf(id)[0].id), [id]);
});

test("a kept plan survives nonsense and units that have left the set", () => {
  const [a, b] = UNITS;
  assert.deepEqual(readPlan(JSON.stringify([a.id, "nobody", 4, null, b.id, a.id])), [a.id, b.id]);
  for (const kept of [null, "", "{", "3", '{"a":1}', "null"]) assert.deepEqual(readPlan(kept), [], String(kept));
  assert.equal(readPlan(JSON.stringify(UNITS.map(({ id }) => id))).length, PLAN_SIZE);
});

test("a trait shows all its units by cost, with those on the board lit", () => {
  const def = TRAITS.find(({ id }) => id === "laterano")!;
  const members = membersOf(def.id, [{ id: "exusiai", star: 1 }, { id: "hoshiguma", star: 1 }]);
  assert.deepEqual(members.map(({ unit }) => unit.cost), members.map(({ unit }) => unit.cost).sort());
  assert.deepEqual(members.filter(({ fielded }) => fielded).map(({ unit }) => unit.id), ["exusiai"]);
  assert.equal(members.length, UNITS.filter(({ traits }) => traits.includes(def.id)).length);
  for (const { unit, traits } of members) assert.deepEqual(traits, unit.traits);
});

test("whoever wears a trait's emblem is shown with it", () => {
  const worn = { uid: 1, parts: emblemParts("laterano") };
  const holder = membersOf("laterano", [{ id: "hoshiguma", star: 1, items: [worn] }]).find(({ unit }) => unit.id === "hoshiguma");
  assert.ok(holder?.fielded);
  assert.deepEqual(holder.traits, [...unitDef("hoshiguma").traits, "laterano"]);
});

test("a trait that only a form has shows the unit, lit once it takes that form", () => {
  const unit = UNITS.find(({ id }) => formsOf(id).length)!;
  const form = formsOf(unit.id).find(({ traits }) => traits.some((trait) => !unit.traits.includes(trait)))!;
  const trait = form.traits.find((id) => !unit.traits.includes(id))!;
  const shown = (id: string) => membersOf(trait, [{ id, star: 1 }]).filter((one) => one.unit.id === unit.id);
  assert.deepEqual(shown(form.id).map(({ fielded }) => fielded), [true]);
  assert.deepEqual(shown(unit.id).map(({ fielded }) => fielded), [false]);
  for (const id of [form.id, unit.id]) assert.deepEqual(shown(id)[0].traits, form.traits);
});

test("the shop knows the best copy a player has of a unit", () => {
  const game = new Game(3);
  const [me] = game.players;
  me.board.fill(null);
  me.bench.fill(null);
  const { id } = UNITS.find((unit) => formsOf(unit.id).length)!;
  assert.equal(game.owned(me, id), 0);
  me.bench[0] = { uid: 1, id, star: 1, items: [] };
  me.board[3] = { uid: 2, id: formsOf(id)[0].id, star: 2, items: [] };
  assert.equal(game.owned(me, id), 2);
});
