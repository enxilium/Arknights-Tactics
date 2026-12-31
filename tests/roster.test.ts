// What the set itself promises about where units fight and what they are called.
import assert from "node:assert/strict";
import { test } from "node:test";
import { unitStats } from "../lib/game/combat.ts";
import { skillOf } from "../lib/game/skills.ts";
import { kindOf } from "../lib/game/roles.ts";
import { ALL_UNITS, JOBS, lineOf, TRAITS, UNITS, type UnitDef } from "../lib/game/set.ts";

const named = (units: UnitDef[]) => units.map(({ id, role, job, range }) => `${id}: ${role}, ${job}, range ${range}`);
const wrong = (is: (unit: UnitDef) => boolean) => named(ALL_UNITS.filter(is));
const BACK = ["marksman", "caster", "healer", "support"];

test("the backline reaches 4 tiles and the frontline 1, but for a few fighters with 2", () => {
  assert.deepEqual(wrong(({ role, range }) => (BACK.includes(role) ? range !== 4 : role === "fighter" ? range !== 1 && range !== 2 : range !== 1)), []);
  const between = ALL_UNITS.filter(({ range }) => range === 2);
  assert.ok(between.length <= 4, `${between.length} units have 2 range`);
});

test("a unit is named after how it fights: only the backline has casters, marksmen, supports and specialists", () => {
  assert.deepEqual(wrong(({ role, job }) => {
    const kind = job.split("-")[1];
    return BACK.includes(role) ? !["caster", "marksman", "support", "specialist"].includes(kind) : kind !== role;
  }), []);
  assert.ok(ALL_UNITS.every(({ job }) => Object.hasOwn(JOBS, job)));
});

test("casters and marksmen by trait stand in the back", () => {
  assert.deepEqual(wrong((unit) => unit.traits.some((id) => id === "caster" || id === "marksman") && lineOf(unit) !== "back"), []);
});

test("whoever uses SP is no specialist", () => {
  const support = ALL_UNITS.filter(({ job }) => job.endsWith("-support")).map(({ id }) => id).sort();
  assert.deepEqual(support, ["closure", "kaltsit", "mephisto", "nightingale", "pramanix", "suzuran", "warfarin"]);
  const special = ALL_UNITS.filter(({ job }) => job.endsWith("-specialist"));
  assert.deepEqual(special.map(({ id }) => id), ALL_UNITS.filter((unit) => skillOf(unit).magazine || skillOf(unit).rounds).map(({ id }) => id));
  assert.ok(special.every(({ id }) => unitStats(id, 1, []).maxSp === 0));
});

// ---- The web of traits, as agreed on 29 December 2026 ----------------------------

const FRONT = ["vanguard", "protector", "brawler"];
const DAMAGE = ["marksman", "marksmen", "caster", "bombardier", "swordmaster", "ambusher"];
const FLEX = ["tactician", "supporter", "ritualist"];
const CLASSES = [...FRONT, ...DAMAGE, ...FLEX];
const ORIGINS = TRAITS.filter(({ kind }) => kind === "origin").map(({ id }) => id);
const of = (...traits: string[]) => UNITS.filter((unit) => traits.every((id) => unit.traits.includes(id)));

test("the shop has 72 units: 15, 17, 15, 15 and 10 by cost", () => {
  assert.deepEqual([1, 2, 3, 4, 5].map((cost) => UNITS.filter((unit) => unit.cost === cost).length), [15, 17, 15, 15, 10]);
});

test("no class has three units at one cost, or in one origin", () => {
  const crowds = CLASSES.flatMap((id) => [
    ...[1, 2, 3, 4, 5].map((cost) => ({ where: `${id} at ${cost}`, units: of(id).filter((unit) => unit.cost === cost) })),
    ...ORIGINS.map((origin) => ({ where: `${id} in ${origin}`, units: of(id, origin) })),
  ]);
  assert.deepEqual(crowds.filter(({ units }) => units.length > 2).map(({ where, units }) => `${where}: ${units.map(({ id }) => id).join(", ")}`), []);
});

test("classes repeat inside an origin only where it was decided", () => {
  const pairs = ORIGINS.flatMap((origin) => CLASSES.filter((id) => of(origin, id).length > 1).map((id) => `${origin}/${id}`));
  assert.deepEqual(pairs.sort(), ["laterano/marksman", "sui/caster", "ursus/vanguard", "yan/brawler"]);
});

test("no unit has two frontline or two damage classes, and no two share a pair", () => {
  for (const group of [FRONT, DAMAGE])
    assert.deepEqual(UNITS.filter(({ traits }) => traits.filter((id) => group.includes(id)).length > 1).map(({ id }) => id), []);
  const pairs = UNITS.map(({ traits }) => traits.filter((id) => CLASSES.includes(id)).sort()).filter(({ length }) => length > 1).map(String);
  assert.deepEqual(pairs, [...new Set(pairs)]);
});

test("each big origin has a 4-cost tank and a 4-cost backline carry", () => {
  for (const origin of ["ursus", "sui", "laterano", "yan"]) {
    const dear = of(origin).filter(({ cost }) => cost === 4);
    assert.ok(dear.some(({ job }) => kindOf(job) === "tank"), `${origin} has no tank`);
    assert.ok(dear.some((unit) => lineOf(unit) === "back" && ["marksman", "caster"].includes(kindOf(unit.job))), `${origin} has no carry`);
  }
});

test("Command Link belongs to Kal'tsit, who has one class beside it, and Mon3tr, who has nothing else", () => {
  assert.deepEqual(of("command").map(({ id, traits }) => [id, traits.filter((one) => one !== "command")]), [["kaltsit", ["supporter"]], ["mon3tr", []]]);
});
