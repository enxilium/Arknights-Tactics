import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import { chooseClips, hidesUnit, skinToWear, toSpine38 } from "../lib/spine-convert.ts";
import { NPCS, UNITS } from "../lib/game/set.ts";
import { spineVersion } from "../public/spine-player.js";

const source = (file: string) => readFileSync(new URL(`../public/${file}`, import.meta.url), "utf8");
const browser = () => ({
  window: {},
  document: {},
  console,
  WebGLRenderingContext: { POINTS: 0, LINES: 1, TRIANGLES: 4 },
});
const spine = vm.runInNewContext(`${source("vendor/spine/3.8/spine-webgl.js")}\nspine;`, browser());
const LegacyDecoder = vm.runInNewContext(
  `${source("vendor/aceship/spine-skeleton-binary.js")}\nSkeletonBinary;`,
  browser(),
);

test("older skeletons animate correctly after conversion", () => {
  const old = {
    skeleton: { spine: "3.5.51" },
    bones: [{ name: "root" }],
    slots: [],
    skins: { default: {} },
    animations: {
      Idle: {
        bones: {
          root: {
            rotate: [
              { time: 0, angle: 0, curve: "linear" },
              { time: 1, angle: 60, curve: [0.25, 0, 0.75, 1] },
              { time: 2, angle: 0 },
            ],
          },
        },
      },
    },
  };
  const data = new spine.SkeletonJson(null).readSkeletonData(toSpine38(old));
  const skeleton = new spine.Skeleton(data);
  const state = new spine.AnimationState(new spine.AnimationStateData(data));
  state.setAnimation(0, "Idle", false);
  for (const expected of [30, 30]) {
    state.update(expected === 30 && state.tracks[0].trackTime ? 1 : 0.5);
    state.apply(skeleton);
    assert.ok(Math.abs(skeleton.bones[0].rotation - expected) < 0.5, String(skeleton.bones[0].rotation));
  }
});

test("clips are found across naming styles", () => {
  const pick = (...names: string[]) =>
    chooseClips(
      names.map((entry) => {
        const [name, hit] = entry.split("@");
        return { name, duration: 1, hits: hit ? [Number(hit)] : [] };
      }),
    );
  assert.deepEqual(pick("Attack@0.3", "Idle", "Die"), {
    idle: "Idle", move: null, attack: "Attack", skill: "Attack", die: "Die",
  });
  assert.equal(pick("Idle", "Attack_Begin", "Attack_Loop@0.3", "Attack_Down_Loop@0.3").attack, "Attack_Loop");
  assert.equal(pick("Idle", "Skill_1_Begin", "Skill_1_Loop@0.4", "Skill_Down_1_Loop@0.4").attack, "Skill_1_Loop");
  assert.equal(
    chooseClips([
      { name: "Attack", duration: 1, hits: [0.3] },
      { name: "Skill_2", duration: 1, hits: [0.3] },
      { name: "Skill_3", duration: 1, hits: [0.3], hidden: true },
    ]).skill,
    "Skill_2",
    "a skill that hides the unit is skipped",
  );
  const twoForms = pick("Idle", "Move", "Die", "2_Idle", "2_Move", "2_Attack@1.3", "2_Die_Begin");
  assert.deepEqual([twoForms.idle, twoForms.move, twoForms.attack], ["2_Idle", "2_Move", "2_Attack"]);
});

const manifestUrl = new URL("../public/set/manifest.json", import.meta.url);
test("every downloaded sprite decodes, attacks and moves", { skip: !existsSync(manifestUrl) }, () => {
  const manifest = JSON.parse(readFileSync(manifestUrl, "utf8"));
  const region = (name: string) => ({
    name, page: {}, u: 0, v: 0, u2: 1, v2: 1, width: 10, height: 10,
    originalWidth: 10, originalHeight: 10, offsetX: 0, offsetY: 0, rotate: false,
  });
  const clips = (files: { skeleton: string }) => {
    const bytes = new Uint8Array(readFileSync(new URL(`../public${files.skeleton}`, import.meta.url)));
    const attachments = new spine.AtlasAttachmentLoader({ findRegion: region });
    let data;
    if (/^3\.[56]\./.test(spineVersion(bytes))) {
      const decoder = new LegacyDecoder();
      decoder.json = {};
      decoder.data = bytes;
      decoder.initJson();
      data = new spine.SkeletonJson(attachments).readSkeletonData(toSpine38(decoder.json));
    } else data = new spine.SkeletonBinary(attachments).readSkeletonData(bytes);
    const chosen = chooseClips(
      data.animations.map((animation: { name: string; duration: number; timelines: { events?: unknown[] }[] }) => ({
        name: animation.name,
        duration: animation.duration,
        hits: animation.timelines.some((timeline) => timeline.events?.length) ? [0.1] : [],
        hidden: /Skill/.test(animation.name) && hidesUnit(spine, data, animation.name, animation.duration),
      })),
    );
    // Only the clips the game plays: a few unused ones are broken in the source files.
    for (const name of new Set(Object.values(chosen))) {
      if (!name) continue;
      const skeleton = new spine.Skeleton(data);
      skeleton.setSkin(skinToWear(data));
      skeleton.setToSetupPose();
      const state = new spine.AnimationState(new spine.AnimationStateData(data));
      const entry = state.setAnimation(0, name, false);
      for (let step = 0; step < 6; step++) {
        state.update(step ? entry.animationEnd / 5 : 0);
        state.apply(skeleton);
        // Some sprites start empty and rely on every clip to dress them.
        const shown = skeleton.slots.filter((slot: { getAttachment(): unknown }) => slot.getAttachment());
        if (!step) assert.ok(shown.length > 3, `${files.skeleton} ${name} would be invisible`);
        skeleton.updateWorldTransform();
        for (const bone of skeleton.bones)
          assert.ok(Number.isFinite(bone.worldX + bone.worldY + bone.a), `${files.skeleton} ${name}`);
      }
    }
    return chosen;
  };
  for (const { id } of [...UNITS, ...NPCS.map((npc) => ({ id: `npc-${npc.id}` }))]) {
    const battle = clips(manifest[id].battle);
    assert.ok(battle.idle && battle.attack, `${id} cannot idle or attack`);
    const move = battle.move ?? (manifest[id].base && clips(manifest[id].base).move);
    if (id !== "stormeye") assert.ok(move, `${id} cannot move`);
    if (!manifest[id].back) continue;
    const back = clips(manifest[id].back);
    assert.ok(back.idle && back.attack, `${id} cannot fight with its back turned`);
  }
  const sideOnly = UNITS.filter(({ id }) => !manifest[id].back).map(({ id }) => id).sort();
  assert.deepEqual(sideOnly, [
    "andoain", "damazti", "faust", "frostnova", "mephisto", "patriot", "theresa", "theresis",
  ]);
});
