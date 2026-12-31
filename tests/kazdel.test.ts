import assert from "node:assert/strict";
import { test } from "node:test";
import { furnaces } from "../app/play/furnace.ts";
import { Fight, STEP, type Entrant, type Fighter } from "../lib/game/combat.ts";
import { Game, type OwnedUnit } from "../lib/game/game.ts";
import { BOARD_SIZE } from "../lib/game/hex.ts";
import { FURNACE, tendFurnace } from "../lib/game/kazdel.ts";
import { npcTeam } from "../lib/game/rounds.ts";
import { FURNACE_THERESA, TRAITS, UNITS } from "../lib/game/set.ts";
import { traitNumbers } from "../lib/game/traits.ts";

const kazdel = TRAITS.find(({ id }) => id === "kazdel")!;
const n = (level: number) => traitNumbers(kazdel, level);
const kin = UNITS.filter(({ traits }) => traits.includes("kazdel")).map(({ id }) => id);
/** Shares no trait with anyone here. */
const GIVEN = "gnosis";
const near = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) <= Math.abs(expected) * 0.01, `${actual} is not ${expected}`);

/** The first of them stands on `first`, the rest along the front. */
const team = (ids: string[], first: number, uid = 0): Entrant[] =>
  ids.map((defId, index) => ({ uid: uid + index, defId, star: 1, items: [], gold: 0, tile: index ? index - 1 : first }));
const foes = team(["gravel", "waaifu"], 21, 50);
const met = (ids: string[], first = FURNACE, away = foes) => {
  const fight = new Fight(team(ids, first), away, 3);
  const side = (which: 0 | 1) => fight.fighters.filter((one) => one.side === which);
  return { fight, mine: side(0), theirs: side(1), theresa: fight.fighters.find(({ defId }) => defId === FURNACE_THERESA.id) };
};
/** Attack counts what its bonuses do once the fight moves on. */
const step = (fight: Fight) => {
  for (const one of fight.fighters) one.stunned = 99;
  fight.step();
};

test("whoever stands on the Soul Furnace is given up, and Kazdel units split its strength", () => {
  for (const [level, count] of [2, 4].entries()) {
    const ids = [GIVEN, ...kin.slice(0, count), "leizi"];
    const [fed, bare] = [met(ids), met(ids, 24)];
    const [given, ...others] = fed.mine;
    assert.ok(given.sacrificed && !given.alive);
    assert.ok(bare.mine.every(({ alive, sacrificed }) => alive && !sacrificed), "an empty furnace takes no one");
    const share = n(level + 1).sacrifice / 100 / count;
    const [outsider] = others.splice(count, 1);
    for (const [index, one] of others.entries()) near(one.maxHp - bare.mine[index + 1].maxHp, bare.mine[0].maxHp * share);
    assert.equal(outsider.maxHp, bare.mine[count + 1].maxHp);
    const { attack, power } = bare.mine[0];
    for (const { fight } of [fed, bare]) step(fight);
    for (const [index, one] of others.entries()) {
      near(one.attack - bare.mine[index + 1].attack, attack * share);
      near(one.power - bare.mine[index + 1].power, power * share);
    }
    assert.ok(others.every((one) => one.hp <= one.maxHp));
  }
});

test("more is gained at each level", () => {
  for (const key of ["atk", "sacrifice"]) assert.ok(n(1)[key] < n(2)[key] && n(2)[key] < n(3)[key], key);
});

test("the furnace burns for either side, and against creatures", () => {
  const ids = [GIVEN, ...kin.slice(0, 2)];
  assert.ok(met(["gravel", "waaifu"], 21, team(ids, FURNACE, 50)).theirs[0].sacrificed);
  assert.ok(met(ids, FURNACE, npcTeam(2, 7)).mine[0].sacrificed);
});

test("without Kazdel the tile is like any other", () => {
  assert.ok(met([GIVEN, kin[0]]).mine.every(({ alive }) => alive));
});

test("a Kazdel unit can be given up and still counts for the trait", () => {
  const [given, ...heirs] = met(kin.slice(0, 2)).mine;
  assert.ok(given.sacrificed);
  assert.equal(heirs.length, 1);
  near(heirs[0].maxHp - met(kin.slice(0, 2), 24).mine[1].maxHp, (given.maxHp * n(1).sacrifice) / 100);
});

test("a player's only unit is never given up", () => {
  const { tiers } = kazdel as { tiers: number[] };
  (kazdel as { tiers: number[] }).tiers = [1, 4, 6];
  try {
    const { fight, mine } = met([kin[0]]);
    assert.ok(mine[0].alive && !fight.result);
  } finally {
    (kazdel as { tiers: number[] }).tiers = tiers;
  }
});

