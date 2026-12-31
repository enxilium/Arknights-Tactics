import assert from "node:assert/strict";
import test from "node:test";
import { cleanName, newCode, readCode, readMessage, type Act } from "../lib/net/protocol.ts";

const act = (...act: unknown[]) => readMessage(JSON.stringify({ t: "act", act }));

test("every action a player has gets through", () => {
  const acts: Act[] = [
    ["buy", 2],
    ["buy", 2, { area: "board", index: 5 }],
    ["reroll"],
    ["buyXp"],
    ["trade", 12],
    ["toggleLock"],
    ["move", { area: "bench", index: 0 }, { area: "board", index: 27 }],
    ["sell", { area: "bench", index: 8 }],
    ["strip", { area: "board", index: 3 }],
    ["equip", 7, { area: "board", index: 3 }],
    ["equip", 7, { area: "board", index: 3 }, 12],
    ["join", 7, 8],
    ["takeForm", 3, "amiya-guard"],
    ["choose", 4, "cash"],
    ["rerollCard", 4, 1],
    ["steer", { x: 1.5, y: 4 }],
    ["steer", { option: 9 }],
    ["visit", 7],
  ];
  for (const one of acts) assert.deepEqual(act(...one), { t: "act", act: one });
});

test("anything else is dropped", () => {
  assert.equal(act("sell", { area: "items", index: 0 }), null, "not a place");
  assert.equal(act("move", { area: "bench", index: 0 }, { area: "board", index: 1.5 }), null);
  assert.equal(act("move", { area: "bench", index: -1 }, { area: "board", index: 1 }), null);
  assert.equal(act("steer", { x: null, y: 1 }), null);
  assert.equal(act("visit", -1), null);
  assert.equal(act("choose", 4, 4), null);
  assert.equal(act("reroll", 1), null, "more than it takes");
  assert.equal(act("equip", 7, { area: "board", index: 3 }, 12, 13), null, "more than it takes");
  assert.equal(act("equip", 7, { area: "board", index: 3 }, "12"), null);
  assert.equal(act("equip", 7), null, "less than it takes");
  for (const name of ["skipRound", "grantGold", "constructor", "__proto__"]) assert.equal(act(name), null, name);
  for (const text of ["{", "null", "[]", "3", '{"t":"act"}', '{"t":"nope"}', '{"t":"join","name":1,"key":"k"}']) assert.equal(readMessage(text), null, text);
  assert.equal(readMessage(JSON.stringify({ t: "join", name: "x".repeat(2048), key: "0123456789abcdef" })), null, "too long");
});

test("joining needs a key, and names are tidied", () => {
  assert.deepEqual(readMessage(JSON.stringify({ t: "join", name: "  Am\u0000i \n ya ", key: "0123456789abcdef" })), { t: "join", name: "Ami ya", key: "0123456789abcdef" });
  assert.equal(readMessage(JSON.stringify({ t: "join", name: "Amiya", key: "short" })), null);
  assert.equal(cleanName(" \u200b "), "Doctor");
  assert.equal(cleanName("abcdefghijklmnopqrstuvwxyz"), "abcdefghijklmnop");
  assert.equal(cleanName("😀".repeat(20)), "😀".repeat(16), "no character is cut in half");
});

test("codes are four consonants, however they are typed", () => {
  assert.match(newCode(Math.random), /^[BCDFGHJKLMNPQRSTVWXZ]{4}$/);
  assert.equal(readCode(" bcdf "), "BCDF");
  assert.equal(readCode("abcd"), null);
  assert.equal(readCode("bcdfg"), null);
});
