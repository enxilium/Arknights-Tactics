import assert from "node:assert/strict";
import { test } from "node:test";
import { Fight, type Entrant } from "../lib/game/combat.ts";
import { Game, type Player } from "../lib/game/game.ts";
import { distance, hexAt, hexIndex, stepToward, toArena } from "../lib/game/hex.ts";
import { itemStats } from "../lib/game/items.ts";
import { Pool } from "../lib/game/pool.ts";
import { Rng } from "../lib/game/rng.ts";
import * as R from "../lib/game/rules.ts";
import { NPC_BY_ID, TRAIT_BY_ID, UNITS, unitDef } from "../lib/game/set.ts";
import { npcRound, npcTeam } from "../lib/game/rounds.ts";
import { countTraits } from "../lib/game/traits.ts";

const FULL_POOL = new Pool().total();

/** Every copy of every unit, wherever it currently is. */
function copiesInPlay(game: Game): number {
  let total = game.pool.total();
  for (const player of game.players) {
    for (const unit of [...player.board, ...player.bench])
      if (unit) total += R.copiesForStar(unit.star);
    total += player.shop.filter(Boolean).length;
    total += player.orbs.filter((orb) => orb.loot.kind === "unit").length;
  }
  for (const option of game.carousel?.options ?? []) if (option.takenBy === null) total++;
  return total;
}

function checkPlayers(game: Game): void {
  for (const player of game.players) {
    assert.ok(player.gold >= 0 && Number.isInteger(player.gold), `gold ${player.gold}`);
    assert.ok(player.health >= 0 && player.health <= R.START_HEALTH);
    assert.ok(game.fielded(player).length <= player.level, "too many units fielded");
    for (const unit of [...player.board, ...player.bench])
      if (unit) assert.ok(unit.items.length <= R.ITEMS_PER_UNIT && unit.star <= 3);
  }
}

/** A quiet game in which only the test acts. */
function lab(seed = 1): { game: Game; me: Player } {
  const game = new Game(seed);
  const me = game.players[0];
  for (const area of [me.board, me.bench])
    for (const [index, unit] of area.entries())
      if (unit) {
        game.pool.give(unit.id);
        area[index] = null;
      }
  return { game, me };
}

function stock(game: Game, me: Player, id: string, slot = 0): void {
  if (me.shop[slot]) game.pool.give(me.shop[slot]);
  assert.ok(game.pool.take(id));
  me.shop[slot] = id;
}

test("set data is complete and consistent", () => {
  assert.equal(UNITS.length, 52);
  assert.equal(new Set(UNITS.map((unit) => unit.id)).size, 52);
  for (const unit of UNITS)
    for (const trait of unit.traits) assert.ok(TRAIT_BY_ID.has(trait), `${unit.id}: ${trait}`);
  for (const odds of R.SHOP_ODDS.slice(1))
    assert.equal(odds.reduce((sum, chance) => sum + chance, 0), 100);
  for (const [stage, round] of [[1, 1], [1, 2], [1, 3], [2, 7], [3, 7], [4, 7], [5, 7], [6, 7], [7, 7], [9, 7]]) {
    const { lineup, loot } = npcRound(stage, round);
    assert.ok(loot.length <= lineup.length, `${stage}-${round} has more loot than enemies`);
    for (const [npc] of lineup) assert.ok(NPC_BY_ID.has(npc), npc);
  }
});

test("rounds follow the TFT pattern", () => {
  const kinds = (stage: number) =>
    Array.from({ length: R.roundsInStage(stage) }, (_, index) => R.roundKind(stage, index + 1));
  assert.deepEqual(kinds(1), ["npc", "npc", "npc"]);
  assert.deepEqual(kinds(2), ["pvp", "pvp", "pvp", "carousel", "pvp", "pvp", "npc"]);
});

test("bot-only matches finish, and the shared pool always balances", () => {
  const lengths: string[] = [];
  for (let seed = 1; seed <= 12; seed++) {
    const game = new Game(seed, { human: false });
    for (let guard = 0; game.phase !== "over"; guard++) {
      assert.ok(guard < 600, `seed ${seed} never ends`);
      assert.equal(copiesInPlay(game), FULL_POOL, `seed ${seed} at ${game.stage}-${game.round} ${game.phase}`);
      checkPlayers(game);
      game.skipPhase();
    }
    assert.equal(copiesInPlay(game), FULL_POOL);
    assert.deepEqual(game.players.map((player) => player.place).sort(), [1, 2, 3, 4, 5, 6, 7, 8]);
    lengths.push(`${game.stage}-${game.round}`);
  }
  console.log(`# matches ended at ${lengths.join(", ")}`);
});

