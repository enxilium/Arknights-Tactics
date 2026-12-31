// Heroes, who are taken with an augment, and Wiš'adel, whom W becomes. Like Amiya's, they are forms of their unit.
import assert from "node:assert/strict";
import { test } from "node:test";
import { holdingsOf, raised, turned } from "../app/play/haul.ts";
import { drawCard, slotsAt } from "../lib/game/augments/offers.ts";
import { HERO_AUGMENTS } from "../lib/game/augments/versions.ts";
import { playBotAction } from "../lib/game/bot.ts";
import { checkSet } from "../lib/game/check-set.ts";
import { Fight } from "../lib/game/combat.ts";
import { carryToForms } from "../lib/game/forms.ts";
import { Game, type Match, type OwnedUnit, type Player } from "../lib/game/game.ts";
import { takedownText, worthOf } from "../lib/game/heroes.ts";
import { emblemParts, type Item } from "../lib/game/items.ts";
import { layOut } from "../lib/game/lungmen.ts";
import { Pool } from "../lib/game/pool.ts";
import { Rng } from "../lib/game/rng.ts";
import * as R from "../lib/game/rules.ts";
import { ALL_UNITS, baseOf, evolutionOf, formsOf, heroOf, replaceSet, TRAITS, UNITS, unitDef, type SetData, type UnitDef } from "../lib/game/set.ts";
import { countTraits, membersOf } from "../lib/game/traits.ts";

// ---- Forms that nobody chooses ----------------------------------------------

/** The real set with a hero for Skadi and someone for W to become, whatever the set has of its own. */
const real: SetData = { units: [...ALL_UNITS], traits: [...TRAITS] };
const plain = real.units.filter(({ takenBy }) => !takenBy);
const from = (id: string, change: Partial<UnitDef>): UnitDef => ({ ...plain.find((unit) => unit.id === id)!, formOf: id, ...change });
const HERO = from("skadi", { id: "skadi-song", takenBy: "augment", traits: ["abyssal", "caster"] });
const LATE = from("w", { id: "w-late", takenBy: "takedowns", cost: 5 });
const made: SetData = { units: [...plain, HERO, LATE], traits: real.traits };
const within = (set: SetData, run: () => void) => {
  replaceSet(set);
  try {
    run();
  } finally {
    replaceSet(real);
  }
};
const problems = (...units: UnitDef[]) => checkSet({ ...made, units: [...plain, ...units] }).problems.map(({ text }) => text);

test("only forms that are chosen are offered as forms", () => within(made, () => {
  assert.deepEqual([formsOf("skadi"), formsOf("w")], [[], []]);
  assert.equal(formsOf("amiya").length, 3);
  assert.deepEqual([heroOf("skadi")?.id, heroOf("skadi-song")?.id, heroOf("w")], ["skadi-song", "skadi-song", undefined]);
  assert.deepEqual([evolutionOf("w")?.id, evolutionOf("w-late")?.id, evolutionOf("skadi")], ["w-late", "w-late", undefined]);
  assert.deepEqual([baseOf("skadi-song"), baseOf("w-late")], ["skadi", "w"]);
  assert.ok(!UNITS.some(({ takenBy }) => takenBy));
}));

test("a trait lists a unit under the hero's class only once the hero is fielded", () => within(made, () => {
  const casters = (team: string[]) => membersOf("caster", team).map(({ unit }) => unit.id);
  assert.ok(!casters(["skadi"]).includes("skadi"));
  assert.ok(casters(["skadi-song"]).includes("skadi"));
}));

test("a set may hold a hero with other classes, and a change with another cost", () => {
  const checked = checkSet(made);
  assert.deepEqual(checked.problems, []);
  assert.deepEqual(checked.set.units.slice(-2).map(({ takenBy }) => takenBy), ["augment", "takedowns"]);
});

