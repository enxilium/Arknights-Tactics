// What is seen arriving: loot on its way to the benches, and the signs of traits that become active.
import assert from "node:assert/strict";
import { test } from "node:test";
import { along, lands, leaves, outOf } from "../app/play/flight.ts";
import { caught, gifts, holdingsOf, raised, stripped } from "../app/play/haul.ts";
import { risen, SIGN, signOf } from "../app/play/signs.ts";
import { AUGMENTS } from "../lib/game/augments/list.ts";
import { Game, type Orb } from "../lib/game/game.ts";
import type { Item } from "../lib/game/items.ts";
import { sellValue } from "../lib/game/rules.ts";
import { TRAITS, unitDef } from "../lib/game/set.ts";

/** Opens loot and says what it became. */
function open(loot: Orb["loot"][], ready: (game: Game) => void = () => {}) {
  const game = new Game(6);
  const [me] = game.players;
  me.bench.fill(null);
  me.board.fill(null);
  me.items = [];
  ready(game);
  me.orbs = loot.map((loot, index) => ({ uid: 7000 + index, tier: "common", hex: { col: index, row: 4 }, loot }));
  const orbs = [...me.orbs];
  const before = holdingsOf(me);
  for (const one of loot) if (one.kind === "unit") game.pool.lend(one.id, 1);
  for (const { uid } of orbs) game.openOrb(me, uid);
  return { me, found: caught(orbs, before, me) };
}

const owned = (uid: number, id: string, star = 1, items: Item[] = []) => ({ uid, id, star, items });

test("a unit from loot is found where it lands", () => {
  const { me, found } = open([{ kind: "unit", id: "gravel" }, { kind: "unit", id: "gravel" }]);
  assert.deepEqual(found.map((one) => one.kind === "unit" && [one.spot.area, one.was]), [["bench", 0], ["bench", 0]]);
  const uids = found.map((one) => (one.kind === "unit" ? one.uid : 0));
  assert.equal(new Set(uids).size, 2, "two crystals went to one unit");
  for (const one of found) if (one.kind === "unit") assert.equal(me.bench[one.spot.index]?.uid, one.uid);
});

test("a copy that completes an upgrade goes to the upgraded unit", () => {
  // The leftmost copy is the one that stays, which may be the new one.
  for (const [slots, was, at] of [[[0, 5], 1, 0], [[2, 5], 0, 0]] as const) {
    const { me, found: [one] } = open([{ kind: "unit", id: "gravel" }], (game) => {
      slots.forEach((slot, index) => (game.players[0].bench[slot] = owned(9001 + index, "gravel")));
    });
    assert.ok(one.kind === "unit");
    assert.deepEqual([one.was, one.spot.index, me.bench[at]?.uid, me.bench[at]?.star], [was, at, one.uid, 2]);
  }
});

test("a unit without room arrives as the gold it was sold for", () => {
  const { me, found } = open([{ kind: "unit", id: "gravel" }], (game) => {
    const others = ["chen", "ling", "shu", "penance", "lappland", "hoshiguma", "nearl", "lemuen", "waaifu"];
    others.forEach((id, index) => (game.players[0].bench[index] = owned(9000 + index, id)));
  });
  assert.ok(me.bench.every((unit) => unit?.id !== "gravel"));
  assert.deepEqual(found, [{ kind: "gold", gold: sellValue(unitDef("gravel").cost, 1) }]);
});

test("items are told apart, also two of a kind", () => {
  const { me, found } = open([{ kind: "component", id: "speed" }, { kind: "component", id: "speed" }, { kind: "module", parts: ["arts", "sp"] }, { kind: "gold", gold: 3 }], (game) => {
    game.players[0].items.push({ uid: 9001, parts: ["speed"] });
  });
  const uids = found.flatMap((one) => (one.kind === "item" ? [one.item.uid] : []));
  assert.deepEqual([...uids].sort(), me.items.map(({ uid }) => uid).filter((uid) => uid !== 9001).sort());
  assert.deepEqual(found[3], { kind: "gold", gold: 3 });
});

test("every item that an augment gives is seen coming from it, once", () => {
  let some = 0;
  for (const { id } of AUGMENTS) {
    const game = new Game(6);
    const [me] = game.players;
    game.grantAugment(me, "field-armament");
    const known = new Set<number>();
    gifts(me, known);
    const before = new Set(me.items.map(({ uid }) => uid));
    game.grantAugment(me, id);
    // Some let their player choose what comes, one after another.
    for (let offer = me.offers[0]; offer; offer = me.offers[0]) assert.ok(game.choose(me, offer.uid, offer.options[0]));
    const found = gifts(me, known);
    const came = me.items.filter(({ uid }) => !before.has(uid));
    assert.deepEqual(found.map(({ item }) => item), came, id);
    assert.ok(found.every(({ by }) => by === 1), id);
    assert.deepEqual(gifts(me, known), [], id);
    some += found.length;
  }
  assert.ok(some > 20);
});

