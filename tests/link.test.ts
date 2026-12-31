import assert from "node:assert/strict";
import test, { mock } from "node:test";
import { Link } from "../lib/net/link.ts";
import { Room, type Line } from "../lib/net/room.ts";

const KEY = "key-of-person-0000";

/** A browser whose sockets lead straight to a room. */
function browser(room: () => Room | null) {
  const sockets: { drop(): void }[] = [];
  const urls: string[] = [];
  const socket = (url: string) => {
    urls.push(url);
    let line: Line | null = null;
    const one = {
      readyState: 0, onopen: null as (() => void) | null, onmessage: null as ((event: { data: unknown }) => void) | null, onclose: null as (() => void) | null,
      send: (text: string) => line?.receive(text),
      close: () => one.drop(),
      drop: () => {
        if (one.readyState === 3) return;
        one.readyState = 3;
        line?.gone();
        one.onclose?.();
      },
    };
    sockets.push(one);
    queueMicrotask(() => {
      const there = room();
      if (!there) return one.drop();
      one.readyState = 1;
      line = there.connect({ send: (data) => one.onmessage?.({ data }), close: () => one.drop() });
      one.onopen?.();
    });
    return one;
  };
  const link = new Link({ server: "http://server:1", code: "BCDF", name: "Ann", key: KEY, socket, now: () => 0 });
  return { link, sockets, urls };
}

test("a dropped connection comes back to the same seat, and a new match is a new copy", async () => {
  mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const room = new Room("BCDF", { seed: () => 3 });
  let up = true;
  const { link, sockets, urls } = browser(() => (up ? room : null));
  await Promise.resolve();
  assert.deepEqual([link.live, link.lobby?.people, urls[0]], [true, [{ name: "Ann", here: true }], "ws://server:1/api/lobby/BCDF"]);
  link.start();
  const { mirror } = link;
  assert.equal(mirror?.me.name, "Ann");
  up = false;
  sockets[0].drop();
  assert.equal(link.live, false);
  // Half a second, one, two, four, then five each time.
  for (const [wait, tries] of [[499, 1], [1, 2], [1000, 3], [2000, 4], [4000, 5], [4999, 5], [1, 6]] as const) {
    mock.timers.tick(wait);
    await Promise.resolve();
    assert.equal(sockets.length, tries);
  }
  up = true;
  mock.timers.tick(5000);
  await Promise.resolve();
  assert.deepEqual([link.live, link.mirror === mirror, room.game!.players.filter(({ bot }) => !bot).length], [true, true, 1]);
  while (room.game!.phase !== "over") room.game!.skipPhase();
  room.tick(0.05);
  link.start();
  assert.notEqual(link.mirror, mirror);
  link.close();
  mock.timers.tick(60_000);
  assert.equal(sockets.length, 7, "closing is for good");
  mock.timers.reset();
});

test("a lobby that refuses is not asked again", async () => {
  mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const room = new Room("BCDF");
  for (let index = 1; index <= 8; index++) room.connect({ send: () => {}, close: () => {} }).receive(JSON.stringify({ t: "join", name: "x", key: `key-of-person-000${index}` }));
  const { link, sockets } = browser(() => room);
  await Promise.resolve();
  assert.equal(link.refused, "full");
  mock.timers.tick(60_000);
  assert.equal(sockets.length, 1);
  mock.timers.reset();
});
