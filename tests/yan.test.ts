import assert from "node:assert/strict";
import { test } from "node:test";
import { Game } from "../lib/game/game.ts";
import { emblemParts } from "../lib/game/items.ts";
import { JACKPOT } from "../lib/game/lungmen.ts";
import { Pool } from "../lib/game/pool.ts";
import * as R from "../lib/game/rules.ts";
import { formsOf, TRAITS, UNITS, unitDef } from "../lib/game/set.ts";
import { tallyOf } from "../lib/game/tally.ts";
import { traitNumbers } from "../lib/game/traits.ts";

const YAN = UNITS.filter(({ traits }) => traits.includes("yan")).map(({ id }) => id);
const numbers = (level: number) => traitNumbers(TRAITS.find(({ id }) => id === "yan")!, level);

/** A match whose first player fields this many Yan units, taken from the pool. */
function match(count: number, seed = 5, level = R.MAX_LEVEL) {
  const game = new Game(seed);
  const [me] = game.players;
  for (const area of [me.board, me.bench])
    for (const [index, unit] of area.entries()) {
      if (unit) game.pool.give(unit.id);
      area[index] = null;
    }
  me.level = level;
  YAN.slice(0, count).forEach((id, index) => {
    game.pool.lend(id, 1);
    const unit = { uid: 500 + index, id, star: 1, items: [] };
    if (index) me.board[index] = unit;
    else me.bench[0] = unit;
  });
  assert.ok(game.move(me, { area: "bench", index: 0 }, { area: "board", index: 0 }));
  return { game, me };
}
/** Copies of units held by the pool, the players and their shops. */
function copies(game: Game): number {
  let total = game.pool.total();
  for (const { board, bench, shop, orbs, market } of game.players) {
    for (const unit of [...board, ...bench]) if (unit) total += R.copiesForStar(unit.star);
    total += shop.filter(Boolean).length + orbs.filter(({ loot }) => loot.kind === "unit").length;
    for (const ware of market?.wares ?? []) if (ware.kind === "unit" && !ware.sold) total += R.copiesForStar(ware.star);
  }
  for (const option of game.carousel?.options ?? []) if (option.takenBy === null) total++;
  return total;
}
const fightOut = (game: Game) => {
  game.skipPhase();
  while (game.phase === "combat") game.skipPhase();
};

test("the shop opens and closes with Yan, and keeps its wares meanwhile", () => {
  const { game, me } = match(3);
  const wares = game.wares(me)!;
  assert.equal(wares.length, 3);
  me.lmd = 1000;
  assert.ok(game.move(me, { area: "board", index: 0 }, { area: "bench", index: 0 }));
  assert.equal(game.wares(me), null);
  assert.ok(!game.trade(me, wares[0].uid));
  assert.equal(me.lmd, 1000);
  assert.ok(game.move(me, { area: "bench", index: 0 }, { area: "board", index: 0 }));
  assert.deepEqual(game.wares(me), wares, "no new wares for taking a unit out and back");
});

test("buying takes LMD, hands over the goods and sells them once", () => {
  const seen = new Set<string>();
  for (let seed = 1; seed <= 12; seed++) {
    const { game, me } = match(9, seed, 9);
    for (const ware of [...game.wares(me)!]) {
      me.lmd = ware.price - 1;
      assert.ok(!game.trade(me, ware.uid), "too dear");
      me.lmd = ware.price;
      const { gold, items: { length: items } } = me;
      const total = me.xp + R.XP_TO_LEVEL.slice(0, me.level).reduce((sum, need) => sum + need, 0);
      assert.ok(game.trade(me, ware.uid));
      assert.equal(me.lmd, 0);
      if (ware.kind === "prime") assert.equal(me.gold - gold, ware.amount);
      if (ware.kind === "xp") assert.equal(me.xp + R.XP_TO_LEVEL.slice(0, me.level).reduce((sum, need) => sum + need, 0) - total, ware.amount);
      if (ware.kind === "component" || ware.kind === "module") assert.equal(me.items.length, items + 1);
      if (ware.kind === "module") assert.deepEqual(me.items.at(-1)!.parts, ware.parts);
      if (ware.kind === "unit") assert.ok([...me.bench, ...me.board].some((unit) => unit?.id === ware.id && unit.star >= ware.star));
      me.lmd = ware.price;
      assert.ok(!game.trade(me, ware.uid), "sold");
      seen.add(ware.kind);
    }
    assert.equal(copies(game), new Pool().total());
  }
  assert.deepEqual([...seen].sort(), ["component", "module", "prime", "unit", "xp"]);
});

