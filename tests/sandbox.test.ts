// The playground's page logic: what a click, a drag or a button does to the two teams.
import assert from "node:assert/strict";
import { test } from "node:test";
import { MOST_DOCTORS, Sandbox } from "../app/playground/sandbox.ts";
import { toArena } from "../lib/game/hex.ts";
import { UNITS } from "../lib/game/set.ts";
import { Field, seatOn } from "../lib/playground.ts";

function open(link = "") {
  const saved: string[] = [];
  const kept: { text: string | null; full: boolean } = { text: null, full: false };
  const store = {
    read: () => kept.text,
    write(text: string) {
      if (kept.full) return false;
      kept.text = text;
      return true;
    },
  };
  const again = () => new Sandbox(link, (text) => saved.push(text), () => 0.5, store);
  return { box: again(), saved, kept, again };
}
/** Two units facing each other. */
function ready() {
  const made = open();
  const { box } = made;
  box.put("chen");
  box.side = 1;
  box.put("gravel");
  const [[blue], [red]] = [box.plan.fielded(0), box.plan.fielded(1)];
  return { ...made, blue: blue.uid, red: red.uid };
}

test("every tile of the arena belongs to one side", () => {
  for (const side of [0, 1] as const) for (let index = 0; index < 28; index++) assert.deepEqual(seatOn(toArena(index, side)), { side, index });
});

test("a click adds a unit to the chosen side and selects it", () => {
  const { box, blue, red } = ready();
  assert.equal(box.plan.unit(blue)!.id, "chen");
  assert.deepEqual(box.selection, { kind: "unit", uid: red });
});

test("the scene is told of both teams, each unit under its own number", () => {
  const { box, blue, red } = ready();
  assert.deepEqual(box.viewed.board.flatMap((unit) => unit?.uid ?? []), [blue]);
  assert.deepEqual(box.across.board.flatMap((unit) => unit?.uid ?? []), [red]);
  assert.equal(box.viewed.board, box.viewed.board, "unchanged teams are not built anew for each frame");
});

test("a dragged unit goes where it is let go, and off the board it is gone", () => {
  const { box, blue } = ready();
  box.lift(blue, 0, 0);
  box.carry(300, 300, true);
  box.drop({ seat: { side: 1, index: 5 } });
  assert.deepEqual(box.plan.seatOf(blue), { side: 1, index: 5 });
  box.lift(blue, 0, 0);
  box.carry(-200, 300, false);
  box.drop({});
  assert.equal(box.plan.unit(blue), null);
});

test("a mere click on a unit moves nothing, and between tiles it goes back", () => {
  const { box, blue } = ready();
  const before = box.plan.encode();
  box.lift(blue, 100, 100);
  box.carry(102, 101, true);
  box.drop({ seat: { side: 1, index: 5 } });
  assert.equal(box.plan.encode(), before);
  assert.deepEqual(box.selection, { kind: "unit", uid: blue });
  box.lift(blue, 100, 100);
  box.carry(300, 300, true);
  box.drop({});
  assert.equal(box.plan.encode(), before);
});

