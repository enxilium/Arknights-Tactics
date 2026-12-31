// Wang's two stones: how they are placed, and what they do in a fight.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ALONE } from "../lib/game/augments/fight.ts";
import { Fight, type Entrant } from "../lib/game/combat.ts";
import { Game, type OwnedUnit, type Player, type Spot } from "../lib/game/game.ts";
import { arenaAt, BOARD_SIZE, distance, toArena } from "../lib/game/hex.ts";
import { TRAIT_BY_ID, unitDef } from "../lib/game/set.ts";
import { STONE_HOME, tendStones } from "../lib/game/stones.ts";
import { traitNumbers } from "../lib/game/traits.ts";

const on = (index: number): Spot => ({ area: "board", index });
const benched = (index: number): Spot => ({ area: "bench", index });
let uids = 9000;
const owned = (id: string, star = 1): OwnedUnit => ({ uid: uids++, id, star, items: [] });

/** A player who plans with these units on these tiles. Wang stands in the back unless told otherwise. */
function planning(units: Record<number, string> = {}, { wang = 27 as number | null, level = 8 } = {}) {
  const game = new Game(5);
  const [player] = game.players;
  player.level = level;
  player.board.fill(null);
  player.bench.fill(null);
  if (wang !== null) player.board[wang] = owned("wang");
  for (const [tile, id] of Object.entries(units)) player.board[Number(tile)] = owned(id);
  const [white, black] = player.stones;
  return { game, player, white, black, at: (tile: number) => player.board[tile]?.id ?? null };
}
const fighting = (game: Game) => {
  for (let guard = 0; game.phase === "planning"; guard++) {
    assert.ok(guard < 10_000);
    game.tick(0.1);
  }
};

// ---- Placing ------------------------------------------------------------------

test("the enemy's half follows the player's own, tile by tile as the enemy counts them", () => {
  for (const side of [0, 1] as const)
    for (let tile = 0; tile < BOARD_SIZE; tile++) {
      assert.deepEqual(arenaAt(tile, side), toArena(tile, side));
      assert.deepEqual(arenaAt(BOARD_SIZE + tile, side), toArena(tile, side ? 0 : 1));
    }
});

test("Wang brings a white and a black stone to where they are of use", () => {
  assert.deepEqual(unitDef("wang").traits, ["sui", "tactician", "boardmaster"]);
  const { game, player, white, black } = planning();
  assert.deepEqual(game.stones(player), [white, black]);
  assert.deepEqual([white.id, white.tile, black.id, black.tile], ["white-stone", 10, "black-stone", 31]);
  assert.deepEqual(game.stones(planning({}, { wang: null }).player), []);
  // The middle of the player's second row and of the enemy's front row.
  assert.deepEqual([arenaAt(white.tile, 0), arenaAt(black.tile, 0)], [{ col: 3, row: 5 }, { col: 3, row: 3 }]);
});

test("a stone moves as a unit does, and onto the enemy's half too", () => {
  const { game, player, white, black } = planning();
  assert.equal(game.pieceAt(player, on(10)), white);
  assert.ok(game.move(player, on(10), on(2)));
  assert.equal(white.tile, 2);
  assert.ok(game.move(player, on(2), on(55)));
  assert.equal(white.tile, 55);
  assert.ok(game.move(player, on(31), on(0)));
  assert.equal(black.tile, 0);
});

test("a unit cannot go onto the enemy's half, and nothing goes past its last tile or to the bench", () => {
  const { game, player, white, black, at } = planning({ 3: "damazti" });
  for (const index of [28, 31, 40, 55, 56, -1, 1.5]) assert.equal(game.move(player, on(3), on(index)), false, `${index}`);
  for (const spot of [on(56), on(-1), on(2.5), on(NaN), benched(0)]) assert.equal(game.move(player, on(10), spot), false, JSON.stringify(spot));
  assert.deepEqual([at(3), white.tile, black.tile], ["damazti", 10, 31]);
  assert.equal(player.board.length, BOARD_SIZE);
});

test("a stone and a unit trade places, and so do the two stones", () => {
  const { game, player, white, black, at } = planning({ 3: "damazti" });
  assert.ok(game.move(player, on(3), on(10)));
  assert.deepEqual([at(10), at(3), white.tile], ["damazti", null, 3]);
  assert.ok(game.move(player, on(3), on(10)));
  assert.deepEqual([at(3), at(10), white.tile], ["damazti", null, 10]);
  assert.ok(game.move(player, on(10), on(31)));
  assert.deepEqual([white.tile, black.tile], [31, 10]);
});

test("a unit from the bench moves a stone aside", () => {
  const { game, player, white } = planning();
  player.bench[0] = owned("damazti");
  assert.ok(game.move(player, benched(0), on(10)));
  assert.equal(player.board[10]?.id, "damazti");
  assert.equal(player.bench[0], null);
  assert.equal(distance(arenaAt(white.tile, 0), arenaAt(10, 0)), 1);
  assert.ok(white.tile < BOARD_SIZE && !player.board[white.tile]);
});