test("a full bench or the highest level refuses goods without taking LMD", () => {
  const { game, me } = match(3);
  me.lmd = 1000;
  const unit = game.wares(me)!.find(({ kind }) => kind === "unit")!;
  const others = UNITS.filter(({ id }) => !YAN.includes(id) && !("id" in unit && unit.id === id));
  me.bench.forEach((_, index) => (me.bench[index] = { uid: 700 + index, id: others[index].id, star: 1, items: [] }));
  assert.ok(!game.trade(me, unit.uid));
  me.market!.wares.push({ kind: "xp", amount: 4, uid: 9999, price: 1, sold: false });
  assert.ok(!game.trade(me, 9999));
  assert.equal(me.lmd, 1000);
});

test("six and nine bring better wares at once, and every round brings new ones", () => {
  const { game, me } = match(5);
  const first = game.wares(me)!;
  assert.ok(!first.some(({ kind }) => kind === "module"));
  me.bench[0] = { uid: 600, id: YAN[5], star: 1, items: [] };
  game.pool.lend(YAN[5], 1);
  assert.ok(game.move(me, { area: "bench", index: 0 }, { area: "board", index: 9 }));
  const second = game.wares(me)!;
  assert.deepEqual([first.length, second.length, second.filter(({ kind }) => kind === "module").length], [3, 4, 1]);
  const nine = match(9);
  const best = nine.game.wares(nine.me)!;
  assert.equal(best.filter(({ kind }) => kind === "module").length, 2);
  assert.ok(best.some((ware) => ware.kind === "unit" && ware.star === 2));
  assert.equal(copies(game), new Pool().total());
  const before = second.map(({ uid }) => uid);
  game.protectHuman = true;
  game.skipRound();
  assert.ok(game.wares(me)!.every(({ uid }) => !before.includes(uid)));
});

test("player combats pay LMD and takedowns, other fights do not", () => {
  const { game, me } = match(3);
  game.protectHuman = true;
  fightOut(game);
  assert.equal(me.lmd, 0);
  while (game.stage < 2) game.skipRound();
  fightOut(game);
  const { match: { fight }, side } = game.matchOf(me.id)!;
  const kills = fight.fighters
    .filter((fighter) => fighter.side === side && !fighter.npc && unitDef(fighter.defId).traits.includes("yan"))
    .reduce((sum, { defeats }) => sum + defeats, 0);
  const { lmd, kill } = numbers(1);
  assert.equal(me.lmd, lmd + kill * kills);
  assert.deepEqual(tallyOf(me, "yan"), { name: "LMD", have: me.lmd });
  me.board.fill(null);
  assert.ok(me.lmd > 0, "it stays without Yan");
});

test("eleven also pays the jackpot", () => {
  const { game, me } = match(9);
  UNITS.filter(({ id, traits }) => !traits.includes("yan") && !formsOf(id).length).slice(0, 2).forEach(({ id }, index) => {
    game.pool.lend(id, 1);
    me.board[9 + index] = { uid: 600 + index, id, star: 1, items: [{ uid: 700 + index, parts: emblemParts("yan") }] };
  });
  assert.equal(game.trait(me, "yan")!.level, JACKPOT.level);
  game.protectHuman = true;
  while (game.kind !== "pvp") game.skipRound();
  const modules = () => me.items.filter(({ parts }) => parts.length === 2).length;
  const { gold } = me;
  const before = modules();
  fightOut(game);
  assert.ok(me.lmd >= numbers(4).lmd);
  assert.ok(me.gold - gold >= JACKPOT.prime);
  assert.equal(modules() - before, JACKPOT.modules);
});

test("interest is the same with Yan as without", () => {
  const { game, me } = match(9);
  me.gold = 100;
  assert.equal(game.interest(me), R.MAX_INTEREST);
});

test("bots shop too, and copies of units are never lost", () => {
  let bought = 0;
  for (let seed = 1; seed <= 4; seed++) {
    const { game, me } = match(9, seed);
    me.bot = true;
    game.protectHuman = false;
    for (let round = 0; round < 12 && me.alive; round++) {
      me.lmd += 60;
      const { lmd } = me;
      game.skipRound();
      bought += Number(me.lmd < lmd);
      assert.equal(copies(game), new Pool().total(), `seed ${seed} at ${game.stage}-${game.round}`);
    }
  }
  assert.ok(bought > 0);
});

test("the debug shop fields enough units to open, takes them from the pool and adds LMD", () => {
  const game = new Game(5);
  const [me] = game.players;
  const [total, before] = [copies(game), me.lmd];
  game.grantYan(me, 50);
  assert.ok(game.wares(me)?.length);
  assert.equal(me.lmd, before + 50);
  assert.equal(copies(game), total);
  const fielded = () => me.board.filter(Boolean).length;
  const count = fielded();
  assert.ok(me.level >= count);
  game.grantYan(me, 50);
  assert.equal(fielded(), count);
});
