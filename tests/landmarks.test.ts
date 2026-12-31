// What stands beside the arena for the origins that gather something.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Camera } from "../app/play/camera.ts";
import { ABOUT, landmarksOf, partOf, restless, siteOf, sitesFor, stageOf, STEPS, type Landmark, type Stage } from "../app/play/landmarks.ts";
import { goodsOf, nextReward } from "../app/play/rewards.ts";
import { CORNERS, type Corner, type Gatherer } from "../lib/game/corners.ts";
import { Game } from "../lib/game/game.ts";
import { GLORY_TO_WIN } from "../lib/game/glory.ts";
import { SHARDS } from "../lib/game/rules.ts";
import { UNITS } from "../lib/game/set.ts";
import { chestAt, CHESTS } from "../lib/game/ursus.ts";
import { PROP_ART } from "../lib/prop-art.ts";

const { players: [me] } = new Game(1);
const field = (...traits: [string, number][]) => {
  me.board.fill(null);
  let tile = 0;
  for (const [trait, count] of traits)
    for (const { id } of UNITS.filter((unit) => unit.traits.includes(trait)).slice(0, count)) me.board[tile] = { uid: 500 + tile++, id, star: 1, items: [] };
};

const one = (kind: Gatherer, have: number, more: Partial<Landmark> = {}): Landmark => ({ kind, by: 0, rival: false, corner: "right", won: 0, tally: { name: "", have }, ...more });
/** As it stands after this many rewards. */
const ursus = (have: number, won = CHESTS.filter(({ need }) => have >= need).length) => one("ursus", have, { won, tally: { name: "", have, need: chestAt(won).need } });
const karlan = (have: number, won: number) => one("karlan", have, { won, tally: { name: "", have, need: SHARDS[won].need } });

test("only an active origin that gathers something has one, with the count the trait list shows", () => {
  field(["ursus", 2]);
  assert.deepEqual(landmarksOf(me, 0, false), []);
  field(["ursus", 3], ["blacksteel", 3]);
  Object.assign(me, { infamy: 13, chests: 1 });
  assert.deepEqual(landmarksOf(me, 0, false).map(({ corner, ...rest }) => (assert.ok(corner in CORNERS), rest)), [{ kind: "ursus", by: 0, rival: false, won: 1, tally: { name: "Infamy", have: 13, need: CHESTS[1].need } }]);
  for (const [trait, name] of [["karlan", "Silver Shards"], ["kazimierz", "Glory"]] as const) {
    field([trait, 3]);
    assert.deepEqual(landmarksOf(me, 4, true).map(({ kind, by, rival, tally }) => [kind, by, rival, tally.name]), [[trait, 4, true, name]]);
  }
});

test("each one grows from one reward to the next, and is restless just before it", () => {
  assert.equal(partOf(ursus(0)), 0);
  assert.equal(partOf(ursus(10)), 0);
  assert.equal(partOf(ursus(17.5)), 0.5);
  assert.equal(partOf(karlan(SHARDS[0].need, 1)), 0);
  assert.equal(partOf(karlan(500, 4)), 1);
  assert.deepEqual([ursus(10), ursus(24), ursus(25)].map(restless), [false, true, false]);
  assert.deepEqual([karlan(29, 0), karlan(30, 0), karlan(30, 1)].map(restless), [false, true, false]);
});

test("every step that is named brings something new, and each piece is there once", () => {
  const shown = (kind: Gatherer, have: number) =>
    stageOf(kind === "ursus" ? ursus(have) : kind === "karlan" ? karlan(have, Math.min(SHARDS.length - 1, SHARDS.filter(({ need }) => have >= need).length)) : one(kind, have));
  for (const kind of Object.keys(STEPS) as Gatherer[])
    for (const step of STEPS[kind]) {
      const [before, after] = [shown(kind, step - 1), shown(kind, step)];
      const looks = (stage: Stage) => stage.pieces.map(({ id, part }) => `${id} ${part}`).join();
      assert.notEqual(looks(before), looks(after), `${kind} at ${step}`);
      assert.equal(new Set(after.pieces.map(({ id }) => id)).size, after.pieces.length, `${kind} at ${step}`);
      for (const { part } of after.pieces) assert.ok(part in PROP_ART, part);
    }
});

