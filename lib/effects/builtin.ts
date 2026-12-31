// Our own simple effects. They cover units without a recipe, and everyone when the
// game's effects were never imported. Drawn in white, so the player can tint them.
import type { Role } from "../game/set.ts";
import { SAMPLES, type Curve, type EffectData, type EffectPack, type Material, type Mesh, type Particles, type Quad } from "./data.ts";
import type { Moves } from "./recipes.ts";

/** Images the player paints itself, by index. */
export const PAINTED = ["glow", "streak", "ring", "plus"] as const;

const IMAGE = Object.fromEntries(PAINTED.map((name, index) => [name, index])) as Record<(typeof PAINTED)[number], number>;
const white = (alpha: number): Quad => [1, 1, 1, alpha];
const material = (image: keyof typeof IMAGE, solid = false): Material => ({
  image: IMAGE[image], tint: white(0.5), main: [1, 1, 0, 0], ...(solid ? {} : { additive: true as const }),
});
const over = (shape: (t: number) => number) => ({ over: Array.from({ length: SAMPLES }, (_, index) => shape(index / (SAMPLES - 1))) });
/** Fades out over a particle's life. */
const fading = { over: Array.from({ length: SAMPLES }, (_, index) => white(1 - (index / (SAMPLES - 1)) ** 2)).flat() };

function burst(image: keyof typeof IMAGE, count: number, life: Curve, size: number, more: Partial<Particles> = {}): Particles {
  return {
    kind: "particles", node: 0, order: 1, material: material(image), time: 0.1, delay: 0, speedup: 1, scaling: "own",
    max: 40, life, speed: 0, size, turn: 0, color: white(1), gravity: 0, rate: 0, perTile: 0,
    bursts: [{ at: 0, count, cycles: 1, gap: 0, chance: 1 }], colorOver: fading,
    draw: { as: "sprite", face: "view", stretch: 1, stretchBySpeed: 0, pivot: [0, 0, 0] }, ...more,
  };
}

const streaks = (count: number, life: number, size: number, speed: number, stretch: number): Particles =>
  burst("streak", count, life, size, {
    speed: { from: speed * 0.5, to: speed },
    shape: { kind: "sphere", at: [0, 0, 0], turn: [0, 0, 0], scale: [1, 1, 1], radius: 0.05, thickness: 1, arc: 6.2832, angle: 0, length: 0, scatter: 0, outward: 0 },
    limit: { speed: over((t) => speed * (1 - t)), damp: 0.3, drag: 0 },
    draw: { as: "streak", face: "view", stretch, stretchBySpeed: 0, pivot: [0, 0, 0] },
  });

const effect = (layers: EffectData["layers"], more: Partial<EffectData> = {}): EffectData => ({
  delay: 0, spot: "body", clip: 0, tracks: [], nodes: [{ parent: -1, at: [0, 0, 0], turn: [0, 0, 0, 1], scale: [1, 1, 1] }], layers, ...more,
});

/** Part of a ring that sweeps round, as a blade's path. */
function crescent(): Mesh {
  const mesh: Mesh = { points: [], uvs: [], colors: [], faces: [] };
  const steps = 14;
  for (let step = 0; step <= steps; step++) {
    const t = step / steps;
    const angle = 1.25 - t * 2.5;
    const width = Math.sin(Math.PI * t) * 0.2;
    for (const radius of [0.52, 0.52 - width]) {
      mesh.points.push(Math.cos(angle) * radius - 0.12, Math.sin(angle) * radius, 0);
      mesh.uvs.push(0.5, 0.5);
      mesh.colors!.push(1, 1, 1, radius === 0.52 ? t : t * 0.1);
    }
    if (step < steps) mesh.faces.push(...[0, 1, 2, 2, 1, 3].map((corner) => corner + step * 2));
  }
  return mesh;
}

const wide = over((t) => 0.6 + 0.6 * Math.sqrt(t));
const trail = (time: number, width: number, order = 1) => ({
  kind: "trail" as const, node: 0, order, material: material("glow"), time, step: 0.05,
  width: over((t) => width * (1 - t)).over, colors: over(() => 0).over.flatMap((_, index) => white(1 - index / (SAMPLES - 1))),
});

