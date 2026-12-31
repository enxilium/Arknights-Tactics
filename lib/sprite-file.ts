// Reads which clips a downloaded sprite has, and when each of them strikes.
// Only for the server and scripts: the board reads sprites in the browser.
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { spineVersion } from "../public/spine-player.js";
import { fitCopiedScale, hidesUnit, skinToWear, toSpine38, type ClipInfo } from "./spine-convert.ts";

/* The vendored runtime ships without type definitions. */
/* eslint-disable @typescript-eslint/no-explicit-any */
const PUBLIC = path.join(process.cwd(), "public");
const source = (file: string) => readFileSync(path.join(PUBLIC, file), "utf8");
const browser = () => ({
  window: {}, document: {}, console, WebGLRenderingContext: { POINTS: 0, LINES: 1, TRIANGLES: 4 },
});

let loaded: { spine: any; Legacy: any } | undefined;
function runtime(): { spine: any; Legacy: any } {
  if (loaded) return loaded;
  const spine = vm.runInNewContext(`${source("vendor/spine/3.8/spine-webgl.js")}\nspine;`, browser());
  fitCopiedScale(spine);
  const Legacy = vm.runInNewContext(`${source("vendor/aceship/spine-skeleton-binary.js")}\nSkeletonBinary;`, browser());
  return (loaded = { spine, Legacy });
}

const region = (name: string) => ({
  name, page: {}, u: 0, v: 0, u2: 1, v2: 1, width: 10, height: 10,
  originalWidth: 10, originalHeight: 10, offsetX: 0, offsetY: 0, rotate: false,
});

/** Decodes a skeleton. Without an atlas, it only gets stand-ins for its images. */
export function readSkeleton(bytes: Uint8Array, atlas: any = { findRegion: region }): any {
  const { spine, Legacy } = runtime();
  const attachments = new spine.AtlasAttachmentLoader(atlas);
  if (bytes[0] === 123) return new spine.SkeletonJson(attachments).readSkeletonData(JSON.parse(new TextDecoder().decode(bytes)));
  if (!/^3\.[56]\./.test(spineVersion(bytes))) return new spine.SkeletonBinary(attachments).readSkeletonData(bytes);
  const decoder = new Legacy();
  decoder.json = {};
  decoder.data = bytes;
  decoder.initJson();
  return new spine.SkeletonJson(attachments).readSkeletonData(toSpine38(decoder.json));
}

/** `url` is as the sprite manifest gives it, such as /set/chen/battle/char_010_chen.skel. */
export function readClips(url: string): ClipInfo[] {
  const file = path.join(PUBLIC, decodeURIComponent(url));
  if (!file.startsWith(path.join(PUBLIC, "set") + path.sep)) throw new Error("That is not one of the set's sprites");
  const data = readSkeleton(new Uint8Array(readFileSync(file)));
  return data.animations.map((animation: any) => ({
    name: animation.name,
    duration: animation.duration,
    hits: animation.timelines
      .flatMap((timeline: any) => timeline.events ?? [])
      .filter((event: any) => /attack/i.test(event.data.name))
      .map((event: any) => event.time),
    hidden: /Skill/.test(animation.name) && hidesUnit(runtime().spine, data, animation.name, animation.duration),
  }));
}

/** A corner of what a sprite shows, up from its feet, with its place in the texture and how solid it is. */
export type Corner = { x: number; y: number; u: number; v: number; alpha: number };
export type Triangle = [Corner, Corner, Corner];

/** What a sprite with a single texture shows at one moment of a clip, from back to front. `only` picks the slots. */
export function posed(bytes: Uint8Array, atlasText: string, clip: string, time: number, only?: RegExp): Triangle[] {
  const { spine } = runtime();
  let page: { setFilters(): void; setWraps(): void; dispose(): void; getImage(): { width: number; height: number } };
  const [, width, height] = /^size:\s*(\d+)\s*,\s*(\d+)/m.exec(atlasText)!.map(Number);
  const atlas = new spine.TextureAtlas(atlasText, () => {
    if (page) throw new Error("it has more than one texture");
    return (page = { setFilters() {}, setWraps() {}, dispose() {}, getImage: () => ({ width, height }) });
  });
  const data = readSkeleton(bytes, atlas);
  const skeleton = new spine.Skeleton(data);
  const skin = skinToWear(data);
  if (skin) skeleton.setSkin(skin);
  skeleton.setToSetupPose();
  const state = new spine.AnimationState(new spine.AnimationStateData(data));
  state.setAnimation(0, clip, true).trackTime = time;
  state.update(0);
  state.apply(skeleton);
  skeleton.updateWorldTransform();
  return skeleton.drawOrder.flatMap((slot: any): Triangle[] => {
    const attachment = slot.getAttachment();
    const flat = attachment instanceof spine.RegionAttachment;
    if ((!flat && !(attachment instanceof spine.MeshAttachment)) || (only && !only.test(slot.data.name))) return [];
    const places: number[] = [];
    if (flat) attachment.computeWorldVertices(slot.bone, places, 0, 2);
    else attachment.computeWorldVertices(slot, 0, attachment.worldVerticesLength, places, 0, 2);
    const alpha = slot.color.a * attachment.color.a;
    const corner = (index: number): Corner => ({ x: places[index * 2], y: places[index * 2 + 1], u: attachment.uvs[index * 2], v: attachment.uvs[index * 2 + 1], alpha });
    const order: number[] = flat ? [0, 1, 2, 2, 3, 0] : [...attachment.triangles];
    return Array.from({ length: order.length / 3 }, (_, index) => [corner(order[index * 3]), corner(order[index * 3 + 1]), corner(order[index * 3 + 2])]);
  });
}