test("six Kazdel units call Theresa with a share of the sacrifice, and she strikes from afar with arts", () => {
  assert.equal(met([GIVEN, ...kin.slice(0, 5)]).theresa, undefined);
  assert.equal(met([GIVEN, ...kin.slice(0, 6)], 24).theresa, undefined, "nothing to rise from");
  const { fight, mine, theirs, theresa } = met([GIVEN, ...kin.slice(0, 6)]);
  assert.ok(theresa);
  const share = n(3).multiplier / 100;
  near(theresa.maxHp, mine[0].maxHp * share);
  near(theresa.attack, mine[0].attack * share);
  assert.equal(theresa.tile, FURNACE);
  assert.ok(theresa.range > 1);
  // Everyone else stands still, and the enemy only resists arts.
  for (const one of theirs) one.hp = one.maxHp = 1e6;
  for (const one of theirs) [one.base.armor, one.base.resist] = [1e6, 0];
  for (let count = 0; count < 10 / STEP; count++) {
    for (const one of fight.fighters) if (one !== theresa) one.stunned = 99;
    fight.step();
  }
  const blows = fight.cues.flatMap((cue) => (cue.kind === "hit" && cue.source === theresa.id ? [cue] : []));
  assert.ok(theresa.damageDealt > theresa.attack, `${blows.length} blows dealt ${theresa.damageDealt}`);
});

test("the sacrifice is back on the board after the fight", () => {
  const game = new Game(5, { human: true });
  const [player] = game.players;
  const unit = (id: string, uid: number): OwnedUnit => ({ ...player.board.find((one) => one)!, id, uid, star: 1, items: [] });
  player.level = 3;
  const board = Array(BOARD_SIZE).fill(null);
  board[FURNACE] = unit(GIVEN, 901);
  [board[0], board[1]] = [unit(kin[0], 902), unit(kin[1], 903)];
  player.board = board;
  while (game.phase === "planning") game.tick(0.5);
  const own = game.matchOf(0)!;
  const mine = (one: Fighter) => one.side === own.side && one.uid === 901;
  assert.ok(own.match.fight.fighters.find(mine)!.sacrificed);
  const { phase } = game;
  while (game.phase === phase) game.tick(0.5);
  assert.equal(player.board[FURNACE]?.uid, 901);
});

test("bots feed the furnace their best outsider and otherwise keep it clear", () => {
  const game = new Game(5, { human: false });
  const [player] = game.players;
  const unit = (id: string, uid: number, star = 1): OwnedUnit => ({ ...player.board.find((one) => one)!, id, uid, star, items: [] });
  const [base] = [unit(kin[0], 1)];
  const put = (spots: Record<number, OwnedUnit>) => {
    player.level = 9;
    player.board = Array.from({ length: BOARD_SIZE }, (_, index) => spots[index] ?? null);
    tendFurnace(game, player);
    return player.board;
  };
  const [second, weak, best] = [{ ...base, id: kin[1], uid: 2 }, { ...base, id: "gravel", uid: 3 }, { ...base, id: GIVEN, uid: 4, star: 2 }];
  const board = put({ [FURNACE]: base, 1: second, 2: weak, 24: best });
  assert.deepEqual([board[FURNACE]?.uid, board[24]?.uid], [4, 1]);
  assert.equal(put({ [FURNACE]: base, 1: second })[FURNACE], null, "a Kazdel unit steps off");
  assert.equal(put({ [FURNACE]: weak, 1: best })[FURNACE]?.uid, 3, "without Kazdel no one minds");
});

test("the furnace shows while Kazdel is active, and lights up for a sacrifice", () => {
  const game = new Game(5);
  const [base] = game.players[0].board.filter((one) => one !== null);
  const board = (...ids: [string, number][]) => {
    const made: (OwnedUnit | null)[] = Array(BOARD_SIZE).fill(null);
    for (const [id, tile] of ids) made[tile] = { ...base, id };
    return made;
  };
  assert.deepEqual(furnaces(board([kin[0], 0]), null), []);
  assert.deepEqual(furnaces(board([kin[0], 0], [kin[1], 1]), null).map(({ lit }) => lit), [false]);
  assert.deepEqual(furnaces(board([kin[0], 0], [kin[1], FURNACE]), null).map(({ lit }) => lit), [true]);
  assert.equal(furnaces([], met([GIVEN, ...kin.slice(0, 2)]).fight).length, 1);
});
