import assert from "node:assert/strict";
import { test } from "node:test";
import { AUGMENTS, augment, nameOf } from "../lib/game/augments/list.ts";
import { reunitedOf, MATCH_CODE } from "../lib/game/augments/match.ts";
import { COMPANIONS, companions, STARTER_KITS } from "../lib/game/augments/versions.ts";
import { Fight, type Side } from "../lib/game/combat.ts";
import { Game, type Match, type Offer, type OwnedUnit, type Player } from "../lib/game/game.ts";
import { forecast } from "../lib/game/income.ts";
import { emblemOf, emblemParts, EMBLEM_TRAITS, moduleOf } from "../lib/game/items.ts";
import { FURNACE } from "../lib/game/kazdel.ts";
import { Pool } from "../lib/game/pool.ts";
import { MARK_TWO } from "../lib/game/modules.ts";
import * as R from "../lib/game/rules.ts";
import { UNITS, unitDef } from "../lib/game/set.ts";

const n = (id: string) => augment(id).numbers;
const members = (trait: string) => UNITS.filter(({ traits }) => traits.includes(trait)).map(({ id }) => id);
let uid = 8000;
const make = (id: string, star = 1): OwnedUnit => ({ uid: uid++, id, star, items: [] });

/** A player with nothing, in a match that never offers anything by itself. */
function start(seed = 5): { game: Game; me: Player } {
  const game = new Game(seed);
  const [me] = game.players;
  game.setProtection(true);
  for (const area of [me.board, me.bench]) for (const [index, unit] of area.entries()) if (unit) {
    game.pool.give(unit.id, R.copiesForStar(unit.star));
    area[index] = null;
  }
  me.gold = 0;
  me.items = [];
  return { game, me };
}
const owned = (me: Player) => [...me.board, ...me.bench].flatMap((unit) => unit ?? []);
const costs = (me: Player) => owned(me).map(({ id, star }) => `${unitDef(id).cost}/${star}`).sort();
/** Plays to the next planning, without the augments a round offers. */
function next(game: Game): void {
  const [me] = game.players;
  do {
    me.offers = me.offers.filter(({ kind }) => kind !== "augment");
    game.skipPhase();
    me.orbs.length = 0;
  } while (game.phase !== "planning" && game.phase !== "over");
  me.offers = me.offers.filter(({ kind }) => kind !== "augment");
}
function until(game: Game, stage: number, round: number): void {
  while (game.stage !== stage || game.round !== round) next(game);
}
/** A finished fight of two players, told to the match as if it had just been fought. */
function fought(game: Game, me: Player, result: "win" | "loss" | "draw", rival = game.players[1], ghost = false, alter: (fight: Fight) => void = () => {}): void {
  const team = (id: string) => [{ uid: uid++, defId: id, star: 1, tile: 0, items: [] }];
  const fight = new Fight(team("exusiai"), team("damazti"), 1);
  const winner: Side | null = result === "win" ? 0 : result === "loss" ? 1 : null;
  fight.result = { winner, survivors: [winner === 0 ? 1 : 0, winner === 1 ? 1 : 0] };
  alter(fight);
  const [stage, round] = [game.stage, game.round];
  game.stage = 2;
  game.round = 2;
  game.matches = [{ home: me.id, away: rival.id, ghost, fight, drops: new Map(), damage: null, endedAt: 0 }];
  const inside = game as unknown as { entered: Map<number, number>; settleMatch(match: Match): void; finishCombat(): void };
  inside.entered = new Map(game.players.map(({ id, health }) => [id, health]));
  inside.settleMatch(game.matches[0]);
  inside.finishCombat();
  game.stage = stage;
  game.round = round;
  game.phase = "planning";
}
const picks = (me: Player) => me.offers.filter((one): one is Extract<Offer, { kind: "pick" }> => one.kind === "pick");

test("every augment between fights has code, and only the listed ones do", () => {
  for (const id of Object.keys(MATCH_CODE)) augment(id);
  for (const { id, kind } of AUGMENTS) if (kind !== "combat") assert.ok(Object.hasOwn(MATCH_CODE, id), id);
});

test("gold, rerolls and EXP at once", () => {
  const cases: [string, Partial<Record<"gold" | "rerolls", number>>][] = [
    ["emergency-funds", { gold: 8 }], ["emergency-funds-2", { gold: 21 }],
    ["open-recruitment", { rerolls: n("open-recruitment").rerolls }], ["trust-fund", { gold: 1 }],
    ["cash-in-hand", { gold: 3 }], ["daily-recruitment", { gold: 2 }], ["lungmen-investor", { gold: 22 }],
    ["monthly-card", { gold: 7 }], ["endless-headhunting", { rerolls: 16 }],
  ];
  for (const [id, { gold = 0, rerolls = 0 }] of cases) {
    const { game, me } = start();
    assert.ok(game.grantAugment(me, id));
    assert.deepEqual([me.gold, me.rerolls], [gold, rerolls], id);
  }
  const { game, me } = start();
  me.level = 5;
  game.grantAugment(me, "field-training");
  assert.equal(me.xp, 10);
});

test("what an augment pays follows the stage it was taken at", () => {
  /** Gold, EXP, emblems, Mark I and Mark II. */
  const paid = (id: string, at: R.AugmentRound, version?: string) => {
    const { game, me } = start();
    me.level = 5;
    assert.ok(game.grantAugment(me, id, version, at));
    const items = (is: (item: (typeof me.items)[number]) => unknown) => me.items.filter(is).length;
    return [me.gold, me.xp, items(emblemOf), items((item) => item.parts.length === 1 && !emblemOf(item)), items(moduleOf)];
  };
  assert.deepEqual((["2-1", "3-2", "4-2"] as const).map((at) => paid("emergency-funds", at)[0]), [8, 14, 20]);
  assert.deepEqual((["3-2", "4-2"] as const).map((at) => paid("emergency-funds-2", at)[0]), [21, 28]);
  assert.deepEqual((["2-1", "3-2", "4-2"] as const).map((at) => paid("quartermaster", at)[0]), [3, 7, 10]);
  assert.deepEqual((["2-1", "3-2"] as const).map((at) => paid("daily-recruitment", at)[0]), [2, 8]);
  assert.deepEqual((["2-1", "3-2"] as const).map((at) => paid("borrowed-time", at)[0]), [24, 33]);
  assert.deepEqual((["2-1", "3-2"] as const).map((at) => paid("transfer-papers", at)), [[0, 0, 1, 0, 0], [4, 0, 1, 0, 0]]);
  assert.deepEqual((["2-1", "3-2"] as const).map((at) => paid("foreign-postings", at)), [[0, 0, 1, 0, 0], [2, 0, 2, 0, 0]]);
  assert.deepEqual((["2-1", "3-2", "4-2"] as const).map((at) => paid("crown", at, "sui")), [[0, 0, 1, 0, 1], [0, 0, 1, 1, 0], [0, 0, 1, 1, 0]]);
  const { game, me } = start();
  me.level = 7;
  game.grantAugment(me, "field-training", undefined, "4-2");
  assert.equal(me.xp, 20);
});

