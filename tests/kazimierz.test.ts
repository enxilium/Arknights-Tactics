import assert from "node:assert/strict";
import { test } from "node:test";
import { CHOICES } from "../lib/game/choices.ts";
import { Fight, type Entrant } from "../lib/game/combat.ts";
import { Game, type Player } from "../lib/game/game.ts";
import { GLORY_TO_WIN, gloryAfter } from "../lib/game/glory.ts";
import { Pool } from "../lib/game/pool.ts";
import * as R from "../lib/game/rules.ts";
import { TRAITS, UNITS, unitDef, type UnitDef } from "../lib/game/set.ts";
import { describeSkill, finaleOf, scaling, skillNumbers, SKILLS } from "../lib/game/skills.ts";
import { tallyOf } from "../lib/game/tally.ts";
import { activeTrait } from "../lib/game/traits.ts";

const KNIGHTS = UNITS.filter(({ traits }) => traits.includes("kazimierz")).map(({ id }) => id);
const FOES = ["damazti", "waaifu", "exusiai"];
const near = (actual: number, expected: number, what = "") =>
  assert.ok(Math.abs(actual - expected) <= Math.max(1e-6, Math.abs(expected) * 0.01), `${what} ${actual} is not ${expected}`);
/** This knight first, with another to make two. */
const pair = (id: string) => [id, KNIGHTS.find((other) => other !== id)!];

const team = (ids: string[], start: number, glory = 0): Entrant[] =>
  ids.map((defId, index) => ({ uid: start + index, defId, star: 1, items: [], glory, tile: index }));

/** Nobody acts by themselves, and the enemies do not fall. */
function still(ids: string[], glory: number) {
  const fight = new Fight(team(ids, 0, glory), team(FOES, 50), 3);
  for (const one of fight.fighters) {
    one.stunned = 99;
    if (one.side) one.hp = one.maxHp = 1e6;
  }
  fight.step();
  return { fight, mine: fight.fighters.filter(({ side }) => side === 0) };
}

/** A player in a quiet game with these units, about to fight another player. */
function match(count: number, health = 100) {
  const game = new Game(4);
  const field = (player: Player, ids: string[]) => {
    for (const area of [player.board, player.bench])
      for (const [index, unit] of area.entries()) {
        if (unit) game.pool.give(unit.id, R.copiesForStar(unit.star));
        area[index] = null;
      }
    ids.forEach((id, index) => {
      assert.ok(game.pool.take(id));
      player.board[index] = { uid: 500 + player.id * 20 + index, id, star: 1, items: [] };
    });
  };
  while (game.kind !== "pvp") game.skipRound();
  for (const player of game.players) {
    player.bot = false;
    player.level = 10;
    player.health = health;
    field(player, []);
  }
  const [me] = game.players;
  field(me, KNIGHTS.slice(0, count));
  const fight = () => {
    game.skipPhase();
    while (game.phase === "combat") game.skipPhase();
  };
  return { game, me, field, fight };
}

/** A fight that is over, as far as Glory cares. */
const over = (winner: 0 | 1 | null, fighters: { side: number; defId: string; alive: boolean }[]) =>
  ({ result: { winner, survivors: [0, 0] }, fighters: fighters.map((one) => ({ npc: false, ...one })) }) as unknown as Fight;
const level = (count: number) => activeTrait(KNIGHTS.slice(0, count), "kazimierz")!;

test("every skill a knight can have grows with Glory, up to a limit", () => {
  assert.equal(KNIGHTS.length, 7);
  for (const id of KNIGHTS) {
    const own = unitDef(id);
    for (const { code } of CHOICES[id]) {
      const def = { ...own, skill: { ...own.skill, code, numbers: {} } } as UnitDef;
      const growing = Object.entries(SKILLS[code].numbers).filter(([, { glory }]) => glory).map(([key]) => key);
      assert.ok(growing.length, `${id}: ${code}`);
      const [none, some, all, more] = [0, 300, 1e4, 1e5].map((glory) => skillNumbers(def, 1, glory));
      assert.deepEqual(none, skillNumbers(def));
      for (const [key, value] of Object.entries(none)) {
        if (!growing.includes(key)) assert.equal(more[key], value);
        else assert.ok(some[key] > value && some[key] < all[key] && all[key] === more[key], `${code}: ${key}`);
      }
    }
  }
});

