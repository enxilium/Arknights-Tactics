import assert from "node:assert/strict";
import { test } from "node:test";
import { Fight, STEP, type Entrant, type Fighter } from "../lib/game/combat.ts";
import { Game } from "../lib/game/game.ts";
import * as R from "../lib/game/rules.ts";
import { TRAITS, UNITS } from "../lib/game/set.ts";
import { countTraits, traitNumbers } from "../lib/game/traits.ts";

const numbersOf = (trait: string, level: number) => traitNumbers(TRAITS.find(({ id }) => id === trait)!, level);
const from = (trait: string, count: number) => {
  const ids = UNITS.filter(({ traits }) => traits.includes(trait)).map(({ id }) => id).slice(0, count);
  assert.equal(ids.length, count, `${trait} has too few units`);
  return ids;
};
const near = (actual: number, expected: number, what = "") =>
  assert.ok(Math.abs(actual - expected) <= Math.max(1e-6, Math.abs(expected) * 0.01), `${what} ${actual} is not ${expected}`);

const team = (ids: string[], start: number, stars: number[] = []): Entrant[] =>
  ids.map((defId, index) => ({ uid: start + index, defId, star: stars[index] ?? 1, tile: index < 7 ? index : 14 + index, items: [] }));

/** Nobody acts by themselves: tests move the fight on and strike by hand. */
function still(ids: string[], foes = ["damazti", "gravel", "waaifu"], stars: number[] = [], seed = 3) {
  const fight = new Fight(team(ids, 0, stars), team(foes, 50), seed);
  const mine = fight.fighters.filter((one) => one.side === 0);
  const enemies = fight.fighters.filter((one) => one.side === 1);
  for (const one of enemies) {
    one.rescue = one.twin = one.splash = 0;
    one.base.armor = one.base.resist = 0;
  }
  const run = (seconds: number) => {
    for (let count = Math.round(seconds / STEP); count > 0 && !fight.result; count--) {
      for (const one of fight.fighters) one.stunned = 99;
      fight.step();
    }
  };
  type Inside = { damage(source: Fighter, target: Fighter, raw: number, type: string, crit: boolean, via: string): boolean };
  const strike = (source: Fighter, target: Fighter, raw = 100, type = "true", via = "attack") => {
    const before = target.hp + target.shield;
    (fight as unknown as Inside).damage(source, target, raw, type, false, via);
    return before - target.hp - target.shield;
  };
  run(STEP);
  return { fight, mine, enemies, run, strike };
}

const isSui = ({ npc }: Fighter) => !npc;
/** Three, five, seven and so on star levels, on as few units as that takes. */
const starred = (stars: number): [string[], undefined, number[]] => {
  const levels = Array.from({ length: Math.ceil(stars / 3) }, (_, index) => Math.min(3, stars - index * 3));
  return [from("sui", levels.length), undefined, levels];
};

test("Sui counts the stars of its different units, the best copy of each", () => {
  const sui = (...units: [string, number][]) => countTraits(units.map(([id, star]) => ({ id, star }))).find(({ def }) => def.id === "sui")!;
  assert.deepEqual([sui(["nian", 1]).count, sui(["nian", 1]).tier], [1, 0]);
  assert.deepEqual([sui(["nian", 3]).count, sui(["nian", 3]).tier], [3, 1]);
  assert.equal(sui(["nian", 1], ["nian", 2], ["dusk", 2]).count, 4);
  const others = countTraits([{ id: "nian", star: 3 }]).find(({ def }) => def.id === "protector")!;
  assert.equal(others.count, 1, "other traits count units");
  const top = from("sui", 7).map((id): [string, number] => [id, 3]);
  assert.deepEqual([sui(...top).count, sui(...top).tier], [21, 7]);
});

test("Sui shares what the fallen leave", () => {
  const { mine, enemies, strike, run } = still(from("sui", 5));
  const sum = () => mine.filter(({ alive }) => alive).reduce((all, one) => all + one.attack, 0);
  const before = sum();
  const gone = mine[0].attack;
  strike(enemies[0], mine[0], 1e6);
  run(STEP);
  near(sum(), before - gone * (1 - numbersOf("sui", 2).share / 100));
});

test("at 7, the shields of the others take what strikes a Sui unit", () => {
  const { mine, enemies, strike } = still(from("sui", 7));
  const { shield } = numbersOf("sui", 3);
  for (const one of mine) near(one.shield, (one.maxHp * shield) / 100, one.defId);
  const [struck, ...others] = mine;
  const { hp, shield: own } = struck;
  const spare = others.reduce((all, one) => all + one.shield, 0);
  strike(enemies[0], struck, spare - 5);
  assert.deepEqual([struck.hp, struck.shield], [hp, own]);
  near(others.reduce((all, one) => all + one.shield, 0), 5);
  strike(enemies[0], struck, own + 5 + 100);
  near(struck.hp, hp - 100);
});

test("at 10 Sui rushes at first, and at 13 all of it is stronger", () => {
  const ten = numbersOf("sui", 4);
  const { mine: [me], run } = still(...starred(10));
  const rush = () => me.buffs.get("rush")?.mods.speed ?? 0;
  near(rush(), ten.AS / 100);
  run(4.1);
  near(rush(), ten.AS / 200);
  run(4.2);
  assert.equal(rush(), 0);
  const n = numbersOf("sui", 5);
  const boosted = still(...starred(13)).mine[0];
  near(boosted.shield, (boosted.maxHp * n.shield * (1 + n.percent / 100)) / 100);
  near(boosted.buffs.get("rush")!.mods.speed!, (n.AS / 100) * (1 + n.percent / 100));
});

test("at 15 the arena turns into the Garden, which strengthens and heals Sui", () => {
  const n = numbersOf("sui", 6);
  const { fight, mine: [me], run } = still(...starred(15));
  const { maxHp } = me;
  run(n.seconds - 1);
  assert.deepEqual([fight.garden, me.maxHp], [false, maxHp]);
  run(1.1);
  assert.ok(fight.garden);
  near(me.maxHp, maxHp * (1 + n.hp / 100));
  me.hp = 100;
  run(4);
  near(me.hp, 100 + (me.maxHp - 100) * 0.05);
});

test("at 21 the beast fights too", () => {
  const n = numbersOf("sui", 7);
  const { fight, mine } = still(...starred(21));
  const [beast, ...more] = fight.fighters.filter(({ npc }) => npc);
  assert.deepEqual([beast.side, more.length], [0, 0]);
  near(beast.maxHp, mine.filter(isSui).reduce((all, one) => all + one.maxHp, 0) * (n.body / 100));
  const taken = fight.fighters.map(({ hex }) => `${hex.col},${hex.row}`);
  assert.equal(new Set(taken).size, taken.length, "everyone has a tile of their own");
});

test("each round brings a free reroll for every eight star levels, used before Originite Prime", () => {
  const game = new Game(5);
  const [me] = game.players;
  me.level = 10;
  me.board.fill(null);
  from("sui", 4).forEach((id, index) => (me.board[index] = { uid: 500 + index, id, star: 3, items: [] }));
  const { stage, round } = game;
  while (game.stage === stage && game.round === round) game.skipPhase();
  while (game.phase !== "planning") game.skipPhase();
  assert.equal(me.rerolls, 1, "twelve star levels");
  me.gold = R.REROLL_COST;
  assert.ok(game.reroll(me));
  assert.deepEqual([me.rerolls, me.gold], [0, R.REROLL_COST]);
  assert.ok(game.reroll(me));
  assert.equal(me.gold, 0);
  assert.ok(!game.reroll(me));
});
