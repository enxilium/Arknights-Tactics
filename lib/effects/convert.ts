// Turns the game's effect prefabs into EffectData. It reads through a Library and
// never touches files, apart from asking `texture` to save an image.
import type { Archive, Fields, Found, Library, Ref } from "../unity/bundle.ts";
import { crc32 } from "../unity/texture.ts";
import {
  SAMPLES, TRACK_RATE, type Curve, type EffectData, type EffectPack, type Layer, type Material, type Mesh,
  type Particles, type Quad, type Ramp, type Scroll, type Shape, type Track, type TrackKind, type Triple,
} from "./data.ts";

const CLASS = {
  object: 1, transform: 4, meshRenderer: 23, meshFilter: 33, script: 114, animator: 95, trail: 96, line: 120, particles: 198,
  particleRenderer: 199, bundle: 142,
};

const tidy = (value: number) => {
  const rounded = Number(value.toFixed(4));
  return Number.isFinite(rounded) ? rounded + 0 : 0;
};
const triple = ({ x, y, z }: Fields): Triple => [tidy(x), tidy(y), tidy(z)];
const quad = ({ x, y, z, w }: Fields): Quad => [tidy(x), tidy(y), tidy(z), tidy(w)];
const rgba = ({ r, g, b, a }: Fields): Quad => [tidy(r), tidy(g), tidy(b), tidy(a)];

// ---- Curves ---------------------------------------------------------------

function keyed(keys: Fields[], time: number): number {
  if (!keys.length) return 0;
  if (time <= keys[0].time) return keys[0].value;
  const next = keys.findIndex((key) => key.time > time);
  if (next < 0) return keys[keys.length - 1].value;
  const [a, b] = [keys[next - 1], keys[next]];
  // An endless slope marks a step.
  if (!Number.isFinite(a.outSlope) || !Number.isFinite(b.inSlope)) return a.value;
  const span = b.time - a.time;
  const t = (time - a.time) / span;
  const [t2, t3] = [t * t, t * t * t];
  return (
    (2 * t3 - 3 * t2 + 1) * a.value + (t3 - 2 * t2 + t) * span * a.outSlope +
    (3 * t2 - 2 * t3) * b.value + (t3 - t2) * span * b.inSlope
  );
}

const sampled = (keys: Fields[], times: number) =>
  Array.from({ length: SAMPLES }, (_, index) => tidy(keyed(keys, index / (SAMPLES - 1)) * times));

export function curveOf(source: Fields): Curve {
  const { minMaxState, scalar, minScalar, maxCurve, minCurve } = source;
  if (minMaxState === 0) return tidy(scalar);
  if (minMaxState === 3) return minScalar === scalar ? tidy(scalar) : { from: tidy(minScalar), to: tidy(scalar) };
  const high = sampled(maxCurve.m_Curve, scalar);
  if (minMaxState === 1) return high.every((value) => value === high[0]) ? high[0] : { over: high };
  return { low: sampled(minCurve.m_Curve, scalar), high };
}

function gradient(source: Fields): number[] {
  const channel = (stamp: string, count: number, read: (key: Fields) => number) => (time: number) => {
    const keys = Array.from({ length: count }, (_, index) => ({
      time: source[`${stamp}${index}`] / 65535, value: read(source[`key${index}`]),
    }));
    const next = keys.findIndex((key) => key.time >= time);
    if (next < 0) return keys[keys.length - 1]?.value ?? 1;
    if (next === 0 || source.m_Mode === 1) return keys[next].value;
    const [a, b] = [keys[next - 1], keys[next]];
    return a.value + ((b.value - a.value) * (time - a.time)) / (b.time - a.time || 1);
  };
  const parts = [
    channel("ctime", source.m_NumColorKeys, (key) => key.r), channel("ctime", source.m_NumColorKeys, (key) => key.g),
    channel("ctime", source.m_NumColorKeys, (key) => key.b), channel("atime", source.m_NumAlphaKeys, (key) => key.a),
  ];
  return Array.from({ length: SAMPLES }, (_, index) => parts.map((part) => tidy(part(index / (SAMPLES - 1))))).flat();
}

