import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { ALL_UNITS, TRAITS } from "../lib/game/set.ts";
import { dissect, grade, prepare } from "../lib/grade.ts";
import { anatomyOf, isLook, lookIn, printLooks, type Looks } from "../lib/looks.ts";

const text = readFileSync(new URL("../lib/looks.json", import.meta.url), "utf8");
const looks: Looks = JSON.parse(text);

test("every origin has directions that suit each of its units", () => {
  for (const { id: origin } of TRAITS.filter(({ kind }) => kind === "origin")) {
    const directions = looks.directions[origin];
    assert.ok(directions?.length >= 2, `${origin} has something to choose from`);
    assert.equal(new Set(directions.map(({ id }) => id)).size, directions.length, `${origin} repeats a direction`);
    for (const direction of directions)
      for (const { id } of ALL_UNITS.filter(({ traits }) => traits.includes(origin)))
        assert.ok(isLook(lookIn(direction, id), anatomyOf(looks, id)), `${id} in ${direction.name}`);
  }
  for (const [id, { look }] of Object.entries(looks.chosen)) assert.ok(isLook(look, anatomyOf(looks, id)), `${id} as chosen`);
});

test("the file reads back as it was written", () => {
  assert.equal(printLooks(looks), text);
  const picked: Looks = { ...looks, chosen: { w: { from: "smoke", look: { parts: { Skin: { light: 0.1 } } } } } };
  assert.deepEqual(JSON.parse(printLooks(picked)), picked);
});

test("a look that could not be painted is refused", () => {
  const anatomy = anatomyOf(looks, "a unit that joined later");
  const part = (change: object) => ({ parts: { Backdrop: change } });
  assert.ok(isLook({ parts: {} }, anatomy));
  assert.ok(isLook({ ...part({ to: "#aabbcc", amount: 1, light: -1 }), glow: { at: [0, 1], reach: 0.5, color: "#ffffff", strength: 0.2 } }, anatomy));
  for (const wrong of [null, {}, part({ to: "red" }), part({ amount: 2 }), part({ light: "1" }), part({ constructor: 1 }), { parts: { Wings: {} } }, { parts: {}, glow: { at: [0, 2], reach: 0.5, color: "#ffffff", strength: 0.2 } }])
    assert.ok(!isLook(wrong, anatomy), JSON.stringify(wrong));
});

test("only the parts a look names change", () => {
  // The left half is behind the unit and the right half is the unit.
  const [width, height] = [64, 32];
  const [rgba, mask] = [new Uint8ClampedArray(width * height * 4), new Uint8Array(width * height)];
  for (let at = 0; at < mask.length; at++) {
    const figure = at % width >= width / 2;
    rgba.set(figure ? [60, 90, 200, 255] : [90, 150, 80, 255], at * 4);
    mask[at] = figure ? 255 : 0;
  }
  const canvas = prepare({ width, height, rgba }, mask);
  const masks = dissect(canvas, anatomyOf(looks, "a unit that joined later"));
  const pixel = (image: Uint8ClampedArray, x: number) => [...image.subarray((16 * width + x) * 4, (16 * width + x) * 4 + 3)];
  const near = (a: number[], b: number[]) => a.every((value, index) => Math.abs(value - b[index]) <= 2);

  const same = grade(canvas, masks, { parts: {} });
  assert.ok(near(pixel(same, 4), [90, 150, 80]) && near(pixel(same, 60), [60, 90, 200]), "a look with nothing in it");
  const red = grade(canvas, masks, { parts: { Backdrop: { to: "#c03030", amount: 1 } } });
  assert.ok(near(pixel(red, 60), [60, 90, 200]), "the figure keeps its colours");
  const [r, g] = pixel(red, 4);
  assert.ok(r > g, "the backdrop turns red");
});
