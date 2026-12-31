import assert from "node:assert/strict";
import test from "node:test";
import { gifts } from "../app/play/haul.ts";
import { landmarksOf } from "../app/play/landmarks.ts";
import { nextReward } from "../app/play/rewards.ts";
import type { Fight } from "../lib/game/combat.ts";
import type { Game } from "../lib/game/game.ts";
import { Rng } from "../lib/game/rng.ts";
import { UNITS } from "../lib/game/set.ts";
import { Mirror } from "../lib/net/mirror.ts";
import type { ToClient, ToServer } from "../lib/net/protocol.ts";
import { Room, type Line } from "../lib/net/room.ts";
import { playAtRandom } from "./net-play.ts";

const TICK = 0.05;

/** How a fight stands, down to the last bit. */
const standing = ({ fighters, result, time }: Fight) => JSON.stringify([time, result, fighters.map(({ hp, shield, sp, hex, items, defeats, damageDealt }) => [hp, shield, sp, hex, items, defeats, damageDealt])]);

/** A room with one browser per seat behind connections that keep order but not pace. */
class Net {
  readonly room: Room;
  readonly rng: Rng;
  now = 0;
  seats: { mirror: Mirror | null; line: Line; key: string; toServer: [number, string][]; toClient: [number, string][]; hidden: boolean }[] = [];
  private delay: [number, number];

  constructor(seed: number, people: number, delay: [number, number]) {
    this.room = new Room("BCDF", { seed: () => seed });
    this.rng = new Rng(seed + 100);
    this.delay = delay;
    for (let index = 0; index < people; index++) this.join(`key-of-person-000${index}`);
    this.run(1);
    this.say(0, { t: "start" });
    this.run(1);
  }

  get game(): Game {
    return this.room.game!;
  }

  join(key: string) {
    const seat = { mirror: null as Mirror | null, key, toServer: [] as [number, string][], toClient: [] as [number, string][], hidden: false, line: null! as Line };
    seat.line = this.room.connect({ send: (text) => void seat.toClient.push([this.later(seat.toClient), text]), close: () => {} });
    seat.toServer.push([this.now, JSON.stringify({ t: "join", name: key.slice(-1), key } satisfies ToServer)]);
    this.seats.push(seat);
    return seat;
  }

  say(index: number, message: ToServer): void {
    const { toServer } = this.seats[index];
    toServer.push([this.later(toServer), JSON.stringify(message)]);
  }

  private later(queue: [number, string][]): number {
    const [least, most] = this.delay;
    return Math.max(queue.at(-1)?.[0] ?? 0, this.now + least + this.rng.next() * (most - least));
  }

  /** Plays on for some seconds. */
  run(seconds: number, each?: () => void): void {
    for (let left = Math.round(seconds / TICK); left > 0; left--) {
      this.now += TICK;
      if (this.now % 20 < TICK) this.seats.forEach((_, index) => this.say(index, { t: "ping" }));
      for (const seat of this.seats) while (seat.toServer[0]?.[0] <= this.now) seat.line.receive(seat.toServer.shift()![1]);
      this.room.tick(TICK);
      for (const seat of this.seats) {
        while (seat.toClient[0]?.[0] <= this.now) {
          const message = JSON.parse(seat.toClient.shift()![1]) as ToClient;
          if (message.t !== "match") continue;
          const index = this.seats.indexOf(seat);
          seat.mirror ??= new Mirror((act) => this.say(index, { t: "act", act }), () => this.now);
          seat.mirror.hear(message);
        }
        if (!seat.hidden) seat.mirror?.tick();
      }
      each?.();
    }
  }
}

/** Bots have teams by then that fight for a while. */
function untilLongFight(net: Net): void {
  while (net.game.stage < 3 || net.game.phase !== "combat" || net.game.kind !== "pvp") net.run(TICK);
}

/** Everything a player may know, as both sides have it. */
function same(net: Net, index: number): void {
  const mirror = net.seats[index].mirror!;
  const { game } = net;
  assert.deepEqual([mirror.stage, mirror.round, mirror.phase, mirror.champion], [game.stage, game.round, game.phase, game.champion]);
  assert.ok(Math.abs(mirror.timeLeft - game.timeLeft) < 0.6, `${mirror.timeLeft} and ${game.timeLeft} left`);
  for (const player of game.players) {
    const { seen, recent, doctor, shop, locked, rerolls, removers, offers, market, lmd, ...open } = JSON.parse(JSON.stringify(player));
    void [seen, recent, doctor];
    const all = player.id === mirror.seat ? { ...open, shop, locked, rerolls, removers, offers, market, lmd } : open;
    const copy = JSON.parse(JSON.stringify(mirror.players[player.id]));
    for (const key of Object.keys(all)) assert.deepEqual(copy[key], all[key], `${player.name}'s ${key} in ${game.stage}-${game.round} ${game.phase}`);
  }
}