export function rampOf(source: Fields): Ramp {
  switch (source.minMaxState) {
    case 0: return rgba(source.maxColor);
    case 1: return { over: gradient(source.maxGradient) };
    case 2: return { from: rgba(source.minColor), to: rgba(source.maxColor) };
    case 3: return { low: gradient(source.minGradient), high: gradient(source.maxGradient) };
    default: return { pick: gradient(source.maxGradient) };
  }
}

// ---- Meshes ---------------------------------------------------------------

const PLANE: Mesh = {
  points: [-0.5, -0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0], uvs: [0, 0, 1, 0, 0, 1, 1, 1], faces: [0, 3, 1, 3, 0, 2],
};

/** One vertex channel as plain numbers. */
function channel(mesh: Fields, index: number): number[] | null {
  const { m_Channels: channels, m_VertexCount: count, m_DataSize: bytes } = mesh.m_VertexData;
  const wanted = channels[index];
  const size = wanted ? wanted.dimension & 15 : 0;
  if (!size) return null;
  const width = (format: number) => (format === 0 ? 4 : format === 1 || format === 4 || format === 5 ? 2 : 1);
  const stride = (stream: number) => {
    let end = 0;
    for (const { stream: own, offset, format, dimension } of channels)
      if (own === stream && dimension & 15) end = Math.max(end, offset + width(format) * (dimension & 15));
    return Math.ceil(end / 4) * 4;
  };
  let start = 0;
  for (let stream = 0; stream < wanted.stream; stream++) start = Math.ceil((start + stride(stream) * count) / 16) * 16;
  const step = stride(wanted.stream);
  const out: number[] = [];
  for (let vertex = 0; vertex < count; vertex++)
    for (let part = 0; part < size; part++) {
      const at = start + vertex * step + wanted.offset + part * width(wanted.format);
      if (wanted.format === 0) out.push(tidy(bytes.readFloatLE(at)));
      else if (wanted.format === 1) out.push(tidy(half(bytes.readUInt16LE(at))));
      else if (wanted.format === 2) out.push(tidy(bytes[at] / 255));
      else throw new Error(`Vertex format ${wanted.format} is not supported`);
    }
  return out;
}

function half(bits: number): number {
  const power = (bits >> 10) & 31;
  const rest = bits & 1023;
  return (bits & 0x8000 ? -1 : 1) * (power ? 2 ** (power - 15) * (1 + rest / 1024) : (rest / 1024) * 2 ** -14);
}

function meshOf(source: Fields): Mesh {
  const points = channel(source, 0);
  if (!points) throw new Error(`The mesh ${source.m_Name} has no points`);
  const count = points.length / 3;
  const wide = source.m_IndexFormat === 1;
  const bytes: Buffer = source.m_IndexBuffer;
  const faces: number[] = [];
  for (const part of source.m_SubMeshes)
    for (let index = 0; index < part.indexCount; index++) {
      const at = part.firstByte + index * (wide ? 4 : 2);
      faces.push((wide ? bytes.readUInt32LE(at) : bytes.readUInt16LE(at)) + part.baseVertex);
    }
  const mesh: Mesh = { points, uvs: channel(source, 4) ?? new Array(count * 2).fill(0), faces };
  const colors = channel(source, 3);
  if (colors?.some((value) => value !== 1)) mesh.colors = colors;
  return mesh;
}

// ---- Animation clips ------------------------------------------------------

type Curves = (time: number) => number[];

/** Unity splits a clip's curves into three stores, numbered one after the other. */
function clipCurves(clip: Fields): Curves {
  const { m_StreamedClip: streamed, m_DenseClip: dense, m_ConstantClip: constant } = clip.m_MuscleClip.m_Clip.data;
  const words = Buffer.from(Uint32Array.from(streamed.data).buffer);
  const keys: { time: number; parts: number[] }[][] = Array.from({ length: streamed.curveCount }, () => []);
  for (let at = 0; at + 8 <= words.length; ) {
    const time = words.readFloatLE(at);
    const count = words.readUInt32LE(at + 4);
    at += 8;
    for (let key = 0; key < count; key++, at += 20)
      keys[words.readUInt32LE(at)]?.push({ time, parts: [4, 8, 12, 16].map((offset) => words.readFloatLE(at + offset)) });
  }
  return (time) => {
    const values = keys.map((list) => {
      let key = list[0];
      for (const next of list) if (next.time <= time + 1e-6) key = next;
      if (!key) return 0;
      const t = Number.isFinite(key.time) ? time - key.time : 0;
      const [a, b, c, d] = key.parts;
      return ((a * t + b) * t + c) * t + d;
    });
    const frame = Math.max(0, Math.min(dense.m_FrameCount - 1, Math.round((time - dense.m_BeginTime) * dense.m_SampleRate)));
    for (let index = 0; index < dense.m_CurveCount; index++)
      values.push(dense.m_SampleArray[frame * dense.m_CurveCount + index]);
    return values.concat(constant.data);
  };
}