test("a stone takes no room in the team: a full one takes no unit from the bench", () => {
  const { game, player, white } = planning({}, { level: 1 });
  player.bench[0] = owned("damazti");
  assert.equal(game.canMove(player, benched(0), on(10)), false);
  assert.equal(white.tile, 10);
  assert.equal(game.fielded(player).length, 1);
});

test("a stone from the enemy's half finds no room on a unit", () => {
  const { game, player, black, at } = planning({ 3: "damazti" });
  assert.equal(game.move(player, on(31), on(3)), false);
  assert.deepEqual([black.tile, at(3)], [31, "damazti"]);
});

test("a stone holds nothing, and cannot be sold or stripped", () => {
  const { game, player, white, black } = planning();
  player.items = [{ uid: 1, parts: ["armor"] }, { uid: 2, parts: ["armor", "armor"] }, { uid: 3, parts: ["core", "vanguard"] }];
  player.removers = 2;
  const { gold } = player;
  const items = structuredClone(player.items);
  for (const stone of [white, black]) {
    const spot = on(stone.tile);
    for (const { uid } of items) {
      assert.equal(game.canEquip(player, uid, spot), false);
      assert.equal(game.equip(player, uid, spot), false);
    }
    assert.equal(game.canStrip(player, spot) || game.strip(player, spot) || game.sell(player, spot), false);
    assert.deepEqual(stone.items, []);
  }
  assert.deepEqual([player.items, player.removers, player.gold, game.stones(player).length], [items, 2, gold, 2]);
});

test("stones wait while Wang is away, and come back to where they were", () => {
  const { game, player, white, black } = planning();
  game.move(player, on(10), on(5));
  game.move(player, on(31), on(44));
  assert.ok(game.move(player, on(27), benched(0)));
  assert.deepEqual(game.stones(player), []);
  assert.equal(game.pieceAt(player, on(5)), null);
  assert.equal(game.move(player, on(5), on(6)), false);
  assert.ok(game.move(player, benched(0), on(27)));
  assert.deepEqual([white.tile, black.tile], [5, 44]);
});

test("a stone gives way to a unit that took its tile while he was gone", () => {
  const { game, player, white } = planning();
  game.move(player, on(27), benched(0));
  player.bench[1] = owned("damazti");
  assert.ok(game.move(player, benched(1), on(10)));
  assert.ok(game.move(player, benched(0), on(27)));
  assert.notEqual(white.tile, 10);
  assert.equal(player.board[10]?.id, "damazti");
  assert.equal(player.board[white.tile], null);
});

test("units that the game fields itself never start on a stone, nor two stones on one tile", () => {
  const { game, player, white, black } = planning();
  // The black one next to the white one, in the middle of where units are put.
  game.move(player, on(31), on(3));
  for (let index = 0; index < 7; index++) player.bench[index] = owned("damazti");
  fighting(game);
  assert.equal(game.fielded(player).length, 8);
  for (const stone of [white, black]) assert.equal(player.board[stone.tile], null);
  assert.notEqual(white.tile, black.tile);
});

test("stones stay put in a fight, and from round to round", () => {
  const { game, player, white } = planning({ 3: "damazti" });
  game.move(player, on(10), on(40));
  fighting(game);
  assert.equal(game.move(player, on(40), on(41)), false);
  assert.equal(white.tile, 40);
  for (let guard = 0; game.phase !== "planning"; guard++) {
    assert.ok(guard < 10_000);
    game.tick(0.1);
  }
  assert.equal(white.tile, 40);
});

test("a bot puts the white stone where most of its units feel it", () => {
  const { game, player, white, black } = planning({ 21: "damazti", 22: "damazti", 14: "damazti", 6: "damazti" });
  tendStones(game, player);
  const near = Object.keys(player.board).filter((tile) => player.board[Number(tile)] && distance(arenaAt(Number(tile), 0), arenaAt(white.tile, 0)) <= 1);
  assert.deepEqual(near, ["14", "21", "22"]);
  assert.equal(player.board[white.tile], null);
  assert.equal(black.tile, STONE_HOME["black-stone"]);
  const without = planning({}, { wang: null });
  tendStones(without.game, without.player);
  assert.equal(without.white.tile, STONE_HOME["white-stone"]);
});

test("every player has stones of their own", () => {
  const { players } = new Game(1);
  const pieces = players.flatMap((player: Player) => player.stones);
  assert.equal(new Set(pieces).size, players.length * 2);
  assert.equal(new Set(pieces.map(({ uid }) => uid)).size, players.length * 2);
});

// ---- In a fight ---------------------------------------------------------------