function wholeMatch(seed: number, people: number, delay: [number, number]) {
  const net = new Net(seed, people, delay);
  const ended = new Map<string, string>();
  const compared = { fights: 0, states: 0, gear: 0 };
  const done = new Set<string>();
  while (net.game.phase !== "over" || net.now < 30) {
    net.run(TICK, () => {
      const { game } = net;
      const round = `${game.stage}-${game.round}`;
      game.matches.forEach(({ fight, damage }, index) => damage && ended.set(`${round}/${index}`, standing(fight)));
      net.seats.forEach(({ mirror, toClient, toServer, hidden }, seat) => {
        if (!mirror || hidden) return;
        mirror.matches.forEach(({ fight, damage }, index) => {
          const at = `${mirror.stage}-${mirror.round}/${index}`;
          if (!damage || done.has(`${seat}:${at}`)) return;
          done.add(`${seat}:${at}`);
          assert.equal(standing(fight), ended.get(at), `the fight ${at} as seat ${seat} saw it`);
          compared.fights++;
        });
        if (game.phase === "planning" && !toClient.length && !toServer.length && net.now % 1 < TICK) {
          same(net, seat);
          compared.states++;
        }
        if (net.rng.chance(0.06)) {
          const before = mirror.me.items.length;
          playAtRandom(mirror, mirror.me, net.rng);
          if (game.phase === "combat" && before) compared.gear++;
        }
      });
    });
    if (net.now > 4 * 3600) assert.fail("the match does not end");
  }
  net.run(2);
  for (let seat = 0; seat < people; seat++) {
    same(net, seat);
    assert.equal(net.seats[seat].mirror!.drifted, 0);
  }
  return compared;
}

test("three people see the same match as the server, over quick connections", () => {
  const seen = wholeMatch(21, 3, [0.02, 0.09]);
  assert.ok(seen.fights > 150 && seen.states > 300 && seen.gear > 20, JSON.stringify(seen));
});

test("and over bad ones, where items given in a fight arrive too late", () => {
  const seen = wholeMatch(22, 3, [0.05, 0.6]);
  assert.ok(seen.fights > 150 && seen.states > 40, JSON.stringify(seen));
});

test("coming back in the middle of a fight shows that fight", () => {
  const net = new Net(23, 2, [0.02, 0.1]);
  untilLongFight(net);
  net.run(4);
  const { me } = net.seats[1].mirror!;
  net.seats[1].line.gone();
  const again = net.join(net.seats[1].key);
  net.run(0.5);
  assert.deepEqual([again.mirror!.seat, again.mirror!.me.name], [me.id, me.name]);
  const [here, there] = [again.mirror!, net.seats[0].mirror!];
  assert.ok(here.matches.length && here.matches.some(({ fight }) => fight.time > 3));
  here.matches.forEach(({ fight }, index) => assert.ok(Math.abs(fight.time - there.matches[index].fight.time) < 0.11));
  while (net.game.phase === "combat") net.run(TICK);
  net.run(0.5);
  here.matches.forEach(({ fight }, index) => assert.equal(standing(fight), standing(net.game.matches[index].fight)));
});

test("a tab that was hidden shows the present when it returns", () => {
  const net = new Net(24, 1, [0.02, 0.1]);
  const [seat] = net.seats;
  untilLongFight(net);
  net.run(1);
  const old = seat.mirror!.matches.map(({ fight }) => fight);
  seat.hidden = true;
  net.run(6);
  seat.hidden = false;
  net.run(TICK);
  assert.ok(seat.mirror!.matches.some(({ fight }) => !old.includes(fight)), "a fight that was missed is joined, not caught up with");
  seat.hidden = true;
  net.run(90);
  seat.hidden = false;
  net.run(1);
  assert.deepEqual([seat.mirror!.stage, seat.mirror!.round, seat.mirror!.phase], [net.game.stage, net.game.round, net.game.phase]);
  assert.equal(seat.mirror!.drifted, 0);
});