test("Salvage Yard's second half takes twice as long from 2-1", () => {
  for (const [at, combats] of [["2-1", 8], ["3-2", 4]] as const) {
    const { game, me } = start();
    game.grantAugment(me, "salvage-yard", undefined, at);
    for (let count = 1; count < combats; count++) fought(game, me, "win");
    assert.equal(me.items.length, 1, at);
    fought(game, me, "win");
    assert.equal(me.items.length, 2, at);
  }
});

test("an augment given by the debug menu is of the stage the match is at, or the next that offers it", () => {
  const { game, me } = start();
  game.grantAugment(me, "emergency-funds");
  game.grantAugment(me, "emergency-funds-2");
  game.stage = 6;
  game.grantAugment(me, "emergency-funds");
  game.grantAugment(me, "borrowed-time");
  assert.deepEqual(me.augments.map(({ at }) => at), ["2-1", "3-2", "4-2", "3-2"]);
});

test("augments that give everything at once are worth their rarity in gold at 3-2", () => {
  const target = { silver: 14, gold: 23, prismatic: 40 };
  /** At the Lungmen shop's prices, and units at their own. */
  const [component, module] = [7, 15];
  const giving = ["emergency-funds", "new-arrivals", "supply-drop", "finished-goods", "quartermaster", "emergency-funds-2", "star-hires", "supply-drop-2", "made-to-order", "specialist-workshop", "elite-induction", "full-warehouse", "masterwork-order"];
  for (const id of giving) {
    const { game, me } = start();
    assert.ok(game.grantAugment(me, id, undefined, "3-2"));
    for (let [open] = picks(me); open; [open] = picks(me)) assert.ok(game.choose(me, open.uid, open.options[0]));
    const items = me.items.reduce((sum, item) => sum + (moduleOf(item) ? module : component), 0);
    // The two copies Elite Induction adds to a 4-cost unit.
    const added = id === "elite-induction" ? 2 * 4 : 0;
    const units = added + owned(me).reduce((sum, { id: unit, star }) => sum + unitDef(unit).cost * R.copiesForStar(star), 0);
    const worth = me.gold + items + units;
    assert.ok(Math.abs(worth - target[augment(id).rarity]) <= 2, `${id} is worth ${worth}`);
  }
});

test("Hot Streak sets the streak, but never shortens one", () => {
  for (const [before, after] of [[-3, 4], [1, 4], [6, 6]]) {
    const { game, me } = start();
    me.streak = before;
    game.grantAugment(me, "hot-streak");
    assert.deepEqual([me.streak, me.gold], [after, 4]);
  }
});

test("units come from the pool with the right costs and stars", () => {
  for (const [id, expected] of [["new-arrivals", ["1/1", "1/1", "2/1", "2/1", "3/1"]], ["familiar-face", ["2/1"]], ["star-hires", ["5/1", "5/1"]], ["full-potential", ["1/3"]], ["premium-contract", ["1/2", "5/1"]], ["extra-dormitory", ["4/1"]]] as const) {
    const { game, me } = start();
    const before = game.pool.total();
    game.grantAugment(me, id);
    assert.deepEqual(costs(me), expected, id);
    assert.equal(before - game.pool.total(), owned(me).reduce((sum, { star }) => sum + R.copiesForStar(star), 0), id);
  }
  const { game, me } = start();
  game.grantAugment(me, "star-hires");
  assert.equal(me.items.length, 2);
  assert.deepEqual(me.items[0].parts, me.items[1].parts);
});

test("with a full bench units are sold, and without copies their price is paid", () => {
  const { game, me } = start();
  UNITS.filter(({ cost }) => cost === 3).slice(0, 9).forEach(({ id }, index) => {
    game.pool.take(id);
    me.bench[index] = make(id);
  });
  assert.ok(!me.bench.includes(null));
  const before = game.pool.total();
  game.grantAugment(me, "star-hires");
  assert.equal(me.gold, 2 * R.sellValue(5, 1));
  assert.equal(game.pool.total(), before);

  const empty = start();
  for (const { id, cost } of UNITS) if (cost === 5) empty.game.pool.take(id, empty.game.pool.left(id));
  empty.game.grantAugment(empty.me, "star-hires");
  assert.deepEqual([owned(empty.me).length, empty.me.gold], [0, 10]);
});

test("components, modules and emblems at once", () => {
  for (const [id, components, modules, emblems, gold] of [
    ["supply-drop", 2, 0, 0, 0], ["supply-drop-2", 3, 0, 0, 2], ["full-warehouse", 5, 0, 0, 5], ["finished-goods", 0, 1, 0, 0],
    ["transfer-papers", 0, 0, 1, 0], ["foreign-postings", 0, 0, 1, 0], ["citizen-of-terra", 0, 0, 1, 0], ["supply-line", 1, 0, 0, 0],
    ["new-colours", 0, 0, 1, 0],
  ] as const) {
    const { game, me } = start();
    game.grantAugment(me, id);
    const made = [me.items.filter((item) => item.parts.length === 1 && !emblemOf(item)).length, me.items.filter(moduleOf).length, me.items.filter(emblemOf).length, me.gold];
    assert.deepEqual(made, [components, modules, emblems, gold], id);
  }
  for (const [id, part] of [["field-generator", "sp"], ["field-armament", "attack"]]) {
    const { game, me } = start();
    game.grantAugment(me, id);
    assert.deepEqual(me.items.map(({ parts }) => parts), [[part]]);
  }
});

test("Crests, Crowns and Sworn Kin", () => {
  const crest = start();
  crest.game.grantAugment(crest.me, "crest", "laterano");
  assert.deepEqual(crest.me.items.map(({ parts }) => parts), [emblemParts("laterano")]);
  assert.ok(owned(crest.me).length === 1 && unitDef(owned(crest.me)[0].id).traits.includes("laterano"));
  const crown = start();
  crown.game.grantAugment(crown.me, "crown", "yan");
  assert.equal(crown.me.items.filter(emblemOf).length, 1);
  assert.equal(crown.me.items.filter(moduleOf).length, 1);
  assert.ok(unitDef(owned(crown.me)[0].id).traits.includes("yan"));
  const kin = start();
  kin.game.grantAugment(kin.me, "sworn-kin", "ursus");
  assert.deepEqual(kin.me.items.map(emblemOf), ["ursus", "ursus"]);
});

test("Specialist Workshop gives a component and a module made with it", () => {
  const { game, me } = start();
  game.grantAugment(me, "specialist-workshop", "health");
  assert.deepEqual(me.items.map(({ parts }) => parts.length).sort(), [1, 2]);
  assert.ok(me.items.every(({ parts }) => (parts as string[]).includes("health")));
});

test("a Starter Kit's second half comes after three player combats, whatever their result", () => {
  const { game, me } = start();
  game.grantAugment(me, "starter-kit", "guard");
  const { parts, made } = STARTER_KITS.guard;
  assert.deepEqual(me.items.map((item) => item.parts), [[parts[0]]]);
  fought(game, me, "win");
  fought(game, me, "draw");
  assert.equal(me.items.length, 1);
  fought(game, me, "loss");
  fought(game, me, "loss");
  assert.deepEqual(me.items.map((item) => item.parts[0]), parts);
  assert.ok(game.join(me, me.items[1].uid, me.items[0].uid));
  assert.equal(moduleOf(me.items[0])!.name, made);
});

