// Item removers, and where a carousel's component goes.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Game, type Spot } from "../lib/game/game.ts";

const BENCHED: Spot = { area: "bench", index: 2 };
const FIELDED: Spot = { area: "board", index: 24 };

/** Someone in stage 2 with a unit on the bench and one on the board, each wearing two items. */
function dressed(seed = 6) {
  const game = new Game(seed);
  const [me] = game.players;
  game.setProtection(true);
  while (game.stage < 2 || game.phase !== "planning") game.skipPhase();
  me.offers = [];
  me.items = [];
  me.orbs = [];
  me.bench.fill(null);
  me.board.fill(null);
  me.bench[2] = { uid: 9001, id: "hoshiguma", star: 1, items: [{ uid: 1, parts: ["armor", "attack"] }, { uid: 2, parts: ["sp"] }] };
  me.board[24] = { uid: 9002, id: "exusiai", star: 1, items: [{ uid: 3, parts: ["armor"] }, { uid: 4, parts: ["sp", "sp"] }] };
  return { game, me };
}

test("everyone gets a remover as each stage from the second begins, and keeps those left over", () => {
  const game = new Game(4);
  const [me] = game.players;
  game.setProtection(true);
  assert.equal(me.removers, 0);
  const had: string[] = [];
  while (game.stage < 4) {
    const before: number = me.removers;
    game.skipPhase();
    if (me.removers !== before) had.push(`${game.stage}-${game.round} ${me.removers}`);
  }
  assert.deepEqual(had, ["2-1 1", "3-1 2", "4-1 3"]);
  for (const player of game.living()) assert.equal(player.removers, 3);
});

test("a remover returns all of a unit's items, whole", () => {
  const { game, me } = dressed();
  assert.equal(me.removers, 1);
  assert.ok(game.strip(me, BENCHED));
  assert.equal(me.removers, 0);
  assert.deepEqual(me.bench[2]!.items, []);
  assert.deepEqual(me.items.map(({ uid, parts }) => [uid, parts]), [[1, ["armor", "attack"]], [2, ["sp"]]]);
  assert.ok(!game.strip(me, FIELDED), "none left");
  assert.equal(me.board[24]!.items.length, 2);
});

test("a remover is not wasted on a bare unit, an empty place or someone who is out", () => {
  const { game, me } = dressed();
  me.bench[2]!.items = [];
  for (const spot of [BENCHED, { area: "bench", index: 5 }, { area: "board", index: 99 }] as Spot[]) assert.ok(!game.strip(me, spot));
  me.alive = false;
  assert.ok(!game.strip(me, FIELDED));
  assert.equal(me.removers, 1);
});

test("in a fight a remover works on the bench but not on the board", () => {
  const { game, me } = dressed();
  // No room to be fielded in.
  me.level = 1;
  game.skipPhase();
  assert.equal(game.phase, "combat");
  assert.ok(!game.canStrip(me, FIELDED) && !game.strip(me, FIELDED));
  assert.ok(game.canStrip(me, BENCHED) && game.strip(me, BENCHED));
  assert.equal(me.board[24]!.items.length, 2);
});

test("a carousel's component goes to the item bench, and its unit comes with nothing", () => {
  const game = new Game(21);
  const [me] = game.players;
  game.setProtection(true);
  while (game.phase !== "carousel") game.skipRound();
  me.items = [];
  me.bench.fill(null);
  const option = game.carousel!.options.find(({ takenBy }) => takenBy === null)!;
  const { release } = game.carousel!.queue.find(({ player }) => player === me.id)!;
  while (game.elapsed < release) game.tick(0.05);
  const open = option.takenBy === null ? option : game.carousel!.options.find(({ takenBy }) => takenBy === null)!;
  assert.ok(game.pickCarousel(me, open.uid));
  assert.deepEqual(me.items.map(({ parts }) => parts), [[open.component]]);
  const mine = me.bench.filter((unit) => unit !== null);
  assert.ok(mine.every(({ items }) => items.length === 0));
  assert.ok(mine.length <= 1);
});
