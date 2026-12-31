// How a Doctor comes onto a board and leaves it.
import assert from "node:assert/strict";
import { test } from "node:test";
import { covers, Gait, LANDS, LEAPS } from "../app/play/doctor.ts";

const top = (gait: Gait) => Math.min(...gait.parts({ x: 0, y: 0 }, 100, 0).flatMap(({ corners }) => corners.map(({ y }) => y)));

test("a Doctor who arrives comes down from above, lands with some give and then stands", () => {
  const [gait, still] = [new Gait(), new Gait()];
  gait.arrive(0);
  const high = gait.lift;
  assert.ok(high > 1, "it starts well over the board");
  gait.arrive(LANDS / 2);
  const half = gait.lift;
  assert.ok(half > 0 && half < high);
  gait.arrive(LANDS + 0.04);
  assert.equal(gait.lift, 0);
  assert.ok(top(gait) > top(still) + 2, "it gives as it lands");
  gait.arrive(LANDS + 1);
  assert.ok(Math.abs(top(gait) - top(still)) < 1e-9);
});

test("a Doctor who leaves crouches, then leaps out of sight", () => {
  const [gait, still] = [new Gait(), new Gait()];
  gait.leave(0.04);
  assert.equal(gait.lift, 0);
  assert.ok(top(gait) > top(still) + 2);
  gait.leave(LEAPS);
  assert.ok(gait.lift > 2);
});

test("a Doctor covers what lies behind its picture, and nothing beside it", () => {
  const foot = { x: 500, y: 400 };
  assert.ok(covers(foot, 100, { x: 505, y: 340 }), "its face");
  assert.ok(covers(foot, 100, { x: 540, y: 340 }), "half a count is as hard to read");
  assert.ok(!covers(foot, 100, { x: 600, y: 340 }));
  assert.ok(!covers(foot, 100, { x: 500, y: 280 }), "above its hood");
  assert.ok(!covers(foot, 100, { x: 500, y: 430 }), "below its feet");
});
