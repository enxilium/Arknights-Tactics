// What one imported effect looks like on disk. Written by scripts/import-effects.ts
// and played by simulate.ts. Lengths are in tiles, times in seconds, angles in radians.
export type Triple = [number, number, number];
export type Quad = [number, number, number, number];

/** A value over a particle's life, or over an emitter's. Lists are evenly spaced. */
export type Curve =
  | number
  /** Anything between the two. */
  | { from: number; to: number }
  | { over: number[] }
  | { low: number[]; high: number[] };

/** A colour over time. Lists hold red, green, blue and alpha in turn. */
export type Ramp = Quad | { from: Quad; to: Quad } | { over: number[] } | { low: number[]; high: number[] } | { pick: number[] };

export type Node = { parent: number; at: Triple; turn: Quad; scale: Triple; hidden?: true };

/** An animated property of one node, sampled 30 times a second. */
export type TrackKind =
  | "at" | "turn" | "scale" | "euler" | "shown" | "visible" | "tint" | "main" | "mask" | "amount" | "border";
export type Track = { node: number; kind: TrackKind; part: number; values: number[] };

export type Texture = { file: string; clamp?: true };
/** How far a layer's image slides each second, in widths and heights of that image. */
export type Scroll = [number, number];
export type Material = {
  /** Index into the pack's textures, or null for plain colour. */
  image: number | null;
  additive?: true;
  tint: Quad;
  /** Scale and offset of the image. */
  main: Quad;
  scroll?: Scroll;
  /** Uses one channel of the image as both its colour and alpha: 1 is red. */
  channel?: number;
  /** Shines at twice the strength it covers with. */
  bright?: true;
  /** Eats the image away where the mask is darker than `amount`. No image is plain white. */
  mask?: {
    image: number | null; place: Quad; amount: number; border: number; byAlpha?: true; scroll?: Scroll; part?: number;
    /** Particles' own seventh number changes the border instead of the ripple. */
    widens?: true;
  };
  /** Colours the image with a second one laid over it. */
  over?: { image: number; place: Quad; channel?: number };
  /** Ripples the image, and its mask by `mask` as much, where a second image is bright. */
  wave?: {
    image: number; place: Quad; scroll?: Scroll; part?: number; by: [number, number]; main: number; mask: number;
    /** Says where it ripples most. */
    weight?: { image: number; place: Quad };
  };
};

export type Mesh = { points: number[]; uvs: number[]; colors?: number[]; faces: number[] };

export type Shape = {
  kind: "sphere" | "hemisphere" | "cone" | "box" | "circle" | "edge" | "rectangle" | "mesh";
  at: Triple;
  turn: Triple;
  scale: Triple;
  radius: number;
  /** How much of the radius is used: 0 is the rim only. */
  thickness: number;
  arc: number;
  angle: number;
  length: number;
  scatter: number;
  outward: number;
  /** Surface points for "mesh": position and direction, six numbers each. */
  points?: number[];
};

type LayerBase = { node: number; order: number; material: Material };
export type Particles = LayerBase & {
  kind: "particles";
  time: number;
  loop?: true;
  prewarm?: true;
  delay: Curve;
  speedup: number;
  /** Particles stay where they were born when the effect moves. */
  world?: true;
  /** Which scales apply: the whole chain, its own, or only the emitter's shape. */
  scaling: "chain" | "own" | "shape";
  max: number;
  life: Curve;
  speed: Curve;
  size: Curve | [Curve, Curve, Curve];
  turn: Curve | [Curve, Curve, Curve];
  color: Ramp;
  gravity: Curve;
  rate: Curve;
  perTile: Curve;
  bursts: { at: number; count: Curve; cycles: number; gap: number; chance: number }[];
  shape?: Shape;
  sizeOver?: Curve | [Curve, Curve, Curve];
  turnOver?: Curve | [Curve, Curve, Curve];
  colorOver?: Ramp;
  velocity?: { by: [Curve, Curve, Curve]; orbit: [Curve, Curve, Curve]; radial: Curve; times: Curve; world?: true };
  force?: { by: [Curve, Curve, Curve]; world?: true };
  limit?: { speed: Curve; damp: number; drag: Curve };
  noise?: { strength: Curve; frequency: number; scroll: Curve };
  /** Eight numbers each particle adds to its material: slides of the image and of its mask, amount, ripple, slide of the ripple. */
  own?: Curve[];
  sheet?: { across: number; down: number; row: boolean; anyRow: boolean; rowIndex: number; frame: Curve; start: Curve; cycles: number };
  draw: {
    as: "sprite" | "streak" | "flat" | "upright" | "mesh";
    /** What sprites and meshes face. */
    face: "view" | "world" | "local" | "velocity";
    stretch: number;
    stretchBySpeed: number;
    pivot: Triple;
    mesh?: number;
  };
};
export type MeshLayer = LayerBase & { kind: "mesh"; mesh: number };
export type TrailLayer = LayerBase & { kind: "trail"; time: number; width: number[]; colors: number[]; step: number; tiled?: true };
/** Stretched between where an effect is and what it reaches for. */
export type LineLayer = LayerBase & { kind: "line"; width: number[]; colors: number[]; tiled?: true };
export type Layer = Particles | MeshLayer | TrailLayer | LineLayer;

export type EffectData = {
  /** Seconds the original waits before playing. */
  delay: number;
  loop?: true;
  /** Longest it may last, when the original sets one. */
  limit?: number;
  /** Where it belongs: the feet, or the middle of the body. */
  spot: "feet" | "body";
  /** Whether it is mirrored for units facing left, or turned towards a direction. */
  aim?: "mirror" | "turn";
  /** Length of its animation clips. */
  clip: number;
  nodes: Node[];
  tracks: Track[];
  layers: Layer[];
};

/** One unit's file. */
export type EffectPack = { textures: Texture[]; meshes: Mesh[]; effects: Record<string, EffectData> };

/** Samples in every curve and ramp. */
export const SAMPLES = 33;
export const TRACK_RATE = 30;
