import assert from "node:assert/strict";
import { test } from "node:test";
import { registerHooks } from "node:module";
import { Game, type Player } from "../lib/game/game.ts";
import { CORE, itemName, type Item } from "../lib/game/items.ts";
import { moduleById } from "../lib/game/modules.ts";

const spot = { area: "bench", index: 0 } as const;
const parts = (text: string) => text.split("+") as Item["parts"];
const names = (items: readonly Item[]) => items.map((item) => item.parts.join("+"));

/** A player with one unit on the bench. Items are named by their parts and numbered from 1 on the unit and from 11 on the item bench. */
function scene(worn: string[], loose: string[], id = "zima") {
  const game = new Game(3, { human: false });
  const me = game.players[0];
  me.board.fill(null);
  me.bench.fill(null);
  me.bench[0] = { uid: 90_000, id, star: 1, items: worn.map((text, index) => ({ uid: index + 1, parts: parts(text) })) };
  me.items = loose.map((text, index) => ({ uid: index + 11, parts: parts(text) }));
  const makes = (onto: Parameters<Game["outcomes"]>[2], held = 11) => game.outcomes(me, held, onto).map(({ from, made }) => [from, made.parts.join("+")]);
  return { game, me, unit: me.bench[0], makes };
}

test("a core charges a Mark I on the item bench, whichever is dragged, where the other lay", () => {
  for (const loose of [[CORE, "sp", "attack"], ["attack", "sp", CORE]]) {
    const { game, me, makes } = scene([], loose);
    assert.deepEqual(makes({ item: 13 }), [[13, "core+attack"]]);
    assert.ok(game.join(me, 11, 13));
    assert.deepEqual(names(me.items), ["sp", "core+attack"]);
    assert.equal(me.items[1].uid, 13);
  }
});

test("a core does nothing else, and no unit wears one", () => {
  const { game, me } = scene([], [CORE, "attack+arts", "core+sp", "kingpin", CORE, "final-aria"]);
  const before = structuredClone(me.items);
  for (const onto of [11, 12, 13, 14, 15, 16]) assert.ok(!game.join(me, 11, onto), `${onto}`);
  for (const held of [11, 13]) assert.ok(!game.canEquip(me, held, spot) && !game.equip(me, held, spot), `${held}`);
  assert.deepEqual(me.items, before);
});

test("a charged module fuses into the place of a Mark II, also when every slot is full", () => {
  const { game, me, unit, makes } = scene(["armor+armor", "attack+arts", "health+health"], ["core+crit"]);
  assert.deepEqual(makes(spot), [[2, "final-aria"]]);
  assert.equal(itemName(game.outcomes(me, 11, spot)[0].made), "Final Aria");
  assert.deepEqual(names(unit.items), ["armor+armor", "attack+arts", "health+health"], "looking changes nothing");
  assert.ok(game.equip(me, 11, spot));
  assert.deepEqual([names(unit.items), names(me.items)], [["armor+armor", "final-aria", "health+health"], []]);
});

test("a repeat never fuses", () => {
  for (const worn of ["attack+arts", "attack+attack"]) {
    const { game, me, unit, makes } = scene([worn], ["core+attack"]);
    assert.deepEqual(makes(spot), []);
    assert.ok(!game.canEquip(me, 11, spot) && !game.equip(me, 11, spot));
    assert.deepEqual([names(unit.items), names(me.items)], [[worn], ["core+attack"]]);
  }
});

test("with two that fit, only a choice fuses", () => {
  const { game, me, unit, makes } = scene(["attack+arts", "attack+sp"], ["core+crit"]);
  assert.deepEqual(makes(spot), [[1, "final-aria"], [2, "final-aria"]]);
  assert.ok(game.canEquip(me, 11, spot));
  assert.ok(!game.equip(me, 11, spot), "it does not guess");
  for (const wrong of [3, 11]) assert.ok(!game.equip(me, 11, spot, wrong));
  assert.ok(game.equip(me, 11, spot, 2));
  assert.deepEqual([names(unit.items), names(me.items)], [["attack+arts", "final-aria"], []]);
  assert.equal(scene(["attack+arts", "arts+attack"], ["core+crit"]).makes(spot).length, 1, "two alike are no choice");
});

test("a unit has at most one Mark III", () => {
  const { game, me } = scene(["final-aria", "attack+arts"], ["core+crit", "prism-cannon"]);
  for (const held of [11, 12]) assert.ok(!game.canEquip(me, held, spot) && !game.equip(me, held, spot), `${held}`);
  const free = scene([], ["prism-cannon"]);
  assert.ok(free.game.equip(free.me, 11, spot));
});