test("Foreign Postings sends its second emblem after three player combats", () => {
  const { game, me } = start();
  game.grantAugment(me, "foreign-postings");
  const counts = [0, 0, 0, 0].map(() => {
    fought(game, me, "win");
    return me.items.filter(emblemOf).length;
  });
  assert.deepEqual(counts, [1, 1, 2, 2]);
});

test("choices of components, modules and emblems", () => {
  const { game, me } = start();
  game.grantAugment(me, "quartermaster");
  const [first] = picks(me);
  assert.equal(first.from, "component");
  assert.equal(new Set(first.options).size, 4);
  assert.ok(!game.choose(me, first.uid, "nothing"));
  assert.ok(game.choose(me, first.uid, first.options[1]));
  assert.deepEqual([me.items.map(({ parts }) => parts), me.gold, picks(me).length], [[[first.options[1]]], 3, 0]);

  me.items = [];
  game.grantAugment(me, "masterwork-order");
  const [one] = picks(me);
  assert.equal(new Set(one.options).size, 5);
  assert.ok(game.choose(me, one.uid, one.options[0]));
  const [two] = picks(me);
  assert.notEqual(two.uid, one.uid);
  assert.equal(new Set([...one.options, ...two.options]).size, 10, "ten different modules in all");
  assert.ok(game.choose(me, two.uid, two.options[0]));
  assert.deepEqual([me.items.map((item) => moduleOf(item)!.id), picks(me).length], [[one.options[0], two.options[0]], 0]);
  assert.ok(MARK_TWO.some(({ id }) => id === two.options[0]));

  const dossier = start();
  members("ursus").slice(0, 4).forEach((id, index) => (dossier.me.board[index] = make(id)));
  dossier.game.grantAugment(dossier.me, "open-dossier");
  const [emblems] = picks(dossier.me);
  const fielded = new Set(dossier.me.board.flatMap((unit) => (unit ? unitDef(unit.id).traits : [])));
  assert.ok(emblems.options.length === 4 && emblems.options.every((id) => fielded.has(id)));
  assert.ok(dossier.game.choose(dossier.me, emblems.uid, emblems.options[0]));
  assert.deepEqual(dossier.me.items.map(emblemOf), [emblems.options[0]]);
});

test("Open Dossier still gives a choice to a player whose board is empty", () => {
  const { game, me } = start();
  me.board.fill(null);
  game.grantAugment(me, "open-dossier");
  const [emblems] = picks(me);
  assert.equal(new Set(emblems.options).size, n("open-dossier").options);
  assert.ok(game.choose(me, emblems.uid, emblems.options[0]));
  assert.deepEqual(me.items.map(emblemOf), [emblems.options[0]]);
});

test("a choice can wait through a fight", () => {
  const { game, me } = start();
  game.grantAugment(me, "made-to-order");
  next(game);
  assert.equal(picks(me).length, 1);
});

test("Workshop Habit pays for modules made on a unit and on the item bench", () => {
  const { game, me } = start();
  game.grantAugment(me, "workshop-habit");
  me.board[0] = make("exusiai");
  for (let index = 0; index < 4; index++) game.gainComponent(me, "attack");
  const [a, b, c, d] = me.items.map((item) => item.uid);
  game.join(me, a, b);
  assert.equal(me.rerolls, 2);
  game.equip(me, c, { area: "board", index: 0 });
  assert.equal(me.rerolls, 2);
  game.equip(me, d, { area: "board", index: 0 });
  assert.equal(me.rerolls, 4);
});

test("what a player combat pays", () => {
  const won = start();
  won.game.grantAugment(won.me, "giant-killer");
  won.me.health = 50;
  won.game.players[1].health = 50;
  fought(won.game, won.me, "win");
  assert.equal(won.me.gold, R.WIN_GOLD + 1);
  won.game.players[1].health = 51;
  fought(won.game, won.me, "win");
  assert.equal(won.me.gold, 2 * R.WIN_GOLD + 1 + 4);
  fought(won.game, won.me, "loss");
  assert.equal(won.me.gold, 2 * R.WIN_GOLD + 5);

  const lost = start();
  lost.game.grantAugment(lost.me, "loss-leader");
  for (const result of ["win", "draw", "loss"] as const) fought(lost.game, lost.me, result);
  assert.deepEqual([lost.me.gold, lost.me.rerolls], [R.WIN_GOLD + 2, 1]);

  const taught = start();
  taught.me.level = 9;
  taught.game.grantAugment(taught.me, "combat-records");
  const xp = (["win", "loss", "draw"] as const).map((result) => {
    fought(taught.game, taught.me, result);
    return taught.me.xp;
  });
  assert.deepEqual(xp, [2, 5, 5]);
});

test("the owner of a copied board gains and counts nothing", () => {
  const { game, me } = start();
  const rival = game.players[1];
  for (const id of ["loss-leader", "foreign-postings"]) game.grantAugment(rival, id);
  const before = structuredClone({ gold: rival.gold, augments: rival.augments, items: rival.items.length });
  fought(game, me, "win", rival, true);
  assert.deepEqual({ gold: rival.gold, augments: rival.augments, items: rival.items.length }, before);
});

test("levels", () => {
  const { game, me } = start();
  me.level = 7;
  game.grantAugment(me, "long-contract");
  game.grantAugment(me, "headhunting-spree");
  game.gainXp(me, R.XP_TO_LEVEL[7]);
  assert.deepEqual([me.level, me.gold, me.rerolls], [8, 0, 20]);
  game.gainXp(me, R.XP_TO_LEVEL[8]);
  assert.deepEqual([me.level, me.gold, me.rerolls], [9, 27, 20]);
  const late = start();
  late.me.level = 9;
  late.game.grantAugment(late.me, "long-contract");
  late.game.grantAugment(late.me, "headhunting-spree");
  assert.deepEqual([late.me.gold, late.me.rerolls], [27, 20]);
});

test("each level brings its unit, also when several come at once", () => {
  const party = start();
  party.me.level = 5;
  party.game.grantAugment(party.me, "welcome-party");
  party.game.gainXp(party.me, R.XP_TO_LEVEL[5] + R.XP_TO_LEVEL[6]);
  assert.equal(party.me.level, 7);
  assert.deepEqual([costs(party.me), party.me.gold], [["2/2", "3/2"], 2]);

  const friend = start();
  friend.me.level = 3;
  friend.game.grantAugment(friend.me, "familiar-face");
  const [{ id }] = owned(friend.me);
  friend.game.gainXp(friend.me, R.XP_TO_LEVEL[3]);
  assert.deepEqual(owned(friend.me).map((unit) => unit.id), [id, id]);
  friend.game.gainXp(friend.me, R.XP_TO_LEVEL[4]);
  assert.deepEqual(owned(friend.me).map((unit) => [unit.id, unit.star]), [[id, 2]]);
});

