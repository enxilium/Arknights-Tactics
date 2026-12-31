// Who stands in the corners of the platform, and how the Doctor keeps out of the way.
import assert from "node:assert/strict";
import { test } from "node:test";
import { cornersOf, CORNERS, homeOf, placeAt } from "../lib/game/corners.ts";
import { HOME, onPlatform } from "../lib/game/doctors.ts";
import { Game } from "../lib/game/game.ts";
import { UNITS } from "../lib/game/set.ts";

const team = (...traits: string[]) => traits.flatMap((trait) => UNITS.filter((unit) => unit.traits.includes(trait)).slice(0, 3).map(({ id }) => id));
const where = (...traits: string[]) => Object.fromEntries(cornersOf(team(...traits)).map(({ kind, corner }) => [kind, corner]));

test("each origin that gathers something has a corner, and never one that another stands in", () => {
  assert.deepEqual(where("blacksteel"), {});
  assert.deepEqual(where("ursus"), { ursus: "right" });
  assert.deepEqual(where("yan"), {}, "its LMD shows in the shop");
  assert.deepEqual(where("ursus", "karlan"), { ursus: "right", karlan: "left" });
  assert.deepEqual(where("karlan", "kazimierz"), { karlan: "left", kazimierz: "right" });
  // A third does not drive the first two out of the corners they like.
  assert.deepEqual(where("ursus", "karlan", "kazimierz"), { ursus: "right", karlan: "left", kazimierz: "behind" });
});

test("the Doctor waits in a corner that is free", () => {
  assert.deepEqual(homeOf([]), HOME);
  assert.deepEqual(homeOf(team("ursus")), HOME);
  for (const traits of [["karlan"], ["ursus", "karlan"], ["ursus", "kazimierz"], ["ursus", "karlan", "kazimierz"]]) {
    const home = homeOf(team(...traits));
    for (const { corner } of cornersOf(team(...traits))) assert.ok(Math.hypot(home.x - placeAt(CORNERS[corner]).x, home.y - placeAt(CORNERS[corner]).y) > 0.55, `${traits}`);
    assert.deepEqual(onPlatform(home), home);
  }
});

test("it stays where it stands when something is put down there", () => {
  const game = new Game(3);
  const [me] = game.players;
  me.level = 9;
  me.bench.fill(null);
  me.board.fill(null);
  const pass = () => { for (let time = 0; time < 4; time += 0.05) game.tick(0.05); };
  pass();
  assert.deepEqual(me.doctor.at, HOME);
  team("kazimierz").forEach((id, index) => (me.board[index] = { uid: 900 + index, id, star: 1, items: [] }));
  pass();
  assert.deepEqual([me.doctor.at, me.doctor.goal], [HOME, null]);
});