test("a click gives an item to the selected unit, and says why it cannot", () => {
  const { box, blue, red } = ready();
  box.give(["speed", "speed"]);
  assert.equal(box.plan.unit(red)!.items.length, 1);
  box.select(null);
  box.give(["speed", "speed"]);
  assert.match(box.note!, /select a unit/i);
  box.select(blue);
  box.give(["emblem-yan"]);
  assert.match(box.note!, /Ch'en/);
  box.give(["speed", "speed"]);
  assert.equal(box.note, null);
});

test("an item is dragged onto whoever can wear it", () => {
  const { box, blue } = ready();
  box.hold({ kind: "item", parts: ["emblem-yan"] }, 0, 0);
  assert.equal(box.wears(blue), false);
  box.drop({ uid: blue });
  assert.equal(box.plan.unit(blue)!.items.length, 0);
  box.hold({ kind: "item", parts: ["speed", "arts"] }, 0, 0);
  assert.equal(box.wears(blue), true);
  box.drop({ uid: blue });
  assert.equal(box.plan.unit(blue)!.items.length, 1);
});

test("a fight needs two teams, runs to its end, and leaves both teams as they were", () => {
  const { box } = open();
  box.put("chen");
  assert.equal(box.ready, false);
  box.begin();
  assert.equal(box.game.phase, "planning");
  const both = ready().box;
  const before = both.plan.encode();
  both.begin();
  assert.deepEqual([both.game.phase, both.panel], ["combat", "results"]);
  for (let step = 0; step < 2000 && both.game.phase === "combat"; step++) both.game.tick(0.1);
  assert.equal(both.game.phase, "aftermath");
  assert.ok(both.fight!.result);
  both.stop();
  assert.equal(both.game.phase, "planning");
  assert.equal(both.plan.encode(), before);
});

test("the same fight can be seen again", () => {
  const { box } = ready();
  box.begin();
  const first = box.fight!;
  box.replay();
  assert.notEqual(box.fight, first);
  assert.equal(box.fight!.setup.seed, first.setup.seed);
});

test("time runs as fast as chosen while fighting, and stands still when paused", () => {
  const { box } = ready();
  box.setSpeed(4);
  assert.equal(box.rate, 1);
  box.begin();
  assert.equal(box.rate, 4);
  box.togglePause();
  assert.equal(box.rate, 0);
  box.begin();
  assert.equal(box.rate, 4);
});

test("a change ends the fight and goes back to placing units", () => {
  const { box, blue } = ready();
  box.begin();
  box.edit((field) => field.raise(blue, 3));
  assert.deepEqual([box.game.phase, box.fight, box.panel], ["planning", null, "teams"]);
});

test("many fights add up, and after a change the last win rate stays to compare with", () => {
  const { box, blue } = ready();
  box.simulate(300);
  assert.equal(box.panel, "results");
  while (box.left) box.game.tick(0.016);
  assert.equal(box.score!.fights, 300);
  box.simulate(100);
  while (box.left) box.game.tick(0.016);
  assert.equal(box.score!.fights, 400);
  const rate = box.score!.wins[0] / 400;
  box.edit((field) => field.raise(blue, 2));
  assert.equal(box.score, null);
  assert.equal(box.before, rate);
});

test("every change is saved in the link and can be undone", () => {
  const { box, saved, blue } = ready();
  assert.equal(saved.at(-1), box.plan.encode());
  const before = box.plan.encode();
  box.edit((field) => field.clear(0));
  assert.equal(box.plan.unit(blue), null);
  box.undo();
  assert.equal(box.plan.encode(), before);
  assert.equal(saved.at(-1), before);
  assert.equal(open(before).box.plan.encode(), before);
  const { box: other } = open();
  other.open(before);
  assert.equal(other.plan.encode(), before);
  other.open("broken");
  assert.equal(other.plan.encode(), before);
  other.undo();
  assert.equal(other.plan.fielded(0).length, 0);
  assert.equal(open("broken").box.plan.encode(), new Field().encode());
});

// ---- Saved teams --------------------------------------------------------------

test("a team is saved under a name, and is there on the next visit", () => {
  const { box, again } = ready();
  assert.ok(box.keep(0, "  Lone   dragon "));
  assert.deepEqual(box.comps.map(({ name }) => name), ["Lone dragon"]);
  assert.equal(box.savedAs(0), "Lone dragon");
  assert.equal(box.savedAs(1), null);
  const later = again();
  assert.deepEqual(later.comps, box.comps);
});

test("a saved team is put on the chosen side in place of whoever stands there, which can be undone", () => {
  const { box } = ready();
  box.keep(0, "Dragon");
  box.choose(1);
  box.load("Dragon");
  assert.deepEqual([0, 1].map((side) => box.plan.fielded(side as 0 | 1).map(({ id }) => id)), [["chen"], ["chen"]]);
  assert.equal(box.selected, null);
  box.undo();
  assert.deepEqual(box.plan.fielded(1).map(({ id }) => id), ["gravel"]);
});

test("a changed team is no longer the saved one until it is saved again, which replaces it", () => {
  const { box, blue } = ready();
  box.keep(1, "Rabbit");
  box.keep(0, "Dragon");
  box.edit((field) => field.raise(blue, 3));
  assert.equal(box.savedAs(0), null);
  assert.equal(box.nameFor(0), "Dragon", "it is offered the name it had");
  assert.ok(box.taken("dragon"), "whatever the case");
  box.keep(0, "dragon");
  assert.deepEqual(box.comps.map(({ name }) => name), ["dragon", "Rabbit"], "it keeps its place, the newest first");
  assert.equal(box.savedAs(0), "dragon");
});

test("a team without a name yet is offered one after its traits", () => {
  const { box } = open();
  for (const id of ["zima", "crownslayer", "patriot", "talulah"]) box.put(id);
  assert.equal(box.nameFor(0), "Ursus 4, Vanguard 2");
  const lone = ready().box;
  assert.equal(lone.nameFor(0), "Ch'en");
});

test("names follow their teams when the sides are swapped, and are gone with a cleared one", () => {
  const { box } = ready();
  box.keep(0, "Dragon");
  box.swap();
  assert.equal(box.nameFor(1), "Dragon");
  box.clear(1);
  box.choose(1);
  box.put("gravel");
  assert.notEqual(box.nameFor(1), "Dragon");
});

test("a removed team can be put back where it was", () => {
  const { box, kept } = ready();
  for (const name of ["One", "Two", "Three"]) box.keep(0, name);
  box.forget("Two");
  assert.deepEqual(box.comps.map(({ name }) => name), ["Three", "One"]);
  assert.equal(box.dropped?.comp.name, "Two");
  assert.ok(!kept.text!.includes("Two"));
  box.putBack();
  assert.deepEqual(box.comps.map(({ name }) => name), ["Three", "Two", "One"]);
  assert.equal(box.dropped, null);
});

test("nothing is saved without a name or units, and a browser that keeps nothing is not taken for one that does", () => {
  const { box, kept } = ready();
  assert.ok(!box.keep(0, "   "));
  box.clear(1);
  assert.ok(!box.keep(1, "Nobody"));
  kept.full = true;
  assert.ok(!box.keep(0, "Dragon"));
  assert.deepEqual(box.comps, []);
  assert.match(box.note!, /did not allow/);
});

test("teams saved in another tab are kept, and what cannot be read is left out", () => {
  const { box, again, kept } = ready();
  const other = again();
  other.put("exusiai");
  other.keep(0, "Angel");
  box.keep(0, "Dragon");
  assert.deepEqual(box.comps.map(({ name }) => name), ["Dragon", "Angel"]);
  other.reread();
  assert.deepEqual(other.comps, box.comps);
  kept.text = JSON.stringify([{ name: "Good", team: box.plan.pack(0) }, { name: 3 }, null, { name: "Broken", team: "??" }]);
  assert.deepEqual(again().comps.map(({ name }) => name), ["Good"]);
  for (const text of ["{", "null", "7"]) {
    kept.text = text;
    assert.deepEqual(again().comps, []);
  }
});

test("a stone is dragged onto any tile, is not lost off the board, and takes no items", () => {
  const { box } = open();
  box.put("wang");
  const [white] = box.plan.stones(0);
  assert.deepEqual(box.stones.map(({ black, tile, enemy }) => [black, tile, enemy]), [[false, 10, false], [true, 31, false]]);
  box.lift(white.uid, 0, 0);
  assert.equal(box.selected, null);
  box.carry(50, 50, true);
  box.drop({ seat: { side: 1, index: 0 } });
  assert.equal(box.stones[0].tile, 28);
  box.lift(white.uid, 0, 0);
  box.carry(900, 50, false);
  box.drop({ seat: null });
  assert.equal(box.stones[0].tile, 28);
  assert.equal(box.wears(white.uid), false);
  box.undo();
  assert.equal(box.stones[0].tile, 10);
});

test("the enemy's stones are counted from the front of whoever watches", () => {
  const { box } = open();
  box.side = 1;
  box.put("wang");
  assert.deepEqual(box.stones.map(({ black, tile, enemy }) => [black, tile, enemy]), [[false, 38, true], [true, 3, true]]);
});

test("the origins that gather something stand beside the arena, as far along as their counts say", () => {
  const { box } = open();
  const ids = (trait: string) => UNITS.filter(({ traits }) => traits.includes(trait)).slice(0, 3).map(({ id }) => id);
  for (const id of ids("ursus")) box.edit((field) => void field.add(id, 0));
  for (const id of ids("karlan")) box.edit((field) => void field.add(id, 1));
  box.edit((field) => {
    field.set(0, { infamy: 44 });
    field.set(1, { shards: 48 });
  });
  const seen = () => box.landmarks.map(({ kind, rival, won, tally: { have, need } }) => [kind, rival, won, have, need]);
  assert.deepEqual(seen(), [["ursus", false, 2, 44, 50], ["karlan", true, 1, 48, 65]]);
  // Past every milestone, the last one is still ahead.
  box.edit((field) => field.set(1, { shards: 900 }));
  assert.deepEqual(seen()[1], ["karlan", true, 4, 900, 230]);
  box.begin(1);
  assert.equal(box.landmarks.length, 2);
});

test("zooming keeps what is under the pointer there, and the picture always fills the arena", () => {
  const { box } = open();
  const seen = () => box.closeup;
  const size = { width: 600, height: 800 };
  const at = { x: 450, y: 200 };
  assert.equal(seen(), null);
  box.zoom(2, at, size);
  // A point p of the whole picture is at p * by + x.
  assert.deepEqual(seen(), { by: 2, x: -450, y: -200 });
  box.zoom(100, at, size);
  assert.equal(seen()?.by, 6);
  box.zoom(1 / 3, at, size);
  assert.deepEqual(seen(), { by: 2, x: -450, y: -200 });
  // Not past its edges.
  box.pan(9999, 9999, size);
  assert.deepEqual(seen(), { by: 2, x: 0, y: 0 });
  box.pan(-9999, -9999, size);
  assert.deepEqual(seen(), { by: 2, x: -600, y: -800 });
  box.zoom(0.1, at, size);
  assert.equal(seen(), null);
  box.pan(50, 50, size);
  assert.equal(seen(), null);
});

test("Doctors come to look at a team and leave again, and stay where they stand", () => {
  const { box } = open();
  assert.equal(box.doctors.length, 0);
  box.invite(3);
  assert.equal(box.doctors.length, 3);
  assert.ok(box.doctors.every(({ visitor, rival, player }) => visitor && !rival && player.doctor.host === box.viewed.id));
  const spots = box.doctors.map(({ player }) => player.doctor.at);
  assert.equal(new Set(spots.map((at) => JSON.stringify(at))).size, 3);
  const first = box.doctors[0].player.id;
  box.invite(1);
  assert.deepEqual(box.doctors.map(({ player }) => player.id), [first]);
  assert.equal(box.game.players!.find(({ id }) => id !== first)!.doctor.host, null, "the scene can tell that they left");
  box.invite(99);
  assert.equal(box.doctors.length, MOST_DOCTORS);
  const stood = box.doctors.map(({ player }) => ({ ...player.doctor.at }));
  UNITS.filter(({ traits }) => traits.includes("ursus")).slice(0, 3).forEach(({ id }) => box.put(id));
  for (let time = 0; time < 5; time += 0.1) box.game.tick(0.1);
  assert.deepEqual(box.doctors.map(({ player }) => player.doctor.at), stood);
});