test("a match played in real time gives the same kind of result", () => {
  const game = new Game(5, { human: false });
  let seconds = 0;
  while (game.stage < 3) {
    game.tick(1 / 30);
    seconds += 1 / 30;
    assert.ok(seconds < 1200, "stage 3 was never reached");
  }
  assert.equal(copiesInPlay(game), FULL_POOL);
  assert.ok(game.players.some((player) => player.health < R.START_HEALTH));
});

test("the same seed replays the same match", () => {
  const play = () => {
    const game = new Game(77, { human: false });
    for (let index = 0; index < 40; index++) game.skipPhase();
    return JSON.stringify(game.players);
  };
  assert.equal(play(), play());
});

test("skipping goes to the right place", () => {
  const game = new Game(3);
  game.protectHuman = true;
  game.skipRound();
  assert.deepEqual([game.stage, game.round, game.phase], [1, 2, "planning"]);
  game.skipStage();
  assert.deepEqual([game.stage, game.round, game.phase], [2, 1, "planning"]);
  game.skipRound();
  game.skipRound();
  game.skipRound();
  assert.deepEqual([game.round, game.phase], [4, "carousel"]);
  game.skipStage();
  assert.deepEqual([game.stage, game.round, game.phase], [3, 1, "planning"]);
  assert.equal(game.players[0].health, R.START_HEALTH);
});

test("buying draws from the pool, and selling returns every copy", () => {
  const { game, me } = lab();
  me.gold = 50;
  stock(game, me, "w");
  const before = game.pool.left("exusiai");
  for (let index = 0; index < 3; index++) {
    stock(game, me, "exusiai");
    assert.ok(game.buy(me, 0));
  }
  assert.equal(me.gold, 47);
  assert.equal(game.pool.left("exusiai"), before - 3);
  const [unit, ...rest] = me.bench.filter(Boolean);
  assert.equal(unit!.star, 2);
  assert.equal(rest.length, 0);
  assert.ok(game.sell(me, { area: "bench", index: 0 }));
  assert.equal(me.gold, 50);
  assert.equal(game.pool.left("exusiai"), before);
  assert.ok(!game.sell(me, { area: "bench", index: 0 }));
});

test("nine copies make a three-star unit", () => {
  const { game, me } = lab();
  me.gold = 100;
  for (let index = 0; index < 9; index++) {
    stock(game, me, "w");
    assert.ok(game.buy(me, 0));
  }
  const units = me.bench.filter(Boolean);
  assert.deepEqual([units.length, units[0]!.star], [1, 3]);
});

test("a full bench still accepts a copy that completes an upgrade", () => {
  const { game, me } = lab();
  me.gold = 100;
  for (const id of ["w", "w", "zima", "exusiai", "jaye", "specter", "zuole", "stormeye", "executor"]) {
    stock(game, me, id);
    assert.ok(game.buy(me, 0));
  }
  assert.ok(!me.bench.includes(null));
  stock(game, me, "damazti");
  assert.ok(!game.buy(me, 0), "no room for a new unit");
  stock(game, me, "w");
  assert.ok(game.buy(me, 0));
  assert.equal(me.bench.find((unit) => unit?.id === "w")!.star, 2);
});

test("fielded copies wait for the fight to end before combining", () => {
  const { game, me } = lab();
  me.gold = 50;
  stock(game, me, "w");
  game.buy(me, 0);
  assert.ok(game.move(me, { area: "bench", index: 0 }, { area: "board", index: 3 }));
  game.tick(R.TIME.planningStageOne);
  assert.equal(game.phase, "combat");
  assert.ok(!game.move(me, { area: "board", index: 3 }, { area: "bench", index: 0 }));
  me.gold = 50;
  for (let index = 0; index < 2; index++) {
    stock(game, me, "w");
    game.buy(me, 0);
  }
  assert.equal(me.board[3]!.star, 1);
  game.skipRound();
  assert.equal(me.board[3]!.star, 2);
});