const short = (name: string) => crc32(Buffer.from(name)) & 0x0fffffff;
const MATERIAL: [number, TrackKind][] = [
  [short("_TintColor"), "tint"], [short("_MainColor"), "tint"], [short("_MainTex_ST"), "main"],
  [short("_DissolveTex_ST"), "mask"], [short("_Amount"), "amount"], [short("_BorderWidth"), "border"],
  [short("_DissolveIntensity"), "amount"], [short("_DissolveTex_01_ST"), "mask"], [short("_Amount_01"), "amount"], [short("_BorderWidth_01"), "border"],
];
const TRANSFORM: Record<number, [TrackKind, number]> = { 1: ["at", 3], 2: ["turn", 4], 3: ["scale", 3], 4: ["euler", 3] };
const ACTIVE = crc32(Buffer.from("m_IsActive"));
const ENABLED = crc32(Buffer.from("m_Enabled"));

/** Unity names animated nodes by a checksum of their path below the animator. */
function clipTracks(clip: Fields, nodeAt: Map<number, number>): Track[] {
  const curves = clipCurves(clip);
  const length = clip.m_MuscleClip.m_StopTime;
  const frames = Array.from({ length: Math.ceil(length * TRACK_RATE - 1e-3) + 1 }, (_, index) =>
    curves(Math.min(length, index / TRACK_RATE)),
  );
  const tracks: Track[] = [];
  let at = 0;
  for (const { path, attribute, typeID } of clip.m_ClipBindingConstant.genericBindings) {
    let found: [TrackKind, number] | null = null;
    let first = 0;
    let count = 1;
    if (typeID === CLASS.transform) {
      found = TRANSFORM[attribute] ?? null;
      count = found?.[1] ?? 1;
    } else if (typeID === CLASS.object && attribute === ACTIVE) found = ["shown", 1];
    else if (attribute === ENABLED) found = ["visible", 1];
    else if (typeID !== CLASS.script) {
      const kind = MATERIAL.find(([hash]) => hash === (attribute & 0x0fffffff))?.[1];
      if (kind) found = [kind, 1];
      // The top bits say which part of a colour or placement this is.
      if (!(attribute >>> 31)) first = (attribute >>> 28) & 3;
    }
    const node = nodeAt.get(path);
    if (found && node !== undefined)
      for (let part = 0; part < count; part++) {
        const values = frames.map((frame) => tidy(frame[at + part]));
        const still = values.every((value) => value === values[0]);
        tracks.push({ node, kind: found[0], part: first + part, values: still ? [values[0]] : values });
      }
    at += count;
  }
  return tracks;
}

// ---- Numbers particles hand to their material -----------------------------

/** How many numbers each kind of vertex stream takes, for those that share the space after the image place. */
const streamSize = (kind: number) =>
  kind >= 23 && kind <= 38 ? ((kind - 23) % 4) + 1 : (({ 5: 2, 6: 2, 7: 2, 10: 3, 13: 2, 14: 3, 16: 3, 18: 3, 19: 3 }) as Record<number, number>)[kind] ?? 1;

/** The eight numbers after a vertex's image place, in the order the shaders read them. */
export function ownNumbers(system: Fields, drawn: Fields): Curve[] | null {
  const data = system.CustomDataModule;
  if (!data?.enabled || !drawn.m_UseCustomVertexStreams) return null;
  const own: Curve[] = [];
  for (const kind of [...drawn.m_VertexStreams].slice([...drawn.m_VertexStreams].indexOf(4) + 1))
    for (let index = 0; index < streamSize(kind); index++) {
      const set = kind >= 31 && kind <= 34 ? 0 : kind >= 35 && kind <= 38 ? 1 : null;
      const given = set !== null && data[`mode${set}`] === 1 && index < data[`vectorComponentCount${set}`];
      own.push(given ? curveOf(data[`vector${set}_${index}`]) : 0);
    }
  const eight = Array.from({ length: 8 }, (_, index) => own[index] ?? 0);
  return eight.some((curve) => curve !== 0) ? eight : null;
}