test("a set refuses forms that cannot be taken", () => {
  assert.match(problems({ ...HERO, cost: 3 }).join(), /costs the same/);
  assert.match(problems(HERO, { ...HERO, id: "skadi-second" }).join(), /only one/);
  assert.match(problems({ ...HERO, takenBy: "wish" as "augment" }).join(), /how it is taken/);
  assert.match(problems({ ...HERO, formOf: undefined }).join(), /how it is taken/);
  // Those that are chosen still keep to the rules they had.
  const chosen = { ...HERO, takenBy: undefined };
  assert.match(problems(chosen).join(), /keeps the traits/);
  assert.match(problems(chosen).join(), /second form/);
});

test("a hero follows the cost and origin of its unit, and keeps its own classes", () => {
  const edit = (id: string, change: Partial<UnitDef>) =>
    carryToForms(made, { ...made, units: made.units.map((unit) => (unit.id === id ? { ...unit, ...change } : unit)) }).units;
  const find = (units: UnitDef[], id: string) => units.find((unit) => unit.id === id);
  assert.deepEqual(find(edit("skadi", { traits: ["abyssal", "swordmaster"] }), "skadi-song")!.traits, ["abyssal", "caster"]);
  assert.deepEqual(find(edit("skadi", { traits: ["kazdel", "marksmen"] }), "skadi-song")!.traits, ["kazdel", "caster"]);
  assert.equal(find(edit("skadi", { cost: 3 }), "skadi-song")!.cost, 3);
  assert.equal(find(edit("w", { cost: 2 }), "w-late")!.cost, 5);
  const gone = carryToForms(made, { ...made, units: made.units.filter(({ id }) => id !== "w") }).units;
  assert.equal(find(gone, "w-late"), undefined);
});

test("copies return to the pool under the unit's own limit", () => within(made, () => {
  const pool = new Pool();
  const full = pool.left("w");
  assert.ok(pool.take("w", 25));
  pool.give("w-late", 25);
  assert.equal(pool.left("w"), full);
  assert.equal(unitDef("w-late").cost, 5);
}));

// ---- Hero augments -----------------------------------------------------------

const HEROES: [augment: string, unit: string, hero: string][] = [
  ["new-covenant", "exusiai", "exusiai-covenant"], ["raging-tide", "zima", "zima-tide"], ["corrupting-heart", "skadi", "skadi-heart"],
];
let uid = 9000;
const unitOf = (id: string, star = 1, items: Item[] = []): OwnedUnit => ({ uid: uid++, id, star, items });
const owned = (player: Player) => [...player.board, ...player.bench].flatMap((unit) => unit ?? []);
const ids = (player: Player) => owned(player).map(({ id }) => id).sort();

/** A match in which only the test acts, between a player and a rival with nothing. */
function lab(seed = 5): { game: Game; me: Player; rival: Player } {
  const game = new Game(seed);
  game.setProtection(true);
  for (const player of game.players.slice(0, 2)) {
    for (const area of [player.board, player.bench])
      for (const [index, unit] of area.entries()) {
        if (unit) game.pool.give(unit.id, R.copiesForStar(unit.star));
        area[index] = null;
      }
    for (const id of player.shop) if (id) game.pool.give(id);
    player.shop.fill(null);
    player.gold = 100;
    player.items = [];
  }
  const [me, rival] = game.players;
  return { game, me, rival };
}
/** Gives a player a unit out of the pool, without the match noticing. */
function hold(game: Game, player: Player, id: string, star = 1, items: Item[] = [], area: "board" | "bench" = "bench"): OwnedUnit {
  assert.ok(game.pool.take(id, R.copiesForStar(star)));
  const unit = unitOf(id, star, items);
  player[area][player[area].indexOf(null)] = unit;
  return unit;
}
function stock(game: Game, player: Player, id: string): void {
  if (player.shop[0]) game.pool.give(player.shop[0]);
  assert.ok(game.pool.take(id));
  player.shop[0] = id;
}
/** Every copy of every unit, wherever it is. */
function copiesInPlay(game: Game): number {
  let total = game.pool.total();
  for (const player of game.players) {
    for (const unit of owned(player)) total += worthOf(unit).copies;
    total += player.shop.filter(Boolean).length + player.orbs.filter(({ loot }) => loot.kind === "unit").length;
    for (const ware of player.market?.wares ?? []) if (ware.kind === "unit" && !ware.sold) total += R.copiesForStar(ware.star);
  }
  return total + (game.carousel?.options ?? []).filter(({ takenBy }) => takenBy === null).length;
}
const FULL_POOL = new Pool().total();