test("Fast Track adds to every purchase of EXP", () => {
  const { game, me } = start();
  me.level = 8;
  game.grantAugment(me, "fast-track");
  assert.equal(me.xp, 8);
  me.gold = R.XP_COST;
  game.buyXp(me);
  assert.equal(me.xp, 8 + R.XP_PER_BUY + 2);
});

test("interest limits: the highest counts, and Cash in Hand means none", () => {
  const { game, me } = start();
  me.gold = 200;
  const now = () => [game.interestLimit(me), game.interest(me)];
  assert.deepEqual(now(), [5, 5]);
  game.grantAugment(me, "savings-account");
  assert.deepEqual(now(), [7, 7]);
  game.grantAugment(me, "lungmen-investor");
  assert.deepEqual(now(), [10, 10]);
  game.grantAugment(me, "cash-in-hand");
  assert.deepEqual(now(), [0, 0]);
});

test("rounds bring rerolls, components, emblems and contracts", () => {
  const { game, me } = start();
  until(game, 2, 1);
  for (const id of ["daily-recruitment", "endless-headhunting", "supply-line", "citizen-of-terra", "premium-contract", "rising-tempo"]) game.grantAugment(me, id);
  me.rerolls = 0;
  me.board.fill(null);
  me.bench.fill(null);
  me.items = [];
  next(game);
  assert.deepEqual([me.rerolls, me.items.length], [4, 1]);
  until(game, 2, 5);
  assert.equal(me.items.length, 4, "a carousel is no round of planning, and leaves its component");
  until(game, 3, 3);
  assert.equal(me.items.filter((item) => !emblemOf(item)).length, 7);
  assert.equal(me.items.filter(emblemOf).length, 1);
  assert.equal(me.augments.find(({ id }) => id === "rising-tempo")!.count, 8);
  const contract = me.augments.find(({ id }) => id === "premium-contract")!;
  assert.equal(contract.count, 1);
  until(game, 5, 1);
  assert.equal(contract.count, 2);
  assert.equal(me.items.filter(emblemOf).length, 3);
});

test("extra team size holds wherever units are limited", () => {
  const { game, me } = start();
  me.level = 3;
  assert.equal(game.teamSize(me), 3);
  game.grantAugment(me, "all-hands");
  assert.equal(game.teamSize(me), 5);
  UNITS.slice(0, 6).forEach(({ id }, index) => {
    game.pool.take(id);
    me.bench[index] = make(id);
  });
  for (let index = 0; index < 4; index++) assert.ok(game.move(me, { area: "bench", index }, { area: "board", index }));
  assert.ok(game.hasRoom(me, { area: "board", index: 10 }));
  assert.ok(game.move(me, { area: "bench", index: 4 }, { area: "board", index: 4 }));
  assert.ok(!game.hasRoom(me, { area: "board", index: 10 }));
  assert.ok(!game.move(me, { area: "bench", index: 5 }, { area: "board", index: 10 }));
  me.board[4] = null;
  game.skipPhase();
  assert.equal(game.fielded(me).length, 5);
});

test("All Hands on Deck doubles health lost to a player only", () => {
  const { game, me } = start();
  const lose = (result: "loss" | "draw") => {
    game.setProtection(false);
    me.health = 100;
    fought(game, me, result);
    return 100 - me.health;
  };
  const [loss, draw] = [lose("loss"), lose("draw")];
  game.grantAugment(me, "all-hands");
  assert.deepEqual([lose("loss"), lose("draw")], [2 * loss, draw]);
});

test("Yan 11 is reached with two emblems and one extra place", () => {
  const { game, me } = start();
  me.level = R.MAX_LEVEL;
  game.grantAugment(me, "extra-dormitory");
  me.bench.fill(null);
  const others = UNITS.filter(({ traits }) => !traits.includes("yan")).slice(0, 2).map(({ id }) => id);
  [...members("yan"), ...others].forEach((id, index) => {
    const unit = make(id);
    if (index > 8) unit.items.push({ uid: uid++, parts: emblemParts("yan") });
    me.bench[0] = unit;
    assert.ok(game.move(me, { area: "bench", index: 0 }, { area: "board", index }), `${index}`);
  });
  assert.equal(game.trait(me, "yan")!.level, 4);
});

test("an emblem that wakes an origin brings its items at once", () => {
  const { game, me } = start();
  me.level = 5;
  me.board[0] = make(members("laterano")[0]);
  me.board[1] = make(UNITS.find(({ traits }) => !traits.includes("laterano"))!.id);
  me.items = [{ uid: uid++, parts: emblemParts("laterano") }];
  assert.ok(game.equip(me, me.items[0].uid, { area: "board", index: 1 }));
  assert.ok(me.items.some(({ parts }) => parts[0] === "empathy"));
});

test("the forecast is what a round then pays, with every augment that pays gold", () => {
  const paying = ["trust-fund", "giant-killer", "long-contract", "loss-leader", "savings-account", "cash-in-hand", "combat-records", "monthly-card", "welcome-party", "premium-contract", "lungmen-investor"];
  const seen = new Set<string>();
  for (const id of paying)
    for (const strong of [true, false]) {
      const { game, me } = start();
      until(game, 2, 1);
      if (strong) ["chen", "mudrock", "nian", "hoshiguma", "silverash", "ling", "w"].forEach((unit, index) => (me.board[index] = make(unit, 3)));
      game.grantAugment(me, id);
      if (id === "combat-records") game.grantAugment(me, "long-contract");
      // Half of the way, or the match would be over first.
      if (id === "savings-account") me.augments[0].count = 25;
      me.level = 8;
      while (game.stage < 4) {
        // Room for whatever comes, so that nothing is sold.
        me.bench.fill(null);
        me.items = [];
        if (!strong) me.board.fill(null);
        me.gold = (me.gold + 13) % 70;
        if (me.level === 8) me.xp = R.XP_TO_LEVEL[8] - (game.round % 2 ? 4 : 2);
        const income = forecast(game, me)!;
        const { gold } = me;
        const fights = me.record.length;
        next(game);
        const { outcome } = me.record[fights];
        const column = income.outcomes.length && outcome === "loss" ? 1 : 0;
        const [least, most] = income.totals[column];
        const paid = me.gold - gold;
        if (outcome !== "draw") assert.ok(paid >= least && paid <= most, `${id}: ${game.stage}-${game.round} after a ${outcome}: ${paid} is not in ${least}–${most}`);
        if (id !== "giant-killer") assert.equal(least, most, id);
        for (const { name } of income.sources) seen.add(name);
        if (me.level > 8) me.level = 8;
      }
    }
  for (const id of paying.filter((one) => one !== "combat-records" && one !== "lungmen-investor")) assert.ok(seen.has(nameOf({ id, count: 0 })), id);
});

