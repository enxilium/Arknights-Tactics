import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { Camera } from "../app/play/camera.ts";
import { ARENA_IDS, ARENAS, ArenaTracker, chooseArena } from "../lib/arenas.ts";
import { ART, CLASS_BY_ROLE, DRAWN_TRAITS, traitIcon } from "../lib/art.ts";
import { COMPONENTS } from "../lib/game/items.ts";
import { PLAYER_COUNT } from "../lib/game/rules.ts";
import { NPCS, TRAITS, TRAIT_BY_ID, UNITS } from "../lib/game/set.ts";

const local = (url: string) => new URL(`../public${url}`, import.meta.url);

test("the arena follows the strongest active faction", () => {
  assert.equal(chooseArena([], "rhodes"), "rhodes");
  assert.equal(chooseArena(["zima"], "rhodes"), "rhodes", "one unit is not a faction");
  assert.equal(chooseArena(["zima", "zima"], "rhodes"), "rhodes", "copies count once");
  assert.equal(chooseArena(["zima", "mephisto"], "rhodes"), "chernobog");
  const tied = ["zima", "mephisto", "w", "damazti"];
  assert.equal(chooseArena(tied, "kazdel"), "kazdel", "a tie keeps the current arena");
  assert.equal(chooseArena(tied, "chernobog"), "chernobog");
  assert.equal(chooseArena([...tied, "stormeye"], "chernobog"), "kazdel", "more units win");
  assert.equal(chooseArena(["zima"], "chernobog"), "rhodes", "losing the faction leaves the arena");
  assert.equal(chooseArena(["exusiai", "stormeye"], "rhodes"), "rhodes", "a class is not a faction");
});

test("arenas wait for a board to settle and hold still during fights", () => {
  const tracker = new ArenaTracker(2);
  const ursus = ["zima", "mephisto"];
  const kazdel = ["w", "damazti"];
  tracker.update([ursus, []], true, 0);
  assert.deepEqual(tracker.ids, ["rhodes", "rhodes"], "too soon");
  // Swapping back and forth never moves the player.
  for (let now = 0.5; now < 5; now += 0.5) tracker.update([now % 1 ? kazdel : ursus, []], true, now);
  assert.equal(tracker.ids[0], "rhodes");
  tracker.update([ursus, []], true, 5);
  assert.ok(tracker.update([ursus, []], true, 6));
  assert.deepEqual(tracker.ids, ["chernobog", "rhodes"]);
  // A change just before the fight still counts, but nothing moves once it starts.
  tracker.update([kazdel, []], true, 6.1);
  tracker.update([kazdel, []], false, 6.2);
  assert.equal(tracker.ids[0], "kazdel");
  assert.equal(tracker.update([ursus, []], false, 60), false);
  assert.equal(tracker.ids[0], "kazdel");
});

test("the board recedes evenly at any window size", () => {
  for (const [width, height] of [[1080, 720], [1440, 900], [2560, 1300]]) {
    const camera = new Camera();
    camera.layout(width, height);
    const rows = Array.from({ length: 8 }, (_, y) => camera.project({ x: 0, y }).y);
    const steps = rows.slice(1).map((y, index) => y - rows[index]);
    steps.reduce((far, near) => (assert.ok(near > far && far > 0), near));
    const left = camera.project({ x: -4.3, y: 7.75 }).x;
    assert.ok(left > 200, `${width}: the platform is under the traits`);
    assert.ok(rows[0] - camera.tile * 0.9 > 48, `${width}: heads are under the stage bar`);
    assert.ok(camera.project({ x: 0, y: 9.2 }).y < height - 184, `${width}: the bench is under the shop`);
    for (const row of [0, 3.5, 7]) assert.ok(Math.abs(camera.rowAt(camera.project({ x: 1, y: row }).y) - row) < 1e-9);
  }
});

test("every faction has an arena", () => {
  const homes = ARENA_IDS.flatMap((id) => ARENAS[id].trait ?? []);
  assert.equal(new Set(homes).size, homes.length);
  for (const id of homes) assert.ok(TRAIT_BY_ID.has(id), id);
  for (const { traits, id } of UNITS) assert.ok(traits.some((trait) => homes.includes(trait)), id);
});

test("everything shown on screen has art", () => {
  const files = new Set(ART.map((art) => art.file));
  assert.equal(files.size, ART.length, "two images would share a file");
  const needed = [
    ...UNITS.map(({ id }) => `portrait/${id}.png`),
    ...NPCS.map(({ id }) => `npc/${id}.png`),
    ...COMPONENTS.map(({ id }) => `item/${id}.png`),
    ...Object.values(CLASS_BY_ROLE).map((name) => `class/${name}.png`),
    ...Array.from({ length: PLAYER_COUNT }, (_, seat) => `player/${seat}.png`),
    ...ARENA_IDS.flatMap((id) => [`arena/${id}.png`, `emblem/${id}.png`]),
  ];
  for (const file of needed) assert.ok(files.has(file), file);
  for (const { id } of TRAITS) {
    const url = traitIcon(id);
    assert.ok(DRAWN_TRAITS.includes(id) ? existsSync(local(url)) : files.has(url.replace("/set/art/", "")), url);
  }
  assert.ok(![...files].some((file) => file.includes("undefined")) && !ART.some((art) => art.source.includes("undefined")));
});

test("downloaded art is complete", { skip: !existsSync(local("/set/art")) }, () => {
  for (const { file } of ART)
    assert.equal(readFileSync(local(`/set/art/${file}`)).readUInt32BE(0), 0x89504e47, file);
});