test("a number grows with Glory at every star, and whole things are added whole", () => {
  const mlynar = unitDef("mlynar");
  const { pure, targets } = SKILLS.unbrilliantglory.numbers;
  assert.equal(skillNumbers(mlynar, 1, 200).pure, pure.value + 2 * pure.glory!.each);
  // At three stars it is another skill, with numbers of its own.
  const last = finaleOf(mlynar, 3)!.numbers.pure;
  assert.equal(skillNumbers(mlynar, 3, 200).pure, last.value + 2 * last.glory!.each);
  assert.deepEqual([100, 200, 399, 400].map((glory) => skillNumbers(mlynar, 1, glory).targets), [0, 1, 1, 2].map((more) => targets.value + more));
});

test("two knights are needed for their skills to grow", () => {
  assert.equal(still(["ashlock"], 300).mine[0].renown, 0);
  assert.deepEqual(still([...pair("ashlock"), "exusiai"], 300).mine.map(({ renown }) => renown), [300, 300, 0]);
});

test("a knight uses its skill with the Glory its player had as the fight began", () => {
  const [dull, bright] = [0, 400].map((glory) => {
    const { mine: [gravel], fight } = still(pair("gravel"), glory);
    fight.fighters.forEach((one) => (one.stunned = one === gravel ? 0 : 99));
    gravel.sp = gravel.maxSp;
    for (let left = 200; left && !gravel.shield; left--) fight.step();
    return gravel.shield / gravel.maxHp;
  });
  const { value, glory } = SKILLS.ratswarm.numbers.shield;
  near(dull, value / 100, "without Glory");
  near(bright, (value + 4 * glory!.each) / 100, "with Glory");
});

test("the panel marks what grows with Glory, for knights only", () => {
  const gravel = unitDef("gravel");
  const might = { attack: 100, power: 1, star: 1 };
  const marked = (glory?: number) => describeSkill(gravel, { ...might, glory }).filter((piece) => piece.glory).map(({ text }) => text);
  const { shield, atk } = SKILLS.ratswarm.numbers;
  assert.deepEqual(marked(), []);
  assert.deepEqual(marked(0), [`${shield.value}%`, `${atk.value}%`]);
  assert.deepEqual(marked(200), [shield, atk].map(({ value, glory }) => `${value + 2 * glory!.each}%`));
  assert.deepEqual(scaling(gravel, might), []);
  assert.deepEqual(scaling(gravel, { ...might, glory: 200 }).map(({ key, glory }) => [key, glory]), [["shield", shield], ["atk", atk]].map(([key, one]) => {
    const { each, most } = (one as typeof shield).glory!;
    return [key, { adds: 2 * each, each, most }];
  }));
  // What attack and Glory give is told apart.
  const [burst] = scaling(unitDef("nearl"), { ...might, glory: 200 });
  const sun = SKILLS.blazingsun.numbers.burst;
  assert.deepEqual([burst.share, burst.glory!.adds, burst.values[0]], [sun.value, 2 * sun.glory!.each, String(sun.value + 2 * sun.glory!.each)]);
});

test("deaths bring Glory at 2 and 4, and at 4 a win with only knights left brings more", () => {
  const [a, b] = KNIGHTS;
  const fallen = [{ side: 0, defId: "exusiai", alive: false }, { side: 1, defId: "waaifu", alive: false }];
  const knights = [{ side: 0, defId: a, alive: true }, { side: 0, defId: b, alive: true }];
  const friend = { side: 0, defId: "exusiai", alive: true };
  const [two, four] = [level(2), level(4)];
  assert.equal(gloryAfter(10, two, over(0, [...fallen, ...knights]), 0), 10 + 2 * two.numbers.glory);
  assert.equal(gloryAfter(10, two, over(1, [...fallen, ...knights]), 0), 10 + 2 * two.numbers.glory);
  assert.equal(gloryAfter(10, four, over(0, [...fallen, ...knights]), 0), 10 + 2 * four.numbers.glory + four.numbers.additional);
  assert.equal(gloryAfter(10, four, over(0, [...fallen, ...knights, friend]), 0), 10 + 2 * four.numbers.glory);
  assert.equal(gloryAfter(10, four, over(1, [...fallen, ...knights]), 0), 10 + 2 * four.numbers.glory);
});

test("at 6 only wins bring Glory, a twentieth more each", () => {
  const dead = [{ side: 1, defId: "waaifu", alive: false }];
  assert.equal(gloryAfter(400, level(6), over(0, dead), 0), 420);
  assert.equal(gloryAfter(401, level(6), over(0, dead), 0), 422);
  assert.equal(gloryAfter(400, level(6), over(1, dead), 0), 400);
  assert.equal(gloryAfter(400, level(6), over(null, dead), 0), 400);
});