test("heroes are offered at 2-1 alone, and never to someone who has one", () => {
  const [player] = new Game(1).players;
  const draws = (rarity: R.Rarity, round: R.AugmentRound, shown: string[] = []) => {
    const rng = new Rng(9);
    return new Set(Array.from({ length: 1500 }, () => drawCard(player, rarity, round, "any", shown, rng).id));
  };
  player.augments = [];
  assert.ok(draws("silver", "2-1").has("new-covenant") && draws("silver", "2-1").has("raging-tide"));
  assert.ok(draws("gold", "2-1").has("corrupting-heart"));
  // Later there is no time left to collect the copies.
  for (const rarity of ["silver", "gold"] as const)
    for (const round of ["3-2", "4-2"] as const) for (const [id] of HEROES) assert.ok(!draws(rarity, round).has(id), `${id} at ${round}`);
  assert.ok(!draws("silver", "2-1", ["new-covenant"]).has("raging-tide"), "two heroes on one table");
  player.augments = [{ id: "raging-tide", count: 0 }];
  for (const rarity of ["silver", "gold"] as const) for (const [id] of HEROES) assert.ok(!draws(rarity, "2-1").has(id), id);
  player.augments = [];
  // An augment is of no use once its unit has no hero.
  replaceSet({ ...real, units: plain });
  try {
    assert.ok(!draws("silver", "2-1").has("new-covenant"));
  } finally {
    replaceSet(real);
  }
});

test("no offer shows two heroes, however it is rerolled", () => {
  const rng = new Rng(4);
  const [player] = new Game(1).players;
  let shown = 0;
  for (let seed = 0; seed < 2000; seed++) {
    player.seen = [];
    const cards = slotsAt("2-1").map((slot) => ({ slot, id: "" }));
    const others = (index: number) => cards.filter((_, at) => at !== index).flatMap(({ id }) => (id ? [id] : []));
    const draw = (index: number) => {
      const take = drawCard(player, "silver", "2-1", cards[index].slot, others(index), rng);
      player.seen.push(take.id);
      cards[index].id = take.id;
      const heroes = cards.filter(({ id }) => Object.hasOwn(HERO_AUGMENTS, id)).length;
      assert.ok(heroes <= 1, cards.map(({ id }) => id).join());
      shown += heroes;
    };
    for (const index of [0, 1, 2, 0, 1, 2]) draw(index);
  }
  assert.ok(shown > 100);
});

for (const [augment, unit, hero] of HEROES) {
  test(`${augment}: every ${unit} someone has or gets is the hero, and no one else's is`, () => {
    const { game, me, rival } = lab();
    hold(game, me, unit, 1, [], "board");
    hold(game, me, unit, 2);
    hold(game, rival, unit);
    const total = copiesInPlay(game);
    assert.ok(game.grantAugment(me, augment));
    assert.deepEqual(owned(me).map(({ id, star }) => `${id} ${star}`).sort(), [`${hero} 1`, `${hero} 1`, `${hero} 2`]);
    assert.deepEqual(ids(rival), [unit]);
    // The third copy makes a second 2-star hero.
    stock(game, me, unit);
    assert.equal(game.makes(me, unit), 2);
    assert.ok(game.buy(me, 0));
    assert.deepEqual(owned(me).map(({ id, star }) => `${id} ${star}`), [`${hero} 2`, `${hero} 2`]);
    stock(game, rival, unit);
    assert.ok(game.buy(rival, 0));
    assert.deepEqual(ids(rival), [unit, unit]);
    assert.equal(copiesInPlay(game), total);
  });

  test(`${augment}: a hero sells for what the unit would, and its copies return`, () => {
    const { game, me } = lab();
    const total = copiesInPlay(game);
    game.grantAugment(me, augment);
    const [gold, left] = [me.gold, game.pool.left(unit)];
    const index = me.bench.findIndex((one) => one?.id === hero);
    assert.ok(game.sell(me, { area: "bench", index }));
    assert.equal(me.gold - gold, R.sellValue(unitDef(unit).cost, 1));
    assert.equal(game.pool.left(unit), left + 1);
    assert.equal(copiesInPlay(game), total);
  });
}