// ---- Prefabs --------------------------------------------------------------

type Component = Found & { data: Fields };
type Saver = (name: string, texture: Fields, archive: Archive) => { file: string; clamp?: true };

export class Converter {
  readonly pack: EffectPack = { textures: [], meshes: [], effects: {} };
  /** What could not be brought over, for the import report. */
  readonly problems: string[] = [];
  private textures = new Map<string, number | null>();
  private meshes = new Map<string, number | null>();
  private library: Library;
  private save: Saver;

  constructor(library: Library, save: Saver) {
    this.library = library;
    this.save = save;
  }

  /** The prefabs a bundle offers, by file name. */
  prefabs(archive: Archive): Map<string, string> {
    const list = new Map<string, string>();
    for (const [id, { classId }] of archive.objects) {
      if (classId !== CLASS.bundle) continue;
      for (const { first, second } of this.library.get({ archive, id }).m_Container) {
        const name = /([^/]+)\.prefab$/.exec(first)?.[1];
        if (name) list.set(name, second.asset.m_PathID);
      }
    }
    return list;
  }

  add(name: string, archive: Archive, root: string): void {
    const { library } = this;
    const read = (ref: Ref) => {
      const found = library.follow(archive, ref);
      return found && { ...found, data: library.get(found) };
    };
    const effect: EffectData = { delay: 0, spot: "body", clip: 0, nodes: [], tracks: [], layers: [] };
    const animators: { node: number; data: Fields }[] = [];
    const paths: string[] = [];
    const children = new Set<string>();
    const makers: (() => void)[] = [];

    const walk = (id: string, parent: number, path: string) => {
      const object = library.get({ archive, id });
      const parts: Component[] = object.m_Component.map(({ component }: Fields) => read(component)).filter(Boolean);
      const part = (classId: number) => parts.find((found) => found.classId === classId)?.data;
      const place = part(CLASS.transform);
      const node = effect.nodes.length;
      const own = parent < 0 ? { x: 0, y: 0, z: 0 } : place.m_LocalPosition;
      effect.nodes.push({
        parent, at: triple(own), turn: parent < 0 ? [0, 0, 0, 1] : quad(place.m_LocalRotation),
        scale: triple(place.m_LocalScale), ...(object.m_IsActive || parent < 0 ? {} : { hidden: true as const }),
      });
      paths.push(path);
      const animator = part(CLASS.animator);
      if (animator?.m_Enabled) animators.push({ node, data: animator });
      if (parent < 0)
        for (const { classId, data } of parts)
          if (classId === CLASS.script && "_rotateType" in data) this.settings(effect, data);

      const system = parts.find(({ classId }) => classId === CLASS.particles);
      const drawn = part(CLASS.particleRenderer);
      if (system?.data.EmissionModule.enabled && drawn?.m_Enabled) {
        for (const { emitter } of system.data.SubModule.enabled ? system.data.SubModule.subEmitters : [])
          children.add(emitter.m_PathID);
        makers.push(() => {
          // These wait for another particle, which the player does not follow.
          if (children.has(system.id)) return;
          const layer = this.particles(archive, node, system.data, drawn, `${name}/${object.m_Name}`);
          if (layer) effect.layers.push(layer);
        });
      }
      const solid = part(CLASS.meshRenderer);
      const filter = part(CLASS.meshFilter);
      if (solid?.m_Enabled && filter) {
        const material = this.material(archive, solid.m_Materials[0], `${name}/${object.m_Name}`);
        const mesh = this.mesh(archive, filter.m_Mesh);
        if (material && mesh !== null)
          effect.layers.push({ kind: "mesh", node, order: solid.m_SortingOrder, material, mesh });
      }
      const trail = part(CLASS.trail);
      if (trail?.m_Enabled && trail.m_Emitting) {
        const material = this.material(archive, trail.m_Materials[0], `${name}/${object.m_Name}`);
        const { widthCurve, widthMultiplier, colorGradient, textureMode } = trail.m_Parameters;
        if (material)
          effect.layers.push({
            kind: "trail", node, order: trail.m_SortingOrder, material, time: tidy(trail.m_Time),
            width: sampled(widthCurve.m_Curve, widthMultiplier), colors: gradient(colorGradient),
            step: Math.max(0.02, tidy(trail.m_MinVertexDistance)), ...(textureMode ? { tiled: true as const } : {}),
          });
      }
      const line = part(CLASS.line);
      if (line?.m_Enabled) {
        const { widthCurve, widthMultiplier, colorGradient, textureMode } = line.m_Parameters;
        for (const { m_PathID, m_FileID } of line.m_Materials) {
          const material = this.material(archive, { m_PathID, m_FileID }, `${name}/${object.m_Name}`);
          if (material)
            effect.layers.push({
              kind: "line", node, order: line.m_SortingOrder, material,
              width: sampled(widthCurve.m_Curve, widthMultiplier), colors: gradient(colorGradient), ...(textureMode ? { tiled: true as const } : {}),
            });
        }
      }
      for (const child of place.m_Children)
        walk(read(child)!.data.m_GameObject.m_PathID, node, "");
      if (parent < 0) return;
      paths[node] = object.m_Name;
    };
    walk(root, -1, "");
    for (const make of makers) make();

    const pathBelow = (node: number, top: number): string | null => {
      const names: string[] = [];
      for (let at = node; at !== top; at = effect.nodes[at].parent) {
        if (at < 0) return null;
        names.unshift(paths[at]);
      }
      return names.join("/");
    };
    for (const { node, data } of animators) {
      const controller = library.follow(archive, data.m_Controller);
      const clip = controller && this.clipOf(controller);
      if (!clip) continue;
      const nodeAt = new Map<number, number>();
      effect.nodes.forEach((_, index) => {
        const path = pathBelow(index, node);
        if (path !== null) nodeAt.set(crc32(Buffer.from(path)), index);
      });
      effect.tracks.push(...clipTracks(clip, nodeAt));
      effect.clip = Math.max(effect.clip, tidy(clip.m_MuscleClip.m_StopTime));
    }
    effect.layers.sort((a, b) => a.order - b.order);
    this.pack.effects[name] = effect;
  }

