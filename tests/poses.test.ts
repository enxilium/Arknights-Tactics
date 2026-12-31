// How heavy things move.
import assert from "node:assert/strict";
import { test } from "node:test";
import { clank, fall, jolted, kicking, leap, punch, REST, shudder, slam, stuck, thud, toss, unfurl, WHITE, type Move, type Pose } from "../app/play/poses.ts";

const MOVES: Record<string, Move> = {
  fall: fall(5, 0.1, thud),
  spear: fall(7, 0.09, stuck()),
  helm: fall(4, 0.1, clank()),
  toss: toss({ x: 1, y: 0.4 }, 1.2, 0.4, 1),
  leap: leap({ x: 0.2, y: -0.3 }, 0.8),
  punch,
  slam,
  unfurl,
  shudder: shudder(0.4),
};
const at = (move: Move, age: number): Pose => ({ ...REST, ...move.pose(age) });

test("every move ends exactly where the piece belongs", () => {
  for (const [name, move] of Object.entries(MOVES))
    for (const key of Object.keys(REST) as (keyof Pose)[]) assert.ok(Math.abs(at(move, move.hits + 2)[key] - REST[key]) < 1e-3, `${name}: ${key}`);
});

test("what falls is fastest as it hits, and turns white in that very frame", () => {
  const { hits } = MOVES.fall;
  const speed = (age: number) => at(MOVES.fall, age).y - at(MOVES.fall, age + 0.01).y;
  assert.ok(speed(hits - 0.011) > 3 * speed(0));
  for (const name of ["fall", "spear", "helm", "toss", "leap"]) {
    const move = MOVES[name];
    assert.equal(at(move, move.hits + 0.001).white, 1, name);
    assert.equal(at(move, move.hits + WHITE + 0.001).white, 0, name);
  }
});

test("a blow is hardest in its first frame and soon over", () => {
  const blows = [0, 0.03, 0.06, 0.09].map((age) => Math.abs(jolted(age)));
  assert.deepEqual(blows, blows.toSorted((a, b) => b - a));
  assert.equal(jolted(0.17), 0);
  assert.equal(jolted(-1), 0);
});

test("what is restless kicks in bursts and lies still between them", () => {
  const times = Array.from({ length: 3000 }, (_, index) => index / 100);
  const still = times.filter((now) => kicking(now, 0.3).kick === 0).length / times.length;
  assert.ok(still > 0.6 && still < 0.95, String(still));
});
