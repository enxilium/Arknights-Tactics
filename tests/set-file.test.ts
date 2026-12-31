import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test, { after } from "node:test";
import { setText } from "../lib/game/set-text.ts";
import type { SetData } from "../lib/game/set.ts";
import { checkSet } from "../lib/game/check-set.ts";
import { clipsOf, readManifest, readSet, saveSet, withTimings } from "../lib/set-file.ts";

const folder = await mkdtemp(path.join(tmpdir(), "set-"));
after(() => rm(folder, { recursive: true }));
const frozen = await readFile(new URL("./set.json", import.meta.url), "utf8");
let count = 0;
const copy = async () => {
  const file = path.join(folder, `${count++}.json`);
  await writeFile(file, frozen);
  return file;
};
const cheaper = (set: SetData, id: string): SetData => {
  const next = structuredClone(set);
  next.units.find((unit) => unit.id === id)!.cost = 2;
  return next;
};

test("a save writes the set and gives the version to build on", async () => {
  const file = await copy();
  const { set, version } = await readSet(file);
  const wanted = cheaper(set, "chen");
  const saved = await saveSet(version, wanted, file);
  assert.ok("version" in saved && saved.version !== version);
  assert.equal(await readFile(file, "utf8"), setText(wanted));
  assert.deepEqual(await readSet(file), { set: wanted, version: saved.version });
});

test("a save built on an old version changes nothing, even when two arrive at once", async () => {
  const file = await copy();
  const { set, version } = await readSet(file);
  const results = await Promise.all([saveSet(version, cheaper(set, "chen"), file), saveSet(version, cheaper(set, "w"), file)]);
  assert.deepEqual(results.map((result) => Object.keys(result)[0]).sort(), ["changed", "set"]);
  assert.equal(await readFile(file, "utf8"), setText(cheaper(set, "chen")));
});

test("a set with problems is not written", async () => {
  const file = await copy();
  const { set, version } = await readSet(file);
  const broken = structuredClone(set);
  broken.units[0].name = "";
  const result = await saveSet(version, broken, file);
  assert.ok("problems" in result && result.problems.length === 1);
  assert.equal(await readFile(file, "utf8"), frozen);
});

test("clip lengths and hits come from the sprite, and a clip it lacks is reported", () => {
  const set: SetData = JSON.parse(frozen);
  const chen = set.units.find(({ id }) => id === "chen")!;
  const clips = [{ name: "Skill_3", duration: 2.12345, hits: [0.98765] }];
  const only = { ...set, units: [chen] };
  const { set: timed, problems } = withTimings(only, (id) => (id === "chen" ? clips : null));
  assert.deepEqual(timed.units[0].skill.clips.strike, { name: "Skill_3", duration: 2.123, hits: [0.988] });
  assert.deepEqual(problems, []);
  assert.match(withTimings(only, () => [{ ...clips[0], name: "Attack" }]).problems[0].text, /Skill_3/);
  assert.deepEqual(withTimings(only, () => null).set.units, [chen]);
});

test("the real set has no problems, and its clips are as long as the sprites say", async () => {
  const { set } = await readSet();
  assert.deepEqual(checkSet(set), { set, problems: [], notes: [] });
  const downloaded = Object.keys(readManifest()).length > 0;
  const timed = withTimings(set, downloaded ? clipsOf : () => null);
  assert.deepEqual(timed.problems, []);
  assert.equal(setText(timed.set), setText(set));
});