test("a move shows at once, and is taken back when the server refuses", () => {
  const net = new Net(25, 1, [0.1, 0.1]);
  const { mirror } = net.seats[0];
  const from = { area: "board" as const, index: mirror!.me.board.findIndex(Boolean) };
  const { uid } = mirror!.me.board[from.index]!;
  assert.ok(mirror!.move(mirror!.me, from, { area: "board", index: 20 }));
  assert.equal(mirror!.me.board[20]?.uid, uid);
  net.run(0.5);
  assert.deepEqual([mirror!.me.board[20]?.uid, net.game.players[0].board[20]?.uid], [uid, uid]);
  // The server has sold it in the meantime.
  net.game.sell(net.game.players[0], { area: "board", index: 20 });
  assert.ok(mirror!.move(mirror!.me, { area: "board", index: 20 }, { area: "board", index: 5 }));
  net.run(0.5);
  assert.deepEqual(mirror!.me.board, net.game.players[0].board);
  assert.equal(mirror!.me.board[5], null);
});

test("a stone goes where it is put at once, and the server agrees", () => {
  const net = new Net(25, 1, [0.1, 0.1]);
  const [player] = net.game.players;
  const free = player.board.findIndex((unit) => !unit);
  player.board[free] = { uid: 90_001, id: "wang", star: 1, items: [] };
  net.game.version++;
  net.run(0.5);
  const { me, move } = { me: () => net.seats[0].mirror!.me, move: (from: number, to: number) => net.seats[0].mirror!.move(net.seats[0].mirror!.me, { area: "board", index: from }, { area: "board", index: to }) };
  assert.ok(move(10, 50));
  assert.equal(me().stones[0].tile, 50);
  net.run(0.5);
  assert.equal(player.stones[0].tile, 50);
  assert.deepEqual(me().stones, player.stones);
  assert.equal(move(free, 40), false, "a unit stays on its own half");
  assert.equal(move(50, 56), false);
});

test("a fight with stones ends the same in a browser as on the server", () => {
  const net = new Net(25, 2, [0.05, 0.2]);
  for (const player of net.game.players.slice(0, 2)) {
    const free = player.board.findIndex((unit) => !unit);
    player.board[free] = { uid: 90_000 + player.id, id: "wang", star: 1, items: [] };
    player.stones[0].tile = 16;
    player.stones[1].tile = 33;
  }
  net.game.version++;
  for (let guard = 0; net.game.phase !== "combat"; guard++) {
    assert.ok(guard < 200);
    net.run(1);
  }
  net.run(1);
  const own = () => net.game.matchOf(0)!.match.fight;
  const shown = () => net.seats[0].mirror!.matchOf(0)!.match.fight;
  assert.deepEqual(shown().setup.backing, own().setup.backing);
  assert.ok(shown().setup.backing.some(({ stones }) => stones?.white === 16 && stones.black === 33));
  shown().finish();
  own().finish();
  assert.equal(standing(shown()), standing(own()));
});

test("online, a charged module fuses with the Mark II that the player chose", () => {
  const net = new Net(27, 1, [0.1, 0.1]);
  const { mirror } = net.seats[0];
  const me = net.game.players[0];
  const index = me.board.findIndex(Boolean);
  me.board[index]!.items = [{ uid: 70_001, parts: ["attack", "arts"] }, { uid: 70_002, parts: ["attack", "sp"] }];
  me.items = [{ uid: 70_003, parts: ["core", "crit"] }];
  net.run(0.5);
  mirror!.equip(mirror!.me, 70_003, { area: "board", index });
  net.run(0.5);
  assert.equal(mirror!.me.items.length, 1, "the server does not guess");
  mirror!.equip(mirror!.me, 70_003, { area: "board", index }, 70_002);
  net.run(0.5);
  const fused = [["attack", "arts"], ["final-aria"]];
  for (const player of [mirror!.me, me]) assert.deepEqual([player.board[index]!.items.map(({ parts }) => parts), player.items], [fused, []]);
});

test("the Doctor walks at once, and both sides end in the same place", () => {
  const net = new Net(26, 1, [0.1, 0.2]);
  const { mirror } = net.seats[0];
  const start = { ...mirror!.me.doctor.at };
  for (let step = 0; step < 20; step++) {
    mirror!.steer(mirror!.me, { x: 2 + step * 0.1, y: 5 });
    net.run(TICK);
  }
  assert.notDeepEqual(mirror!.me.doctor.at, start);
  net.run(5);
  assert.deepEqual(mirror!.me.doctor, { ...net.game.players[0].doctor, rest: mirror!.me.doctor.rest });
  assert.ok(Math.abs(mirror!.me.doctor.at.x - 3.9) < 1e-9);
});

