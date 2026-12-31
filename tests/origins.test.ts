import assert from "node:assert/strict";
import { test } from "node:test";
import { Fight, STEP, type Cue, type Entrant, type Fighter } from "../lib/game/combat.ts";
import { Game, type Player } from "../lib/game/game.ts";
import { LENT, lentOf } from "../lib/game/items.ts";
import { plot } from "../lib/game/origins.ts";
import * as R from "../lib/game/rules.ts";
import { TRAITS, UNITS } from "../lib/game/set.ts";
import { describeLent, traitNumbers } from "../lib/game/traits.ts";

const numbersOf = (trait: string, level: number) => traitNumbers(TRAITS.find(({ id }) => id === trait)!, level);
const from = (trait: string, count: number) => {
  const ids = UNITS.filter(({ traits }) => traits.includes(trait)).map(({ id }) => id).slice(0, count);
  assert.equal(ids.length, count, `${trait} has too few units`);
  return ids;
};
const near = (actual: number, expected: number, what = "") =>
  assert.ok(Math.abs(actual - expected) <= Math.max(1e-6, Math.abs(expected) * 0.01), `${what} ${actual} is not ${expected}`);

type Extra = { items?: Record<number, string>; gold?: number; tiles?: Record<number, number> };
const team = (ids: string[], start: number, { items = {}, gold = 0, tiles = {} }: Extra = {}): Entrant[] =>
  ids.map((defId, index) => ({
    uid: start + index, defId, star: 1, gold, tile: tiles[index] ?? (index < 7 ? index : 14 + index),
    items: items[index] ? [{ uid: 900 + index, parts: [items[index]], level: 1 }] : [],
  }));

/** Nobody acts by themselves: tests move the fight on and strike by hand. */
function still(ids: string[], foes = ["damazti", "gravel", "waaifu"], extra: Extra = {}, seed = 3) {
  const fight = new Fight(team(ids, 0, extra), team(foes, 50), seed);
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
  const marks = () => {
    const on = new Set<number>();
    for (const cue of fight.cues as Cue[]) if (cue.kind === "mark") on[cue.on ? "add" : "delete"](cue.target);
    return [...on].sort((a, b) => a - b);
  };
  run(STEP);
  return { fight, mine, enemies, run, strike, marks };
}
const fell = (one: Fighter) => !one.alive;

test("Ursus makes a Despot of the enemy with the most max health, and of the next once it falls", () => {
  const { mine, enemies, strike, marks } = still(from("ursus", 3), ["damazti", "waaifu", "exusiai"]);
  const [first, second] = [...enemies].sort((a, b) => b.maxHp - a.maxHp);
  assert.deepEqual(marks(), [first.id]);
  near(strike(mine[0], first) / strike(mine[0], second), 1 + numbersOf("ursus", 1).more / 100);
  strike(mine[0], first, 1e6);
  assert.deepEqual(marks(), [second.id]);
});

test("every third blow against the Despot burns it at 5, and at 7 it needs more SP", () => {
  const burnt = (count: number) => {
    const { mine, enemies, run, strike } = still(from("ursus", count));
    const [despot] = [...enemies].sort((a, b) => b.maxHp - a.maxHp);
    // Blows count whoever of them strikes.
    strike(mine[0], despot, 10);
    strike(mine[1], despot, 10);
    strike(mine[2], despot, 10);
    const { hp } = despot;
    run(3.2);
    return { lost: hp - despot.hp, sp: despot.maxSp };
  };
  const [three, five, seven] = [3, 5, 7].map(burnt);
  assert.equal(three.lost, 0);
  assert.ok(five.lost > 0);
  assert.equal(five.sp, three.sp);
  near(seven.sp / three.sp, 1 + numbersOf("ursus", 3).sp / 100);
});

test("Kazdel units gain attack and power while the Soul Furnace is empty", () => {
  const { mine } = still([...from("kazdel", 4), "gnosis"]);
  assert.ok(mine.every(({ alive }) => alive));
  const { atk } = numbersOf("kazdel", 2);
  near(mine[0].base.attackBonus - mine[4].base.attackBonus, atk / 100);
  near(mine[0].base.powerBonus - mine[4].base.powerBonus, atk / 100);
});

test("Rhodes Island strengthens the whole team for each different origin", () => {
  const { each } = numbersOf("rhodes", 1);
  const [, plain] = still(["closure", "gnosis", "leizi", "reed"]).mine;
  // Rhodes Island, Karlan and Sui. Reed has no origin, and a second Karlan unit adds none.
  const { mine } = still(["closure", "gnosis", "leizi", "reed", "logos", "cliffheart"]);
  for (const one of mine) near(one.amp, (3 * each) / 100, one.defId);
  near(mine[1].maxHp, plain.maxHp * (1 + (3 * each) / 100));
});

