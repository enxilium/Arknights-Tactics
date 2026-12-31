import assert from "node:assert/strict";
import test from "node:test";
import { idFor, suggestClips, suggestPlace } from "../lib/add-unit.ts";
import { viewsOf } from "../lib/catalog.ts";
import { suggestRecipe } from "../lib/effects/suggest.ts";
import { findFace, frameOf } from "../lib/face.ts";
import { encodePng } from "../lib/unity/texture.ts";

const clip = (name: string, duration = 1, hits = [0.5]) => ({ name, duration, hits });

test("a new unit gets the clips of its latest skill, and that skill's number", () => {
  const all = [clip("Attack"), clip("Skill_1"), clip("Skill_2_Begin"), clip("Skill_2_Loop"), clip("Skill_3", 0)];
  const { number, clips } = suggestClips(all, 3);
  assert.equal(number, 2);
  assert.deepEqual([clips.open?.name, clips.strike?.name], ["Skill_2_Begin", "Skill_2_Loop"]);
  assert.equal(suggestClips([clip("Attack"), clip("Skill")], 3).clips.strike?.name, "Skill");
  assert.equal(suggestClips([clip("Idle"), clip("Attack")], 0).clips.strike?.name, "Attack");
  assert.deepEqual(suggestClips([clip("Idle")], 1).clips, {});
  // Each skill can be picked, and enemies count theirs by their clips.
  assert.deepEqual(suggestClips(all, 3).all.map((one) => [one.number, one.clips.strike?.name]), [[1, "Skill_1"], [2, "Skill_2_Loop"], [3, "Skill_1"]]);
  assert.deepEqual(suggestClips(all, 0).all.length, 2);
});

test("an id is never shared by two characters", () => {
  const entry = { name: "Specter the Unchained", asset: "char_1023_ghost2" };
  const nobody = () => null;
  assert.equal(idFor(entry, new Set(), nobody), "specter-the-unchained");
  assert.equal(idFor({ name: "W", asset: "char_113_cqbw" }, new Set(["w"]), nobody), "w-cqbw");
  assert.equal(idFor({ name: "W", asset: "char_113_cqbw" }, new Set(), () => "char_113_cqbw"), "w");
  assert.equal(idFor({ name: "W", asset: "1504_cqbw" }, new Set(), (id) => (id === "w" ? "char_113_cqbw" : null)), "w-cqbw");
  assert.equal(idFor({ name: "黑", asset: "char_340_shwaz" }, new Set(), nobody), "shwaz");
  assert.equal(idFor({ name: "Hound", asset: "1000_gopro" }, new Set(), nobody), "hound-gopro", "an enemy of the rounds has that id");
});

test("role, cost and traits follow the class, stars and factions", () => {
  const traits = ["ursus", "marksman", "karlan"];
  assert.deepEqual(suggestPlace({ kind: "SNIPER", rarity: 6, factions: ["ursus", "student"], melee: false }, traits),
    { role: "marksman", cost: 4, range: 4, traits: ["ursus", "marksman"] });
  assert.deepEqual(suggestPlace({ kind: "BOSS", factions: [], melee: true }, traits), { role: "fighter", cost: 5, range: 1, traits: [] });
});

test("effects are suggested by name, without skins or other skills", () => {
  const names = ["surtr_attack_01_start_it#1", "surtr_attack_01_start", "surtr_attack_01_hit", "surtr_skill_02_hit", "surtr_skill_03_start_02", "surtr_skill_03_start", "surtr_skill_03_buff"];
  assert.deepEqual(suggestRecipe(names, [2, 3], "fighter"), {
    attack: { start: [{ effect: "surtr_attack_01_start", with: "clip" }], hit: ["surtr_attack_01_hit"] },
    skills: {
      skill2: { start: [{ effect: "surtr_attack_01_start", with: "clip" }], hit: ["surtr_skill_02_hit"] },
      skill3: { start: [{ effect: "surtr_skill_03_start", with: "clip" }], hit: ["surtr_attack_01_hit"], aura: ["surtr_skill_03_buff"] },
    },
  });
  const healer = suggestRecipe(["a_attack_01_trail", "a_attack_01_hit"], [1], "healer")!;
  assert.deepEqual(healer.attack, { trail: "a_attack_01_trail" });
  assert.deepEqual(healer.skills?.skill1.mend, ["a_attack_01_hit"]);
  assert.equal(suggestRecipe(["surtr_birth_01"], [1], "fighter"), null);
});

test("a face is found where the avatar was cut from, at any size", () => {
  const size = 400;
  const at = (x: number, y: number) => [128 + 120 * Math.sin(x / 13) * Math.cos(y / 9), 128 + 120 * Math.sin((x + y) / 17), 128 + 120 * Math.cos((x * y) / 2500), 255];
  const draw = (side: number, from: (x: number, y: number) => number[]) =>
    encodePng(side, side, Uint8Array.from({ length: side * side * 4 }, (_, index) => from((index >> 2) % side, Math.floor((index >> 2) / side))[index % 4]));
  const found = findFace(draw(size, at), draw(180, (x, y) => at(210 + (x * 80) / 180, 90 + (y * 80) / 180)))!;
  assert.ok(found.sure > 0.9, String(found.sure));
  assert.ok(Math.abs(found.x - 210) < 5 && Math.abs(found.y - 90) < 5 && Math.abs(found.width - 80) < 6, JSON.stringify(found));
  assert.deepEqual(frameOf([400, 400], { x: 200, y: 100, width: 100 }), [154, 83, 190]);
});

test("a sprite is found where its files are spelled another way, and never another character's", () => {
  const files = [
    "char_107_liskam/char_107_liskarm/Front/char_107_liskarm.skel", "char_107_liskam/char_107_liskarm/Back/char_107_liskarm.skel",
    "char_107_liskam/build_char_107_liskam/Spine/build_char_107_liskam.skel", "char_107_liskam/char_107_liskam_nian_2/Front/char_107_liskam_nian_2.skel",
    "char_106_franka/char_107_liskarm/Front/char_107_liskarm.skel",
  ];
  const at = "char_107_liskam/char_107_liskarm";
  assert.deepEqual(viewsOf(files, "char_107_liskam"), { battle: `${at}/Front/char_107_liskarm`, back: `${at}/Back/char_107_liskarm`, base: "char_107_liskam/build_char_107_liskam/Spine/build_char_107_liskam" });
  assert.deepEqual(viewsOf(files, "char_106_franka"), {});
});