test("a Doctor visits at once on its own screen, and everyone else sees it there", () => {
  const net = new Net(26, 2, [0.1, 0.2]);
  const [mine, theirs] = net.seats.map(({ mirror }) => mirror!);
  mine.visit(mine.me, theirs.seat);
  assert.equal(mine.me.doctor.host, theirs.seat);
  assert.equal(theirs.players[mine.seat].doctor.host, null);
  net.run(0.6);
  mine.steer(mine.me, { x: 3, y: 5 });
  net.run(4);
  for (const { players } of [net.game, mine, theirs]) {
    const { host, at } = players[mine.seat].doctor;
    assert.deepEqual([host, at], [theirs.seat, { x: 3, y: 5 }]);
  }
  mine.visit(mine.me, mine.seat);
  net.run(0.6);
  assert.equal(theirs.players[mine.seat].doctor.host, null);
});

test("whoever visits a board can see what its origins' things will give next", () => {
  const net = new Net(26, 2, [0.1, 0.2]);
  const { mirror } = net.seats[0];
  const host = net.game.players[1];
  const put = (trait: string, from: number) => UNITS.filter(({ traits }) => traits.includes(trait)).slice(0, 3).forEach(({ id }, index) => (host.board[from + index] = { uid: 90_000 + from + index, id, star: 1, items: [] }));
  put("ursus", 0);
  put("karlan", 7);
  Object.assign(host, { infamy: 25, chests: 1, shards: 12 });
  net.run(1);
  mirror!.visit(mirror!.me, host.id);
  net.run(1);
  const next = (player: typeof host) => landmarksOf(player, player.id, false).map((one) => [one.kind, one.tally, nextReward(one)]);
  assert.equal(next(host).length, 2);
  assert.ok(next(host).every(([, , rewards]) => (rewards as unknown[]).length));
  assert.deepEqual(next(mirror!.players[host.id]), next(host));
});

test("a visit that the server refuses is taken back", () => {
  const net = new Net(26, 2, [0.1, 0.2]);
  const { mirror } = net.seats[0];
  net.game.players[5].alive = false;
  assert.equal(mirror!.visit(mirror!.me, 5), true, "this browser has not heard yet");
  net.run(0.6);
  assert.equal(mirror!.me.doctor.host, null);
});

test("a browser sees which items came from an augment as soon as it has them", () => {
  const net = new Net(5, 2, [0.05, 0.2]);
  const me = net.seats[0].mirror!.me;
  const known = new Set<number>();
  gifts(me, known);
  const before = me.items.length;
  net.game.grantAugment(net.game.players[me.id], "supply-drop");
  const found: ReturnType<typeof gifts> = [];
  net.run(1, () => {
    found.push(...gifts(me, known));
    // Never one without the other, or an item would first lie there and then fly in.
    assert.equal(me.items.length - before, known.size);
  });
  assert.equal(found.length, me.items.length - before);
  assert.ok(found.length > 1);
});

test("a browser counts W's takedowns, and sees her turn", () => {
  const net = new Net(12, 1, [0.02, 0.09]);
  const { game } = net;
  const [me] = game.players;
  const unit = [...me.board, ...me.bench].find((one) => one)!;
  while (game.kind !== "pvp" || game.phase !== "planning") net.run(1);
  game.pool.give(unit.id, 1);
  game.pool.lend("w", 9);
  Object.assign(unit, { id: "w", star: 3, items: [], takedowns: 0 });
  me.board = me.board.map((one) => (one === unit ? null : one));
  me.bench = me.bench.map((one) => (one === unit ? null : one));
  me.board[24] = unit;
  net.run(1);
  const copy = () => [...net.seats[0].mirror!.me.board, ...net.seats[0].mirror!.me.bench].find((one) => one?.uid === unit.uid);
  while (!unit.takedowns) net.run(1);
  net.run(5);
  assert.equal(copy()?.takedowns, unit.takedowns);
  assert.equal(copy()?.id, "w");
  unit.takedowns = 20;
  while (unit.id === "w") net.run(1);
  // Compared once nothing is on its way any more.
  do net.run(2);
  while (net.seats[0].toClient.length);
  same(net, 0);
  assert.deepEqual([copy()?.id, copy()?.star], ["wisadel", 2]);
  assert.equal(net.seats[0].mirror!.drifted, 0);
});