const place = (uid: number, defId: string, tile: number, star = 1): Entrant => ({ uid, defId, star, items: [], tile });
/** The home side has Wang in a corner and its stones on these tiles, as it counts them. */
function battle(home: Entrant[], away: Entrant[], own: Stones | null, theirs: Stones | null = null) {
  const backing = (stones: Stones | null) => ({ ...ALONE, ...(stones ? { stones } : {}) });
  const fight = new Fight([place(900, "wang", 27), ...home], away, 1, 1, [backing(own), backing(theirs)]);
  for (const one of fight.fighters) {
    one.maxHp = one.hp = 1e6;
    one.shield = one.rescue = 0;
    one.base.armor = one.base.resist = one.armor = one.resist = 0;
  }
  const by = (uid: number) => fight.fighters.find((one) => one.uid === uid)!;
  /** What a hit of 1000 comes to. */
  const deals = (from: number, to: number) => {
    const [source, target] = [by(from), by(to)];
    const before = target.hp;
    (fight as unknown as { damage(...args: unknown[]): boolean }).damage(source, target, 1000, "true", false, "item");
    return Math.round(before - target.hp);
  };
  return { fight, by, deals };
}
type Stones = { white: number; black: number };
/** Tactician strengthens whoever stands in the back rows, so only the front ones are measured. */
const FAR = { white: 21, black: 49 };

test("allies within 1 tile of the white stone deal 10% more and take 10% less", () => {
  assert.deepEqual(traitNumbers(TRAIT_BY_ID.get("boardmaster")!, 1), { amp: 10, guard: 10, reach: 1 });
  const { deals } = battle([place(1, "damazti", 3), place(2, "damazti", 4), place(3, "damazti", 5)], [place(4, "damazti", 27)], { ...FAR, white: 3 });
  assert.deepEqual([deals(1, 4), deals(2, 4), deals(3, 4)], [1100, 1100, 1000], "on it, beside it and 2 tiles away");
  assert.deepEqual([deals(4, 1), deals(4, 2), deals(4, 3)], [900, 900, 1000]);
});

test("enemies within 1 tile of the black stone deal 10% less and take 10% more", () => {
  const { deals } = battle([place(1, "damazti", 6)], [place(4, "damazti", 3), place(5, "damazti", 4), place(6, "damazti", 5)], { ...FAR, black: 31 });
  assert.deepEqual([deals(4, 1), deals(5, 1), deals(6, 1)], [900, 900, 1000]);
  assert.deepEqual([deals(1, 4), deals(1, 5), deals(1, 6)], [1100, 1100, 1000]);
});

test("the white stone does nothing for enemies, nor the black one against allies", () => {
  const { deals } = battle([place(1, "damazti", 17)], [place(4, "damazti", 17)], { white: BOARD_SIZE + 17, black: 17 });
  assert.deepEqual([deals(1, 4), deals(4, 1)], [1000, 1000]);
});

test("it counts where a unit is now", () => {
  const { fight, by, deals } = battle([place(1, "damazti", 6)], [place(4, "damazti", 27)], { ...FAR, white: 3 });
  assert.equal(deals(1, 4), 1000);
  fight.stand(by(1), arenaAt(4, 0));
  assert.equal(deals(1, 4), 1100);
});

test("the stones of both players add up where they meet", () => {
  // The visitor's stones, as the visitor counts tiles: its black one lies on the home side's tile 3.
  const { deals } = battle([place(1, "damazti", 3)], [place(901, "wang", 27), place(4, "damazti", 0)], { ...FAR, white: 3 }, { white: 21, black: 31 });
  // 10% more for the white stone and 10% less for the enemy's black one.
  assert.equal(deals(1, 4), 990);
});

test("the visitor's stones are turned round as its units are", () => {
  const { deals } = battle([place(1, "damazti", 6)], [place(901, "wang", 27), place(4, "damazti", 3), place(5, "damazti", 6)], null, { ...FAR, white: 3 });
  assert.deepEqual([deals(4, 1), deals(5, 1)], [1100, 1000]);
});

test("the stones stay after Wang falls, and do nothing without him", () => {
  const { fight, by, deals } = battle([place(1, "damazti", 3)], [place(4, "damazti", 27)], { ...FAR, white: 3 });
  (fight as unknown as { fall(who: unknown, by: unknown): void }).fall(by(900), by(4));
  assert.equal(deals(1, 4), 1100);
  const alone = new Fight([place(1, "damazti", 3)], [place(4, "damazti", 27)], 1, 1, [{ ...ALONE, stones: { white: 3, black: 31 } }, ALONE]);
  assert.equal(alone.trait(0, "boardmaster"), null);
});

test("a stone is no one: it is not fought, blocks no path and keeps no team alive", () => {
  const { fight, by } = battle([place(1, "damazti", 3)], [place(4, "damazti", 3)], { white: 10, black: 31 });
  assert.equal(fight.fighters.length, 3);
  for (const uid of [900, 1]) (fight as unknown as { fall(who: unknown, by: unknown): void }).fall(by(uid), by(4));
  fight.step();
  assert.equal(fight.result?.winner, 1);
});

test("a player's fight is made with the stones where they lie", () => {
  const { game, player } = planning({ 3: "damazti" });
  game.move(player, on(31), on(50));
  fighting(game);
  const { match, side } = game.matchOf(player.id)!;
  assert.deepEqual(match.fight.setup.backing[side].stones, { white: 10, black: 50 });
  const without = planning({ 3: "damazti" }, { wang: null });
  fighting(without.game);
  const other = without.game.matchOf(without.player.id)!;
  assert.equal(other.match.fight.setup.backing[other.side].stones, undefined);
});
