// The pictures of the props beside the arena, made once from the game's own object sprites: each one is a clip stopped
// at one moment, or only some of its parts, so that the board can stack, throw and break them as plain pictures.
import path from "node:path";
import { decodePng } from "./png.ts";
import { MODELS, RAW, replace } from "./repository.ts";
import { OUT, saved } from "./sprite-fetch.ts";
import { posed, type Corner, type Triangle } from "./sprite-file.ts";
import { encodePng } from "./unity/texture.ts";

/** Devices and what they are built from. */
const SPINES = `${RAW}/PuppiizSunniiz/Arknights-Spines/e3115e8d7202030f13e7afef66d578240220d0f6/spineassets`;

const DEVICE = {
  snow: `${SPINES}/traps/trap_108_smbox`,
  tusk: `${SPINES}/traps/trap_109_smrbox`,
  vault: `${SPINES}/traps/trap_327_shchst`,
  crate: `${SPINES}/traps/trap_065_normbox`,
  tear: `${SPINES}/traps/trap_1102_acarm102`,
  ice: `${SPINES}/traps/trap_1003_acarm003`,
  lance: `${SPINES}/traps/trap_1117_acarm117`,
  helm: `${SPINES}/traps/trap_1118_acarm118`,
  flag: `${SPINES}/traps/trap_1119_acarm119`,
  bars: `${MODELS}/models_enemies/2142_shsggd/enemy_2142_shsggd`,
  stone: `${SPINES}/token/token_10019_nearl2_sword/token_10019_nearl2_sword_epoque%2317`,
};
/** The oldest devices have their transparency in a picture of its own. */
const APART: readonly (keyof typeof DEVICE)[] = ["snow", "tusk", "crate"];

type Recipe = {
  from: keyof typeof DEVICE;
  clip: string;
  time?: number;
  only?: RegExp;
  /** A single picture carries specks of glow beside it, which go. */
  lone?: true;
};

export const PROP_ART = {
  snow: { from: "snow", clip: "Idle" },
  snowAjar: { from: "snow", clip: "Die", time: 0.2 },
  snowOpen: { from: "snow", clip: "Die", time: 0.4 },
  tusk: { from: "tusk", clip: "Idle" },
  tuskAjar: { from: "tusk", clip: "Die", time: 0.27 },
  tuskOpen: { from: "tusk", clip: "Die", time: 0.5 },
  goldSmall: { from: "vault", clip: "A_Idle_2", only: /^A_Gold/ },
  goldFlat: { from: "crate", clip: "Die", time: 0.38, only: /Coin/ },
  bars: { from: "bars", clip: "Idle" },
  tear: { from: "tear", clip: "Default", lone: true },
  ice: { from: "ice", clip: "Default", lone: true },
  lance: { from: "lance", clip: "Default", lone: true },
  flag: { from: "flag", clip: "Default", lone: true },
  helm: { from: "helm", clip: "Default", lone: true },
  rock: { from: "stone", clip: "Idle", time: 0.5, only: /^(?!.*Sword)/ },
  sword: { from: "stone", clip: "Idle", time: 0.5 },
  blade: { from: "stone", clip: "Idle", time: 0.5, only: /Sword/ },
} as const satisfies Record<string, Recipe>;
export type PropPart = keyof typeof PROP_ART;

/** Pixels for each unit of a skeleton. The board shows them at about half of that. */
const FINE = 2.2;

type Picture = { width: number; height: number; rgba: Uint8Array };

/** Paints triangles over each other. Colours stay plain while they are blended, as the textures have them. */
function paint(triangles: Triangle[], texture: Picture): Picture {
  const xs = triangles.flat().map(({ x }) => x);
  const ys = triangles.flat().map(({ y }) => y);
  const [left, top] = [Math.floor(Math.min(...xs) * FINE) - 1, Math.floor(-Math.max(...ys) * FINE) - 1];
  const width = Math.ceil(Math.max(...xs) * FINE) + 1 - left;
  const height = Math.ceil(-Math.min(...ys) * FINE) + 1 - top;
  const rgba = new Uint8Array(width * height * 4);
  const taken = [0, 0, 0, 0];
  for (const corners of triangles) {
    const [a, b, c] = corners.map((corner): Corner => ({ ...corner, x: corner.x * FINE - left, y: -corner.y * FINE - top }));
    const area = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
    if (!area) continue;
    for (let y = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y))); y <= Math.min(height - 1, Math.max(a.y, b.y, c.y)); y++)
      for (let x = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x))); x <= Math.min(width - 1, Math.max(a.x, b.x, c.x)); x++) {
        const [px, py] = [x + 0.5, y + 0.5];
        const second = ((px - a.x) * (c.y - a.y) - (c.x - a.x) * (py - a.y)) / area;
        const third = ((b.x - a.x) * (py - a.y) - (px - a.x) * (b.y - a.y)) / area;
        const first = 1 - second - third;
        // The edge between two triangles belongs to one of them only.
        if (first < 0 || second < 0 || third <= 0) continue;
        sample(texture, a.u * first + b.u * second + c.u * third, a.v * first + b.v * second + c.v * third, taken);
        const alpha = (taken[3] / 255) * a.alpha;
        if (!alpha) continue;
        const at = (y * width + x) * 4;
        const under = (rgba[at + 3] / 255) * (1 - alpha);
        const whole = alpha + under;
        for (let part = 0; part < 3; part++) rgba[at + part] = Math.round((taken[part] * alpha + rgba[at + part] * under) / whole);
        rgba[at + 3] = Math.round(whole * 255);
      }
  }
  return { width, height, rgba };
}