test("copies from an orb, the carousel and another augment come as the hero", () => {
  const { game, me } = lab();
  game.grantAugment(me, "raging-tide");
  const count = () => owned(me).filter(({ id }) => id === "zima-tide").length;
  assert.equal(count(), 1);
  game.pool.take("zima");
  me.orbs.push({ uid: uid++, tier: "common", loot: { kind: "unit", id: "zima" }, hex: { col: 0, row: 0 } });
  assert.ok(game.openOrb(me, me.orbs[0].uid));
  assert.equal(count(), 2);
  assert.ok(!owned(me).some(({ id }) => id === "zima"));
  me.bench.fill(null);
  game.pool.take("zima");
  const option = { uid: uid++, unitId: "zima", component: "attack", takenBy: null };
  (game as unknown as { takeOption(player: Player, one: typeof option): void }).takeOption(me, option);
  assert.equal(count(), 1);
});

test("a hero gives back what it may no longer hold", () => {
  const { game, me } = lab();
  const emblem = { uid: uid++, parts: emblemParts("caster") };
  const skadi = hold(game, me, "skadi", 1, [emblem], "board");
  game.grantAugment(me, "corrupting-heart");
  assert.equal(skadi.id, "skadi-heart");
  assert.deepEqual(skadi.items, []);
  assert.ok(me.items.includes(emblem));
});

test("a hero taken in the middle of a fight joins the next one", () => {
  const { game, me } = lab();
  hold(game, me, "zima", 1, [], "board");
  while (game.phase !== "combat") game.skipPhase();
  const { fight } = game.matchOf(me.id)!.match;
  const mine = () => game.matchOf(me.id)!.match.fight.fighters.filter(({ defId }) => baseOf(defId) === "zima").map(({ defId }) => defId);
  game.tick(0.1);
  game.grantAugment(me, "raging-tide");
  for (let step = 0; step < 20; step++) game.tick(0.1);
  assert.ok(game.matchOf(me.id)!.match.fight === fight && mine().includes("zima") && !mine().includes("zima-tide"));
  assert.ok(ids(me).every((id) => id !== "zima"));
  do game.skipPhase();
  while (game.phase !== "combat");
  assert.ok(mine().includes("zima-tide") && !mine().includes("zima"));
});

test("with a full bench the augment's copy is paid for, or merges", () => {
  for (const pair of [false, true]) {
    const { game, me } = lab();
    const team = UNITS.filter(({ id }) => id !== "zima").slice(0, R.BENCH_SIZE - (pair ? 2 : 0));
    for (const { id } of team) hold(game, me, id);
    if (pair) for (let copy = 0; copy < 2; copy++) hold(game, me, "zima");
    const [gold, total] = [me.gold, copiesInPlay(game)];
    game.grantAugment(me, "raging-tide");
    assert.equal(me.gold - gold, pair ? 0 : 1);
    assert.deepEqual(owned(me).filter(({ id }) => id === "zima-tide").map(({ star }) => star), pair ? [2] : []);
    assert.equal(copiesInPlay(game), total);
  }
});