test("what an augment gives in a later round comes from it too", () => {
  const game = new Game(6);
  const [me] = game.players;
  game.grantAugment(me, "emergency-funds");
  game.grantAugment(me, "supply-line");
  const known = new Set<number>();
  assert.equal(gifts(me, known).length, 1);
  const { round } = game;
  while (game.round === round) game.skipPhase();
  assert.deepEqual(gifts(me, known).map(({ by }) => by), [1]);
});

/** A player with these units on the bench, and what they had before something happened. */
function benched(units: Parameters<typeof owned>[], happens: (game: Game) => void) {
  const game = new Game(6);
  const [me] = game.players;
  me.bench.fill(null);
  me.board.fill(null);
  me.items = [];
  units.forEach((unit, index) => (me.bench[index + 1] = owned(...unit)));
  for (const [, id, star = 1] of units) game.pool.lend(id, 3 ** (star - 1));
  const before = holdingsOf(me);
  happens(game);
  return { me, before };
}

test("a unit that stars up is seen, with the places its copies left", () => {
  const { me, before } = benched([[9001, "gravel"], [9002, "chen"], [9003, "gravel"]], (game) => {
    const [me] = game.players;
    me.gold = 9;
    me.shop[0] = "gravel";
    // The free slot on the left makes the new copy the one that stays.
    assert.ok(game.buy(me, 0));
  });
  const kept = me.bench[0]!;
  assert.deepEqual(raised(before, me), [
    { uid: kept.uid, spot: { area: "bench", index: 0 }, was: 1, star: 2, from: [{ area: "bench", index: 1 }, { area: "bench", index: 3 }] },
  ]);
  assert.deepEqual(raised(holdingsOf(me), me), []);
});

test("one copy can raise a unit twice", () => {
  const { me, before } = benched([[9001, "gravel", 2], [9002, "gravel", 2], [9003, "gravel"], [9004, "gravel"]], (game) => {
    const [me] = game.players;
    me.gold = 9;
    me.shop[0] = "gravel";
    assert.ok(game.buy(me, 0));
  });
  assert.deepEqual(raised(before, me).map(({ star, from }) => [star, from.length]), [[3, 4]]);
});

test("a unit that is new, moved or sold has not starred up", () => {
  const { me, before } = benched([[9001, "gravel"], [9002, "gravel"], [9003, "chen"]], (game) => {
    const [me] = game.players;
    assert.ok(game.sell(me, { area: "bench", index: 1 }));
    assert.ok(game.move(me, { area: "bench", index: 3 }, { area: "bench", index: 7 }));
    me.bench[8] = owned(9009, "ling", 2);
  });
  assert.deepEqual(raised(before, me), []);
});

test("items that a remover takes off come from the unit that wore them", () => {
  const worn: Item[] = [{ uid: 1, parts: ["speed"] }, { uid: 2, parts: ["arts", "sp"] }];
  const { me, before } = benched([[9001, "gravel"], [9002, "chen", 1, worn]], (game) => {
    const [me] = game.players;
    me.removers = 1;
    me.items = [{ uid: 3, parts: ["speed"] }];
    assert.ok(game.strip(me, { area: "bench", index: 2 }));
  });
  assert.deepEqual(stripped(before, me), [{ uid: 9002, spot: { area: "bench", index: 2 }, items: worn }]);
  assert.deepEqual(stripped(holdingsOf(me), me), []);
});

test("every trait has a sign of its own", () => {
  const plain = signOf({ id: "nothing" });
  const signs = TRAITS.map((trait) => signOf(trait));
  TRAITS.forEach((trait, index) => assert.notEqual(signs[index], plain, `${trait.name} has only the plain ring`));
  assert.equal(new Set(signs).size, TRAITS.length, "two traits share a sign");
  assert.ok(SIGN < 2);
});

test("a trait shows its sign when it reaches a breakpoint, not when it falls back", () => {
  const at = (...tiers: [string, number][]) => tiers.map(([id, tier]) => ({ def: { id }, tier }));
  assert.deepEqual(risen(new Map(), at(["a", 1], ["b", 0])), ["a"]);
  assert.deepEqual(risen(new Map([["a", 1], ["b", 2]]), at(["a", 2], ["b", 1])), ["a"]);
  assert.deepEqual(risen(new Map([["a", 1]]), at(["a", 1])), []);
});

test("an item is thrown out, waits for its turn and is in its slot when it lands", () => {
  const [from, to] = [{ x: 600, y: 200 }, { x: 30, y: 400 }];
  for (const count of [1, 5])
    for (let turn = 0; turn < count; turn++) {
      const way = { from, to, out: outOf(from, to, turn, count, 60), turn };
      assert.deepEqual(along(way, 0), { ...from, pulled: 0 });
      const waiting = along(way, leaves(turn));
      assert.ok(Math.hypot(waiting.x - way.out.x, waiting.y - way.out.y) < 0.01);
      const landed = along(way, lands(turn));
      assert.ok(Math.hypot(landed.x - to.x, landed.y - to.y) < 0.01);
    }
});
