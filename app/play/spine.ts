// Loads set sprites and draws them all with the one Spine 3.8 runtime.
import { spineVersion } from "@/public/spine-player.js";
import { chooseClips, hidesUnit, skinToWear, toSpine38, type ClipInfo, type ClipSet } from "@/lib/spine-convert";

/* The vendored runtime ships without type definitions. */
/* eslint-disable @typescript-eslint/no-explicit-any */
type Runtime = any;

type ViewFiles = { skeleton: string; atlas: string; textures: string[] };
/** `battle` faces the viewer, `back` faces away and `base` walks. */
export type View = "battle" | "back" | "base";
export type SpriteManifest = Record<string, Partial<Record<View, ViewFiles>>>;

export type SpriteModel = {
  data: any;
  states: any;
  clips: ClipSet;
  info: Map<string, ClipInfo>;
  /** Idle height in skeleton units. */
  height: number;
};

/** Sprites are drawn about this tall, in skeleton units. Bosses are taller. */
export const STANDARD_HEIGHT = 420;

declare global {
  interface Window {
    spine?: Runtime;
    SkeletonBinary?: new () => { json: any; data: Uint8Array; initJson(): void };
  }
}

const scripts = new Map<string, Promise<void>>();

/** Loads a script once. A second copy would replace classes already in use. */
function script(url: string): Promise<void> {
  const known = scripts.get(url);
  if (known) return known;
  const loading = new Promise<void>((resolve, reject) => {
    const element = document.createElement("script");
    element.src = url;
    element.onload = () => resolve();
    element.onerror = () => {
      scripts.delete(url);
      reject(new Error(`Could not load ${url}`));
    };
    document.head.append(element);
  });
  scripts.set(url, loading);
  return loading;
}