test("a bot stands by its hero", () => {
  const { game, me } = lab();
  me.bot = true;
  me.level = 3;
  for (const id of ["specter", "gravel", "crownslayer"]) hold(game, me, id, 2, [], "board");
  game.grantAugment(me, "raging-tide");
  const rng = new Rng(3);
  const hero = () => owned(me).filter(({ id }) => id === "zima-tide");
  stock(game, me, "zima");
  playBotAction(game, me, rng);
  assert.equal(hero().length, 2, "it buys the copy first");
  for (let action = 0; action < 300; action++) {
    me.gold = 0;
    me.lmd = 0;
    playBotAction(game, me, rng);
    assert.equal(hero().length, 2);
  }
  assert.ok(me.board.some((unit) => unit?.id === "zima-tide"));
});

test("a bot fields its best hero and keeps the spare copies off a full board", () => {
  const { game, me } = lab();
  me.bot = true;
  me.level = 4;
  for (const id of ["specter", "gravel", "crownslayer"]) hold(game, me, id, 2, [], "board");
  game.grantAugment(me, "raging-tide");
  const first = owned(me).find(({ id }) => id === "zima-tide")!;
  const rng = new Rng(3);
  const act = (actions: number) => {
    for (let action = 0; action < actions; action++) {
      me.gold = me.lmd = 0;
      playBotAction(game, me, rng);
    }
  };
  const fielded = () => me.board.flatMap((unit) => unit ?? []);
  act(100);
  assert.ok(fielded().includes(first));
  hold(game, me, "zima-tide");
  act(200);
  assert.deepEqual(fielded().map(({ id }) => id).sort(), ["crownslayer", "gravel", "specter", "zima-tide"]);
  const better = hold(game, me, "zima-tide", 2);
  act(200);
  assert.ok(fielded().includes(better));
  assert.deepEqual(fielded().map(({ id }) => id).sort(), ["crownslayer", "gravel", "specter", "zima-tide"], "in place of the weaker one");
});

test("twenty matches of bots with heroes play to the end, and the pool stays whole", () => {
  for (let seed = 1; seed <= 20; seed++) {
    const game = new Game(seed, { human: false });
    let given = false;
    for (let round = 0; round < 80 && game.phase !== "over"; round++) {
      if (!given && game.stage === 2) {
        given = true;
        for (const [index, player] of game.living().entries()) game.grantAugment(player, HEROES[index % 3][0]);
      }
      game.skipRound();
      assert.equal(copiesInPlay(game), FULL_POOL, `seed ${seed}, ${game.stage}-${game.round}`);
    }
    assert.equal(game.phase, "over");
  }
});

// ---- W becomes Wiš'adel ------------------------------------------------------

const settle = (game: Game) => (game as unknown as { combineAll(player: Player): void }).combineAll(game.players[0]);
const evolved = (player: Player) => owned(player).filter(({ id }) => id === "wisadel");
/** A W with a count, out of the pool. */
function w(game: Game, player: Player, star: number, takedowns: number, area: "board" | "bench" = "bench"): OwnedUnit {
  const unit = hold(game, player, "w", star, [], area);
  unit.takedowns = takedowns;
  return unit;
}

test("takedowns count for W, in every kind of fight, and for no one else", () => {
  const { game, me, rival } = lab();
  const mine = hold(game, me, "w", 1, [], "board");
  const other = hold(game, me, "zima", 1, [], "board");
  const theirs = hold(game, rival, "w", 1, [], "board");
  const team = (units: OwnedUnit[]) => units.map((unit, tile) => ({ uid: unit.uid, defId: unit.id, star: 1, tile, items: [] }));
  const settled = (ghost: boolean, away: number | null) => {
    const fight = new Fight(team([mine, other]), team([theirs]), 1);
    for (const fighter of fight.fighters) fighter.defeats = 3;
    fight.result = { winner: 0, survivors: [2, 0] };
    const inside = game as unknown as { entered: Map<number, number>; settleMatch(match: Match): void };
    inside.entered = new Map(game.players.map(({ id, health }) => [id, health]));
    inside.settleMatch({ home: me.id, away, ghost, fight, drops: new Map(), damage: null, endedAt: 0 });
  };
  settled(false, null);
  assert.deepEqual([mine.takedowns, other.takedowns, theirs.takedowns], [3, undefined, undefined]);
  settled(true, rival.id);
  assert.deepEqual([mine.takedowns, theirs.takedowns], [6, undefined], "a copied board earns nothing");
  settled(false, rival.id);
  assert.deepEqual([mine.takedowns, other.takedowns, theirs.takedowns], [9, undefined, 3]);
});

