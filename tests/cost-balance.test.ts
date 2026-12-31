// The rules that set how strong units start out, by cost, stars and job. Nothing here says who should win.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Fight, unitStats, type Entrant } from "../lib/game/combat.ts";
import { moduleById } from "../lib/game/modules.ts";
import { describeRole } from "../lib/game/roles.ts";
import { ALL_UNITS, TRAIT_BY_ID, unitDef } from "../lib/game/set.ts";
import { scaling } from "../lib/game/skills.ts";
import { wearing } from "./stage.ts";

const near = (actual: number, expected: number, what: string) =>
  assert.ok(Math.abs(actual - expected) < 1e-3 * Math.max(1, expected), `${what}: ${actual} is not ${expected}`);
const wear = (id: string) => { const { parts } = moduleById(id); return wearing([parts[0], parts[1]]); };
const arts = ALL_UNITS.filter(({ job }) => job === "arts-marksman");

test("a third star gives normal units of cost 1 and 2 12% less, and heroes and dearer units all of it", () => {
  for (const { id, cost, takenBy } of ALL_UNITS) {
    const [one, two, three] = [1, 2, 3].map((star) => unitStats(id, star, []));
    const part = cost < 3 && !takenBy ? 0.88 : 1;
    near(two.attack / one.attack, 1.5, `${id} attack at two stars`);
    near(three.attack / one.attack, 2.25 * part, `${id} attack`);
    near(three.power / one.power, 2.5 * part, `${id} power`);
    assert.ok(Math.abs(three.hp - one.hp * 3.24 * part) < 3, `${id} health`);
  }
});

test("the table in the panel shows what a unit really has at each star", () => {
  for (const id of ["exusiai", "leizi", "exusiai-covenant", "fartooth"]) {
    const def = unitDef(id);
    const at = (star: number) => scaling(def, { ...unitStats(id, star, []), star }).filter(({ stat }) => stat).map(({ values }) => values);
    assert.deepEqual(at(1), at(3), id);
    assert.deepEqual(at(2), at(3), id);
  }
});

test("arts marksmen gain as much attack as arts from modules, and no one else does", () => {
  assert.ok(arts.length > 1);
  for (const { id, job } of ALL_UNITS) {
    const [plain, worn] = [unitStats(id, 1, []), unitStats(id, 1, [wear("crown-furnace")])];
    assert.ok(worn.power > plain.power * 1.2, id);
    near(worn.attack / plain.attack, job === "arts-marksman" ? worn.power / plain.power : 1, id);
  }
});

test("so they do from what raises arts during a fight, and what raises both counts once", () => {
  const casters = ALL_UNITS.filter(({ traits, takenBy }) => traits.includes("caster") && !takenBy).slice(0, TRAIT_BY_ID.get("caster")!.tiers[0] + 1);
  const team = [...new Set(["leizi", "mostima", "gnosis", ...casters.map(({ id }) => id)])];
  const enter = (id: string, uid: number): Entrant => ({ uid, defId: id, star: 2, tile: uid, items: ["leizi", "gnosis"].includes(id) ? [wear("slow-burner")] : [] });
  const fight = new Fight(team.map(enter), [{ uid: 90, defId: "hoshiguma", star: 3, tile: 3, items: [] }], 4);
  const of = (id: string) => fight.fighters.find(({ defId }) => defId === id)!;
  const start = of("leizi").power;
  for (let step = 0; step < 150 && !fight.result; step++) {
    fight.step();
    const { attack, power, base } = of("leizi");
    near(attack / base.attack, power / base.power, `Leizi at ${fight.time}`);
  }
  assert.ok(of("leizi").power > start, "her arts grew");
  const { attack, power, base } = of("gnosis");
  assert.ok(power / base.power > attack / base.attack + 0.1, "a caster's attacks stay as they are");
});

test("the panel tells it of arts marksmen alone", () => {
  assert.match(describeRole("arts-marksman"), /raise its [[]attack] as well/);
  for (const job of ["attack-marksman", "arts-caster", "arts-support"] as const) assert.doesNotMatch(describeRole(job), /raise its/);
});
