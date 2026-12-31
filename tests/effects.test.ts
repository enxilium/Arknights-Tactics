import assert from "node:assert/strict";
import { test } from "node:test";
import { BUILTIN, BY_ROLE, PAINTED } from "../lib/effects/builtin.ts";
import type { EffectData, EffectPack, Particles } from "../lib/effects/data.ts";
import { allMoves, namedEffects, RECIPES } from "../lib/effects/recipes.ts";
import { ownNumbers } from "../lib/effects/convert.ts";
import { Playing, valueAt, type Look, type Sink } from "../lib/effects/simulate.ts";
import { NPCS, SUI } from "../lib/game/set.ts";

const plain: Particles = {
  kind: "particles", node: 0, order: 1, material: { image: 0, tint: [0.5, 0.5, 0.5, 0.5], main: [1, 1, 0, 0] },
  time: 1, delay: 0, speedup: 1, scaling: "own", max: 100, life: 0.5, speed: 0, size: 1, turn: 0, color: [1, 1, 1, 1],
  gravity: 0, rate: 0, perTile: 0, bursts: [],
  draw: { as: "sprite", face: "view", stretch: 1, stretchBySpeed: 0, pivot: [0, 0, 0] },
};
const effect = (layer: Partial<Particles>, more: Partial<EffectData> = {}): EffectData => ({
  delay: 0, spot: "body", clip: 0, tracks: [], layers: [{ ...plain, ...layer }],
  nodes: [{ parent: -1, at: [0, 0, 0], turn: [0, 0, 0, 1], scale: [1, 1, 1] }], ...more,
});
const pack: EffectPack = { textures: [], meshes: [], effects: {} };
const play = (data: EffectData, mirror: 1 | -1 = 1) => new Playing(pack, data, { at: [0, 0, 0], mirror }, 7);
const drawn = (playing: Playing) => {
  const points: number[][] = [];
  const sink: Sink = { use() {}, vertex: (...[x, y, z, u, v, r, g, b, a]) => void points.push([x, y, z, u, v, r, g, b, a]) };
  for (const under of [true, false]) playing.draw(sink, under);
  return points;
};
const burst = (count: number, at = 0) => ({ at, count, cycles: 1, gap: 0, chance: 1 });

test("bursts fire once and their particles live as long as they should", () => {
  const playing = play(effect({ bursts: [burst(3), burst(2, 0.4)] }));
  playing.update(0.1);
  assert.equal(playing.particles, 3);
  playing.update(0.35);
  assert.equal(playing.particles, 5);
  playing.update(0.2);
  assert.equal(playing.particles, 2);
  playing.update(0.5);
  assert.ok(playing.done);
});

test("a steady rate does not depend on the frame rate", () => {
  const count = (step: number) => {
    const playing = play(effect({ rate: 40, life: 5 }));
    for (let time = 0; time < 1 - 1e-6; time += step) playing.update(step);
    return playing.particles;
  };
  for (const step of [1 / 120, 1 / 60, 0.1]) assert.ok(Math.abs(count(step) - 40) <= 1, `${count(step)}`);
});

test("a looping effect runs until it is stopped, then goes", () => {
  const playing = play(effect({ loop: true, bursts: [burst(1)] }, { loop: true }));
  playing.update(5.2);
  assert.ok(playing.particles === 1 && !playing.done);
  playing.stop();
  playing.update(1);
  assert.ok(playing.done);
});

test("the same seed draws the same thing, and mirroring flips it", () => {
  const data = effect({ bursts: [burst(4)], speed: { from: 1, to: 3 }, shape: {
    kind: "cone", at: [1, 0, 0], turn: [0, 1, 0], scale: [1, 1, 1], radius: 0.2, thickness: 1, arc: 6.28, angle: 0.5, length: 0, scatter: 0, outward: 0,
  } });
  const [one, two, flipped] = [play(data), play(data), play(data, -1)];
  for (const playing of [one, two, flipped]) playing.update(0.2);
  assert.deepEqual(drawn(one), drawn(two));
  assert.ok(drawn(one).length > 0);
  assert.deepEqual(drawn(flipped).map(([x]) => x), drawn(one).map(([x]) => -x));
});

test("an effect placed without a scale, turn or side still lands on the board", () => {
  const pose = { at: [2, 3, 0] as [number, number, number], scale: undefined, mirror: undefined, turn: undefined, pivot: undefined };
  const playing = new Playing(BUILTIN, BUILTIN.effects.spark, pose, 1);
  playing.update(1 / 30);
  const spots: number[] = [];
  for (const under of [true, false])
    playing.draw({ use() {}, vertex: (x, y, z) => void spots.push(x, y, z) }, under);
  assert.ok(spots.length > 0);
  assert.ok(spots.every(Number.isFinite));
});