export const BUILTIN: EffectPack = {
  textures: PAINTED.map((name) => ({ file: `painted:${name}`, clamp: true })),
  meshes: [crescent()],
  effects: {
    slash: effect(
      [burst("glow", 1, 0.2, 1, { draw: { as: "mesh", face: "view", stretch: 1, stretchBySpeed: 0, pivot: [0, 0, 0], mesh: 0 }, sizeOver: over((t) => 0.85 + 0.25 * t) })],
      { aim: "mirror" },
    ),
    spark: effect([burst("glow", 1, 0.14, 0.42), streaks(5, 0.22, 0.09, 4, 2.6)]),
    flash: effect([burst("glow", 1, 0.1, 0.34)], { aim: "mirror" }),
    tracer: effect([trail(0.07, 0.1), burst("glow", 1, 9, 0.16, { colorOver: undefined })], { aim: "turn" }),
    bolt: effect([trail(0.2, 0.24), burst("glow", 1, 9, 0.42, { colorOver: undefined }), burst("glow", 1, 9, 0.18, { colorOver: undefined })], { aim: "turn" }),
    burst: effect([
      burst("glow", 1, 0.25, 0.9), streaks(9, 0.34, 0.12, 6, 3),
      burst("ring", 1, 0.32, 1.2, { color: white(0.45), sizeOver: wide, draw: { as: "flat", face: "world", stretch: 1, stretchBySpeed: 0, pivot: [0, 0, 0] } }),
    ]),
    blast: effect([
      burst("glow", 1, 0.3, 1.5), streaks(14, 0.42, 0.14, 7, 3),
      burst("ring", 1, 0.36, 1.9, { color: white(0.45), sizeOver: wide, draw: { as: "flat", face: "world", stretch: 1, stretchBySpeed: 0, pivot: [0, 0, 0] } }),
    ]),
    mend: effect([
      burst("glow", 1, 0.5, 0.9, { color: white(0.6) }),
      burst("plus", 5, { from: 0.5, to: 0.8 }, 0.17, {
        speed: { from: 0.5, to: 1.1 },
        shape: { kind: "box", at: [0, -0.15, 0], turn: [-1.5708, 0, 0], scale: [0.6, 0.1, 0.3], radius: 1, thickness: 1, arc: 6.2832, angle: 0, length: 0, scatter: 0, outward: 0 },
      }),
    ]),
    guard: effect([burst("ring", 1, 0.45, 1.1, { sizeOver: over((t) => 1.2 - 0.3 * t) }), burst("glow", 1, 0.3, 1)]),
  },
};

/** What each role shows when nothing better is known. A recipe fills in over it. */
export const BY_ROLE: Record<Role, { attack: Moves; skill: Moves }> = {
  tank: { attack: { start: [{ effect: "slash", with: "hit", muzzle: [0.4, 0] }], hit: ["spark"] }, skill: { start: [{ effect: "slash", with: "hit", muzzle: [0.4, 0] }], hit: ["burst"], aura: ["guard"] } },
  fighter: { attack: { start: [{ effect: "slash", with: "hit", muzzle: [0.4, 0] }], hit: ["spark"] }, skill: { start: [{ effect: "slash", with: "hit", muzzle: [0.4, 0] }], hit: ["burst"] } },
  assassin: { attack: { start: [{ effect: "slash", with: "hit", muzzle: [0.4, 0] }], hit: ["spark"] }, skill: { start: [{ effect: "slash", with: "hit", muzzle: [0.4, 0] }], hit: ["burst"] } },
  marksman: { attack: { start: [{ effect: "flash", with: "hit", muzzle: [0, 0] }], trail: "tracer", hit: ["spark"] }, skill: { start: [{ effect: "flash", with: "hit", muzzle: [0, 0] }], trail: "bolt", hit: ["burst"] } },
  caster: { attack: { trail: "bolt", hit: ["spark"] }, skill: { trail: "bolt", hit: ["blast"] } },
  healer: { attack: { trail: "bolt", hit: ["spark"] }, skill: { trail: "bolt", hit: ["spark"], mend: ["mend"] } },
  support: { attack: { trail: "bolt", hit: ["spark"] }, skill: { trail: "bolt", hit: ["burst"] } },
};