  private settings(effect: EffectData, data: Fields): void {
    effect.delay = tidy(data._delayToPlay);
    if (data._isLoop) effect.loop = true;
    if (data._maxLifetime > 0) effect.limit = tidy(data._maxLifetime);
    if (data._rotateType === 1) effect.aim = "mirror";
    if (data._rotateType === 2) effect.aim = "turn";
    effect.spot = [0, 2].includes(data._spawnLocation) ? "body" : "feet";
  }

  /** The clip a controller starts with. */
  private clipOf(controller: Found): Fields | null {
    const { m_AnimationClips: clips, m_Controller: graph } = this.library.get(controller);
    const machine = graph.m_StateMachineArray[0]?.data;
    const state = machine?.m_StateConstantArray[machine.m_DefaultState]?.data;
    const index = state?.m_BlendTreeConstantArray[0]?.data.m_NodeArray[0]?.data.m_ClipID ?? 0;
    const found = clips[index] && this.library.follow(controller.archive, clips[index]);
    return found ? this.library.get(found) : null;
  }

  private mesh(archive: Archive, ref: Ref): number | null {
    const found = this.library.follow(archive, ref);
    // Unity's own quad is built in rather than stored in a file.
    const key = found ? `${found.archive.name}/${found.id}` : `builtin/${ref.m_PathID}`;
    const known = this.meshes.get(key);
    if (known !== undefined) return known;
    let mesh: Mesh | null = null;
    if (found) mesh = meshOf(this.library.get(found));
    else if (ref.m_PathID === "10210") mesh = PLANE;
    else if (ref.m_PathID !== "0") this.problems.push(`mesh ${ref.m_PathID} was not found`);
    const index = mesh ? this.pack.meshes.push(mesh) - 1 : null;
    this.meshes.set(key, index);
    return index;
  }

