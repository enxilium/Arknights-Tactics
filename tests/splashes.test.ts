import assert from "node:assert/strict";
import test from "node:test";
import { ALL_UNITS, baseOf } from "../lib/game/set.ts";
import { fitFrame } from "../lib/frame.ts";
import { checkPick, painting, readPicks, readSplashes } from "../lib/splashes.ts";

const SPLASHES = await readSplashes();
const ids = ALL_UNITS.map(({ id }) => id);

test("every unit has paintings to choose from, each with a frame that can be cut", () => {
  for (const id of ids) assert.ok(SPLASHES[id]?.length, id);
  // Only a unit and its forms may share a painting.
  const owners = new Map<string, string>();
  for (const [id, list] of Object.entries(SPLASHES)) {
    assert.equal(new Set(list.map(({ source }) => source)).size, list.length, id);
    for (const { source } of list) assert.equal(owners.set(source, owners.get(source) ?? baseOf(id)).get(source), baseOf(id), source);
  }
  for (const { source, size, crop, name } of Object.values(SPLASHES).flat()) {
    assert.ok(name, source);
    assert.deepEqual(fitFrame(size, crop), crop, source);
  }
});

test("every unit's pick is one of its own paintings", async () => {
  const picks = await readPicks();
  for (const id of ids) assert.ok(picks[id], id);
  for (const [id, { source, crop }] of Object.entries(picks)) assert.deepEqual(await checkPick(id, source, crop), { id, pick: { source, crop } });
});

test("a pick is refused unless it frames part of that unit's painting", async () => {
  const { source, crop } = SPLASHES.chen[0];
  for (const [id, art, frame] of [
    ["nobody", source, crop],
    ["toString", source, crop],
    ["chen", SPLASHES.w[0].source, crop],
    ["chen", "../../package", crop],
    ["chen", source, [99999, 0, 400]],
    ["chen", source, [0, 0, 1e9]],
    ["chen", source, [0.5, 0, 400]],
    ["chen", source, [0, 0]],
    ["chen", source, undefined],
  ])
    assert.equal(await checkPick(id, art, frame), null, JSON.stringify([id, art, frame]));
});

test("only listed paintings are served", async () => {
  assert.equal(await painting("../../package"), null);
  assert.equal(await painting("charpack/char_000_nobody_2"), null);
});

test("a frame is moved back onto the painting", () => {
  assert.deepEqual(fitFrame([1000, 1000], [-900, 2000, 400]), [-200, 850, 400]);
  assert.deepEqual(fitFrame([1000, 1000], [100.4, 99.6, 10]), [100, 100, 64]);
  const moved = fitFrame([1001, 777], [5000, -5000, 333.3]);
  assert.deepEqual(fitFrame([1001, 777], moved), moved);
});
