// Doctors that go along when their player looks at someone else's board.
import assert from "node:assert/strict";
import { test } from "node:test";
import { cornersOf, CORNERS, guestPlace, homeOf, placeAt } from "../lib/game/corners.ts";
import { HOME, onPlatform, SHOT } from "../lib/game/doctors.ts";
import { Game, type Orb } from "../lib/game/game.ts";
import { placeOf, toArena } from "../lib/game/hex.ts";
import { UNITS } from "../lib/game/set.ts";

const orb = (uid: number, col: number, row: number): Orb => ({ uid, tier: "common", hex: { col, row }, loot: { kind: "gold", gold: 3 } });

function pass(game: Game, seconds: number): void {
  for (let time = 0; time < seconds; time += 0.05) game.tick(0.05);
}
/** Nobody strolls, so that only who is sent goes anywhere. */
function quiet(seed: number): Game {
  const game = new Game(seed, { human: false });
  for (const player of game.players) player.bot = false;
  return game;
}
const apart = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

test("a Doctor stands on the board it visits, can walk there, and comes back to its own place", () => {
  const game = quiet(3);
  const [me, host] = game.players;
  game.visit(me, host.id);
  assert.equal(me.doctor.host, host.id);
  assert.ok(apart(me.doctor.at, host.doctor.at) > 0.5, "beside whoever lives there");
  assert.deepEqual(me.doctor.at, onPlatform(me.doctor.at));
  game.steer(me, { x: 3, y: 5 });
  pass(game, 3);
  assert.deepEqual([me.doctor.host, me.doctor.at], [host.id, { x: 3, y: 5 }]);
  game.visit(me, me.id);
  assert.deepEqual([me.doctor.host, me.doctor.at, me.doctor.goal], [null, HOME, null]);
});

test("everyone who visits a board has a place of their own, clear of what stands in its corners", () => {
  const game = quiet(3);
  const [host, ...others] = game.players;
  for (const other of others) game.visit(other, host.id);
  const stands = game.players.map(({ doctor }) => doctor.at);
  stands.forEach((a, index) => stands.slice(index + 1).forEach((b) => assert.ok(apart(a, b) > 0.6, `${JSON.stringify([a, b])}`)));
  assert.equal(cornersOf(game.fielded(host)).length, 0);
  assert.ok(stands.some((at) => apart(at, placeAt(CORNERS.right)) < 0.1), "a corner that is free is used");
});

test("a visitor opens neither its own loot nor its host's", () => {
  const game = quiet(3);
  const [me, host] = game.players;
  game.visit(me, host.id);
  me.orbs = [orb(9001, 3, 6)];
  host.orbs = [orb(9002, 3, 6)];
  game.steer(me, placeOf({ col: 3, row: 6 }));
  pass(game, 3);
  assert.deepEqual([me.orbs.length, host.orbs.length], [1, 1]);
});

test("it is back for the end of its own fight, and may leave again once that is seen", () => {
  const game = quiet(4);
  while (game.kind !== "pvp" || game.phase !== "combat") game.skipPhase();
  const { home, away } = game.matches[0];
  const [me, other] = [game.players[home], game.players.find(({ id }) => id !== home && id !== away)!];
  game.visit(me, other.id);
  assert.equal(me.doctor.host, other.id);
  while (!game.fought(home)) game.tick(0.05);
  assert.deepEqual([me.doctor.host, me.doctor.at], [null, homeOf(game.fielded(me))]);
  assert.equal(game.canVisit(me, other.id), false);
  assert.equal(game.visit(me, other.id), false);
  assert.equal(me.doctor.host, null);
  pass(game, SHOT.lands + 0.6);
  assert.equal(game.canVisit(me, other.id), true);
});

test("two who fight each other are on one board already", () => {
  const game = quiet(4);
  while (game.kind !== "pvp" || game.phase !== "planning") game.skipPhase();
  for (const player of game.living()) for (const other of game.living()) if (player.id === (other.id + 1) % 8) game.visit(player, other.id);
  game.skipPhase();
  const { home, away } = game.matches.find(({ ghost }) => !ghost)!;
  const [me, rival] = [game.players[home], game.players[away!]];
  assert.equal(game.visit(me, rival.id), false);
  assert.equal(game.visit(rival, me.id), false);
  for (const match of game.matches) if (match.away !== null && !match.ghost) assert.notEqual(game.players[match.home].doctor.host, match.away);
  // Also for someone who was looking at them as the fight began.
  const next = quiet(4);
  while (next.kind !== "pvp" || next.phase !== "planning") next.skipPhase();
  const [one, two] = [next.players[home], next.players[away!]];
  next.visit(one, two.id);
  next.skipPhase();
  const met = next.matchOf(one.id)!.match;
  assert.ok([met.home, met.away].includes(two.id), "the same seed pairs the same players");
  assert.equal(one.doctor.host, null);
});