test("levels limit the board, and swapping is always allowed", () => {
  const { game, me } = lab();
  me.gold = 100;
  for (const [index, id] of ["w", "zima"].entries()) {
    stock(game, me, id);
    game.buy(me, 0);
    const moved = game.move(me, { area: "bench", index: 0 }, { area: "board", index });
    assert.equal(moved, index === 0, "level 1 fields one unit");
  }
  assert.ok(game.move(me, { area: "bench", index: 0 }, { area: "board", index: 0 }));
  assert.equal(me.board[0]!.id, "zima");
  assert.equal(me.bench[0]!.id, "w");
  assert.ok(game.buyXp(me));
  assert.deepEqual([me.level, me.xp], [3, 0]);
  assert.ok(game.move(me, { area: "bench", index: 0 }, { area: "board", index: 9 }));
});

test("rerolling costs gold and keeps the pool whole", () => {
  const { game, me } = lab();
  me.gold = 3;
  assert.ok(game.reroll(me));
  assert.equal(me.gold, 1);
  assert.ok(!game.reroll(me));
  assert.equal(copiesInPlay(game), FULL_POOL);
});

test("an emptied cost tier is never offered", () => {
  const pool = new Pool();
  for (const unit of UNITS.filter((item) => item.cost === 1)) pool.take(unit.id, pool.left(unit.id));
  const rng = new Rng(4);
  for (let index = 0; index < 50; index++) assert.equal(unitDef(pool.drawForLevel(3, rng)!).cost, 2);
  assert.equal(pool.drawForLevel(1, rng), null);
  assert.throws(() => new Pool().give("w"), /Too many/);
});

test("shop odds match the published table", () => {
  const rng = new Rng(8);
  const seen = [0, 0, 0, 0, 0];
  for (let index = 0; index < 20000; index++) seen[unitDef(new Pool().drawForLevel(8, rng)!).cost - 1]++;
  seen.forEach((count, index) =>
    assert.ok(Math.abs(count / 200 - R.SHOP_ODDS[8][index]) < 1.2, `cost ${index + 1}: ${count / 200}%`),
  );
});

test("income counts interest and streaks", () => {
  assert.deepEqual([0, 9, 10, 49, 50, 99].map(R.interest), [0, 0, 1, 4, 5, 5]);
  assert.deepEqual([0, 2, -3, 4, -5, 9].map(R.streakGold), [0, 0, 1, 1, 2, 3]);
  assert.deepEqual([R.sellValue(1, 2), R.sellValue(3, 1), R.sellValue(3, 2)], [3, 3, 8]);
});

test("components combine on a unit, and selling returns items", () => {
  const { game, me } = lab();
  me.gold = 10;
  stock(game, me, "w");
  game.buy(me, 0);
  for (const id of ["steel", "bow", "rod", "rod", "kohl"]) game.gainComponent(me, id);
  const spot = { area: "bench", index: 0 } as const;
  for (const item of [...me.items]) assert.ok(game.equip(me, item.uid, spot));
  assert.deepEqual(me.bench[0]!.items.map((item) => item.parts), [["steel", "bow"], ["rod", "rod"], ["kohl"]]);
  game.sell(me, spot);
  assert.equal(me.items.length, 3);
  assert.equal(itemStats({ uid: 0, parts: ["rod", "rod"] }).power, 30);
});

test("opponents rotate instead of repeating", () => {
  const game = new Game(11, { human: false });
  let repeats = 0;
  let fights = 0;
  while (game.stage < 4) {
    game.skipPhase();
    if (game.phase !== "combat") continue;
    for (const match of game.matches) {
      if (match.away === null || match.ghost) continue;
      fights++;
      if (game.players[match.home].recent[1] === match.away) repeats++;
    }
  }
  assert.ok(fights > 20);
  assert.equal(repeats, 0);
});

test("the carousel releases the lowest health first and one unit each", () => {
  const { game, me } = lab(21);
  game.skipStage();
  while (game.phase !== "carousel") game.skipRound();
  const { queue, options } = game.carousel!;
  const health = queue.map((entry) => game.players[entry.player].health);
  assert.deepEqual(health, [...health].sort((a, b) => a - b));
  assert.equal(options.length, game.living().length + 1);
  assert.ok(!game.pickCarousel(me, options[0].uid), "nobody may pick before being released");
  const { release } = queue.find((entry) => entry.player === 0)!;
  while (game.elapsed < release) game.tick(0.05);
  const open = options.find((option) => option.takenBy === null)!;
  const items = () =>
    me.items.length + [...me.board, ...me.bench].reduce((sum, unit) => sum + (unit?.items.length ?? 0), 0);
  const before = items();
  assert.ok(game.pickCarousel(me, open.uid));
  assert.ok(!game.pickCarousel(me, options.find((option) => option.takenBy === null)!.uid));
  assert.equal(items(), before + 1);
});

