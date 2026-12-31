import assert from "node:assert/strict";
import { test } from "node:test";
import { Fight, STEP, type Entrant, type Fighter } from "../lib/game/combat.ts";
import { Game, type Player } from "../lib/game/game.ts";
import { TRAIT_BY_ID, UNITS } from "../lib/game/set.ts";
import { tallyOf } from "../lib/game/tally.ts";
import { traitNumbers } from "../lib/game/traits.ts";
import { chestAt, CHESTS, gainInfamy } from "../lib/game/ursus.ts";

const ursus = TRAIT_BY_ID.get("ursus")!;
const ids = UNITS.filter(({ traits }) => traits.includes("ursus")).map(({ id }) => id);
const team = (list: string[], start: number): Entrant[] =>
  list.map((defId, index) => ({ uid: start + index, defId, star: 1, items: [], tile: index < 7 ? index : 14 + index }));

/** Nobody acts by themselves. */
function still(list: string[], foes: string[]) {
  const fight = new Fight(team(list, 0), team(foes, 50), 3);
  const run = (seconds: number) => {
    for (let count = Math.round(seconds / STEP); count > 0 && !fight.result; count--) {
      for (const one of fight.fighters) one.stunned = 99;
      fight.step();
    }
  };
  type Inside = { damage(source: Fighter, target: Fighter, raw: number, type: string, crit: boolean, via: string): boolean };
  const fell = (source: Fighter, target: Fighter) => (fight as unknown as Inside).damage(source, target, 1e6, "true", false, "attack");
  run(0.1);
  const side = (wanted: number) => fight.fighters.filter((one) => one.side === wanted).sort((a, b) => b.maxHp - a.maxHp);
  return { fight, mine: side(0), foes: side(1), fell };
}

test("only a felled Despot earns Infamy, more at each level", () => {
  for (const [count, level] of [[3, 1], [5, 2], [7, 3]] as const) {
    const { fight, mine, foes: [despot, , last], fell } = still(ids.slice(0, count), ["damazti", "waaifu", "exusiai"]);
    fell(mine[0], last);
    assert.equal(fight.infamy[0], 0);
    fell(mine[0], despot);
    assert.deepEqual([...fight.infamy], [traitNumbers(ursus, level).multiplier, 0]);
  }
  const { fight, mine, foes, fell } = still(ids.slice(0, 2), ["damazti", "waaifu"]);
  fell(mine[0], foes[0]);
  assert.deepEqual([...fight.infamy], [0, 0]);
});

test("at 10, every Ursus unit gets up once", () => {
  const { tiers } = ursus as { tiers: number[] };
  (ursus as { tiers: number[] }).tiers = [1, 2, 3, 4];
  try {
    const { mine, foes, fell } = still([...ids.slice(0, 4), "gnosis"], ["damazti"]);
    for (const one of mine) {
      fell(foes[0], one);
      assert.equal(one.alive, one.defId !== "gnosis", one.defId);
      if (!one.alive) continue;
      assert.equal(one.hp, one.maxHp * (traitNumbers(ursus, 4).survive / 100));
      fell(foes[0], one);
      assert.ok(!one.alive, one.defId);
    }
  } finally {
    (ursus as { tiers: number[] }).tiers = tiers;
  }
});

test("Infamy adds up, and opens each chest once, on and on", () => {
  const player = { infamy: 0, chests: 0 } as Player;
  assert.deepEqual(gainInfamy(player, CHESTS[0].need - 0.5), []);
  assert.deepEqual(gainInfamy(player, 0.5), [CHESTS[0]]);
  assert.deepEqual(gainInfamy(player, 0), []);
  assert.deepEqual(gainInfamy(player, CHESTS[2].need - CHESTS[0].need), [CHESTS[1], CHESTS[2]]);
  assert.deepEqual(tallyOf(player, "ursus"), { name: "Infamy", have: CHESTS[2].need, need: CHESTS[3].need });
  gainInfamy(player, 1000);
  const next = chestAt(player.chests);
  assert.ok(next.need > player.infamy);
  assert.equal(next.gold, CHESTS.at(-1)!.gold);
});

/** Pays a player as if a fight had earned this much. */
function pay(game: Game, player: Player, amount: number) {
  const fight = { gold: [0, 0], infamy: [amount, 0], found: [{ gold: 0, modules: 0 }, { gold: 0, modules: 0 }], fighters: [], result: { winner: 0, survivors: [1, 0] }, trait: () => null };
  (game as unknown as { reward(player: Player, fight: object, side: number): void }).reward(player, fight, 0);
}

test("a chest spills its loot, which is kept whether picked up or not", () => {
  const game = new Game(4);
  const [me, bot] = game.players;
  const last = CHESTS.at(-1)!;
  me.chests = CHESTS.length - 1;
  pay(game, me, last.need);
  assert.equal(me.chests, CHESTS.length);
  assert.deepEqual(me.orbs.map(({ loot }) => loot.kind), ["gold", "module", "module"]);
  assert.equal(new Set(me.orbs.map(({ hex }) => `${hex.col},${hex.row}`)).size, me.orbs.length);
  const { gold } = me;
  assert.ok(game.openOrb(me, me.orbs[0].uid));
  assert.equal(me.gold, gold + last.gold);
  game.skipPhase();
  assert.equal(me.orbs.length, 0);
  assert.equal(me.items.filter(({ parts }) => parts.length === 2).length, last.modules);

  bot.orbs = [];
  pay(game, bot, CHESTS[0].need);
  assert.deepEqual([bot.orbs.length, bot.chests], [2, 1]);
  const before = bot.gold;
  // A bot spends too, so only the moment it picks the money up is certain.
  assert.ok(game.openOrb(bot, bot.orbs[0].uid));
  assert.equal(bot.gold, before + CHESTS[0].gold);
});

test("a unit from a chest comes out of the shared pool, and goes back when sold", () => {
  const game = new Game(8);
  const [me] = game.players;
  const before = game.pool.total();
  pay(game, me, CHESTS[0].need);
  const orb = me.orbs.find(({ loot }) => loot.kind === "unit")!;
  assert.equal(game.pool.total(), before - 1);
  me.bench.fill(null);
  assert.ok(game.openOrb(me, orb.uid));
  assert.equal(game.pool.total(), before - 1);
  assert.ok(game.sell(me, { area: "bench", index: me.bench.findIndex(Boolean) }));
  assert.equal(game.pool.total(), before);
});
