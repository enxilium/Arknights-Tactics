import assert from "node:assert/strict";
import { test } from "node:test";
import { Pace } from "../app/play/pace.ts";

/** Plays some seconds of frames. `interval` may depend on how sharp the picture is. */
const play = (pace: Pace, seconds: number, interval: number | ((sharp: number) => number), work = 3) => {
  for (let time = 0; time < seconds * 1000; ) {
    const gap = typeof interval === "number" ? interval : interval(pace.sharp);
    pace.note(gap, work);
    time += gap;
  }
};

test("a computer that keeps up is left alone, whatever its screen's rate", () => {
  for (const interval of [16.7, 8.3]) {
    const pace = new Pace();
    play(pace, 30, interval);
    assert.deepEqual([pace.sharp, pace.heavy], [1, false]);
  }
});

test("the picture gets coarser when the graphics chip is behind", () => {
  const pace = new Pace();
  play(pace, 10, (sharp) => 40 * sharp * sharp);
  assert.ok(pace.sharp < 1);
  assert.equal(pace.heavy, false);
});

test("a screen that only shows 30 frames a second gets its sharp picture back", () => {
  const pace = new Pace();
  play(pace, 60, 33.3);
  assert.equal(pace.sharp, 1);
});

test("a hiccup changes nothing", () => {
  const pace = new Pace();
  play(pace, 5, 16.7);
  play(pace, 0.5, 60);
  pace.note(900, 3);
  play(pace, 5, 16.7);
  assert.equal(pace.sharp, 1);
});

test("the picture sharpens again after a slow spell, but does not go back and forth", () => {
  const passing = new Pace();
  play(passing, 4, (sharp) => 40 * sharp * sharp);
  assert.ok(passing.sharp < 1);
  play(passing, 90, 16.7);
  assert.equal(passing.sharp, 1);

  const weak = new Pace();
  let changes = 0;
  let last = weak.sharp;
  for (let second = 0; second < 300; second++) {
    play(weak, 1, (sharp) => Math.max(16.7, 40 * sharp * sharp));
    if (weak.sharp !== last) changes++;
    last = weak.sharp;
  }
  assert.ok(weak.sharp < 1);
  assert.ok(changes <= 6, `${changes} changes`);
});

test("a busy processor means fewer poses, not a coarser picture", () => {
  const pace = new Pace();
  play(pace, 5, 24, 20);
  assert.deepEqual([pace.sharp, pace.heavy], [1, true]);
  play(pace, 5, 16.7, 4);
  assert.equal(pace.heavy, false);
});