test("Giant Killer's forecast goes by the health everyone began the fight with, as its pay does", () => {
  const { game, me } = start();
  until(game, 2, 1);
  game.grantAugment(me, "giant-killer");
  me.health = 50;
  for (const other of game.players) if (other !== me) other.health = 90;
  game.skipPhase();
  assert.equal(game.phase, "combat");
  const { match, side } = game.matchOf(me.id)!;
  const pay = () => forecast(game, me)!.sources.find(({ name }) => name === "Giant Killer")!.amounts[0];
  assert.deepEqual(pay(), [4, 4]);
  // Whoever the copy was made of may lose a fight of their own first.
  game.players[side === 0 ? match.away! : match.home].health = 40;
  assert.deepEqual(pay(), [4, 4]);
});

test("Trust Fund returns the interest of every round up to 3-3, once", () => {
  const { game, me } = start();
  until(game, 2, 1);
  game.grantAugment(me, "trust-fund");
  let kept = 0;
  while (game.stage < 3 || game.round < 5) {
    me.board.fill(null);
    me.gold = 30;
    me.streak = 0;
    const { sources } = forecast(game, me)!;
    const of = (name: string) => sources.find((one) => one.name === name)?.amounts.at(-1)![0] ?? 0;
    kept += of("Interest");
    const back = of("Trust Fund");
    next(game);
    if (game.stage === 3 && game.round === 3) {
      assert.equal(back, kept);
      assert.equal(back, 24);
    } else assert.equal(back, 0, `${game.stage}-${game.round}`);
  }
});

test("bots with augments play to the end, and no unit is lost", () => {
  for (let seed = 1; seed <= 20; seed++) {
    const game = new Game(seed, { human: false });
    while (game.phase !== "over") game.skipPhase();
    for (const winner of game.players.filter(({ alive }) => alive)) (game as unknown as { eliminate(player: Player): void }).eliminate(winner);
    assert.equal(game.pool.total(), new Pool().total(), `seed ${seed}`);
  }
});

test("random emblems are of any trait that has one", () => {
  const seen = new Set<string>();
  const { game, me } = start();
  for (let index = 0; index < 400; index++) game.grantAugment(me, "transfer-papers");
  for (const item of me.items) seen.add(emblemOf(item)!);
  assert.equal(seen.size, EMBLEM_TRAITS().length);
});

test("Stockpile brings its component at once and two more, once, when its units have done enough", () => {
  for (const [version, stat, need] of [["speed", "attacks", 600], ["attack", "damageDealt", 55000], ["sp", "spent", 5500], ["health", "taken", 50000]] as const) {
    const { game, me } = start();
    assert.ok(game.grantAugment(me, "stockpile", version));
    assert.deepEqual(me.items.map(({ parts }) => parts), [[version]]);
    const did = (amount: number, helper = 0) =>
      fought(game, me, "win", undefined, false, ({ fighters }) => {
        fighters[0][stat] = amount;
        // The rival's units, and whoever helps this side.
        fighters[1][stat] = need;
        fighters.push({ ...fighters[0], npc: true, [stat]: helper });
      });
    did(need / 2 - 1, need);
    assert.equal(me.augments[0].count, need / 2 - 1, version);
    did(need / 2);
    assert.equal(me.items.length, 1);
    did(1);
    assert.deepEqual(me.items.map(({ parts }) => parts), [[version], [version], [version]]);
    did(need);
    assert.equal(me.items.length, 3);
  }
});

test("Stockpile counts fights against the game's enemies, but not those of a copied board", () => {
  const { game, me } = start();
  me.board[3] = make("exusiai", 3);
  game.grantAugment(me, "stockpile", "speed");
  assert.equal(game.kind, "npc");
  game.skipPhase();
  game.skipPhase();
  const { fight } = game.matches.find(({ home }) => home === me.id)!;
  const attacks = fight.fighters.filter(({ side, npc }) => side === 0 && !npc).reduce((sum, one) => sum + one.attacks, 0);
  assert.ok(attacks > 0);
  assert.equal(me.augments[0].count, attacks);
  const copied = start();
  const rival = copied.game.players[1];
  copied.game.grantAugment(rival, "stockpile", "speed");
  fought(copied.game, copied.me, "win", rival, true, ({ fighters }) => (fighters[1].attacks = 700));
  assert.equal(rival.augments[0].count, 0);
});

test("Production Line makes the next module twice, on the item bench or on a unit", () => {
  for (const onUnit of [false, true]) {
    const { game, me } = start();
    game.grantAugment(me, "production-line");
    assert.equal(me.gold, n("production-line").gold);
    game.grantAugment(me, "finished-goods");
    assert.equal(me.items.length, 1, "a module that is given does not count");
    me.items = [];
    me.board[0] = make("exusiai");
    for (const id of ["attack", "speed", "attack", "speed"]) game.gainComponent(me, id);
    const make2 = () => {
      const [a, b] = me.items.filter(({ parts }) => parts.length === 1);
      if (!onUnit) return assert.ok(game.join(me, a.uid, b.uid));
      assert.ok(game.equip(me, a.uid, { area: "board", index: 0 }));
      assert.ok(game.equip(me, b.uid, { area: "board", index: 0 }));
    };
    const modules = () => [...me.items, ...owned(me).flatMap(({ items }) => items)].filter(moduleOf);
    make2();
    assert.equal(modules().length, 2);
    assert.equal(new Set(modules().map((item) => moduleOf(item)!.id)).size, 1);
    assert.equal(new Set(modules().map((item) => item.uid)).size, 2);
    assert.equal(me.items.filter(moduleOf).length, onUnit ? 1 : 2);
    make2();
    assert.equal(modules().length, 3);
  }
});

test("Salvage Yard breaks the modules of a sold unit, and nothing else", () => {
  const kept = (salvage: boolean, full = false) => {
    const { game, me } = start();
    if (salvage) game.grantAugment(me, "salvage-yard");
    assert.equal(me.items.length, salvage ? 1 : 0);
    me.items = [];
    const unit = make("vulpisfoglia");
    unit.items = ([["attack", "speed"], ["arts"], emblemParts("ursus"), ["kingpin"]] as const).map((parts) => ({ uid: uid++, parts: [...parts] }) as (typeof unit.items)[number]);
    game.pool.take(unit.id);
    if (full) {
      UNITS.filter(({ cost }) => cost === 3).slice(0, 9).forEach(({ id }, index) => {
        game.pool.take(id);
        me.bench[index] = make(id);
      });
      (game as unknown as { gainUnit(player: Player, unit: OwnedUnit): void }).gainUnit(me, unit);
    } else {
      me.bench[0] = unit;
      assert.ok(game.sell(me, { area: "bench", index: 0 }));
    }
    assert.equal(new Set(me.items.map((item) => item.uid)).size, me.items.length);
    return me.items.map(({ parts }) => parts);
  };
  const rest = [["arts"], emblemParts("ursus"), ["kingpin"]];
  assert.deepEqual(kept(false), [["attack", "speed"], ...rest]);
  assert.deepEqual(kept(true), [["attack"], ["speed"], ...rest]);
  assert.deepEqual(kept(true, true), [["attack"], ["speed"], ...rest]);
});