test("Marks of Empathy strengthen their holders by role, more as the fight goes on", () => {
  const ids = ["miksaparato", "exusiai", "lemuen", "damazti"];
  const plain = still(ids);
  const marked = still(ids, undefined, { items: { 0: "empathy", 1: "empathy" } });
  const { guard, might } = numbersOf("laterano", 1);
  near(marked.mine[0].armor - plain.mine[0].armor, guard);
  near(marked.mine[1].base.attackBonus - plain.mine[1].base.attackBonus, might / 100);
  assert.equal(marked.mine[2].attack, plain.mine[2].attack);
  for (let blow = 0; blow < 40; blow++) {
    marked.enemies[0].hp = marked.enemies[0].maxHp;
    marked.strike(marked.mine[1], marked.enemies[0], marked.enemies[0].maxHp / 10);
  }
  marked.run(1);
  near(marked.mine[1].base.attackBonus - plain.mine[1].base.attackBonus, (might / 100) * 2);
});

test("a fallen holder doubles the bonuses of the others at 8 Laterano", () => {
  const ids = from("laterano", 8);
  const tank = ids.indexOf("miksaparato");
  const others = ids.map((_, index) => index).filter((index) => index !== tank).slice(0, 2);
  const { mine, enemies, strike } = still(ids, undefined, { items: { [tank]: "empathy", [others[0]]: "empathy", [others[1]]: "empathy" } });
  const { might, guard } = numbersOf("laterano", 4);
  const [bonus, armor] = [mine[others[1]].base.attackBonus, mine[tank].base.armor];
  mine[others[0]].hp = 1;
  strike(enemies[0], mine[others[0]], 1);
  near(mine[others[1]].base.attackBonus - bonus, might / 100);
  near(mine[tank].base.armor - armor, guard);
});

test("Siracusans are stronger, and the Mob Boss more so for each ally on its target", () => {
  const ids = from("siracusa", 4);
  const n = numbersOf("siracusa", 2);
  const { mine, enemies, strike } = still([...ids, "gnosis"], undefined, { items: { 0: "kingpin", 4: "kingpin" } });
  const [boss, a, b, , outsider] = mine;
  near(boss.amp, n.dmg / 100);
  near(boss.maxHp, still([ids[0]]).mine[0].maxHp * (1 + n.hp / 100));
  const [prey] = enemies;
  prey.hp = prey.maxHp = 1e6;
  for (const one of mine) one.target = -1;
  const alone = strike(boss, prey);
  const plain = strike(outsider, prey);
  a.target = b.target = boss.target = prey.id;
  near(strike(boss, prey) / alone, 1 + (2 * n.focus) / 100);
  near(strike(outsider, prey), plain, "only a Siracusan can be the Mob Boss");
});

test("a second Kingpin comes at 5, and only Siracusans can hold one", () => {
  const { game, me } = match([...from("siracusa", 4), "gnosis"]);
  const kingpins = () => itemsOf(me).filter(({ parts }) => parts[0] === "kingpin");
  assert.equal(kingpins().length, 1);
  assert.ok(!game.equip(me, kingpins()[0].uid, { area: "board", index: 4 }));
  assert.ok(game.equip(me, kingpins()[0].uid, { area: "board", index: 0 }));
  me.bench[0] = { uid: 600, id: from("siracusa", 5)[4], star: 1, items: [] };
  game.move(me, { area: "bench", index: 0 }, { area: "board", index: 5 });
  assert.equal(kingpins().length, 2);
});

test("Supporters lend one buff to anyone", () => {
  const { game, me } = match([...from("supporter", 2), "waaifu"]);
  const [aid, ...more] = itemsOf(me).filter(({ parts }) => parts[0] === "aid");
  assert.equal(more.length, 0);
  assert.ok(game.equip(me, aid.uid, { area: "board", index: 2 }));
});

test("Hunter's Tools do what they say, for anyone", () => {
  const ids = [...from("abyssal", 2), "exusiai", "gnosis"];
  const plain = still(ids);
  const scourge = still(ids, undefined, { items: { 2: "scourge" } });
  near(scourge.strike(scourge.mine[2], scourge.enemies[0]) / plain.strike(plain.mine[2], plain.enemies[0]), 1 + numbersOf("abyssal", 1).harpoon / 100);
  assert.equal(scourge.mine[2].range, plain.mine[2].range + 1);

  const anchor = still(ids, undefined, { items: { 0: "anchor" } });
  anchor.mine[0].hp = 10;
  anchor.strike(anchor.mine[0], anchor.enemies[0], 1e6);
  assert.ok(anchor.mine[0].hp > 100);

  const saw = still(ids, undefined, { items: { 0: "saw" } });
  saw.strike(saw.enemies[0], saw.mine[0], 1e6);
  assert.ok(saw.mine[0].alive);
  saw.run(numbersOf("abyssal", 1).saw - 0.5);
  assert.ok(saw.mine[0].alive);
  saw.run(1);
  assert.ok(fell(saw.mine[0]));

  const staff = still(ids, undefined, { items: { 3: "staff" } });
  const dealt = staff.strike(staff.mine[3], staff.enemies[0], 200, "arts");
  const left = staff.enemies[0].hp;
  staff.run(3.2);
  assert.ok(left - staff.enemies[0].hp >= dealt * 0.15, "it burns");
});

