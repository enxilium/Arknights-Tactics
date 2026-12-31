import assert from "node:assert/strict";
import { test } from "node:test";
import { nearestBody, REACH, type Body } from "../app/play/aim.ts";
import { Camera } from "../app/play/camera.ts";

const camera = new Camera();
camera.layout(1440, 900);
/** Someone on a tile of the near half, by row and column. */
const stand = (name: string, col: number, row: number): Body & { name: string } => {
  const place = { x: col + (row & 1 ? 0.5 : 0) - 3.25, y: row };
  return { name, ...camera.project(place), size: camera.tile * camera.depth(row) };
};
const crowd = [4, 5, 6, 7].flatMap((row) => [2, 3, 4].map((col) => stand(`${col},${row}`, col, row)));

test("a point on a tile means whoever stands there, though someone in front covers it", () => {
  for (const one of crowd)
    for (const [x, y] of [[0, 0], [0, -0.3], [0.2, -0.1], [-0.2, -0.1], [0, 0.12]])
      assert.equal(nearestBody({ x: one.x + x * one.size, y: one.y + y * one.size }, crowd)?.name, one.name, `${x}, ${y}`);
});

test("a point on a body means that body", () => {
  for (const one of crowd) assert.equal(nearestBody({ x: one.x, y: one.y - one.size * 0.75 }, crowd)?.name, one.name);
});

test("nobody is meant far from everyone", () => {
  const [one] = crowd;
  assert.equal(nearestBody({ x: one.x - one.size * 0.6, y: one.y }, crowd), null);
  assert.equal(nearestBody({ x: 0, y: 0 }, []), null);
});

test("a click beside someone is a click on the floor, where an item would still find them", () => {
  const [one] = crowd;
  const point = { x: one.x - one.size * 0.5, y: one.y };
  assert.equal(nearestBody(point, crowd, REACH.click), null);
  assert.equal(nearestBody(point, crowd, REACH.item)?.name, one.name);
});

test("something flat is meant only by a point on it, not by one above", () => {
  const [unit] = crowd;
  const flat = { ...stand("stone", 2, 5), tall: 0 };
  assert.equal(nearestBody({ x: flat.x, y: flat.y }, [unit, flat])?.name, "stone");
  assert.equal(nearestBody({ x: flat.x, y: flat.y - flat.size * 0.7 }, [flat]), null);
});

test("where a unit stands on a stone, its foot means the stone and its body the unit", () => {
  const [unit] = crowd;
  const stone = { ...unit, name: "stone", tall: 0.1 };
  const at = (x: number, y: number) => nearestBody({ x: unit.x + x * unit.size, y: unit.y + y * unit.size }, [unit, stone])?.name;
  for (const [x, y] of [[0, 0], [0.3, 0], [-0.2, 0.1], [0, -0.08]]) assert.equal(at(x, y), "stone", `${x}, ${y}`);
  for (const [x, y] of [[0, -0.2], [0.1, -0.5], [0, -0.75]]) assert.equal(at(x, y), unit.name, `${x}, ${y}`);
});