  private texture(archive: Archive, ref: Ref, user: string): number | null {
    const found = this.library.follow(archive, ref);
    if (!found) {
      if (ref.m_PathID !== "0") this.problems.push(`${user}: its texture was not found`);
      return null;
    }
    const key = `${found.archive.name}/${found.id}`;
    const known = this.textures.get(key);
    if (known !== undefined) return known;
    const data = this.library.get(found);
    let index: number | null = null;
    try {
      index = this.pack.textures.push(this.save(data.m_Name, data, found.archive)) - 1;
    } catch (error) {
      this.problems.push(`${user}: ${data.m_Name}: ${(error as Error).message}`);
    }
    this.textures.set(key, index);
    return index;
  }

  private material(archive: Archive, ref: Ref | undefined, user: string): Material | null {
    const found = ref && this.library.follow(archive, ref);
    // A missing material is a leftover placeholder: the game draws nothing there.
    if (!found) return null;
    const data = this.library.get(found);
    const shader = this.library.follow(found.archive, data.m_Shader);
    const form: Fields | null = shader && this.library.get(shader).m_ParsedForm;
    const name: string = form?.m_Name ?? "";
    if (/Rim|Distort|HeatHaze/i.test(name)) return null;
    const { m_TexEnvs, m_Floats, m_Colors } = data.m_SavedProperties;
    const pick = (list: Fields[], key: string) => list.find(({ first }) => first === key)?.second;
    const place = (slot: Fields): Quad => [
      tidy(slot.m_Scale.x), tidy(slot.m_Scale.y), tidy(slot.m_Offset.x), tidy(slot.m_Offset.y),
    ];
    const number = (key: string, otherwise: number) => tidy(pick(m_Floats, key) ?? otherwise);
    /** Materials keep settings of shaders they used before. Only those the shader has count. */
    const has = (key: string) => !form || form.m_PropInfo.m_Props.some(({ m_Name }: Fields) => m_Name === key);
    const main = pick(m_TexEnvs, "_MainTex");
    const tint = ["_TintColor", "_MainColor"].filter(has).map((key) => pick(m_Colors, key)).find(Boolean);
    const material: Material = {
      image: main ? this.texture(found.archive, main.m_Texture, user) : null,
      tint: tint ? rgba(tint) : [0.5, 0.5, 0.5, 0.5], main: main ? place(main) : [1, 1, 0, 0],
    };
    if (main && main.m_Texture.m_PathID !== "0" && material.image === null) return null;
    const custom = /CustomData/.test(name);
    if (/Add/.test(name) || (custom && number("_DstBlend", 10) === 1)) material.additive = true;
    const channelUsed = has("_MainTexChannel") ? number("_MainTexChannel", 0) : 0;
    if (channelUsed) material.channel = channelUsed;
    if (custom) material.tint = [...material.tint.slice(0, 3), tidy(material.tint[3] * number("_Opacity", 1))] as Quad;
    if (number("_PremultiplyAlpha", 5) === 1) material.bright = true;
    /** One more image of this material, unless its slot is empty. */
    const image = (slot: Fields | undefined) => (slot ? this.texture(found.archive, slot.m_Texture, user) : null);
    const scroll = (part: string): { scroll?: Scroll } => {
      const speeds: Scroll = [number(`_${part}USpeed`, 0), number(`_${part}VSpeed`, 0)];
      return custom && speeds.some(Boolean) ? { scroll: speeds } : {};
    };
    const part = (key: string) => (has(key) && number(key, 0) ? { part: number(key, 0) } : {});
    Object.assign(material, scroll("Main"));
    const tween = has("_UVTween") && /Dissolve/.test(name) ? pick(m_Colors, "_UVTween") : null;
    if (tween && (tween.r || tween.g)) material.scroll = [tidy(tween.r), tidy(tween.g)];
    if (/\/Ram\//.test(name)) {
      const slot = pick(m_TexEnvs, "_RamTex");
      const over = image(slot);
      const used = has("_RamTexChannel") ? number("_RamTexChannel", 0) : 0;
      if (over !== null) material.over = { image: over, place: place(slot), ...(used ? { channel: used } : {}) };
    }
    if (custom && /isturb/.test(name)) {
      const slot = pick(m_TexEnvs, "_DisturbTex");
      const wave = image(slot);
      const weigh = has("_WeightTex") ? pick(m_TexEnvs, "_WeightTex") : undefined;
      const weight = image(weigh);
      if (wave !== null)
        material.wave = {
          image: wave, place: place(slot), ...scroll("Disturb"), ...part("_DisturbTexChannel"),
          by: [number("_IntensityU", 0), number("_IntensityV", 0)],
          main: has("_DisturbInfluenceMainUV") ? number("_DisturbInfluenceMainUV", 1) : 1, mask: number("_DisturbInfluenceDissolveUV", 0),
          ...(weight === null ? {} : { weight: { image: weight, place: place(weigh!) } }),
        };
      // Without a mask image it still fades as each particle's own amount grows.
      const mask = pick(m_TexEnvs, "_DissolveTex");
      material.mask = {
        image: image(mask), place: mask ? place(mask) : [1, 1, 0, 0], amount: number("_Amount", 0),
        border: Math.max(0.001, number("_BorderWidth", 0.1)), ...scroll("Dissolve"), ...part("_DissolvTexChannel"),
      };
      return material;
    }
    // A few dissolve twice over. The first does nearly all of it.
    const once = /Double/.test(name) ? "_01" : "";
    const mask = pick(m_TexEnvs, `_DissolveTex${once}`);
    if (/Dissolve/.test(name) && mask && !(custom && !number("_UseDissolveTex", 0))) {
      const hole = image(mask);
      if (hole !== null)
        material.mask = {
          image: hole, place: place(mask), amount: number(custom ? "_DissolveIntensity" : `_Amount${once}`, 0),
          border: Math.max(0.001, number(`_BorderWidth${once}`, 0.1)),
          ...(/VertexColor/.test(name) ? { byAlpha: true as const } : {}),
          ...(custom ? { widens: true as const, ...part("_DissolvTexChannel"), ...scroll("Dissolve") } : {}),
          ...(tween && (tween.b || tween.a) ? { scroll: [tidy(tween.b), tidy(tween.a)] as Scroll } : {}),
        };
    }
    return material;
  }