test("Salvage Yard sends its component after four player combats", () => {
  const { game, me } = start();
  game.grantAugment(me, "salvage-yard", undefined, "3-2");
  assert.ok(moduleOf(me.items[0]));
  me.items = [];
  const counts = [0, 0, 0, 0, 0].map(() => {
    fought(game, me, "loss");
    return me.items.length;
  });
  assert.deepEqual(counts, [0, 0, 0, 1, 1]);
});

test("Closed for Training shuts the shop at once and for the next three rounds of planning, then teaches", () => {
  const { game, me } = start();
  until(game, 3, 2);
  me.level = 5;
  me.xp = 0;
  me.gold = 100;
  me.rerolls = 3;
  me.locked = true;
  me.bench.fill(null);
  me.board.fill(null);
  ["chen", "lin", "swire"].forEach((id, index) => {
    game.pool.take(id);
    me.board[index] = make(id);
  });
  const cards = me.shop.filter(Boolean).length;
  const pool = game.pool.total();
  assert.ok(cards > 0);
  assert.ok(game.grantAugment(me, "closed-for-training"));
  assert.ok(me.shop.every((id) => id === null));
  assert.deepEqual([me.locked, game.pool.total() - pool], [false, cards]);
  const shut = () => [game.buy(me, 0), game.reroll(me), game.buyXp(me), game.toggleLock(me)];
  const plannings: [string, number][] = [["3-2", game.closedFor(me)]];
  assert.deepEqual(shut(), [false, false, false, false]);
  assert.deepEqual([me.gold, me.rerolls, me.locked], [100, 3, false]);
  // What it leaves open.
  me.lmd = 1000;
  game.move(me, { area: "board", index: 0 }, { area: "board", index: 20 });
  assert.ok(game.trade(me, game.wares(me)!.find(({ kind }) => kind === "component")!.uid));
  assert.ok(game.sell(me, { area: "board", index: 20 }));
  me.board.fill(null);
  while (game.closedFor(me)) {
    assert.deepEqual([me.level, me.xp], [5, 2 * (plannings.length - 1)]);
    assert.equal(game.reopens(me), "3-7");
    next(game);
    plannings.push([`${game.stage}-${game.round}`, game.closedFor(me)]);
    if (game.closedFor(me)) assert.ok(shut().every((done) => !done) && me.shop.every((id) => id === null));
  }
  assert.deepEqual(plannings, [["3-2", 4], ["3-3", 3], ["3-5", 2], ["3-6", 1], ["3-7", 0]]);
  assert.equal(game.reopens(me), null);
  const reached = R.levelUp(5, 0, 4 * R.XP_PER_ROUND + n("closed-for-training").xp);
  assert.deepEqual([me.level, me.xp], [reached.level, reached.xp]);
  assert.ok(me.shop.every((id) => id !== null));
  me.gold = 100;
  assert.ok(game.buyXp(me) && game.reroll(me) && game.toggleLock(me));
  next(game);
  assert.equal(game.closedFor(me), 0);
});

test("the forecast knows what the EXP of Closed for Training will pay", () => {
  const { game, me } = start();
  until(game, 3, 2);
  game.grantAugment(me, "closed-for-training");
  me.level = 8;
  game.grantAugment(me, "long-contract");
  until(game, 3, 6);
  me.level = 8;
  me.xp = R.XP_TO_LEVEL[8] - R.XP_PER_ROUND - n("closed-for-training").xp;
  me.board.fill(null);
  me.bench.fill(null);
  const income = forecast(game, me)!;
  assert.deepEqual(income.sources.find(({ name }) => name === "Long Contract")?.amounts.at(-1), [27, 27]);
  const { gold } = me;
  next(game);
  assert.equal(me.level, 9);
  assert.equal(me.gold - gold, income.totals.at(-1)![0]);
});

test("Elite Induction raises the next 4-cost unit that is bought", () => {
  const [four, other] = UNITS.filter(({ cost }) => cost === 4).map(({ id }) => id);
  const three = UNITS.find(({ cost }) => cost === 3)!.id;
  const { game, me } = start();
  game.grantAugment(me, "elite-induction");
  assert.equal(me.gold, n("elite-induction").gold);
  /** Puts a unit into the first place of the shop, as if it had been drawn. */
  const stock = (id: string) => {
    if (me.shop[0]) game.pool.give(me.shop[0]);
    game.pool.take(id);
    me.shop[0] = id;
    me.gold = 10;
  };
  stock(three);
  assert.ok(game.buy(me, 0));
  assert.deepEqual([costs(me), me.augments[0].count], [["3/1"], 0]);
  stock(four);
  const before = game.pool.left(four);
  assert.ok(game.buy(me, 0));
  assert.deepEqual([costs(me), me.gold, before - game.pool.left(four), me.augments[0].count], [["3/1", "4/2"], 6, 2, 1]);
  assert.ok(game.sell(me, { area: "bench", index: me.bench.findIndex((unit) => unit?.id === four) }));
  assert.equal(game.pool.left(four) - before, 1);
  stock(other);
  assert.ok(game.buy(me, 0));
  assert.deepEqual(costs(me), ["3/1", "4/1"]);
});

test("Elite Induction waits while copies or room are missing, and nothing is lost", () => {
  const four = UNITS.find(({ cost }) => cost === 4)!.id;
  const ready = (left?: number) => {
    const { game, me } = start();
    game.grantAugment(me, "elite-induction");
    for (const id of me.shop) if (id) game.pool.give(id);
    me.shop.fill(null);
    game.pool.take(four);
    me.shop[0] = four;
    me.gold = 10;
    if (left !== undefined) game.pool.take(four, game.pool.left(four) - left);
    return { game, me, count: () => me.augments[0].count };
  };
  const rare = ready(1);
  assert.ok(rare.game.buy(rare.me, 0));
  assert.deepEqual([costs(rare.me), rare.count(), rare.game.pool.left(four)], [["4/1"], 0, 1]);

  const others = UNITS.filter(({ cost }) => cost === 3).map(({ id }) => id);
  const full = ready();
  full.me.bench.forEach((_, index) => (full.me.bench[index] = make(others[index])));
  const pool = full.game.pool.total();
  assert.ok(!full.game.buy(full.me, 0));
  assert.deepEqual([full.me.gold, full.me.shop[0], full.game.pool.total(), full.count()], [10, four, pool, 0]);
  full.me.bench[0] = make(four);
  full.me.bench[1] = make(four);
  assert.ok(full.game.buy(full.me, 0));
  assert.deepEqual([full.me.gold, full.game.pool.total(), full.count(), full.me.bench.filter((unit) => unit?.id === four).map((unit) => unit!.star)], [6, pool, 0, [2]]);
});

test("Elite Induction also raises units of the Lungmen shop that have one star", () => {
  const four = UNITS.find(({ cost }) => cost === 4)!.id;
  for (const star of [1, 2]) {
    const { game, me } = start();
    game.grantAugment(me, "elite-induction");
    ["chen", "lin", "swire"].forEach((id, index) => (me.board[index] = make(id)));
    game.pool.take(four, R.copiesForStar(star));
    me.lmd = 100;
    me.market = { level: 1, wares: [{ kind: "unit", id: four, star, uid: 1, price: 12, sold: false }] };
    assert.ok(game.trade(me, 1));
    assert.deepEqual([me.bench.flatMap((unit) => unit?.star ?? []), me.augments[0].count, me.lmd], [[2], star === 1 ? 1 : 0, 88]);
  }
});