test("nobody visits who is out, and nobody stays with them", () => {
  const game = quiet(4);
  const [me, host, third] = game.players;
  while (game.kind !== "pvp" || game.phase !== "combat") game.skipPhase();
  third.alive = false;
  assert.equal(game.visit(me, third.id), false);
  assert.equal(game.visit(third, me.id), false);
  assert.equal(game.visit(me, 99), false);
  const guest = game.players.find(({ id }) => id > 2 && game.matchOf(id))!;
  game.visit(guest, host.id);
  host.health = 0;
  while (game.phase === "combat") game.tick(0.05);
  assert.equal(host.alive, false);
  assert.equal(guest.doctor.host, null);
});

test("the carousel gathers everyone, wherever they were", () => {
  const game = quiet(5);
  while (game.kind !== "carousel") {
    if (game.phase === "planning") game.visit(game.players[0], 1);
    game.skipPhase();
  }
  assert.ok(game.living().every(({ doctor }) => doctor.host === null));
  assert.equal(game.canVisit(game.players[0], 1), false);
});

test("bots look at other boards now and then, and go home for their loot", () => {
  const game = new Game(7, { human: false });
  const away = () => game.players.filter(({ doctor }) => doctor.host !== null);
  let most = 0;
  for (let time = 0; time < 400 && !most; time++) {
    game.timeLeft = 30;
    if (game.phase !== "planning") game.skipPhase();
    pass(game, 0.5);
    most = Math.max(most, away().length);
  }
  assert.ok(most > 0);
  const [bot] = away();
  bot.orbs = [orb(9001, 3, 6)];
  game.timeLeft = 30;
  pass(game, 5);
  assert.equal(bot.orbs.length, 0);
});

test("a visitor never stands in front of an origin's things", () => {
  const team = (...traits: string[]) => traits.flatMap((trait) => UNITS.filter((unit) => unit.traits.includes(trait)).slice(0, 3).map(({ id }) => id));
  for (const traits of [["ursus"], ["karlan"], ["ursus", "kazimierz"], ["ursus", "karlan", "kazimierz"]]) {
    const units = team(...traits);
    assert.ok(cornersOf(units).length, `${traits}`);
    const taken = [homeOf(units)];
    for (let guest = 0; guest < 7; guest++) {
      const at = guestPlace(units, taken);
      if (guest < 4) assert.ok(taken.every((other) => apart(at, other) > 0.6), `${traits}, guest ${guest}`);
      assert.ok(cornersOf(units).every(({ corner }) => apart(at, placeAt(CORNERS[corner])) > 0.6), `${traits}, guest ${guest}`);
      taken.push(at);
    }
  }
});

test("nobody takes the place that whoever lives there comes back to, also with both corners full", () => {
  const units = ["ursus", "karlan"].flatMap((trait) => UNITS.filter((unit) => unit.traits.includes(trait)).slice(0, 3));
  const game = quiet(3);
  const [host, ...others] = game.players;
  host.board.fill(null);
  units.forEach(({ id }, index) => (host.board[index] = { uid: 8000 + index, id, star: 1, items: [] }));
  const home = homeOf(game.fielded(host));
  assert.notDeepEqual(home, HOME);
  game.visit(host, others[0].id);
  for (const other of others.slice(1, 5)) game.visit(other, host.id);
  for (const { doctor } of others.slice(1, 5)) assert.ok(apart(doctor.at, home) > 0.6, JSON.stringify(doctor.at));
});

test("Doctors stand and walk where they like: nothing on the board stops or moves them", () => {
  const game = quiet(3);
  const [host, one, two] = game.players;
  host.board.fill(null);
  for (const guest of [one, two]) game.visit(guest, host.id);
  const chest = placeAt(CORNERS.right);
  for (const guest of [host, one, two]) game.steer(guest, chest);
  pass(game, 8);
  UNITS.filter((unit) => unit.traits.includes("ursus")).slice(0, 3).forEach(({ id }, index) => (host.board[index] = { uid: 8000 + index, id, star: 1, items: [] }));
  assert.equal(cornersOf(game.fielded(host))[0].corner, "right");
  pass(game, 5);
  for (const { doctor } of [host, one, two]) assert.deepEqual([doctor.at, doctor.goal], [chest, null], "beside each other, on the chest");
  const tile = placeOf(toArena(0, 0));
  game.steer(one, tile);
  pass(game, 5);
  assert.deepEqual(one.doctor.at, tile, "on a unit");
});
