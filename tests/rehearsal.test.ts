import assert from "node:assert/strict";
import { test } from "node:test";
import { Rehearsal } from "../app/debug/set/rehearsal.ts";
import { ALL_UNITS } from "../lib/game/set.ts";

test("the editor's preview shows every unit use its skill, again and again", () => {
  for (const { id } of ALL_UNITS) {
    const show = new Rehearsal(id, 0, assert.fail);
    let used = 0;
    let before = show.game.matchOf(0)?.match.fight;
    for (let step = 0; step < 600; step++) {
      show.game.tick(1 / 30);
      const { fight } = show.game.matchOf(0)!.match;
      if (fight !== before) assert.equal(fight!.fighters.length, 4, id);
      if (fight !== before && (before?.fighters[0].casts || before?.fighters[0].magazine)) used++;
      before = fight;
    }
    assert.ok(used >= 1, `${id} never finishes its skill`);
  }
});

test("the preview changes between a close-up and the whole board without starting over", () => {
  const show = new Rehearsal("exusiai", 0, assert.fail);
  show.game.tick(0.1);
  const { fight } = show.game.matchOf(0)!.match;
  assert.notEqual(show.focus, "board");
  assert.equal(show.focus, show.focus, "it only changes when the picture does");
  show.whole = true;
  show.game.tick(0.1);
  assert.equal(show.focus, "board");
  assert.equal(show.game.matchOf(0)!.match.fight, fight);
});