test("they stand on the platform beside the tiles, and the opponent's half a circle round", () => {
  for (const [width, height] of [[1024, 700], [1280, 720], [1440, 900], [1920, 1080], [2560, 1300]]) {
    const camera = new Camera();
    camera.layout(width, height);
    const middle = camera.project({ x: 0, y: 0 }).x;
    for (const corner of Object.keys(CORNERS) as Corner[]) {
      const [mine, theirs] = [false, true].map((rival) => siteOf(camera, { corner, rival }));
      assert.equal(Math.sign(mine.x - middle), -Math.sign(theirs.x - middle), corner);
      assert.ok(mine.y > theirs.y, `${corner} at ${width}`);
      for (const { x, y, size } of [mine, theirs]) {
        const row = camera.rowAt(y);
        const reach = Math.abs(x - middle);
        assert.ok(reach > camera.project({ x: 3.28, y: row }).x - middle, `${corner} on a tile at ${width}`);
        assert.ok(reach < camera.project({ x: 4.3, y: row }).x - middle, `${corner} off the platform at ${width}`);
        assert.ok(size > 0);
      }
    }
  }
  const camera = new Camera();
  camera.layout(1440, 900);
  const sites = sitesFor(camera, [one("kazimierz", 1), one("ursus", 1, { corner: "left" }), one("kazimierz", 1, { rival: true })]);
  assert.deepEqual(sites.map(({ at }) => at.y), sites.map(({ at }) => at.y).toSorted((a, b) => a - b));
  assert.equal(sites[0].landmark.rival, true);
});

test("up close, the camera enlarges the same picture, and they stay where they stand", () => {
  const [whole, close] = [new Camera(), new Camera()];
  const closeup = { by: 3, x: -700, y: -250 };
  whole.layout(530, 830, "board");
  close.layout(530, 830, "board", closeup);
  const same = (at: { x: number; y: number }, other: { x: number; y: number }) => {
    assert.ok(Math.abs(at.x * 3 - 700 - other.x) < 1e-6 && Math.abs(at.y * 3 - 250 - other.y) < 1e-6);
  };
  for (const place of [{ x: 0, y: 7 }, { x: -3, y: 1.5 }]) {
    same(whole.project(place), close.project(place));
    const { x, y } = close.project(place);
    const floor = close.floorAt(x, y);
    assert.ok(Math.abs(floor.x - place.x) < 1e-6 && Math.abs(floor.y - place.y) < 1e-6);
  }
  const [[a], [b]] = [sitesFor(whole, [one("kazimierz", 1)]), sitesFor(close, [one("kazimierz", 1)])];
  same(a.at, b.at);
  assert.ok(Math.abs(a.at.size * 3 - b.at.size) < 1e-6);
});

test("a card says how to gain more, and what the count on the platform brings", () => {
  const words = (landmark: Landmark) => nextReward(landmark).map(({ text }) => text);
  assert.match(ABOUT.ursus.text(ursus(0)), /Despot/);
  assert.deepEqual(words(ursus(0)), ["3 gold", "1 unit"]);
  assert.deepEqual(words(ursus(44)), ["5 gold", "1 unit", "1 Mark I module"]);
  assert.deepEqual(words(ursus(100)), ["15 gold", "2 Mark II modules"]);
  assert.deepEqual(words(ursus(155)), words(ursus(100)), "the last chest opens again");
  SHARDS.forEach((step, won) => assert.deepEqual(words(karlan(0, won)), [`${step.gold} gold`, ...goodsOf(step).map(({ text }) => text)]));
  field(["kazimierz", 3]);
  const [few] = landmarksOf(me, 0, false);
  assert.match(ABOUT.kazimierz.text(few), /Every death/);
  assert.deepEqual(words(few), []);
  field(["kazimierz", 6]);
  const [six] = landmarksOf(me, 0, false);
  assert.equal(six.tally.need, GLORY_TO_WIN);
  assert.match(ABOUT.kazimierz.text(six), /^Win/);
  assert.deepEqual(words(six), ["Win the match"]);
});

test("Yan has nothing on the platform", () => {
  field(["yan", 3]);
  assert.deepEqual(landmarksOf(me, 0, false), []);
});
