// Which tile an item has, and that every module has a symbol to go on it.
import assert from "node:assert/strict";
import { test } from "node:test";
import { faceOf, SYMBOLS } from "../app/play/tiles.ts";
import { COMPONENTS, CORE, partsOf } from "../lib/game/items.ts";
import { moduleById, MODULES } from "../lib/game/modules.ts";

test("every module has a symbol of its own, and so has one that is still to be drawn", () => {
  const ids = [...COMPONENTS.map(({ id }) => id), ...MODULES.map(({ id }) => id), CORE, "any"];
  assert.deepEqual(Object.keys(SYMBOLS).sort(), [...ids].sort());
  const drawn = ids.map((id) => JSON.stringify(SYMBOLS[id]));
  assert.equal(new Set(drawn).size, ids.length);
  for (const id of ids) for (const [path] of SYMBOLS[id]) assert.match(path, /^M[-\d .MLHVZahvlc]+Z$/, id);
});

test("a tile shows what an item is and its tier", () => {
  assert.deepEqual(faceOf(["attack"]), { symbol: "attack", tier: 1, charged: false });
  assert.deepEqual(faceOf([CORE]), { symbol: CORE, tier: 0, charged: false });
  assert.deepEqual(faceOf([CORE, "arts"]), { symbol: "arts", tier: 1, charged: true });
  assert.deepEqual(faceOf(partsOf(moduleById("slag-heart"))), { symbol: "slag-heart", tier: 2, charged: false });
  assert.deepEqual(faceOf(partsOf(moduleById("final-aria"))), { symbol: "final-aria", tier: 3, charged: false });
});

test("emblems and what a trait lends keep their pictures", () => {
  assert.equal(faceOf(["emblem-ursus"]), null);
});