const field = (me: Player, trait: string, many: number) => members(trait).slice(0, many).forEach((id, index) => (me.board[index] = make(id)));

test("the augments of origins bring their units", () => {
  for (const id of Object.keys(COMPANIONS)) {
    const { game, me } = start();
    const before = game.pool.total();
    game.grantAugment(me, id);
    assert.deepEqual(owned(me).map((unit) => unit.id), companions(id), id);
    assert.equal(before - game.pool.total(), companions(id).length);
  }
});

test("Regular Customer makes every ware cheaper, those already laid out too", () => {
  const { game, me } = start();
  field(me, "yan", 3);
  me.market = { level: 1, wares: [
    { kind: "component", id: "speed", uid: 1, price: 21, sold: false }, { kind: "unit", id: "swire", star: 1, uid: 2, price: 6, sold: false },
    { kind: "prime", amount: 1, uid: 3, price: 3, sold: false },
  ] };
  game.grantAugment(me, "regular-customer");
  assert.equal(me.lmd, n("regular-customer").lmd);
  assert.deepEqual(game.wares(me)!.map(({ price }) => price), [17, 5, 2]);
  me.lmd = 17;
  assert.ok(game.trade(me, 1));
  assert.equal(me.lmd, 0);
  me.market = null;
  game.move(me, { area: "board", index: 0 }, { area: "board", index: 20 });
  const component = game.wares(me)!.find(({ kind }) => kind === "component")!;
  assert.equal(component.price, 17);
  const without = start();
  without.game.grantAugment(without.me, "regular-customer");
  assert.deepEqual([without.me.lmd, without.me.market], [35, null]);
});

test("Title Sponsor pays for every 20 Glory, and keeps the rest", () => {
  const { game, me } = start();
  game.grantAugment(me, "title-sponsor");
  me.board.fill(null);
  const { ended } = MATCH_CODE["title-sponsor"];
  const { giver } = game as unknown as { giver(player: Player): Parameters<NonNullable<typeof ended>>[0] };
  const collect = (glory: number) => {
    const { gold } = me;
    ended!(giver.call(game, me), me.augments[0], { fight: null as unknown as Fight, side: 0, glory });
    return me.gold - gold;
  };
  assert.deepEqual([collect(50), me.augments[0].count, collect(30), me.augments[0].count, collect(0)], [2, 10, 2, 0, 0]);

  // From a fight: 2 units give Glory for each death, and 6 raise it by 5% for a win.
  for (const [many, before] of [[2, 0], [6, 600]]) {
    const one = start();
    one.game.grantAugment(one.me, "title-sponsor");
    one.me.bench.fill(null);
    field(one.me, "kazimierz", many);
    one.me.glory = before;
    fought(one.game, one.me, "win", undefined, false, ({ fighters }) => (fighters[1].alive = false));
    const got = one.me.glory - before;
    assert.ok(got > 0);
    assert.deepEqual([one.me.gold - R.WIN_GOLD, one.me.augments[0].count], [Math.floor(got / 20), got % 20], `${many}`);
  }
});

test("Patient Investor softens a loss to a player after everything else, and Karlan collects more from it", () => {
  const { game, me } = start();
  const lose = (result: "loss" | "draw") => {
    game.setProtection(false);
    me.health = 100;
    fought(game, me, result);
    assert.equal(game.matches[0].damage![0], 100 - me.health);
    return 100 - me.health;
  };
  const [loss, draw] = [lose("loss"), lose("draw")];
  game.grantAugment(me, "patient-investor");
  me.bench.fill(null);
  assert.deepEqual([lose("loss"), lose("draw")], [loss - 2, draw]);
  game.grantAugment(me, "all-hands");
  assert.equal(lose("loss"), 2 * loss - 2);
  assert.equal(me.shards, 0, "Karlan is not active");
  // The fight has Karlan as it began, and 3 more for the loss.
  const team = members("karlan").slice(0, 3).map((defId, tile) => ({ uid: uid++, defId, star: 1, tile, items: [] }));
  const shards = (augments: string[]) => {
    const one = start();
    for (const id of augments) one.game.grantAugment(one.me, id);
    const fight = new Fight(team, [{ uid: uid++, defId: "damazti", star: 1, tile: 0, items: [] }], 1);
    fight.result = { winner: 1, survivors: [0, 1] };
    one.game.stage = 2;
    one.game.round = 2;
    (one.game as unknown as { collect(player: Player, fight: Fight, side: Side): void }).collect(one.me, fight, 0);
    return one.me.shards;
  };
  assert.ok(shards([]) > 0);
  assert.equal(shards(["patient-investor"]) - shards([]), 6);
});

test("health lost to a player never turns into health gained", () => {
  const { game, me } = start();
  game.setProtection(false);
  game.grantAugment(me, "patient-investor");
  me.health = 50;
  fought(game, me, "win");
  assert.equal(me.health, 50);
});

const lent = (me: Player, id: string) => [...me.items, ...owned(me).flatMap(({ items }) => items)].filter(({ parts }) => parts[0] === id).length;
/** Fields units of an origin for real, and hands out what it lends. */
function crewed(trait: string, many: number, augments: string[] = []) {
  const { game, me } = start();
  me.level = 9;
  for (const id of augments) game.grantAugment(me, id);
  me.bench.fill(null);
  me.items = [];
  field(me, trait, many);
  game.move(me, { area: "board", index: 0 }, { area: "board", index: 20 });
  return { game, me };
}

test("Eternal Flame counts each fight in which its owner sacrificed someone", () => {
  const { game, me } = start();
  game.grantAugment(me, "eternal-flame");
  const [mine] = me.augments;
  const fight = (mine: boolean, theirs: boolean) => fought(game, me, "win", undefined, false, ({ fighters }) => {
    if (mine) fighters[0].sacrificed = true;
    if (theirs) fighters[1].sacrificed = true;
  });
  fight(true, false);
  assert.equal(mine.count, 1);
  fight(false, false);
  fight(false, true);
  assert.equal(mine.count, 1);
  fight(true, true);
  assert.equal(mine.count, 2);

  // A real one, against the game's enemies.
  const real = crewed("kazdel", 2, ["eternal-flame"]);
  real.me.board[FURNACE] = make("nian");
  assert.equal(real.game.kind, "npc");
  real.game.skipPhase();
  real.game.skipPhase();
  assert.equal(real.me.augments[0].count, 1);
});

