import assert from "node:assert/strict";
import { test } from "node:test";
import { ArenaTracker, chooseArena } from "../lib/arenas.ts";

test("the arena follows the strongest active faction", () => {
  assert.equal(chooseArena([], "rhodes"), "rhodes");
  assert.equal(chooseArena(["zima"], "rhodes"), "rhodes", "one unit is not a faction");
  assert.equal(chooseArena(["zima", "zima"], "rhodes"), "rhodes", "copies count once");
  assert.equal(chooseArena(["zima", "mephisto", "crownslayer"], "rhodes"), "chernobog");
  const tied = ["ashlock", "gravel", "ines", "damazti"];
  assert.equal(chooseArena(tied, "kazdel"), "kazdel", "a tie keeps the current arena");
  assert.equal(chooseArena(tied, "kazimierz"), "kazimierz");
  assert.equal(chooseArena([...tied, "w"], "kazimierz"), "kazdel", "more units win");
  assert.equal(chooseArena(["closure", "logos"], "chernobog"), "rhodes", "Rhodes Island has the deck for its home");
  assert.equal(chooseArena(["zima"], "chernobog"), "rhodes", "losing the faction leaves the arena");
  assert.equal(chooseArena(["exusiai", "stormeye"], "rhodes"), "rhodes", "a class is not a faction");
});

test("arenas wait for a board to settle and hold still during fights", () => {
  const tracker = new ArenaTracker(2);
  const ursus = ["zima", "mephisto", "crownslayer"];
  const kazdel = ["ines", "damazti"];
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
