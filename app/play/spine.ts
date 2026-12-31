// Loads set sprites and draws them all with the one Spine 3.8 runtime.
import { spineVersion } from "@/public/spine-player.js";
import { partKind } from "@/lib/finish";
import { UNIT_BY_ID } from "@/lib/game/set";
import { loadImage } from "./images";
import { canBlend, chooseClips, fitCopiedScale, hidesUnit, skinToWear, toSpine38, type ClipInfo, type ClipSet } from "@/lib/spine-convert";

/* The vendored runtime ships without type definitions. */
/* eslint-disable @typescript-eslint/no-explicit-any */
type Runtime = any;

/** A picture that is ready to draw. */
type Picture = Runtime;

type ViewFiles = { skeleton: string; atlas: string; textures: string[] };
/** `battle` faces the viewer, `back` faces away and `base` walks. */
export type View = "battle" | "back" | "base";
export type SpriteManifest = Record<string, Partial<Record<View, ViewFiles>>>;

export type SpriteModel = {
  data: any;
  states: any;
  clips: ClipSet;
  info: Map<string, ClipInfo>;
  /** Which clips blend into which, as far as anyone has asked. */
  blends: Map<string, boolean>;
  /** Idle height in skeleton units. */
  height: number;
};

/** Sprites are drawn about this tall, in skeleton units. Bosses are taller. */
export const STANDARD_HEIGHT = 420;

/** Seconds one clip takes to blend into the next. */
const MIX = 0.12;
/** Milliseconds in a frame for finding out whether clips blend. Past that they are cut, which nobody sees in a busy moment. */
const TRIAL = 4;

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

/** Lets the board draw a frame before the next piece of loading. */
const breath = () => new Promise<void>((resolve) => setTimeout(resolve, 20));

async function file(url: string): Promise<Response> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} (HTTP ${response.status})`);
  return response;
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

/**
 * Draws a part, and can lay a metal finish over it. The finish travels in
 * Spine's second colour: red is 1 plus the strength, which no real colour
 * reaches, green is silver (0) or gold (1), and blue is how far coloured areas
 * are left alone. Any other second colour is the sprite's own tint.
 */
const FINISH_SHADER = `
  precision mediump float;
  varying vec4 v_light;
  varying vec4 v_finish;
  varying vec2 v_texCoords;
  uniform sampler2D u_texture;

  vec3 metal(float light, float gold) {
    vec3 dark = mix(vec3(0.20, 0.29, 0.42), vec3(0.30, 0.14, 0.02), gold);
    vec3 body = mix(vec3(0.60, 0.74, 0.90), vec3(0.93, 0.62, 0.11), gold);
    vec3 shine = mix(vec3(0.90, 0.96, 1.0), vec3(1.0, 0.94, 0.62), gold);
    return light < 0.45 ? mix(dark, body, light / 0.45) : mix(body, shine, (light - 0.45) / 0.55);
  }

  void main() {
    vec4 texel = texture2D(u_texture, v_texCoords);
    vec4 color = vec4(texel.rgb * v_light.rgb, texel.a * v_light.a);
    vec3 finish = v_finish.rgb / max(v_light.a, 0.001);
    if (finish.r <= 1.01) color.rgb += (texel.a - texel.rgb) * v_finish.rgb;
    else if (texel.a > 0.01) {
      vec3 plain = texel.rgb / texel.a;
      float light = dot(plain, vec3(0.3, 0.59, 0.11));
      float high = max(plain.r, max(plain.g, plain.b));
      float low = min(plain.r, min(plain.g, plain.b));
      float colored = smoothstep(0.12, 0.4, high - low);
      float skin = smoothstep(0.03, 0.08, plain.r - plain.b) * smoothstep(0.5, 0.7, light);
      // Outlines stay black, so the drawing keeps its lines.
      float strength = (finish.r - 1.0) * (1.0 - finish.b * max(colored, skin)) * smoothstep(0.02, 0.1, light);
      // Black cloth stays mostly black, or gold would turn it brown.
      strength *= mix(1.0, smoothstep(0.08, 0.34, light), finish.b * 0.75);
      color.rgb = mix(color.rgb, metal(smoothstep(0.02, 0.9, light), finish.g) * color.a, strength);
    }
    gl_FragColor = color;
  }