test("Glory comes from fights between players only, stays, and goes into the next fight", () => {
  const { game, me, field, fight } = match(2);
  for (const rival of game.players.slice(1)) field(rival, ["exusiai"]);
  fight();
  const { fight: fought } = game.matchOf(me.id)!.match;
  const deaths = fought.fighters.filter(({ alive }) => !alive).length;
  assert.ok(deaths > 0);
  assert.equal(me.glory, deaths * level(2).numbers.glory);
  assert.ok(game.players.slice(1).every(({ glory }) => glory === 0));
  const { glory } = me;
  field(me, []);
  while (game.kind !== "npc") game.skipRound();
  assert.equal(me.glory, glory);
  field(me, KNIGHTS.slice(0, 2));
  game.skipPhase();
  assert.ok(game.matchOf(me.id)!.match.fight.fighters.every((one) => one.side === 1 || one.glory === glory));
  while (game.phase === "combat") game.skipPhase();
  assert.equal(me.glory, glory);
});

test("a win that brings 1000 Glory with six knights ends the match at once", () => {
  const { game, me, fight } = match(6);
  me.glory = GLORY_TO_WIN - 10;
  game.players.slice(1).forEach((player, index) => (player.health = 40 + index * 5));
  fight();
  assert.ok(me.glory >= GLORY_TO_WIN);
  assert.equal(game.champion, me.id);
  assert.deepEqual(game.living(), [me]);
  assert.deepEqual(game.players.slice(1).map(({ place }) => place).sort(), [2, 3, 4, 5, 6, 7, 8]);
  const healths = [...game.players.slice(1)].sort((a, b) => a.place! - b.place!).map(({ health }) => health);
  assert.deepEqual(healths, [...healths].sort((a, b) => b - a));
  game.skipPhase();
  assert.equal(game.phase, "over");
  assert.equal(me.place, 1);
  // Everything the others had is back in the shared pool.
  const mine = me.shop.filter(Boolean).length + [...me.board, ...me.bench].reduce((sum, unit) => sum + (unit ? R.copiesForStar(unit.star) : 0), 0);
  const orbs = me.orbs.filter(({ loot }) => loot.kind === "unit").length;
  const left = game.pool.total() + mine + orbs + (game.carousel?.options ?? []).filter(({ takenBy }) => takenBy === null).length;
  assert.equal(left, new Pool().total());
});

test("1000 Glory decides nothing without a win or without six knights", () => {
  const four = match(4);
  four.me.glory = GLORY_TO_WIN;
  four.fight();
  assert.equal(four.me.record.at(-1)!.outcome, "win");
  assert.equal(four.game.champion, null);
  const lost = match(6);
  lost.me.glory = GLORY_TO_WIN + 50;
  for (const rival of lost.game.players.slice(1)) lost.field(rival, ["exusiai"]);
  lost.game.skipPhase();
  const { match: seat, side } = lost.game.matchOf(lost.me.id)!;
  for (const one of seat.fight.fighters) if (one.side !== side) one.amp = one.hp = one.maxHp = 1e6;
  while (lost.game.phase === "combat") lost.game.skipPhase();
  assert.equal(lost.me.record.at(-1)!.outcome, "loss");
  assert.equal(lost.me.glory, GLORY_TO_WIN + 50);
  assert.equal(lost.game.champion, null);
});

test("of two players who get there together, the one with more Glory wins", () => {
  const { game, me, field, fight } = match(6);
  // Both have empty boards to fight.
  const other = game.players.find((player) => player !== me && !me.recent.includes(player.id))!;
  field(other, KNIGHTS.slice(0, 6));
  me.glory = GLORY_TO_WIN;
  other.glory = GLORY_TO_WIN + 200;
  fight();
  assert.deepEqual([me, other].map((player) => player.record.at(-1)!.outcome), ["win", "win"]);
  assert.equal(game.champion, other.id);
  assert.deepEqual(game.living(), [other]);
});

test("the tally shows the goal once six knights can reach it", () => {
  const { me, field } = match(4);
  me.glory = 320;
  assert.deepEqual(tallyOf(me, "kazimierz"), { name: "Glory", stat: "glory", have: 320, need: undefined });
  field(me, KNIGHTS.slice(0, 6));
  assert.deepEqual(tallyOf(me, "kazimierz"), { name: "Glory", stat: "glory", have: 320, need: GLORY_TO_WIN });
  assert.equal(TRAITS.find(({ id }) => id === "kazimierz")!.tiers.length, 3);
});