async function file(url: string): Promise<Response> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} (HTTP ${response.status})`);
  return response;
}

/**
 * Sources disagree on whether colour is already multiplied by transparency.
 * If it is, no colour channel can exceed the alpha of its pixel.
 */
async function loadTexture(url: string): Promise<ImageBitmap> {
  const blob = await (await file(url)).blob();
  const raw = await createImageBitmap(blob, { premultiplyAlpha: "none" });
  const canvas = new OffscreenCanvas(raw.width, raw.height);
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.drawImage(raw, 0, 0);
  const { data } = context.getImageData(0, 0, raw.width, raw.height);
  let edges = 0;
  let brighter = 0;
  for (let index = 0; index < data.length; index += 4 * 3) {
    const alpha = data[index + 3];
    if (alpha < 40 || alpha > 210) continue;
    edges++;
    if (Math.max(data[index], data[index + 1], data[index + 2]) > alpha + 16) brighter++;
  }
  if (edges < 20 || brighter / edges < 0.03) return raw;
  raw.close();
  return createImageBitmap(blob, { premultiplyAlpha: "premultiply" });
}

/** The runtime ignores half and three-quarter turns on plain image regions. */
function fixTurnedRegion(attachment: any): any {
  const region = attachment?.region;
  if (region?.degrees !== 180 && region?.degrees !== 270) return attachment;
  const page = region.page;
  const turned = region.degrees === 270;
  const u = region.x / page.width;
  const v = region.y / page.height;
  const u2 = (region.x + (turned ? region.height : region.width)) / page.width;
  const v2 = (region.y + (turned ? region.width : region.height)) / page.height;
  // Corner order: bottom left, top left, top right, bottom right.
  attachment.uvs.set(turned ? [u, v, u2, v, u2, v2, u, v2] : [u2, v, u2, v2, u, v2, u, v]);
  return attachment;
}

export class SpriteRenderer {
  private runtime: Runtime = null;
  private context: any;
  private batcher: any;
  private shader: any;
  private skeletons: any;
  private matrix: any;
  private gl: WebGL2RenderingContext;
  private models = new Map<string, SpriteModel | "loading" | "missing">();
  private queue: { key: string; files: ViewFiles }[] = [];
  private active = 0;
  private disposed = false;
  manifest: SpriteManifest = {};
  onChange = () => {};

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true });
    if (!gl) throw new Error("This browser has WebGL turned off, so units cannot be drawn.");
    this.gl = gl;
  }

  /** Returns false when the set's sprites are missing or predate the back views. */
  async start(): Promise<boolean> {
    await Promise.all([
      script("/vendor/spine/3.8/spine-webgl.js"),
      script("/vendor/aceship/spine-skeleton-binary.js"),
    ]);
    if (this.disposed) return false;
    this.runtime = window.spine;
    const { webgl } = this.runtime;
    this.context = new webgl.ManagedWebGLRenderingContext(this.gl);
    this.shader = webgl.Shader.newTwoColoredTextured(this.context);
    this.batcher = new webgl.PolygonBatcher(this.context);
    this.skeletons = new webgl.SkeletonRenderer(this.context);
    this.skeletons.premultipliedAlpha = true;
    this.matrix = new webgl.Matrix4();
    const response = await fetch("/set/manifest.json");
    if (!response.ok) return false;
    this.manifest = await response.json();
    return Object.values(this.manifest).some((views) => views.back);
  }

  /** Asks for a sprite. It returns null until loaded, or if there is none. */
  model(key: string, view: View): SpriteModel | null {
    const id = `${key}/${view}`;
    const known = this.models.get(id);
    if (known) return typeof known === "string" ? null : known;
    const files = this.manifest[key]?.[view];
    if (!files || !this.runtime) return null;
    this.models.set(id, "loading");
    this.queue.push({ key: id, files });
    this.pump();
    return null;
  }

  private pump(): void {
    while (this.active < 4 && this.queue.length) {
      const { key, files } = this.queue.shift()!;
      this.active++;
      this.load(files)
        .then((model) => this.models.set(key, model))
        .catch((error) => {
          console.warn(`Sprite ${key} could not be loaded`, error);
          this.models.set(key, "missing");
        })
        .finally(() => {
          this.active--;
          if (this.disposed) return;
          this.onChange();
          this.pump();
        });
    }
  }

  private async load(files: ViewFiles): Promise<SpriteModel> {
    const { runtime } = this;
    const [skeleton, atlasText, ...images] = await Promise.all([
      file(files.skeleton).then(async (response) => new Uint8Array(await response.arrayBuffer())),
      file(files.atlas).then((response) => response.text()),
      ...files.textures.map(loadTexture),
    ]);
    if (this.disposed) throw new Error("The board was closed");
    const byName = new Map(
      files.textures.map((url, index) => [decodeURIComponent(url.split("/").pop()!), images[index]]),
    );
    const atlas = new runtime.TextureAtlas(atlasText, (name: string) => {
      const image = byName.get(name);
      if (!image) throw new Error(`The atlas names an unknown texture: ${name}`);
      return new runtime.webgl.GLTexture(this.context, image, true);
    });
    // Sprites are drawn at about a quarter size, which shimmers without mipmaps.
    for (const page of atlas.pages)
      page.texture.setFilters(runtime.TextureFilter.MipMapLinearLinear, runtime.TextureFilter.Linear);
    const attachments = new runtime.AtlasAttachmentLoader(atlas);
    const plain = attachments.newRegionAttachment;
    attachments.newRegionAttachment = (...args: unknown[]) =>
      fixTurnedRegion(plain.apply(attachments, args));
    const data = this.decode(skeleton, attachments);
    const clips: ClipInfo[] = data.animations.map((animation: any) => ({
      name: animation.name,
      duration: animation.duration,
      hits: animation.timelines
        .flatMap((timeline: any) => timeline.events ?? [])
        .filter((event: any) => /attack/i.test(event.data.name))
        .map((event: any) => event.time),
      hidden: /Skill/.test(animation.name) && hidesUnit(runtime, data, animation.name, animation.duration),
    }));
    const model: SpriteModel = {
      data,
      states: new runtime.AnimationStateData(data),
      clips: chooseClips(clips),
      info: new Map(clips.map((clip) => [clip.name, clip])),
      height: STANDARD_HEIGHT,
    };
    model.states.defaultMix = 0.12;
    model.height = this.measure(model);
    return model;
  }

  private decode(bytes: Uint8Array, attachments: any): any {
    const { runtime } = this;
    if (bytes[0] === 123) {
      const json = JSON.parse(new TextDecoder().decode(bytes));
      return new runtime.SkeletonJson(attachments).readSkeletonData(json);
    }
    if (!/^3\.[56]\./.test(spineVersion(bytes)))
      return new runtime.SkeletonBinary(attachments).readSkeletonData(bytes);
    const decoder = new window.SkeletonBinary!();
    decoder.json = {};
    decoder.data = bytes;
    decoder.initJson();
    return new runtime.SkeletonJson(attachments).readSkeletonData(toSpine38(decoder.json));
  }

  private measure(model: SpriteModel): number {
    const { skeleton, state } = this.instance(model);
    if (model.clips.idle) state.setAnimation(0, model.clips.idle, true);
    state.update(0.1);
    state.apply(skeleton);
    skeleton.updateWorldTransform();
    const offset = new this.runtime.Vector2();
    const size = new this.runtime.Vector2();
    skeleton.getBounds(offset, size, []);
    return Number.isFinite(size.y) && size.y > 50 ? size.y : STANDARD_HEIGHT;
  }

  instance(model: SpriteModel): { skeleton: any; state: any } {
    const skeleton = new this.runtime.Skeleton(model.data);
    const skin = skinToWear(model.data);
    if (skin) skeleton.setSkin(skin);
    skeleton.setToSetupPose();
    return { skeleton, state: new this.runtime.AnimationState(model.states) };
  }

  /** Starts a frame. Coordinates are CSS pixels with the origin at the bottom left. */
  begin(width: number, height: number): boolean {
    if (!this.runtime || this.disposed) return false;
    const { gl } = this;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    this.matrix.ortho2d(0, 0, width, height);
    this.shader.bind();
    this.shader.setUniformi(this.runtime.webgl.Shader.SAMPLER, 0);
    this.shader.setUniform4x4f(this.runtime.webgl.Shader.MVP_MATRIX, this.matrix.values);
    this.batcher.begin(this.shader);
    return true;
  }

  draw(skeleton: any): void {
    this.skeletons.draw(this.batcher, skeleton);
  }

  end(): void {
    this.batcher.end();
    this.shader.unbind();
  }

  dispose(): void {
    this.disposed = true;
    this.queue = [];
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
