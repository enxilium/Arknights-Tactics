import assert from "node:assert/strict";
import { test } from "node:test";
import { across, HOME, onPlatform, ringPlace, touches } from "../lib/game/doctors.ts";
import { Game, type Orb, type Player } from "../lib/game/game.ts";
import { placeOf } from "../lib/game/hex.ts";
import * as R from "../lib/game/rules.ts";

const orb = (uid: number, col: number, row: number): Orb => ({ uid, tier: "common", hex: { col, row }, loot: { kind: "gold", gold: 3 } });

/** Lets a match run, but not past the current phase. */
function pass(game: Game, seconds: number): void {
  for (let time = 0; time < seconds; time += 0.05) game.tick(0.05);
}

function atCarousel(seed: number): { game: Game; me: Player } {
  const game = new Game(seed);
  game.setProtection(true);
  while (game.phase !== "carousel") game.skipPhase();
  return { game, me: game.players[0] };
}

test("a Doctor walks where it is sent and opens only the loot it touches", () => {
  const game = new Game(3);
  const [me] = game.players;
  me.orbs = [orb(9001, 3, 7), orb(9002, 3, 1)];
  const { gold } = me;
  pass(game, 1);
  assert.deepEqual([me.doctor.at, me.gold], [HOME, gold]);
  game.steer(me, placeOf({ col: 6, row: 7 }));
  pass(game, 0.5);
  assert.ok(me.doctor.at.x > HOME.x && me.doctor.at.x < 3, "it takes time to get there");
  pass(game, 2);
  assert.deepEqual(me.doctor.at, placeOf({ col: 6, row: 7 }));
  assert.deepEqual([me.orbs.map(({ uid }) => uid), me.gold], [[9002], gold + 3]);
});

test("it stays on the platform however far away it is sent", () => {
  const game = new Game(3);
  const [me] = game.players;
  game.steer(me, { x: 99, y: -99 });
  pass(game, 5);
  assert.deepEqual(me.doctor.at, onPlatform({ x: 99, y: -99 }));
  assert.ok(me.doctor.at.x < 8 && me.doctor.at.y > -1);
});

test("the player across the board sees it turned half a circle", () => {
  const back = across(across({ x: 1, y: 2 }));
  assert.ok(Math.abs(back.x - 1) < 1e-9 && Math.abs(back.y - 2) < 1e-9);
  assert.ok(across(HOME).x > 6 && Math.abs(across(HOME).y) < 1e-9);
});

test("bots walk to their loot, and have it before they next shop even if time is skipped", () => {
  const game = new Game(3);
  const bot = game.players[1];
  bot.orbs = [orb(9001, 3, 1), orb(9002, 5, 6)];
  pass(game, 0.2);
  assert.equal(bot.orbs.length, 2);
  pass(game, 5);
  assert.equal(bot.orbs.length, 0);
  bot.orbs = [orb(9003, 3, 1)];
  game.skipPhase();
  assert.equal(bot.orbs.length, 0);
});

test("a strolling Doctor does not change the match", () => {
  const play = (rest: number) => {
    const game = new Game(6, { human: false });
    for (const { doctor } of game.players) doctor.rest = rest;
    pass(game, 10);
    return game.players.map(({ gold, shop, doctor }) => ({ gold, shop, strolled: doctor.at.x !== HOME.x }));
  };
  const [still, strolling] = [play(99), play(0)];
  assert.ok(strolling.every(({ strolled }) => strolled) && still.every(({ strolled }) => !strolled));
  const match = (played: typeof still) => played.map(({ gold, shop }) => ({ gold, shop }));
  assert.deepEqual(match(strolling), match(still));
});

test("on the carousel nobody moves before being let go, and the first unit touched is taken", () => {
  const { game, me } = atCarousel(21);
  const { queue, options } = game.carousel!;
  const start = { ...me.doctor.at };
  const target = options[4];
  game.steer(me, { option: target.uid });
  const { release } = queue.find(({ player }) => player === 0)!;
  while (game.elapsed < release - 0.05) game.tick(0.05);
  assert.deepEqual(me.doctor.at, start);
  let before = me.doctor.at;
  while (!game.hasPicked(0) && game.phase === "carousel") {
    game.tick(0.05);
    // Never faster than it can walk.
    assert.ok(Math.hypot(me.doctor.at.x - before.x, me.doctor.at.y - before.y) <= R.WALK_SPEED * 0.05 + 1e-9);
    before = me.doctor.at;
    // Someone else may get there first.
    if (!me.doctor.goal) game.steer(me, { option: options.find(({ takenBy }) => takenBy === null)!.uid });
  }
  const index = options.findIndex(({ takenBy }) => takenBy === 0);
  assert.ok(index >= 0);
  assert.ok(touches(me.doctor, ringPlace(index, options.length, game.carousel!.turned), R.PICK_REACH));
});

test("everyone ends a carousel with one unit, whether or not they walk, and goes home", () => {
  for (const seed of [2, 5, 9]) {
    const { game, me } = atCarousel(seed);
    const { options } = game.carousel!;
    const living = game.living().length;
    for (let time = 0; game.phase === "carousel" && time < 60; time += 0.05) {
      game.tick(0.05);
      if (time > 14 && game.phase === "carousel") assert.equal(options.filter(({ takenBy }) => takenBy !== null).length, living - 1, "bots are done, and I never moved");
    }
    assert.equal(options.filter(({ takenBy }) => takenBy !== null).length, living);
    assert.equal(new Set(options.map(({ takenBy }) => takenBy)).size, living + 1);
    assert.deepEqual(me.doctor.at, HOME);
  }
});
