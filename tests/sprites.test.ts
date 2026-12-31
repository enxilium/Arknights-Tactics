import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import { canBlend, chooseClips, fitCopiedScale, hidesUnit, skinToWear, toSpine38 } from "../lib/spine-convert.ts";
import { ALL_UNITS, NPCS } from "../lib/game/set.ts";
import { spineVersion } from "../public/spine-player.js";

const source = (file: string) => readFileSync(new URL(`../public/${file}`, import.meta.url), "utf8");
const browser = () => ({
  window: {},
  document: {},
  console,
  WebGLRenderingContext: { POINTS: 0, LINES: 1, TRIANGLES: 4 },
});
const spine = vm.runInNewContext(`${source("vendor/spine/3.8/spine-webgl.js")}\nspine;`, browser());
fitCopiedScale(spine);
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

test("a clip is cut to if blending would slide in a parked body or whip a weapon round", () => {
  const region = (name: string) => ({
    name, page: {}, u: 0, v: 0, u2: 1, v2: 1, width: 10, height: 10,
    originalWidth: 10, originalHeight: 10, offsetX: 0, offsetY: 0, rotate: false,
  });
  const parts = ["one", "two"];
  /** Shows one body at the given height and parks the other far away. */
  const clip = (shown: string, y: number) => ({
    slots: Object.fromEntries(parts.map((part) => [part, { attachment: [{ time: 0, name: part === shown ? part : null }] }])),
    bones: Object.fromEntries(parts.map((part) => [part, { translate: [{ time: 0, x: 0, y: part === shown ? y : 900 }, { time: 1, x: 0, y: part === shown ? y : 900 }] }])),
  });
  /** Starts with the usual body and swaps before a blend would be over. */
  const late = clip("two", 0);
  late.slots.one.attachment = [{ time: 0, name: "one" }, { time: 0.04, name: null }];
  late.slots.two.attachment = [{ time: 0, name: null }, { time: 0.04, name: "two" }];
  /** Swaps halfway, so what it shows depends on when it is left. */
  const half = clip("two", 0);
  half.slots.one.attachment = [{ time: 0, name: "one" }, { time: 0.5, name: null }];
  half.slots.two.attachment = [{ time: 0, name: null }, { time: 0.5, name: "two" }];
  half.bones.one.translate = [{ time: 0, x: 0, y: 0 }, { time: 0.5, x: 0, y: 900 }];
  half.bones.two.translate = [{ time: 0, x: 0, y: 900 }, { time: 0.5, x: 0, y: 0 }];
  for (const { translate } of Object.values(half.bones)) for (const frame of translate) Object.assign(frame, { curve: "stepped" });
  /** The usual body, holding a long weapon turned this far. */
  const swung = (angle: number) => ({
    slots: { ...clip("one", 0).slots, arm: { attachment: [{ time: 0, name: "arm" }] } },
    bones: { ...clip("one", 0).bones, arm: { rotate: [{ time: 0, angle }] } },
  });
  const data = new spine.SkeletonJson(new spine.AtlasAttachmentLoader({ findRegion: region })).readSkeletonData({
    skeleton: { spine: "3.8.99" },
    bones: [{ name: "root" }, ...[...parts, "arm"].map((name) => ({ name, parent: "root" }))],
    slots: [...parts, "arm"].map((name) => ({ name, bone: name })),
    skins: [{
      name: "default",
      attachments: {
        ...Object.fromEntries(parts.map((name) => [name, { [name]: { width: 10, height: 10 } }])),
        arm: { arm: { x: 400, width: 10, height: 10 } },
      },
    }],
    animations: {
      Idle: clip("one", 0), Attack: clip("one", 40), Skill: clip("two", 0), Late: late, Half: half,
      Low: swung(0), Raised: swung(40), Behind: swung(170),
    },
  });
  const blends = (from: string, to: string, time = 0) =>
    canBlend(spine, data, { name: from, time }, { name: to, time: 0 }, 0.12);
  assert.ok(blends("Idle", "Attack"), "the same body blends");
  assert.ok(!blends("Idle", "Skill") && !blends("Skill", "Idle"), "another body does not");
  assert.ok(!blends("Idle", "Late"), "a swap just after the start counts too");
  assert.ok(blends("Half", "Idle", 0.2), "a clip left before its swap still blends");
  assert.ok(!blends("Half", "Idle", 0.7), "and one left after it does not");
  assert.ok(!blends("Half", "Half", 0.7), "not even into itself");
  assert.ok(blends("Low", "Raised"), "a weapon may swing");
  assert.ok(!blends("Low", "Behind"), "but not halfway round the unit");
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
    idle: "Idle", move: null, attack: "Attack", skill: "Attack", die: "Die", deploy: null,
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
  assert.equal(pick("Attack", "Idle", "Start", "Start_2").deploy, "Start");
  assert.equal(pick("Idle", "2_Start", "2_Attack@1.3").deploy, "2_Start");
  const twoForms = pick("Idle", "Move", "Die", "2_Idle", "2_Move", "2_Attack@1.3", "2_Die_Begin");
  assert.deepEqual([twoForms.idle, twoForms.move, twoForms.attack], ["2_Idle", "2_Move", "2_Attack"]);
  const threeForms = pick("A_Attack@1.5", "A_Default", "A_Idle", "A_Move", "B_Attack@1.5", "B_Die", "B_Idle", "C_Die", "Revive_Begin");
  assert.deepEqual([threeForms.idle, threeForms.move, threeForms.attack, threeForms.die], ["A_Idle", "A_Move", "A_Attack", "Revive_Begin"]);
});