  private particles(archive: Archive, node: number, system: Fields, drawn: Fields, user: string): Particles | null {
    const material = this.material(archive, drawn.m_Materials[0], user);
    if (!material || drawn.m_RenderMode === 5) return null;
    const { InitialModule: first, EmissionModule: emission } = system;
    const three = (module: Fields, x: string, y: string, z: string): [Curve, Curve, Curve] => [
      curveOf(module[x]), curveOf(module[y]), curveOf(module[z]),
    ];
    const as = (["sprite", "streak", "flat", "upright", "mesh"] as const)[drawn.m_RenderMode];
    const mesh = as === "mesh" ? this.mesh(archive, drawn.m_Mesh) : null;
    if (as === "mesh" && mesh === null) return null;
    const layer: Particles = {
      kind: "particles", node, order: drawn.m_SortingOrder, material,
      time: tidy(system.lengthInSec), delay: curveOf(system.startDelay), speedup: tidy(system.simulationSpeed),
      scaling: (["chain", "own", "shape"] as const)[system.scalingMode], max: first.maxNumParticles,
      life: curveOf(first.startLifetime), speed: curveOf(first.startSpeed),
      size: first.size3D ? three(first, "startSize", "startSizeY", "startSizeZ") : curveOf(first.startSize),
      turn: first.rotation3D ? three(first, "startRotationX", "startRotationY", "startRotation") : curveOf(first.startRotation),
      color: rampOf(first.startColor), gravity: curveOf(first.gravityModifier),
      rate: curveOf(emission.rateOverTime), perTile: curveOf(emission.rateOverDistance),
      bursts: emission.m_Bursts.map((burst: Fields) => ({
        at: tidy(burst.time), count: curveOf(burst.countCurve), cycles: burst.cycleCount, gap: tidy(burst.repeatInterval),
        chance: tidy(burst.probability),
      })),
      draw: {
        as, face: (["view", "world", "local", "view", "velocity"] as const)[drawn.m_RenderAlignment],
        stretch: tidy(drawn.m_LengthScale), stretchBySpeed: tidy(drawn.m_VelocityScale), pivot: triple(drawn.m_Pivot),
        ...(mesh === null ? {} : { mesh }),
      },
    };
    if (system.looping) layer.loop = true;
    if (system.looping && system.prewarm) layer.prewarm = true;
    if (system.moveWithTransform === 1) layer.world = true;
    const { ShapeModule, SizeModule, RotationModule, ColorModule, VelocityModule, ForceModule } = system;
    if (ShapeModule.enabled) layer.shape = this.shape(archive, ShapeModule);
    if (SizeModule.enabled) layer.sizeOver = SizeModule.separateAxes ? three(SizeModule, "curve", "y", "z") : curveOf(SizeModule.curve);
    if (RotationModule.enabled) layer.turnOver = RotationModule.separateAxes ? three(RotationModule, "x", "y", "curve") : curveOf(RotationModule.curve);
    if (ColorModule.enabled) layer.colorOver = rampOf(ColorModule.gradient);
    if (VelocityModule.enabled)
      layer.velocity = {
        by: three(VelocityModule, "x", "y", "z"), orbit: three(VelocityModule, "orbitalX", "orbitalY", "orbitalZ"),
        radial: curveOf(VelocityModule.radial), times: curveOf(VelocityModule.speedModifier),
        ...(VelocityModule.inWorldSpace ? { world: true as const } : {}),
      };
    if (ForceModule.enabled)
      layer.force = { by: three(ForceModule, "x", "y", "z"), ...(ForceModule.inWorldSpace ? { world: true as const } : {}) };
    const { ClampVelocityModule: clamp, NoiseModule: noise, UVModule: sheet } = system;
    if (clamp.enabled)
      layer.limit = { speed: curveOf(clamp.separateAxis ? clamp.x : clamp.magnitude), damp: tidy(clamp.dampen), drag: curveOf(clamp.drag) };
    if (noise.enabled)
      layer.noise = { strength: curveOf(noise.strength), frequency: tidy(noise.frequency), scroll: curveOf(noise.scrollSpeed) };
    const own = ownNumbers(system, drawn);
    if (own) layer.own = own;
    if (sheet.enabled && sheet.mode === 0 && sheet.tilesX * sheet.tilesY > 1)
      layer.sheet = {
        across: sheet.tilesX, down: sheet.tilesY, row: sheet.animationType === 1, anyRow: sheet.rowMode === 1,
        rowIndex: sheet.rowIndex, frame: curveOf(sheet.frameOverTime), start: curveOf(sheet.startFrame), cycles: sheet.cycles,
      };
    return layer;
  }