test("a charged module fuses with a Mark II on the item bench, whichever is dragged", () => {
  for (const loose of [["core+crit", "attack+arts"], ["attack+arts", "core+crit"]]) {
    const { game, me } = scene([], loose);
    assert.ok(game.join(me, 11, 12));
    assert.deepEqual(names(me.items), ["final-aria"]);
  }
});

test("plain Mark I still combine on a unit and on the item bench", () => {
  const { game, me, unit, makes } = scene(["attack"], ["arts", "attack+arts"]);
  assert.deepEqual(makes(spot), [[1, "attack+arts"]]);
  assert.deepEqual(makes(spot, 12), [], "a Mark II goes beside it");
  assert.deepEqual(makes({ area: "bench", index: 1 }), []);
  assert.ok(game.equip(me, 11, spot));
  assert.deepEqual(names(unit.items), ["attack+arts"]);
});

test("copies that merge keep one Mark III, and the others are not lost", () => {
  const { game, me } = scene([], [], "zima");
  me.items = [];
  assert.ok(game.pool.take("zima", 3));
  const copy = (uid: number, text: string) => ({ uid: 90_000 + uid, id: "zima", star: 1, items: [{ uid, parts: parts(text) }] });
  me.bench[0] = copy(1, "final-aria");
  me.bench[1] = copy(2, "prism-cannon");
  me.gold = 50;
  me.shop[0] = "zima";
  assert.ok(game.buy(me, 0));
  const merged = [...me.bench, ...me.board].filter((unit) => unit?.id === "zima");
  assert.deepEqual([merged.length, merged[0]!.star], [1, 2]);
  assert.equal(merged[0]!.items.length, 1);
  assert.deepEqual([...names(merged[0]!.items), ...names(me.items)].sort(), ["final-aria", "prism-cannon"]);
});

test("a remover and Salvage Yard leave a Mark III whole", () => {
  const strip = scene(["final-aria"], []);
  strip.me.removers = 1;
  assert.ok(strip.game.strip(strip.me, spot));
  assert.deepEqual(names(strip.me.items), ["final-aria"]);
  const { game, me } = scene(["final-aria", "attack+arts"], []);
  me.augments = [{ id: "salvage-yard", count: 0 }];
  assert.ok(game.sell(me, spot));
  assert.deepEqual(names(me.items), ["final-aria", "attack", "arts"]);
});

test("fusing in a fight counts at once", () => {
  const game = new Game(5, { human: false });
  const me = game.players[0];
  me.board.fill(null);
  me.bench.fill(null);
  me.board[3] = { uid: 90_000, id: "zima", star: 3, items: [{ uid: 1, parts: ["attack", "arts"] }] };
  while (game.phase !== "combat") game.skipPhase();
  me.items = [{ uid: 11, parts: [CORE, "crit"] }];
  assert.ok(game.equip(me, 11, { area: "board", index: 3 }));
  const { match, side } = game.matchOf(0)!;
  const fighter = match.fight.fighters.find((one) => one.side === side && one.uid === 90_000)!;
  assert.deepEqual(names(fighter.items), ["final-aria"]);
  assert.equal(fighter.modules.attackSp, moduleById("final-aria").power.attackSp);
});

test("making a Mark II counts for augments, but charging and fusing do not", () => {
  const { game, me } = scene(["attack+arts"], [CORE, "crit", "sp", "sp"]);
  me.augments = [{ id: "workshop-habit", count: 0 }];
  me.rerolls = 0;
  assert.ok(game.join(me, 11, 12));
  assert.ok(game.equip(me, 12, spot));
  assert.equal(me.rerolls, 0);
  assert.ok(game.join(me, 13, 14));
  assert.equal(me.rerolls, 2);
});