`;

/** Strength on each kind of part, and how far its coloured areas are left alone. */
const FINISH = { gear: [0.9, 0.35], cloth: [0.75, 1] } as const;

export class SpriteRenderer {
  private runtime: Runtime = null;
  private context: any;
  private batcher: any;
  private shader: any;
  private skeletons: any;
  /** One colour per kind of part, for silver and gold. */
  private finishes: Record<"gear" | "cloth", any>[] = [];
  private kinds = new Map<string, ReturnType<typeof partKind>>();
  private matrix: any;
  readonly gl: WebGL2RenderingContext;
  private models = new Map<string, SpriteModel | "loading" | "missing">();
  private pictures = new Map<string, Picture | null>();
  private queue: { key: string; files: ViewFiles; attack?: string }[] = [];
  private active = 0;
  /** What is left of a frame's time for trying out blends. */
  private trial = TRIAL;
  /** On a processor that is behind, clips are cut unless it is known that they blend. */
  hurried = false;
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
    // The script loads once, but the board can open many times.
    if (!window.spine.fitted) fitCopiedScale(window.spine);
    window.spine.fitted = true;
    this.runtime = window.spine;
    const { webgl } = this.runtime;
    this.context = new webgl.ManagedWebGLRenderingContext(this.gl);
    const plain = webgl.Shader.newTwoColoredTextured(this.context);
    const vertex = plain.vsSource.replaceAll("v_dark", "v_finish").replaceAll("LOWP", "");
    plain.dispose();
    this.shader = new webgl.Shader(this.context, vertex, FINISH_SHADER);
    this.finishes = [0, 1].map((gold) => {
      const color = ([strength, spare]: readonly [number, number]) =>
        new this.runtime.Color(1 + strength, gold, spare, 1);
      return { gear: color(FINISH.gear), cloth: color(FINISH.cloth) };
    });
    this.batcher = new webgl.PolygonBatcher(this.context);
    this.skeletons = new webgl.SkeletonRenderer(this.context);
    this.skeletons.premultipliedAlpha = true;
    this.matrix = new webgl.Matrix4();
    const response = await fetch("/set/manifest.json");
    if (!response.ok) return false;
    const [units, summons] = await Promise.all([
      response.json(),
      fetch("/set/effects/summons.json").then((found) => (found.ok ? found.json() : {})).catch(() => ({})),
    ]);
    this.manifest = { ...summons, ...units };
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
    this.queue.push({ key: id, files, attack: UNIT_BY_ID.get(key)?.sprite.attack });
    this.pump();
    return null;
  }

  /** Asks for a sprite, and says whether it had not been asked for before. */
  asks(key: string, view: View): boolean {
    const fresh = !this.models.has(`${key}/${view}`) && this.manifest[key]?.[view] !== undefined;
    if (fresh) this.model(key, view);
    return fresh;
  }

  /** Whether there is nothing left to load. */
  get idle(): boolean {
    return !this.active && !this.queue.length && this.runtime !== null;
  }

  private pump(): void {
    while (this.active < 4 && this.queue.length) {
      const { key, files, attack } = this.queue.shift()!;
      this.active++;
      this.load(files, attack)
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

  private async load(files: ViewFiles, attack?: string): Promise<SpriteModel> {
    const { runtime } = this;
    const [skeleton, atlasText, ...images] = await Promise.all([
      file(files.skeleton).then(async (response) => new Uint8Array(await response.arrayBuffer())),
      file(files.atlas).then((response) => response.text()),
      ...files.textures.map((url) => loadImage(url, "sprite")),
    ]);
    if (this.disposed) throw new Error("The board was closed");
    const byName = new Map(
      files.textures.map((url, index) => [decodeURIComponent(url.split("/").pop()!), images[index]]),
    );
    const textures = new Map<string, unknown>();
    for (const [name, image] of byName) {
      textures.set(name, new runtime.webgl.GLTexture(this.context, image, true));
      await breath();
    }
    if (this.disposed) throw new Error("The board was closed");
    const atlas = new runtime.TextureAtlas(atlasText, (name: string) => {
      const texture = textures.get(name);
      if (!texture) throw new Error(`The atlas names an unknown texture: ${name}`);
      return texture;
    });
    // Sprites are drawn at about a quarter size, which shimmers without mipmaps.
    for (const page of atlas.pages)
      page.texture.setFilters(runtime.TextureFilter.MipMapLinearLinear, runtime.TextureFilter.Linear);
    const attachments = new runtime.AtlasAttachmentLoader(atlas);
    const plain = attachments.newRegionAttachment;
    attachments.newRegionAttachment = (...args: unknown[]) =>
      fixTurnedRegion(plain.apply(attachments, args));
    const data = await this.decode(skeleton, attachments);
    await breath();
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
      clips: chooseClips(clips, attack),
      info: new Map(clips.map((clip) => [clip.name, clip])),
      blends: new Map(),
      height: STANDARD_HEIGHT,
    };
    model.states.defaultMix = MIX;
    await breath();
    model.height = this.measure(model);
    return model;
  }

  private async decode(bytes: Uint8Array, attachments: any): Promise<any> {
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
    await breath();
    const json = toSpine38(decoder.json);
    await breath();
    return new runtime.SkeletonJson(attachments).readSkeletonData(json);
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

  /** Starts a clip, blending from the one before if that looks right. `from` skips its beginning. */
  play({ model, state }: { model: SpriteModel; state: any }, name: string, loop: boolean, from = 0, rate = 1): void {
    const last = state.getCurrent(0);
    const was = last && { name: last.animation.name, time: Math.round(last.getAnimationTime() * 10) / 10 };
    const entry = state.setAnimation(0, name, loop);
    entry.timeScale = rate;
    entry.trackTime = from;
    if (!was) return;
    const key = `${was.name}@${was.time}>${name}@${from.toFixed(1)}`;
    let blend = model.blends.get(key);
    if (blend === undefined && !this.hurried && this.trial > 0) {
      const began = performance.now();
      model.blends.set(key, (blend = canBlend(this.runtime, model.data, was, { name, time: from }, MIX)));
      this.trial -= performance.now() - began;
    }
    if (!blend) entry.mixDuration = 0;
  }

  /** Starts a frame. Coordinates are CSS pixels with the origin at the bottom left. */
  begin(width: number, height: number): boolean {
    if (!this.runtime || this.disposed) return false;
    this.trial = TRIAL;
    const { gl } = this;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    this.matrix.ortho2d(0, 0, width, height);
    this.open();
    return true;
  }

  private open(): void {
    this.shader.bind();
    this.shader.setUniformi(this.runtime.webgl.Shader.SAMPLER, 0);
    this.shader.setUniform4x4f(this.runtime.webgl.Shader.MVP_MATRIX, this.matrix.values);
    this.batcher.begin(this.shader);
  }

  /** Lets something else draw between two sprites, on the same canvas. */
  interlude(draw: () => void): void {
    this.end();
    draw();
    this.open();
  }

  private kindOf(part: string): ReturnType<typeof partKind> {
    let kind = this.kinds.get(part);
    if (!kind) this.kinds.set(part, (kind = partKind(part)));
    return kind;
  }

  /** Two stars give a unit a silver finish and three a gold one. `white` is how far it is only a white shape, from 0 to 1. */
  draw(skeleton: any, star = 1, white = 0): void {
    if (white > 0) return this.drawWhite(skeleton, white);
    const finish = this.finishes[star - 2];
    if (!finish) return this.skeletons.draw(this.batcher, skeleton);
    // Lent for this draw only: a few skill clips keep writing to a part's own tint.
    const lent: { slot: any; tint: any }[] = [];
    for (const slot of skeleton.slots) {
      const part = slot.getAttachment()?.name;
      const kind = part ? this.kindOf(part) : "body";
      const tint = slot.darkColor;
      if (kind === "body" || (tint && tint.r + tint.g + tint.b > 0)) continue;
      lent.push({ slot, tint });
      slot.darkColor = finish[kind];
    }
    this.skeletons.draw(this.batcher, skeleton);
    for (const { slot, tint } of lent) slot.darkColor = tint;
  }

  private drawWhite(skeleton: any, white: number): void {
    const tints = skeleton.slots.map((slot: any) => slot.darkColor);
    const light = new this.runtime.Color(white, white, white, 1);
    for (const slot of skeleton.slots) slot.darkColor = light;
    this.skeletons.draw(this.batcher, skeleton);
    skeleton.slots.forEach((slot: any, index: number) => (slot.darkColor = tints[index]));
  }

  /** Asks for a plain picture. It returns null until loaded. */
  picture(url: string): Picture | null {
    const known = this.pictures.get(url);
    if (known || !this.runtime) return known ?? null;
    this.pictures.set(url, null);
    const { TextureFilter, webgl } = this.runtime;
    loadImage(url, "sprite")
      .then((image) => {
        if (this.disposed) return;
        const texture = new webgl.GLTexture(this.context, image, true);
        texture.setFilters(TextureFilter.MipMapLinearLinear, TextureFilter.Linear);
        this.pictures.set(url, texture);
      })
      .catch((error) => console.warn(`Picture ${url} could not be loaded`, error));
    return null;
  }

  /** Draws a piece of a picture. Corners go round from the top left, in CSS pixels from the bottom left of the canvas. */
  drawPart(picture: Picture, corners: { x: number; y: number }[], [left, top, right, bottom]: readonly [number, number, number, number], flash: readonly number[] = [0, 0, 0]): void {
    const { gl } = this;
    this.batcher.setBlendMode(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const cuts = [[left, top], [right, top], [right, bottom], [left, bottom]];
    // Place, light, cut and second colour, as the shader for two-coloured sprites reads them.
    const points = corners.flatMap(({ x, y }, index) => [x, y, 1, 1, 1, 1, ...cuts[index], ...flash, 1]);
    this.batcher.draw(picture, points, [0, 1, 2, 2, 3, 0]);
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
