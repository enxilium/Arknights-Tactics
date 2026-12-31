// What the player list says about the others: who has levelled up and who has starred up a unit.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Notices } from "../app/play/notices.ts";
import { Game } from "../lib/game/game.ts";

/** Seat 0 watches the others of a match in which nobody acts on their own. */
function watching() {
  const game = new Game(5, { human: false });
  const notices = new Notices();
  const [, kal, rosa] = game.players;
  const see = (now: number) => notices.watch(game.players.slice(1), now);
  const unit = (uid: number, id: string, star = 1) => ({ uid, id, star, items: [] });
  const said = (player: { id: number }, now: number) => {
    const notice = notices.of(player.id, now);
    return notice && (notice.kind === "level" ? `level ${notice.level}` : `${notice.id} ${notice.star}`);
  };
  for (const player of [kal, rosa]) {
    player.board.fill(null);
    player.level = 4;
  }
  return { game, notices, kal, rosa, see, unit, said };
}

test("what was so from the start is no news", () => {
  const { kal, see, unit, said } = watching();
  kal.level = 6;
  kal.board[0] = unit(1, "exusiai", 2);
  see(0);
  see(1);
  assert.equal(said(kal, 1), null);
});

test("a new level and a starred-up unit show beside whoever has them, for a while", () => {
  const { kal, rosa, see, unit, said } = watching();
  kal.board[0] = unit(1, "exusiai");
  see(0);
  kal.board[0] = unit(1, "exusiai", 2);
  rosa.level++;
  see(10);
  assert.deepEqual([said(kal, 10), said(rosa, 10)], ["exusiai 2", `level ${rosa.level}`]);
  assert.deepEqual([said(kal, 60), said(rosa, 60)], [null, null]);
});

test("a copy bought or sold is no news", () => {
  const { kal, see, unit, said } = watching();
  kal.bench[0] = unit(1, "exusiai");
  see(0);
  kal.bench[0] = null;
  kal.bench[1] = unit(2, "exusiai");
  see(1);
  assert.equal(said(kal, 1), null);
});

test("news of one player comes one after another, and three stars come first and stay longest", () => {
  const { kal, see, unit, said } = watching();
  kal.board[0] = unit(1, "exusiai");
  kal.board[1] = unit(2, "zima", 2);
  see(0);
  kal.level++;
  kal.board[0] = unit(1, "exusiai", 2);
  kal.board[1] = unit(2, "zima", 3);
  see(1);
  const order: (string | null)[] = [];
  const lasted = new Map<string | null, number>();
  for (let now = 1; now < 20; now += 0.1) {
    const one = said(kal, now);
    if (order.at(-1) !== one) order.push(one);
    lasted.set(one, (lasted.get(one) ?? 0) + 1);
  }
  assert.deepEqual(order, ["zima 3", "exusiai 2", `level ${kal.level}`, null]);
  assert.ok(lasted.get("zima 3")! > lasted.get("exusiai 2")!);
});

test("a unit that stars up twice at once is told of once, and so are two levels", () => {
  const { kal, see, unit, said } = watching();
  kal.board[0] = unit(1, "exusiai");
  see(0);
  kal.level = 5;
  see(1);
  kal.board[0] = unit(1, "exusiai", 2);
  kal.level = 6;
  see(1.1);
  kal.board[0] = unit(1, "exusiai", 3);
  kal.level = 7;
  see(1.2);
  const order: (string | null)[] = [];
  for (let now = 1.2; now < 20; now += 0.1) if (order.at(-1) !== said(kal, now)) order.push(said(kal, now));
  assert.deepEqual(order.filter((one) => one !== "level 5"), ["exusiai 3", "level 7", null]);
});

test("the levels that everyone reaches together at the start are no news", () => {
  const { kal, see, said } = watching();
  kal.level = 2;
  see(0);
  kal.level = 3;
  see(1);
  assert.equal(said(kal, 1), null);
  kal.level = 4;
  see(2);
  assert.equal(said(kal, 2), "level 4");
});

test("nobody who is out has news", () => {
  const { kal, see, unit, said } = watching();
  kal.board[0] = unit(1, "exusiai");
  see(0);
  kal.board[0] = unit(1, "exusiai", 2);
  kal.alive = false;
  see(1);
  assert.equal(said(kal, 1), null);
});