const manifestUrl = new URL("../public/set/manifest.json", import.meta.url);
test("every downloaded sprite decodes, attacks and moves", { skip: !existsSync(manifestUrl) }, () => {
  const manifest = JSON.parse(readFileSync(manifestUrl, "utf8"));
  const region = (name: string) => ({
    name, page: {}, u: 0, v: 0, u2: 1, v2: 1, width: 10, height: 10,
    originalWidth: 10, originalHeight: 10, offsetX: 0, offsetY: 0, rotate: false,
  });
  const clips = (files: { skeleton: string }, attack?: string) => {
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
      attack,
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
        // A unit may come out of nothing as it is deployed, but then it has to be there.
        if (step === (name === chosen.deploy ? 5 : 0)) assert.ok(shown.length > 3, `${files.skeleton} ${name} would be invisible`);
        skeleton.updateWorldTransform();
        for (const bone of skeleton.bones)
          assert.ok(Number.isFinite(bone.worldX + bone.worldY + bone.a), `${files.skeleton} ${name}`);
        const full = skeleton.bones.map((bone: { getWorldScaleX(): number }) => bone.getWorldScaleX());
        skeleton.scaleX = skeleton.scaleY = 0.2;
        skeleton.updateWorldTransform();
        skeleton.bones.forEach((bone: { data: { name: string }; getWorldScaleX(): number }, index: number) => {
          const size = bone.getWorldScaleX() / 0.2;
          assert.ok(Math.abs(size - full[index]) < 0.1, `${files.skeleton} ${name}: ${bone.data.name} grows when drawn small`);
        });
        skeleton.scaleX = skeleton.scaleY = 1;
      }
    }
    return chosen;
  };
  for (const { id } of [...ALL_UNITS, ...NPCS.map((npc) => ({ id: `npc-${npc.id}` }))]) {
    const named = ALL_UNITS.find((unit) => unit.id === id)?.sprite.attack;
    const battle = clips(manifest[id].battle, named);
    assert.ok(battle.idle && battle.attack, `${id} cannot idle or attack`);
    const move = battle.move ?? (manifest[id].base && clips(manifest[id].base).move);
    // Stormeye has no base sprite, and units added later may lack one too.
    if (manifest[id].base) assert.ok(move, `${id} cannot move`);
    if (!manifest[id].back) continue;
    const back = clips(manifest[id].back, named);
    assert.ok(back.idle && back.attack, `${id} cannot fight with its back turned`);
  }
  // Enemies were only ever drawn from the side.
  for (const { id, sprite } of ALL_UNITS)
    if (sprite.source === "aceship" || sprite.source === "arkmodels") assert.equal(!!manifest[id].back, sprite.source === "aceship", id);
});