  private shape(archive: Archive, source: Fields): Shape {
    const kinds: Record<number, [Shape["kind"], rim?: boolean]> = {
      0: ["sphere"], 1: ["sphere", true], 2: ["hemisphere"], 3: ["hemisphere", true], 4: ["cone"], 5: ["box"],
      6: ["mesh"], 7: ["cone", true], 8: ["cone"], 9: ["cone", true], 10: ["circle"], 11: ["circle", true], 12: ["edge"],
      15: ["box"], 16: ["box"], 17: ["circle"], 18: ["rectangle"],
    };
    const [kind, rim] = kinds[source.type] ?? ["sphere"];
    const angle = (degrees: number) => tidy((degrees * Math.PI) / 180);
    const { x, y, z } = source.m_Rotation;
    const shape: Shape = {
      kind, at: triple(source.m_Position), turn: [angle(x), angle(y), angle(z)], scale: triple(source.m_Scale),
      radius: tidy(source.radius.value), thickness: rim ? 0 : tidy(source.radiusThickness), arc: angle(source.arc.value),
      angle: angle(source.angle), length: source.type === 8 || source.type === 9 ? tidy(source.length) : 0,
      scatter: tidy(source.randomDirectionAmount), outward: tidy(source.sphericalDirectionAmount),
    };
    if (kind !== "mesh") return shape;
    const found = this.library.follow(archive, source.m_Mesh);
    const mesh = found && this.library.get(found);
    const points = mesh && channel(mesh, 0);
    const normals = mesh && channel(mesh, 1);
    if (!points || !normals) return { ...shape, kind: "sphere", radius: 0.5, thickness: 0 };
    // Enough of the surface to scatter particles over it.
    const count = points.length / 3;
    const step = Math.max(1, Math.floor(count / 96));
    shape.points = [];
    for (let index = 0; index < count; index += step)
      shape.points.push(...points.slice(index * 3, index * 3 + 3), ...normals.slice(index * 3, index * 3 + 3));
    return shape;
  }
}

export type { Layer };
