// Where a module's details stand beside the list it is in, and when the pointer is on its way to a card.
import assert from "node:assert/strict";
import { test } from "node:test";
import { besideRow, crossing } from "../app/play/hover.ts";

const card = { top: 300, bottom: 600 };

test("details hang from a row in the upper half of the screen and stand on one in the lower half", () => {
  assert.deepEqual(besideRow({ top: 350, bottom: 386 }, card, 800), { top: 50 });
  assert.deepEqual(besideRow({ top: 540, bottom: 576 }, card, 800), { bottom: 24 });
  assert.deepEqual(besideRow({ top: 350, bottom: 386 }, card, 640), { bottom: 214 }, "in a short window the same row is in the lower half");
});

test("only a quick move to the left is on its way to a card on the left", () => {
  assert.equal(crossing(-12, 3), true);
  assert.equal(crossing(-1, 0), false, "slowing down on a neighbour");
  assert.equal(crossing(12, 0), false, "away from the card");
  assert.equal(crossing(-6, 14), false, "along the panel");
});
