import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { Camera, shopHeight } from "../app/play/camera.ts";
import { LIFT, TILT } from "../lib/effects/simulate.ts";
import { ROW_GAP } from "../lib/game/hex.ts";
import { COIN, STAND, standsFor } from "../app/play/savings.ts";
import { ARENA_IDS, ARENAS } from "../lib/arenas.ts";
import { ART } from "../lib/art-files.ts";
import { augmentIcon, CLASS_BY_ROLE, DRAWN_TRAITS, OF_A_TRAIT, traitIcon } from "../lib/art.ts";
import { AUGMENTS } from "../lib/game/augments/list.ts";
import { versionsOf } from "../lib/game/augments/versions.ts";
import { PLAYER_COUNT } from "../lib/game/rules.ts";
import { ALL_UNITS, NPCS, TRAITS } from "../lib/game/set.ts";

const local = (url: string) => new URL(`../public${url}`, import.meta.url);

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
    assert.ok(camera.project({ x: 0, y: 9.2 }).y < height - shopHeight(width, height), `${width}: the bench is under the shop`);
    for (const row of [0, 3.5, 7]) assert.ok(Math.abs(camera.rowAt(camera.project({ x: 1, y: row }).y) - row) < 1e-9);
  }
});

test("the board is as large as Teamfight Tactics draws its own", () => {
  // There, tiles of the near row are 128 pixels apart in a window of 1920 by 1080.
  for (const [width, height] of [[1920, 1080], [1440, 810], [2560, 1440]]) {
    const camera = new Camera();
    camera.layout(width, height);
    const apart = camera.project({ x: 1, y: 7 }).x - camera.project({ x: 0, y: 7 }).x;
    assert.ok(apart / width >= 128 / 1920, `${width}x${height}: ${apart.toFixed(1)} pixels apart`);
  }
});

test("effects lie on the floor at the angle the board is seen from", () => {
  const camera = new Camera();
  camera.layout(1440, 900);
  const step = (camera.project({ x: 0, y: 7.001 }).y - camera.project({ x: 0, y: 6.999 }).y) / 0.002;
  assert.ok(Math.abs(step / camera.tile / ROW_GAP - TILT) < 0.005, `a step is drawn ${(step / camera.tile / ROW_GAP).toFixed(3)} deep`);
  assert.ok(Math.abs(Math.hypot(TILT, LIFT) - 1) < 0.002);
});

test("the whole board fits a small picture, heads and all", () => {
  for (const [width, height] of [[560, 300], [956, 440], [1400, 480], [600, 480]]) {
    const camera = new Camera();
    camera.layout(width, height, "board");
    const [far, near] = [camera.project({ x: -4, y: 0 }), camera.project({ x: -4, y: 7 })];
    assert.ok(far.y - camera.tile * 0.9 >= 0 && near.y + camera.tile * 0.4 <= height, `${width}x${height} is cut off above or below`);
    assert.ok(near.x >= 0 && camera.project({ x: 4, y: 7 }).x <= width, `${width}x${height} is cut off at a side`);
  }
});

test("no two arenas share a faction", () => {
  const homes = ARENA_IDS.flatMap((id) => ARENAS[id].trait ?? []);
  assert.equal(new Set(homes).size, homes.length);
});

test("everything shown on screen has art", () => {
  const files = new Set(ART.map((art) => art.file));
  assert.equal(files.size, ART.length, "two images would share a file");
  const needed = [
    ...ALL_UNITS.map(({ id }) => `portrait/${id}.png`),
    ...NPCS.map(({ id }) => `npc/${id}.png`),
    ...Object.values(CLASS_BY_ROLE).map((name) => `class/${name}.png`),
    ...Array.from({ length: PLAYER_COUNT }, (_, seat) => `player/${seat}.png`),
    ...ARENA_IDS.flatMap((id) => [`arena/${id}.png`, `emblem/${id}.png`]),
  ];
  for (const file of needed) assert.ok(files.has(file), file);
  for (const { id } of TRAITS) {
    const url = traitIcon(id);
    assert.ok(DRAWN_TRAITS.includes(id) ? existsSync(local(url)) : files.has(url.replace("/set/art/", "")), url);
  }
  for (const { file, source, crop } of ART.filter((art) => art.file.startsWith("portrait/"))) {
    assert.match(source, /^(charpack|avgs|enemy)\//, `${file} is not an illustration`);
    assert.ok(crop, `${file} has no place for its face`);
  }
  assert.ok(![...files].some((file) => file.includes("undefined")) && !ART.some((art) => art.source.includes("undefined")));
});

test("every augment has a symbol of its own, and those that give emblems show the trait", () => {
  const shown = AUGMENTS.filter(({ id }) => !OF_A_TRAIT.includes(id)).map(({ id }) => {
    const url = augmentIcon({ id, version: versionsOf(id)[0] });
    assert.ok(existsSync(local(url)), `${id} has no symbol`);
    return readFileSync(local(url), "utf8");
  });
  assert.equal(new Set(shown).size, shown.length);
  for (const id of OF_A_TRAIT) assert.equal(augmentIcon({ id, version: "siracusa" }), traitIcon("siracusa"));
});

test("downloaded art is complete", { skip: !existsSync(local("/set/art")) }, () => {
  for (const { file } of ART)
    assert.equal(readFileSync(local(`/set/art/${file}`)).readUInt32BE(0), 0x89504e47, file);
});

test("the coins that stand for interest mirror each other and never pile up", () => {
  for (const [width, height] of [[1080, 720], [1200, 1000], [1440, 900], [2560, 1080]]) {
    const camera = new Camera();
    camera.layout(width, height);
    for (const most of [1, 5, 7, 10]) {
      const [own, rival] = [false, true].map((across) => standsFor(camera, across, most));
      assert.equal(own.length, most);
      own.forEach((stand, index) => {
        assert.ok(stand.x < width / 2, "a player's own are on the left");
        assert.ok(stand.x - stand.size / 2 >= 212 - 1e-6, `${width}: stand ${index} is under the traits`);
        assert.ok(Math.abs(stand.x + rival[index].x - width) < 1e-6 && stand.y === rival[index].y && stand.size === rival[index].size);
        const next = own[index + 1];
        // The first lies nearest the viewer. The foot of a stand ends above the coin on the one before it.
        if (next) assert.ok(next.y + next.size * STAND.foot <= stand.y - stand.size * COIN.top, `${width}, ${most}: coin ${index} covers stand ${index + 1}`);
      });
    }
  }
});
