import assert from "node:assert/strict";
import { test } from "node:test";
import { Game } from "../lib/game/game.ts";
import { forecast } from "../lib/game/income.ts";

/** Plays on until the player can spend again, leaving loot aside. */
function toPlanning(game: Game): void {
  do {
    game.skipPhase();
    game.players[0].orbs.length = 0;
  } while (game.phase !== "planning" && game.phase !== "over");
}

test("the forecast is what a round then pays, win or lose, carousels included", () => {
  const seen = new Set<string>();
  // One team that wins, one empty board that loses.
  for (const strong of [true, false]) {
    const game = new Game(5);
    const [me] = game.players;
    game.setProtection(true);
    me.level = 10;
    if (strong)
      ["chen", "mudrock", "nian", "hoshiguma", "silverash", "ling", "w"].forEach((id, index) => {
        me.board[index] = { uid: 900 + index, id, star: 3, items: [] };
      });
    me.orbs.length = 0;
    while (game.stage < 4 && game.phase === "planning") {
      // Whatever a card pays at once is no income of the round.
      me.offers = me.offers.filter(({ kind }) => kind !== "augment");
      const income = forecast(game, me)!;
      const { gold, record } = me;
      const fights = record.length;
      toPlanning(game);
      if ((game.phase as string) === "over") break;
      const { outcome } = record[fights];
      if (outcome === "draw") continue;
      const column = income.outcomes.length && outcome === "loss" ? 1 : 0;
      const [least, most] = income.totals[column];
      assert.equal(least, most);
      assert.equal(me.gold - gold, least, `${game.stage}-${game.round} after a ${outcome}`);
      income.sources.filter(({ amounts }) => amounts[column][1]).forEach(({ name }) => seen.add(name));
      me.gold = (gold + 9) % 60;
    }
  }
  assert.deepEqual([...seen].sort(), ["Interest", "Loss streak", "Round", "Victory", "Win streak"]);
});

test("a module that pays for defeats gives a range, and the interest it could bring", () => {
  const game = new Game(5);
  const [me] = game.players;
  me.board[0] = { uid: 900, id: "chen", star: 1, items: [{ uid: 901, parts: ["crit", "crit"] }] };
  me.gold = 18;
  const { sources, outcomes, totals } = forecast(game, me)!;
  assert.deepEqual(outcomes, []);
  const paid = Object.fromEntries(sources.map(({ name, amounts }) => [name, amounts[0]]));
  assert.deepEqual(paid, { Round: [2, 2], Interest: [1, 2], Skimmer: [0, 3] });
  assert.deepEqual(totals, [[3, 7]]);
});

test("a player who is out expects nothing", () => {
  const game = new Game(5);
  game.players[0].alive = false;
  assert.equal(forecast(game, game.players[0]), null);
});