test("Third Halo and Made Man lend one more, only while the origin is active", () => {
  for (const [id, trait, item, many] of [["third-halo", "laterano", "empathy", 4], ["made-man", "siracusa", "kingpin", 4]] as const) {
    const usual = crewed(trait, many);
    const { game, me } = crewed(trait, many, [id]);
    assert.ok(lent(usual.me, item) > 0);
    assert.equal(lent(me, item), lent(usual.me, item) + 1, id);
    // At once, when it is taken with the origin already there.
    usual.game.grantAugment(usual.me, id);
    assert.equal(lent(usual.me, item), lent(me, item), id);
    // Worn or not, all of it goes back once the origin has gone.
    assert.ok(game.equip(me, me.items.find(({ parts }) => parts[0] === item)!.uid, { area: "board", index: 1 }));
    me.board[2] = me.board[3] = me.board[20] = null;
    me.level = 1;
    game.skipPhase();
    assert.equal(lent(me, item), 0, id);
    assert.equal(lent(crewed(trait, 1, [id]).me, item), 0, id);
  }
});

test("Deeper Waters asks for one more tool, each a different one, and takes it back with the origin", () => {
  const answer = (game: Game, me: Player) => {
    for (let open = me.offers.find(({ kind }) => kind === "tool"); open; open = me.offers.find(({ kind }) => kind === "tool"))
      assert.ok(game.choose(me, open.uid, (open.options as string[])[0]));
  };
  const usual = crewed("abyssal", 3);
  answer(usual.game, usual.me);
  assert.equal(usual.me.tools.length, 2);
  usual.game.grantAugment(usual.me, "deeper-waters");
  answer(usual.game, usual.me);
  assert.equal(new Set(usual.me.tools).size, 3);
  for (const id of usual.me.tools) assert.equal(lent(usual.me, id), 1);
  usual.me.board.fill(null);
  usual.me.bench.fill(null);
  usual.me.board[0] = make("nian");
  usual.game.skipPhase();
  for (const id of usual.me.tools) assert.equal(lent(usual.me, id), 0);
  // More than there are: every tool, and no question without an answer.
  const greedy = crewed("abyssal", 3, ["deeper-waters", "deeper-waters", "deeper-waters"]);
  answer(greedy.game, greedy.me);
  assert.deepEqual([new Set(greedy.me.tools).size, greedy.me.offers.filter(({ kind }) => kind === "tool").length], [4, 0]);
  const few = crewed("abyssal", 1, ["deeper-waters"]);
  assert.equal(few.me.offers.filter(({ kind }) => kind === "tool").length, 0);
});

test("Family Reunion marks the first Sui unit raised to 3 stars, once", () => {
  const { stars } = n("family-reunion");
  const count = (game: Game, me: Player) => game.trait(me, "sui")?.count ?? 0;
  const [a, b, c] = members("sui");
  const { game, me } = start();
  game.grantAugment(me, "family-reunion");
  me.bench.fill(null);
  me.level = 5;
  const raise = (id: string, index: number) => {
    game.pool.take(id);
    me.board[index] = make(id);
    assert.ok(game.setStar(me, me.board[index]!.uid, 3));
  };
  raise("exusiai", 5);
  assert.ok(!me.augments[0].count, "not a Sui unit");
  raise(a, 0);
  assert.equal(count(game, me), 3 + stars);
  raise(b, 1);
  assert.equal(count(game, me), 3 + stars + 3);
  // On the bench it does not count.
  assert.ok(game.move(me, { area: "board", index: 0 }, { area: "bench", index: 0 }));
  assert.equal(count(game, me), 3);
  assert.ok(game.sell(me, { area: "bench", index: 0 }));
  raise(c, 2);
  assert.equal(count(game, me), 6);
});

test("Family Reunion marks the dearest that is there when it is taken, and a holder of the emblem", () => {
  const sui = members("sui");
  const cheap = sui.find((id) => unitDef(id).cost === 1)!;
  const dear = sui.find((id) => unitDef(id).cost >= 3)!;
  const { game, me } = start();
  me.board[0] = make(cheap, 3);
  me.board[1] = make(dear, 3);
  game.grantAugment(me, "family-reunion");
  assert.deepEqual([me.board[0]!.reunion, me.board[1]!.reunion], [undefined, n("family-reunion").stars]);

  const other = start();
  other.game.grantAugment(other.me, "family-reunion");
  other.me.bench.fill(null);
  other.me.board[0] = make("exusiai", 3);
  other.me.items = [{ uid: uid++, parts: emblemParts("sui") }];
  assert.ok(other.game.equip(other.me, other.me.items[0].uid, { area: "board", index: 0 }));
  assert.equal(other.game.trait(other.me, "sui")!.count, 3 + n("family-reunion").stars);
  // The fight counts it as the board does.
  other.game.skipPhase();
  const { match, side } = other.game.matchOf(other.me.id)!;
  assert.equal(match.fight.trait(side, "sui")!.count, 3 + n("family-reunion").stars);
});

test("the shop knows how many stars a purchase makes, Elite Induction included", () => {
  const [four, other] = UNITS.filter(({ cost }) => cost === 4).map(({ id }) => id);
  const three = UNITS.find(({ cost }) => cost === 3)!.id;
  const { game, me } = start();
  me.bench.fill(null);
  me.board.fill(null);
  const hold = (id: string, ...stars: number[]) => {
    me.bench.fill(null);
    stars.forEach((star, index) => (me.bench[index] = make(id, star)));
  };
  assert.equal(game.makes(me, four), null);
  hold(four, 1, 1);
  assert.equal(game.makes(me, four), 2);
  hold(four, 2, 2, 1, 1);
  assert.equal(game.makes(me, four), 3);
  hold(four, 2, 2);
  assert.equal(game.makes(me, four), null);

  game.grantAugment(me, "elite-induction");
  assert.equal(game.makes(me, four), 3, "the third 2-star");
  hold(four, 1);
  assert.equal(game.makes(me, four), 2);
  me.bench.fill(null);
  assert.deepEqual([game.makes(me, four), game.makes(me, other), game.makes(me, three)], [2, 2, null]);
  assert.deepEqual([game.arrives(me, four, 1), game.arrives(me, four, 2), game.arrives(me, three, 1)], [2, 2, 1]);
  // With too few copies left it comes as usual, and so it does once the augment is used up.
  game.pool.take(four, game.pool.left(four) - 1);
  assert.deepEqual([game.makes(me, four), game.makes(me, other)], [null, 2]);
  me.augments[0].count = 1;
  assert.equal(game.makes(me, other), null);
});

test("Family Reunion names the unit it marked, until that unit is gone", () => {
  const { game, me } = start();
  me.bench.fill(null);
  me.board.fill(null);
  game.grantAugment(me, "family-reunion");
  me.bench.fill(null);
  assert.equal(reunitedOf(me, me.augments[0]), null);
  const [sui] = members("sui");
  game.pool.take(sui);
  me.board[0] = make(sui);
  assert.ok(game.setStar(me, me.board[0]!.uid, 3));
  assert.equal(reunitedOf(me, me.augments[0])?.uid, me.board[0]!.uid);
  assert.equal(reunitedOf(me, { id: "blood-debt", count: 1 }), null);
  assert.ok(game.sell(me, { area: "board", index: 0 }));
  assert.equal(reunitedOf(me, me.augments[0]), null);
});