// ---- Combat ---------------------------------------------------------------

const entrant = (defId: string, tile: number, star = 1, uid = tile): Entrant => ({ uid, defId, star, tile, items: [] });

test("hex distance and paths work across both halves", () => {
  assert.equal(distance({ col: 0, row: 0 }, { col: 6, row: 0 }), 6);
  assert.equal(distance({ col: 3, row: 3 }, { col: 3, row: 4 }), 1);
  for (let index = 0; index < 56; index++) assert.equal(hexIndex(hexAt(index)), index);
  const home = new Set(Array.from({ length: 28 }, (_, index) => hexIndex(toArena(index, 0))));
  const away = new Set(Array.from({ length: 28 }, (_, index) => hexIndex(toArena(index, 1))));
  assert.equal(new Set([...home, ...away]).size, 56);
  const step = stepToward({ col: 0, row: 7 }, { col: 0, row: 0 }, 1, () => false)!;
  assert.equal(distance({ col: 0, row: 7 }, step), 1);
  assert.equal(stepToward({ col: 0, row: 7 }, { col: 0, row: 0 }, 1, () => true), null);
});

test("fights end, replay identically and never stack units", () => {
  const ids = UNITS.map((unit) => unit.id);
  const rng = new Rng(99);
  for (let round = 0; round < 60; round++) {
    const side = () => {
      const tiles = rng.shuffle(Array.from({ length: 28 }, (_, index) => index)).slice(0, 7);
      return tiles.map((tile) => entrant(rng.pick(ids), tile, 1 + rng.int(3)));
    };
    const [home, away] = [side(), side()];
    const fight = new Fight(home, away, round);
    while (!fight.result) {
      fight.step();
      const tiles = fight.fighters.filter((unit) => unit.alive).map((unit) => hexIndex(unit.hex));
      assert.equal(new Set(tiles).size, tiles.length, "two units on one tile");
      for (const unit of fight.fighters)
        assert.ok(Number.isFinite(unit.hp) && unit.hp >= 0 && unit.hp <= unit.maxHp + 1e-6);
    }
    assert.ok(fight.time <= R.TIME.combat + R.TIME.overtime + 0.1);
    const again = new Fight(home, away, round);
    assert.deepEqual(again.finish(), fight.result);
    assert.deepEqual(again.cues, fight.cues);
  }
});

test("neither side has a built-in advantage", () => {
  let home = 0;
  let decided = 0;
  for (let seed = 0; seed < 300; seed++) {
    const team = [entrant("zima", 2), entrant("damazti", 4), entrant("exusiai", 24), entrant("mostima", 22)];
    const { winner } = new Fight(team, team, seed).finish();
    if (winner === null) continue;
    decided++;
    if (winner === 0) home++;
  }
  assert.ok(decided > 200);
  assert.ok(Math.abs(home / decided - 0.5) < 0.12, `home won ${home} of ${decided}`);
});

test("stage 1 enemies can be beaten by a sensible board", () => {
  const boards: Record<number, Entrant[]> = {
    1: [entrant("zima", 3)],
    2: [entrant("zima", 3), entrant("exusiai", 24)],
    3: [entrant("zima", 3), entrant("exusiai", 24), entrant("damazti", 2)],
  };
  for (const round of [1, 2, 3])
    assert.equal(new Fight(boards[round], npcTeam(1, round), 5).finish().winner, 0, `1-${round}`);
});

test("Marksman and Vanguard change combat, and duplicates count once", () => {
  const solo = new Fight([entrant("exusiai", 0)], [entrant("zima", 0)], 1).fighters[0];
  const pair = new Fight([entrant("exusiai", 0), entrant("faust", 1)], [entrant("zima", 0)], 1).fighters[0];
  assert.ok(Math.abs(pair.attack / solo.attack - 1.1) < 1e-9);
  assert.equal(pair.tankBonus, 0.2);
  const guards = new Fight(
    [entrant("hoshiguma", 0), entrant("miksaparato", 1), entrant("w", 2)],
    [entrant("zima", 0)],
    1,
  ).fighters;
  assert.deepEqual(guards.slice(0, 3).map((unit) => unit.rescue), [0.1, 0.1, 0.05]);
  assert.equal(countTraits(["exusiai", "exusiai"]).find((entry) => entry.def.id === "marksman")!.count, 1);
});