test("copies add up what they have counted", () => {
  const { game, me } = lab();
  for (const count of [4, 5, 6]) w(game, me, 1, count);
  settle(game);
  assert.deepEqual(owned(me).map(({ id, star, takedowns }) => [id, star, takedowns]), [["w", 2, 15]]);
});

test("W turns with 3 stars and enough takedowns, and keeps her place and items", () => {
  const { game, me } = lab();
  const blade = { uid: uid++, parts: ["attack", "attack"] as Item["parts"] };
  const unit = w(game, me, 3, R.TAKEDOWNS - 1, "board");
  unit.items = [blade];
  settle(game);
  assert.equal(unit.id, "w");
  unit.takedowns = R.TAKEDOWNS;
  settle(game);
  assert.deepEqual([unit.id, unit.star, unit.items, me.board.indexOf(unit)], ["wisadel", 2, [blade], me.board.findIndex(Boolean)]);
});

test("enough takedowns wait for the third star", () => {
  const { game, me } = lab();
  w(game, me, 2, 30);
  settle(game);
  assert.deepEqual(ids(me), ["w"]);
  w(game, me, 2, 0);
  w(game, me, 2, 0);
  settle(game);
  assert.deepEqual(owned(me).map(({ id, star }) => [id, star]), [["wisadel", 2]]);
});

test("a count reached in a fight turns her as planning begins, and only once", () => {
  for (const area of ["board", "bench"] as const) {
    const { game, me } = lab();
    const unit = w(game, me, 3, 0, area);
    while (game.phase !== "combat") game.skipPhase();
    unit.takedowns = R.TAKEDOWNS;
    if (area === "board") {
      settle(game);
      assert.equal(unit.id, "w", "a fielded unit waits while the fight is on");
    }
    do game.skipPhase();
    while ((game.phase as string) !== "planning");
    assert.deepEqual([unit.id, unit.star], ["wisadel", 2], area);
    for (let phase = 0; phase < 6; phase++) game.skipPhase();
    assert.deepEqual([evolved(me).length, unit.id, unit.star], [1, "wisadel", 2]);
  }
});

test("Wiš'adel never merges, and is no copy of W", () => {
  const { game, me } = lab();
  w(game, me, 3, R.TAKEDOWNS);
  settle(game);
  assert.equal(game.owned(me, "w"), 0);
  assert.equal(game.makes(me, "w"), null);
  w(game, me, 2, 0);
  w(game, me, 2, 0);
  settle(game);
  assert.deepEqual(ids(me), ["w", "w", "wisadel"]);
  assert.equal(game.owned(me, "w"), 2);
  assert.equal(game.makes(me, "w"), null);
  hold(game, me, "w");
  hold(game, me, "w");
  assert.equal(game.makes(me, "w"), 3);
  assert.equal(game.canSetStar(me, evolved(me)[0].uid, 3), false);
});

test("there is one Wiš'adel at a time, and another W waits until she is sold", () => {
  const { game, me } = lab();
  w(game, me, 3, R.TAKEDOWNS);
  settle(game);
  const next = w(game, me, 3, R.TAKEDOWNS + 5);
  settle(game);
  assert.equal(next.id, "w");
  assert.ok(game.sell(me, { area: "bench", index: me.bench.findIndex((unit) => unit?.id === "wisadel") }));
  assert.equal(next.id, "wisadel");
});