test("everyone gets one core at 4-7 and one at 6-7, whether they win or not", () => {
  const cores = (me: Player) =>
    [...me.items, ...me.orbs.flatMap(({ loot }) => (loot.kind === "component" ? [{ uid: 0, parts: [loot.id] as Item["parts"] }] : []))].filter((item) => item.parts[0] === CORE).length;
  for (const seed of [1, 2]) {
    const game = new Game(seed, { human: false });
    const seen: string[] = [];
    const over = () => game.phase === "over";
    while (game.phase !== "over" && game.stage < 7) {
      const at = `${game.stage}-${game.round}`;
      // Bots may use theirs, so each round starts without.
      for (const player of game.players) {
        player.items = player.items.filter((item) => item.parts[0] !== CORE);
        player.health = Math.max(player.health, 60);
        // One of them always loses.
        if (player.id === 0) player.board.fill(null);
      }
      while (`${game.stage}-${game.round}` === at && game.phase !== "combat" && !over()) game.skipPhase();
      if (game.phase !== "combat") continue;
      const before = game.players.map(cores);
      game.skipPhase();
      const got = game.players.map((player, index) => cores(player) - before[index]);
      if (got.some(Boolean)) {
        seen.push(at);
        assert.deepEqual(got, game.players.map(({ alive }) => Number(alive)), `${at}, seed ${seed}`);
      }
      while (`${game.stage}-${game.round}` === at && !over()) game.skipPhase();
    }
    assert.deepEqual(seen, ["4-7", "6-7"], `seed ${seed}`);
  }
});

test("a core comes on top of the round's other loot", () => {
  const game = new Game(4, { human: false });
  while (!(game.stage === 4 && game.round === 7 && game.phase === "combat")) {
    for (const player of game.players) player.health = 60;
    game.skipPhase();
  }
  for (const { drops } of game.matches)
    assert.deepEqual([...drops.values()].flat().sort(), ["component", "component", "core", "gold", "unit"]);
});

// ---- Fusing by hand -----------------------------------------------------------------

// The interface names its files as the bundler reads them.
registerHooks({
  resolve: (specifier, context, next) => {
    const file = specifier.startsWith("@/") ? new URL(`../${specifier.slice(2)}`, import.meta.url).href : specifier;
    const bare = (specifier.startsWith("@/") || /^\.\.?\//.test(specifier)) && !/\.\w+$/.test(specifier);
    return next(bare ? `${file}.ts` : file, context);
  },
});
const { Session } = await import("../app/play/session.ts");

/** Holds a charged module over a unit with these and lets go of it. */
function dropped(worn: string[]) {
  const { game, me } = scene(worn, [[CORE, "crit"].join("+")]);
  const session = new Session(game);
  const [item] = me.items;
  session.startDrag({ kind: "item", itemUid: item.uid, x: 0, y: 0 });
  session.aim(spot, { x: 0, y: 0, right: false });
  const shown = session.preview?.items ?? [];
  session.drop(spot);
  const unit = () => game.unitAt(me, spot);
  return { game, me, session, item, shown, unit };
}

test("a charged module that fits two Mark II asks which one it uses up", () => {
  const { me, session, item, shown, unit } = dropped(["attack+arts", "armor+health"]);
  assert.deepEqual(names(shown), ["final-aria", "command-relay"].filter((id) => names(shown).includes(id)));
  assert.equal(shown.length, 2);
  assert.equal(session.preview, null);
  assert.deepEqual(session.fusing?.options.map(({ made }) => made), shown);
  assert.deepEqual(me.items, [item], "nothing is used yet");
  assert.deepEqual(names(unit()!.items), ["attack+arts", "armor+health"]);
  const [, second] = session.fusing!.options;
  session.fuse(second.from);
  assert.equal(session.fusing, null);
  assert.deepEqual(me.items, []);
  assert.deepEqual(names(unit()!.items), ["attack+arts", names([second.made])[0]]);
});

test("a charged module that fits one Mark II fuses at once", () => {
  const { me, session, shown, unit } = dropped(["attack+arts", "attack+attack"]);
  assert.deepEqual(names(shown), ["final-aria"]);
  assert.equal(session.fusing, null);
  assert.deepEqual(me.items, []);
  assert.deepEqual(names(unit()!.items), ["final-aria", "attack+attack"]);
});

test("the question goes, and the charged module stays, once it is called off or its unit is gone", () => {
  const left: Record<string, (one: ReturnType<typeof dropped>) => void> = {
    "called off": ({ session }) => session.fuse(null),
    sold: ({ game, me }) => assert.ok(game.sell(me, spot)),
    moved: ({ game, me }) => assert.ok(game.move(me, spot, { area: "bench", index: 7 })),
    "a fight begins": ({ game }) => { while (game.phase !== "combat") game.skipPhase(); },
  };
  for (const [name, leave] of Object.entries(left)) {
    const one = dropped(["attack+arts", "armor+health"]);
    assert.ok(one.session.fusing, name);
    leave(one);
    assert.equal(one.session.fusing, null, name);
    assert.ok(one.me.items.includes(one.item), name);
    const before = JSON.stringify(one.me.items);
    one.session.fuse(1);
    assert.equal(JSON.stringify(one.me.items), before, `${name}, answered too late`);
  }
});