test("Shu's field feeds whoever starts on it", () => {
  assert.deepEqual([plot(3), plot(21), plot(24)], [10, 22, 23]);
  const { mine, run } = still(["shu", "exusiai", "gnosis"], undefined, { tiles: { 0: 3, 1: 10, 2: 11 } });
  for (const one of mine) one.hp = 100;
  run(4);
  assert.ok(mine[1].hp > 100);
  assert.equal(mine[2].hp, 100);
});

// ---- Between fights --------------------------------------------------------------

const itemsOf = (player: Player) => [...player.items, ...[...player.board, ...player.bench].flatMap((unit) => unit?.items ?? [])];
/** A match whose first player fields these. */
function match(ids: string[], seed = 5) {
  const game = new Game(seed);
  const [me] = game.players;
  me.level = 10;
  me.board.fill(null);
  me.bench.fill(null);
  ids.slice(1).forEach((id, index) => (me.board[index + 1] = { uid: 500 + index, id, star: 1, items: [] }));
  me.bench[0] = { uid: 499, id: ids[0], star: 1, items: [] };
  assert.ok(game.move(me, { area: "bench", index: 0 }, { area: "board", index: 0 }));
  return { game, me };
}

test("Laterano lends its marks, and takes them back only as a fight begins", () => {
  const { game, me } = match(from("laterano", 2));
  const marks = () => itemsOf(me).filter(({ parts }) => parts[0] === "empathy");
  assert.equal(marks().length, 2);
  assert.ok(game.equip(me, marks()[0].uid, { area: "board", index: 0 }));
  assert.ok(game.move(me, { area: "board", index: 0 }, { area: "bench", index: 3 }));
  assert.equal(marks().length, 2, "a unit on the move keeps it");
  me.level = 1;
  game.skipPhase();
  assert.equal(marks().length, 0);
});

test("Abyssal Hunters ask for a tool, and remember it", () => {
  const { game, me } = match(from("abyssal", 2));
  const [offer] = me.offers;
  assert.equal(offer.kind, "tool");
  assert.equal(offer.options.length, 4);
  assert.ok(!game.choose(me, offer.uid, "empathy"));
  assert.ok(game.choose(me, offer.uid, "saw"));
  assert.deepEqual([me.offers.length, itemsOf(me).map(({ parts }) => parts[0])], [0, ["saw"]]);
  const third = from("abyssal", 3)[2];
  me.bench[0] = { uid: 600, id: third, star: 1, items: [] };
  game.move(me, { area: "bench", index: 0 }, { area: "board", index: 5 });
  assert.deepEqual(me.offers[0].options, ["scourge", "anchor", "staff"]);
  assert.ok(!game.equip(me, 0, { area: "board", index: 0 }));
});

test("trait items never combine", () => {
  const { game, me } = match(from("laterano", 2));
  game.gainComponent(me, "attack");
  const [mark] = me.items.filter((item) => lentOf(item));
  const attack = me.items.find(({ parts }) => parts[0] === "attack")!;
  const spot = { area: "board", index: 0 } as const;
  game.equip(me, mark.uid, spot);
  assert.deepEqual(game.outcomes(me, attack.uid, spot), []);
  assert.ok(game.equip(me, attack.uid, spot));
  assert.equal(me.board[0]!.items.length, 2);
});

test("Silver Shards can be cashed out or left to grow", () => {
  const { game, me } = match(from("karlan", 3));
  me.shards = R.SHARDS[0].need;
  const collect = () => (game as unknown as { countShards(player: Player): void }).countShards(me);
  collect();
  collect();
  assert.equal(me.offers.length, 1);
  assert.ok(game.choose(me, me.offers[0].uid, "double"));
  assert.deepEqual([me.milestone, me.offers.length, me.shards], [1, 0, R.SHARDS[0].need]);
  me.shards = R.SHARDS[1].need;
  collect();
  const { gold } = me;
  assert.ok(game.choose(me, me.offers[0].uid, "cash"));
  assert.deepEqual([me.gold - gold, me.shards, me.milestone], [R.SHARDS[1].gold, 0, 0]);
  assert.equal(me.items.length, R.SHARDS[1].components);
  me.milestone = R.SHARDS.length - 1;
  me.shards = R.SHARDS.at(-1)!.need;
  collect();
  assert.deepEqual(me.offers[0].options, ["cash"]);
});

test("a lost fight brings Karlan its shards", () => {
  const { game, me } = match(from("karlan", 3));
  while (game.kind !== "pvp") game.skipRound();
  const before = me.shards;
  me.level = 10;
  game.skipPhase();
  while (game.phase === "combat") game.skipPhase();
  const last = me.record.at(-1)!;
  const gained = me.shards - before;
  assert.ok(gained >= (last.outcome === "loss" ? numbersOf("karlan", 1).loss : 0), `${last.outcome} ${gained}`);
});

test("every trait item has a text without gaps", () => {
  for (const { id } of LENT)
    for (const level of [1, 2, 3]) {
      const text = describeLent({ uid: 0, parts: [id], level });
      assert.ok(text && !/[{}]|NaN|undefined/.test(text), `${id}: ${text}`);
    }
});