test("she sells for what W's nine copies cost, and they return", () => {
  const { game, me } = lab();
  const [total, left] = [copiesInPlay(game), game.pool.left("w")];
  w(game, me, 3, R.TAKEDOWNS);
  settle(game);
  assert.deepEqual(worthOf(evolved(me)[0]), { gold: 9, copies: 9 });
  assert.equal(copiesInPlay(game), total);
  const { gold } = me;
  game.sell(me, { area: "bench", index: 0 });
  assert.equal(me.gold - gold, 9);
  assert.equal(game.pool.left("w"), left);
  w(game, me, 3, R.TAKEDOWNS);
  settle(game);
  (game as unknown as { eliminate(player: Player): void }).eliminate(me);
  assert.equal(game.pool.left("w"), left);
  assert.equal(copiesInPlay(game), total);
});

test("beside W she counts once for their traits", () => {
  const tier = (team: string[]) => countTraits(team).filter(({ def }) => ["kazdel", "bombardier"].includes(def.id)).map(({ count }) => count);
  assert.deepEqual(tier(["w", "wisadel"]), [1, 1]);
});

test("no shop, augment or market ever has her", () => {
  const rng = new Rng(2);
  for (let draw = 0; draw < 5000; draw++) {
    const pool = new Pool();
    assert.notEqual(pool.drawCost(5, rng), "wisadel");
  }
  const { game, me } = lab();
  for (let time = 0; time < 40; time++) game.grantAugment(me, "star-hires");
  assert.ok(!ids(me).includes("wisadel"));
  for (let seed = 0; seed < 5000; seed++) {
    const { wares } = layOut(3, 10, new Pool(), new Rng(seed), () => 0);
    assert.ok(!wares.some((ware) => ware.kind === "unit" && ware.id === "wisadel"));
  }
});

test("what a browser is told of her is what she was a moment ago", () => {
  const { game, me } = lab();
  w(game, me, 3, R.TAKEDOWNS);
  const before = holdingsOf(me);
  assert.deepEqual(turned(before, me), []);
  settle(game);
  assert.deepEqual(turned(before, me), [{ uid: evolved(me)[0].uid, spot: { area: "bench", index: 0 }, form: "w", was: 3, star: 2, from: [] }]);
  assert.deepEqual(raised(before, me), []);
  assert.deepEqual(turned(holdingsOf(me), me), []);
});

test("her panel says how many takedowns are left, and what else is missing", () => {
  const text = (id: string, star: number, takedowns?: number) => takedownText({ id, star, takedowns });
  assert.equal(text("w", 1), "0 of 15 takedowns. At 3 stars she becomes Wiš'adel.");
  assert.equal(text("w", 2, 12), "12 of 15 takedowns. At 3 stars she becomes Wiš'adel.");
  assert.equal(text("w", 3, 12), "12 of 15 takedowns until she becomes Wiš'adel.");
  assert.equal(text("w", 2, 31), "15 of 15 takedowns. At 3 stars she becomes Wiš'adel.");
  const having = { board: [unitOf("wisadel", 2)], bench: [null] };
  assert.equal(takedownText({ id: "w", star: 1, takedowns: 3 }, having), "3 of 15 takedowns. There is one Wiš'adel at a time.");
  assert.equal(takedownText({ id: "w", star: 3, takedowns: 20 }, having), "15 of 15 takedowns. There is one Wiš'adel at a time.");
  assert.equal(text("wisadel", 2, 31), null);
  assert.equal(text("zima", 3, 31), null);
});

test("copies that complete W as she turns are seen going into her", () => {
  const { game, me } = lab();
  const first = w(game, me, 2, 30);
  w(game, me, 2, 0);
  w(game, me, 2, 0);
  const before = holdingsOf(me);
  settle(game);
  assert.deepEqual(turned(before, me), [{ uid: first.uid, spot: { area: "bench", index: 0 }, form: "w", was: 2, star: 2, from: [{ area: "bench", index: 1 }, { area: "bench", index: 2 }] }]);
});