test("curves hold still, change over time or vary by particle", () => {
  assert.equal(valueAt(3, 0.5, 0.2), 3);
  assert.equal(valueAt({ from: 1, to: 3 }, 0.9, 0.5), 2);
  const over = Array.from({ length: 33 }, (_, index) => index);
  assert.equal(valueAt({ over }, 0.5, 0), 16);
  assert.equal(valueAt({ over }, 2, 0), 32);
});

test("images slide as time goes by, and particles hand their own numbers to the material", () => {
  const playing = play(effect({
    bursts: [burst(1)], life: 2, own: [0, 0, 0, 0, { over: Array.from({ length: 33 }, (_, index) => index / 32) }, 0, 0, 0],
    material: {
      ...plain.material, scroll: [0.5, -0.5],
      mask: { image: null, place: [2, 1, 0, 0], amount: 0, border: 0.1, scroll: [1, 0] },
      wave: { image: 0, place: [1, 1, 0.25, 0], by: [0.1, 0], main: 1, mask: 0 },
    },
  }));
  playing.update(0.5);
  const looks: Look[] = [];
  const own: (readonly number[] | undefined)[] = [];
  playing.draw({ use: (_, look) => void looks.push(look), vertex: (...point) => void own.push(point[9]) }, false);
  const near = (list: readonly number[], wanted: number[]) =>
    list.forEach((value, index) => assert.ok(Math.abs(value - wanted[index]) < 1e-6, `${list} is not ${wanted}`));
  near(looks[0].main, [1, 1, 0.25, 0.75]);
  near(looks[0].mask, [2, 1, 0.5, 0]);
  near(looks[0].wave, [1, 1, 0.25, 0]);
  assert.equal(own.length, 6);
  // Born one step in, so a step short of a quarter of its life.
  near(own[0]!, [0, 0, 0, 0, (0.5 - 1 / 30) / 2, 0, 0, 0]);
});

test("a particle's own numbers land where the shader reads them", () => {
  const constant = (scalar: number) => ({ minMaxState: 0, scalar });
  const system = { CustomDataModule: {
    enabled: true, mode0: 1, vectorComponentCount0: 2, vector0_0: constant(1), vector0_1: constant(2),
    mode1: 1, vectorComponentCount1: 4, vector1_0: constant(5), vector1_1: constant(6), vector1_2: constant(7), vector1_3: constant(8),
  } };
  const drawn = (streams: number[], used = true) => ({ m_UseCustomVertexStreams: used, m_VertexStreams: Buffer.from(streams) });
  // Place, normal, colour and image place come first. Then the whole of both sets.
  assert.deepEqual(ownNumbers(system, drawn([0, 1, 3, 4, 34, 38])), [1, 2, 0, 0, 5, 6, 7, 8]);
  assert.deepEqual(ownNumbers(system, drawn([0, 1, 3, 4, 34, 36])), [1, 2, 0, 0, 5, 6, 0, 0]);
  assert.equal(ownNumbers(system, drawn([0, 1, 3, 4, 34, 38], false)), null);
  assert.equal(ownNumbers({ CustomDataModule: { enabled: false } }, drawn([0, 1, 3, 4, 34, 38])), null);
});

test("a node switched off by its clip draws nothing until it is switched on", () => {
  const data = effect({ bursts: [burst(1)] }, {
    clip: 0.5, tracks: [{ node: 0, kind: "shown", part: 0, values: Array.from({ length: 16 }, (_, index) => (index < 6 ? 0 : 1)) }],
  });
  const playing = play(data);
  playing.update(0.1);
  assert.equal(drawn(playing).length, 0);
  playing.update(0.2);
  assert.equal(drawn(playing).length, 6);
});

test("every built-in effect appears, uses painted images and ends", () => {
  const used = new Set(Object.values(BY_ROLE).flatMap(({ attack, skill }) => [...namedEffects(attack), ...namedEffects(skill)]));
  for (const name of used) assert.ok(BUILTIN.effects[name], name);
  for (const [name, data] of Object.entries(BUILTIN.effects)) {
    const playing = new Playing(BUILTIN, data, { at: [0, 0, 0] }, 1);
    playing.update(0.05);
    assert.ok(drawn(playing).length > 0 && drawn(playing).flat().every(Number.isFinite), name);
    for (const { material } of data.layers) assert.ok(material.image! < PAINTED.length);
    if (!data.layers.some(({ kind }) => kind === "trail")) {
      playing.update(2);
      assert.ok(playing.done, `${name} ends`);
    } else {
      playing.stop();
      playing.update(1);
      assert.ok(playing.done, `${name} stops`);
    }
  }
});

