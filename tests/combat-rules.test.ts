// What a player can do while fights are on, and how each fight ends on its own.
import assert from "node:assert/strict";
import { test } from "node:test";
import { STEP } from "../lib/game/combat.ts";
import { Game, type Player } from "../lib/game/game.ts";
import { forecast } from "../lib/game/income.ts";
import * as R from "../lib/game/rules.ts";

/** A fight between players with one unit for the first of them, just begun. */
function fighting(seed = 6): { game: Game; me: Player; mine: () => NonNullable<ReturnType<Game["matchOf"]>> } {
  const game = new Game(seed);
  const [me] = game.players;
  game.setProtection(true);
  while (game.stage < 2 || game.phase !== "planning") game.skipPhase();
  me.offers = [];
  me.items = [];
  me.orbs = [];
  me.bench.fill(null);
  me.board.fill(null);
  me.board[24] = { uid: 9001, id: "hoshiguma", star: 2, items: [] };
  game.skipPhase();
  assert.equal(game.phase, "combat");
  game.setProtection(false);
  return { game, me, mine: () => game.matchOf(me.id)! };
}

test("an item put on a fighting unit works at once, on top of what it has", () => {
  const { game, me, mine } = fighting();
  const { match, side } = mine();
  const fighter = match.fight.fighters.find((one) => one.side === side && one.uid === 9001)!;
  fighter.hp -= 100;
  const { hp, maxHp, armor } = fighter;
  game.gainComponent(me, "armor");
  game.gainComponent(me, "attack");
  const spot = { area: "board", index: 24 } as const;
  for (const item of [...me.items]) assert.ok(game.equip(me, item.uid, spot));
  assert.deepEqual(me.board[24]!.items.map(({ parts }) => parts), [["armor", "attack"]]);
  assert.deepEqual(fighter.items.map(({ parts }) => parts), [["armor", "attack"]]);
  assert.ok(fighter.maxHp > maxHp || fighter.armor > armor);
  assert.equal(fighter.hp - hp, fighter.maxHp - maxHp, "damage taken stays taken");
  const worn = me.board[24]!.items[0];
  assert.notEqual(fighter.items[0], worn, "the fight keeps its own copy");
});

test("the shop works during a fight, and only rests on the carousel", () => {
  const { game, me } = fighting();
  me.gold = 100;
  me.level = 4;
  const { xp } = me;
  assert.ok(game.reroll(me));
  assert.ok(game.buyXp(me));
  assert.ok(me.xp !== xp || me.level > 4);
  assert.ok(game.buy(me, me.shop.findIndex(Boolean)));
  const index = me.bench.findIndex(Boolean);
  assert.ok(game.move(me, { area: "bench", index }, { area: "bench", index: 8 }));
  assert.ok(!game.move(me, { area: "bench", index: 8 }, { area: "board", index: 0 }), "nobody joins a fight");
  assert.ok(!game.sell(me, { area: "board", index: 24 }), "nobody leaves one");
  assert.ok(game.sell(me, { area: "bench", index: 8 }));
  game.setProtection(true);
  while (game.phase !== "carousel") game.skipPhase();
  const { gold } = me;
  assert.ok(!game.reroll(me) && !game.buyXp(me) && !me.shop.some((_, slot) => game.buy(me, slot)));
  assert.equal(me.gold, gold);
});

test("a fight pays and hurts the moment it ends, while others go on", () => {
  for (const wins of [true, false]) {
    const { game, me, mine } = fighting();
    const { match, side } = mine();
    const { gold, health } = me;
    const other = game.matches.find((one) => one !== match)!;
    for (const one of other.fight.fighters) one.hp = one.maxHp = 1e7;
    for (const one of match.fight.fighters) if ((one.side === side) !== wins) Object.assign(one, { hp: 0, alive: false });
    const foe = game.players.find(({ id }) => id !== me.id && [match.home, match.away].includes(id))!;
    const before = foe.health;
    game.tick(STEP * 1.5);
    assert.ok(match.fight.result && !other.fight.result);
    assert.equal(game.phase, "combat");
    assert.ok(game.fought(me.id));
    assert.equal(me.record.at(-1)!.outcome, wins ? "win" : "loss");
    assert.equal(me.gold - gold, wins ? R.WIN_GOLD : 0);
    if (!wins) assert.ok(match.damage![side] > 0);
    else assert.deepEqual([me.health, match.damage![side]], [health, 0]);
    assert.equal(before - foe.health, match.damage![1 - side]);
    assert.deepEqual(forecast(game, me)!.outcomes, [], "nothing is left to win");
    // Paid once, however long the others take.
    const paid = { gold: me.gold, fights: me.record.length };
    game.skipPhase();
    assert.equal(game.phase, "aftermath");
    assert.deepEqual({ gold: me.gold, fights: me.record.length }, paid);
  }
});
