import assert from "node:assert/strict";
import test from "node:test";
import type { Lobby, Patch, ToClient, ToServer } from "../lib/net/protocol.ts";
import { Room } from "../lib/net/room.ts";

const KEYS = Array.from({ length: 12 }, (_, index) => `key-of-person-${String(index).padStart(4, "0")}`);

function person(room: Room, name: string, key: string) {
  const got: ToClient[] = [];
  let closed: string | null = null;
  const line = room.connect({ send: (text) => void got.push(JSON.parse(text)), close: (why) => void (closed = why) });
  const say = (message: ToServer | string) => line.receive(typeof message === "string" ? message : JSON.stringify(message));
  say({ t: "join", name, key });
  return {
    got, say, line,
    get closed() { return closed; },
    get lobby() { return got.findLast((one) => one.t === "lobby") as Lobby | undefined; },
    get patches() { return got.filter((one) => one.t === "match") as Patch[]; },
  };
}

const roomFor = (seed = 5) => new Room("BCDF", { seed: () => seed });

test("the first one there is the host, and the next takes over when they leave", () => {
  const room = roomFor();
  const [ann, bob] = [person(room, "Ann", KEYS[0]), person(room, "Bob", KEYS[1])];
  assert.deepEqual(bob.lobby?.people, [{ name: "Ann", here: true }, { name: "Bob", here: true }]);
  assert.deepEqual([ann.lobby?.you, bob.lobby?.you, bob.lobby?.host], [0, 1, 0]);
  bob.say({ t: "start" });
  assert.equal(room.game, null, "only the host starts");
  ann.line.gone();
  assert.deepEqual([bob.lobby?.host, bob.lobby?.people[0].here], [1, false]);
  bob.say({ t: "start" });
  assert.ok(room.playing);
  assert.deepEqual(room.game!.players.map(({ name, bot }) => [name, bot]).slice(0, 2), [["Bob", false], ["Doctor Kal", true]], "whoever left has no seat");
});

test("eight people fit, and someone who left makes room", () => {
  const room = roomFor();
  const people = KEYS.slice(0, 8).map((key, index) => person(room, `P${index}`, key));
  const late = person(room, "Late", KEYS[8]);
  assert.deepEqual([late.closed, late.got], ["full", [{ t: "refused", why: "full" }]]);
  people[3].line.gone();
  assert.equal(person(room, "Next", KEYS[9]).lobby?.people.length, 8);
  people[0].say({ t: "start" });
  people[4].line.gone();
  assert.equal(person(room, "Last", KEYS[10]).closed, "full", "a seat in a match is kept");
});

test("the same browser gets its seat back, and the newest tab counts", () => {
  const room = roomFor();
  const ann = person(room, "Ann", KEYS[0]);
  const bob = person(room, "Bob", KEYS[1]);
  ann.say({ t: "start" });
  room.tick(1);
  const again = person(room, "Robert", KEYS[1]);
  assert.equal(bob.closed, "elsewhere");
  assert.equal(again.patches[0].seat, 1);
  assert.equal(room.game!.players[1].name, "Bob", "names stay through a match");
  const { gold } = room.game!.players[1];
  room.game!.players[1].gold = 50;
  bob.say({ t: "act", act: ["buyXp"] });
  bob.line.gone();
  assert.equal(room.game!.players[1].gold, 50, `an old tab does nothing (it had ${gold})`);
  assert.ok(again.lobby?.people[1].here);
  again.say({ t: "act", act: ["buyXp"] });
  assert.equal(room.game!.players[1].gold, 46);
});

test("someone who comes during a match waits for the next one", () => {
  const room = roomFor();
  const ann = person(room, "Ann", KEYS[0]);
  ann.say({ t: "start" });
  const bob = person(room, "Bob", KEYS[1]);
  room.tick(2);
  assert.deepEqual([bob.lobby?.playing, bob.patches], [true, []]);
  bob.say({ t: "act", act: ["reroll"] });
  ann.say({ t: "start" });
  assert.equal(room.game!.players[1].bot, true, "no second start while playing");
  while (room.game!.phase !== "over") room.game!.skipPhase();
  room.tick(0.05);
  assert.equal(bob.lobby?.playing, false);
  ann.say({ t: "start" });
  assert.equal(room.game!.players[1].name, "Bob");
  assert.equal(bob.patches[0].seat, 1);
});

test("a lobby closes when it is empty or unused, and drops whoever fell silent", () => {
  const empty = roomFor();
  person(empty, "Ann", KEYS[0]).line.gone();
  empty.tick(119);
  assert.equal(empty.closed, false);
  empty.tick(2);
  assert.equal(empty.closed, true);

  const unused = roomFor();
  const ann = person(unused, "Ann", KEYS[0]);
  for (let passed = 0; passed < 1801; passed += 20) {
    unused.tick(20);
    ann.say({ t: "ping" });
  }
  assert.deepEqual([unused.closed, ann.closed], [true, "closed"]);

  const silent = roomFor();
  const bob = person(silent, "Bob", KEYS[1]);
  silent.tick(100);
  silent.tick(51);
  assert.equal(bob.closed, "closed");
  assert.ok(!bob.got.some(({ t }) => t === "refused"), "so that its browser tries again");
  assert.equal(silent.closed, false);
  assert.ok(person(silent, "Bob", KEYS[1]).lobby?.people[0].here);
});

test("junk changes nothing, and nobody floods the room", () => {
  const room = roomFor();
  const ann = person(room, "Ann", KEYS[0]);
  ann.say({ t: "start" });
  const before = JSON.stringify(room.game!.players);
  for (const junk of ["{", "null", '{"t":"act","act":["skipRound"]}', '{"t":"act","act":["sell",{"area":"items","index":0}]}', '{"t":"act","act":["buy",99]}', "x".repeat(5000)]) ann.say(junk);
  assert.equal(JSON.stringify(room.game!.players), before);
  room.tick(1);
  room.game!.players[0].gold = 1000;
  for (let count = 0; count < 200; count++) ann.say({ t: "act", act: ["reroll"] });
  assert.equal(room.game!.players[0].gold, 1000 - 40 * 2);
});

test("nobody is told what others are offered, nor the seed", () => {
  const room = roomFor(987654321);
  const [ann, bob] = [person(room, "Ann", KEYS[0]), person(room, "Bob", KEYS[1])];
  ann.say({ t: "start" });
  for (let steps = 0; room.game!.phase !== "over" && steps < 60000; steps++) {
    room.tick(0.05);
    if (steps % 200 === 0) for (const one of [ann, bob]) one.say({ t: "ping" });
  }
  const text = JSON.stringify(ann.got);
  assert.ok(!text.includes("987654321") && !text.includes('"seen"') && !text.includes('"recent"'));
  const facts = ann.patches.flatMap(({ players }) => Object.entries(players ?? {}));
  for (const key of ["shop", "offers", "market", "lmd", "rerolls", "removers", "locked"]) {
    assert.ok(facts.every(([id, told]) => id === "0" || !(key in told)), key);
    if (key !== "market") assert.ok(facts.some(([id, told]) => id === "0" && key in told), `own ${key}`);
  }
  assert.ok(facts.some(([id, told]) => id === "1" && told.board && told.gold !== undefined));
  console.log(`# ${(text.length / 1024 / 1024).toFixed(1)} MB in ${ann.got.length} messages over ${(room.game!.time / 60).toFixed(0)} minutes`);
});