test("a line reaches from where it starts to its target, mirrored or not", () => {
  const data: EffectData = { delay: 0, spot: "body", clip: 0, nodes: BUILTIN.effects.tracer.nodes, tracks: [], layers: [{
    kind: "line", node: 0, order: 0, material: BUILTIN.effects.tracer.layers[0].material,
    width: Array(33).fill(0.2), colors: Array(132).fill(1),
  }] };
  for (const mirror of [1, -1] as const) {
    const playing = new Playing(BUILTIN, data, { at: [1, 1, 0], mirror, scale: 2 }, 1);
    playing.update(0.1);
    assert.equal(drawn(playing).length, 0, "it has nothing to reach for yet");
    playing.reach([5, 1, 0]);
    playing.moveTo([2, 1, 0]);
    playing.update(0.1);
    const across = drawn(playing).map(([x]) => x);
    assert.ok(Math.abs(Math.min(...across) - 2) < 1e-6 && Math.abs(Math.max(...across) - 5) < 1e-6, `${mirror}`);
    assert.ok(!playing.done);
    playing.stop();
    playing.update(1);
    assert.ok(playing.done);
  }
});

test("every enemy has a recipe, and every recipe can be played", () => {
  assert.deepEqual(Object.keys(RECIPES).filter((id) => id.startsWith("npc-")).sort(), [...NPCS, SUI].map(({ id }) => `npc-${id}`).sort());
  for (const [id, recipe] of Object.entries(RECIPES)) {
    assert.equal(recipe.skills === undefined, id.startsWith("npc-"), id);
    assert.ok(namedEffects(recipe.attack).length > 0, id);
    // The game's own names all have an underscore, so the rest must be ours.
    for (const name of allMoves(recipe).flatMap(namedEffects))
      assert.ok(name.includes("_") || BUILTIN.effects[name], `${id}: ${name}`);
  }
});

test("a stretched effect grows only along the way it is turned", () => {
  const data: EffectData = { delay: 0, spot: "feet", clip: 1, tracks: [], nodes: effect({}).nodes, layers: [{ kind: "mesh", node: 0, order: 0, mesh: 0, material: plain.material }] };
  const square: EffectPack = { ...pack, meshes: [{ points: [-1, -1, 0, 1, -1, 0, 1, 1, 0], uvs: [0, 0, 1, 0, 1, 1], faces: [0, 1, 2] }] };
  const playing = new Playing(square, data, { at: [0, 0, 0], stretch: 3, turn: Math.PI / 2 }, 1);
  playing.update(0.1);
  const spots = drawn(playing);
  assert.ok(Math.abs(Math.max(...spots.map(([x]) => x)) - 1) < 1e-6);
  assert.ok(Math.abs(Math.max(...spots.map(([, y]) => y)) - 3) < 1e-6);
});

test("something in flight keeps its body until it lands", () => {
  const data: EffectData = { delay: 0, spot: "body", clip: 0, tracks: [], nodes: effect({}).nodes, layers: [{ kind: "mesh", node: 0, order: 0, mesh: 0, material: plain.material }] };
  const flying = new Playing(pack, data, { at: [0, 0, 0], flies: true }, 1);
  const placed = new Playing(pack, data, { at: [0, 0, 0] }, 1);
  for (const one of [flying, placed]) one.update(2);
  assert.deepEqual([flying.done, placed.done], [false, true]);
  flying.stop();
  flying.update(0.5);
  assert.ok(flying.done);
});

test("particles drawn as meshes hand their own numbers to the material, however they are turned", () => {
  const meshes = [{ points: [0, 0, 0, 1, 0, 0, 0, 1, 0], uvs: [0, 0, 1, 0, 0, 1], faces: [0, 1, 2] }];
  const data = effect({ bursts: [burst(1)], own: [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8], turn: [0.3, 0.6, 0.9], draw: { ...plain.draw, as: "mesh", mesh: 0 } });
  const handed = (layer: EffectData) => {
    const playing = new Playing({ ...pack, meshes }, layer, { at: [0, 0, 0] }, 7);
    playing.update(0.1);
    const seen: (readonly number[] | undefined)[] = [];
    playing.draw({ use() {}, vertex: (...corner) => void seen.push(corner[9] && [...corner[9]]) }, false);
    return seen;
  };
  assert.deepEqual(handed(data), Array(3).fill([0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8]));
  assert.deepEqual(handed(effect({ ...data.layers[0], own: undefined } as Partial<Particles>)), Array(3).fill(undefined));
});