/** Reads a texture between its pixels. Clear ones do not darken their neighbours. */
function sample({ width, height, rgba }: Picture, u: number, v: number, out: number[]): void {
  const [x, y] = [u * width - 0.5, v * height - 0.5];
  const [left, top] = [Math.floor(x), Math.floor(y)];
  out.fill(0);
  for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const share = (dx ? x - left : 1 - x + left) * (dy ? y - top : 1 - y + top);
    const at = (Math.min(height - 1, Math.max(0, top + dy)) * width + Math.min(width - 1, Math.max(0, left + dx))) * 4;
    const weight = share * rgba[at + 3];
    for (let part = 0; part < 3; part++) out[part] += rgba[at + part] * weight;
    out[3] += weight;
  }
  if (out[3]) for (let part = 0; part < 3; part++) out[part] /= out[3];
}

/** Clears all but the largest solid piece, and the soft edge around that. */
function alone({ width, height, rgba }: Picture): void {
  const piece = new Int32Array(width * height);
  let [pieces, best, most] = [0, 0, 0];
  for (let start = 0; start < piece.length; start++) {
    if (piece[start] || rgba[start * 4 + 3] <= 225) continue;
    const open = [start];
    piece[start] = ++pieces;
    let size = 0;
    for (let at = open.pop(); at !== undefined; at = open.pop()) {
      size++;
      for (const next of [at - 1, at + 1, at - width, at + width])
        if (next >= 0 && next < piece.length && !piece[next] && rgba[next * 4 + 3] > 225) {
          piece[next] = pieces;
          open.push(next);
        }
    }
    if (size > most) [most, best] = [size, pieces];
  }
  for (let at = 0; at < piece.length; at++)
    if (piece[at] !== best && ![1, 2, width, 2 * width].some((far) => piece[at - far] === best || piece[at + far] === best)) rgba[at * 4 + 3] = 0;
}

function cut(picture: Picture, left: number, top: number, width: number, height: number): Picture {
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const from = ((y + top) * picture.width + left) * 4;
    rgba.set(picture.rgba.subarray(from, from + width * 4), y * width * 4);
  }
  return { width, height, rgba };
}

/** Without the clear rows and columns around it, so that its foot is its lowest row. */
function trimmed(picture: Picture): Picture {
  let [left, top, right, bottom] = [picture.width, picture.height, 0, 0];
  for (let y = 0; y < picture.height; y++)
    for (let x = 0; x < picture.width; x++)
      if (picture.rgba[(y * picture.width + x) * 4 + 3] > 20) [left, top, right, bottom] = [Math.min(left, x), Math.min(top, y), Math.max(right, x), Math.max(bottom, y)];
  if (right < left) throw new Error("nothing is left of it");
  return cut(picture, left, top, right - left + 1, bottom - top + 1);
}

const RAWS = path.join(process.cwd(), ".cache/props");
const coming = new Map<string, Promise<Buffer>>();

/** One file of a device. Several pictures are made from the same one, and each is downloaded once. */
function raw(from: keyof typeof DEVICE, ending: string): Promise<Buffer> {
  const file = path.join(RAWS, `${from}${ending}`);
  const known = coming.get(file) ?? saved(file, `${DEVICE[from]}${encodeURIComponent(ending)}`);
  coming.set(file, known);
  return known;
}

async function textureOf(from: keyof typeof DEVICE): Promise<Picture> {
  const texture = decodePng(await raw(from, ".png"));
  if (!APART.includes(from)) return texture;
  const clear = decodePng(await raw(from, "[alpha].png"));
  for (let y = 0; y < texture.height; y++)
    for (let x = 0; x < texture.width; x++) {
      const at = Math.floor((y * clear.height) / texture.height) * clear.width + Math.floor((x * clear.width) / texture.width);
      texture.rgba[(y * texture.width + x) * 4 + 3] = clear.rgba[at * 4];
    }
  return texture;
}

/** Makes one picture. Only what it is made from is downloaded, and kept. */
export async function fetchProp(part: PropPart): Promise<void> {
  const { from, clip, time = 0, only, lone }: Recipe = PROP_ART[part];
  const [skeleton, atlas, texture] = await Promise.all([raw(from, ".skel"), raw(from, ".atlas"), textureOf(from)]);
  let picture = paint(posed(new Uint8Array(skeleton), atlas.toString("utf8"), clip, time, only), texture);
  if (lone) alone(picture);
  picture = trimmed(picture);
  const { width, height, rgba } = picture;
  await replace(path.join(OUT, "art/prop", `${part}.png`), encodePng(width, height, rgba));
}
