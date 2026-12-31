// Recolours a card part by part, in the browser and in scripts alike. Each part keeps its own shading:
// its average colour moves towards another one, and every pixel moves along with it.

/** An ellipse on the card: its centre and its reach, as shares of the card's width and height. */
export type Spot = readonly [x: number, y: number, across: number, down: number];

/** Which pixels belong to a part. All that is given must hold. */
export type Where = {
  in?: "figure" | "backdrop";
  /** Degrees around the colour wheel, from the first to the second. Red is 25, gold 85, green 145, blue 260, pink 0. */
  hue?: readonly [number, number];
  /** How colourful: 0 is grey, 0.1 is soft, 0.25 is vivid. */
  chroma?: readonly [number, number];
  /** How bright, from 0 to 1. */
  light?: readonly [number, number];
  /** Inside any of these. */
  spots?: readonly Spot[];
  /** Outside all of these. */
  but?: readonly Spot[];
};
export type Part = Where & { name: string };

export type Change = {
  /** The colour it moves towards, and the one its shadows move towards instead. */
  to?: string;
  shade?: string;
  /** How far, from 0 to 1. */
  amount?: number;
  /** How much its own variety of colour is evened out, from 0 to 1. */
  calm?: number;
  /** Brighter or darker, more or less contrast, more or less colourful. All from -1 to 1. */
  light?: number;
  contrast?: number;
  vivid?: number;
};

export type Glow = { at: readonly [x: number, y: number]; reach: number; color: string; strength: number };

/** Everything done to one card. Changes are listed by the name of their part. */
export type Look = { parts: Record<string, Change>; glow?: Glow };

/** How a card is divided. Skin belongs to no other part. */
export type Anatomy = { skin: readonly Spot[]; parts: readonly Part[] };

export type Picture = { width: number; height: number; rgba: Uint8ClampedArray | Uint8Array };

type Lab = [number, number, number];

const LINEAR = Float32Array.from({ length: 256 }, (_, value) => {
  const share = value / 255;
  return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
});
const encode = (share: number) => 255 * (share <= 0.0031308 ? share * 12.92 : 1.055 * share ** (1 / 2.4) - 0.055);

function toLab(r: number, g: number, b: number): Lab {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
  ];
}

export function labOf(hex: string): Lab {
  const value = parseInt(hex.slice(1), 16);
  return toLab(LINEAR[value >> 16], LINEAR[(value >> 8) & 255], LINEAR[value & 255]);
}

const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
/** 0 below `low`, 1 above `high`, and a soft step between. */
const step = (value: number, low: number, high: number) => {
  const t = clamp((value - low) / (high - low));
  return t * t * (3 - 2 * t);
};
const within = (value: number, [low, high]: readonly [number, number], soft: number) =>
  (low <= 0 ? 1 : step(value, low - soft, low + soft)) * (high >= 1 ? 1 : 1 - step(value, high - soft, high + soft));

const SOFT = { hue: 9, chroma: 0.012, light: 0.05, spot: 0.22 };

function inHue(hue: number, [from, to]: readonly [number, number]): number {
  const half = ((to - from + 360) % 360 || 360) / 2;
  const away = Math.abs(((hue - from - half + 540) % 360) - 180);
  return 1 - step(away, half - SOFT.hue, half + SOFT.hue);
}

function inSpots(x: number, y: number, spots: readonly Spot[]): number {
  let most = 0;
  for (const [cx, cy, across, down] of spots) {
    const away = Math.hypot((x - cx) / across, (y - cy) / down);
    most = Math.max(most, 1 - step(away, 1 - SOFT.spot, 1 + SOFT.spot));
  }
  return most;
}

/** A card taken apart into lightness, colour and figure, ready to be graded many times. */
export type Canvas = { width: number; height: number; lab: Float32Array; alpha: Uint8Array; figure: Float32Array };

/** `mask` is grey: white where the figure is. */
export function prepare({ width, height, rgba }: Picture, mask: Uint8Array | Uint8ClampedArray): Canvas {
  const lab = new Float32Array(width * height * 3);
  const alpha = new Uint8Array(width * height);
  const figure = new Float32Array(width * height);
  for (let at = 0; at < alpha.length; at++) {
    const [l, a, b] = toLab(LINEAR[rgba[at * 4]], LINEAR[rgba[at * 4 + 1]], LINEAR[rgba[at * 4 + 2]]);
    lab[at * 3] = l;
    lab[at * 3 + 1] = a;
    lab[at * 3 + 2] = b;
    alpha[at] = rgba[at * 4 + 3];
    figure[at] = mask[at] / 255;
  }
  return { width, height, lab, alpha, figure };
}

/** Skin is warm, pale to brown, and only looked for where the card is known to show it. */
const SKIN: Where = { in: "figure", hue: [15, 88], chroma: [0.012, 0.125], light: [0.5, 1] };

/** How much each pixel belongs to a part, from 0 to 1, with soft edges. */
export function maskOf({ width, height, lab, figure }: Canvas, where: Where): Float32Array {
  const mask = new Float32Array(width * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const at = y * width + x;
      let part = where.in === "figure" ? figure[at] : where.in === "backdrop" ? 1 - figure[at] : 1;
      if (part <= 0) continue;
      const [l, a, b] = [lab[at * 3], lab[at * 3 + 1], lab[at * 3 + 2]];
      if (where.light) part *= within(l, where.light, SOFT.light);
      const chroma = Math.hypot(a, b);
      if (where.chroma) part *= within(chroma, where.chroma, SOFT.chroma);
      if (where.hue && part > 0) part *= inHue((Math.atan2(b, a) * 180) / Math.PI + 360, where.hue) * step(chroma, 0.008, 0.028);
      if (part > 0 && where.spots) part *= inSpots((x + 0.5) / width, (y + 0.5) / height, where.spots);
      if (part > 0 && where.but) part *= 1 - inSpots((x + 0.5) / width, (y + 0.5) / height, where.but);
      mask[at] = part;
    }
  return where.hue || where.chroma || where.light ? soften(mask, width, height, Math.max(1, Math.round(width / 330))) : mask;
}

/** Averages each pixel with its neighbours, across and then down. */
function soften(mask: Float32Array, width: number, height: number, reach: number): Float32Array {
  const pass = (from: Float32Array, lines: number, length: number, stride: number, next: number) => {
    const to = new Float32Array(from.length);
    for (let line = 0; line < lines; line++) {
      const start = line * stride;
      let sum = 0;
      for (let k = -reach; k <= reach; k++) sum += from[start + clamp(k, 0, length - 1) * next];
      for (let k = 0; k < length; k++) {
        to[start + k * next] = sum / (2 * reach + 1);
        sum += from[start + Math.min(k + reach + 1, length - 1) * next] - from[start + Math.max(k - reach, 0) * next];
      }
    }
    return to;
  };
  return pass(pass(mask, height, width, width, 1), width, height, 1, width);
}

/** The masks of all parts of a card. They depend only on the card, so they are kept between changes. */
export function dissect(canvas: Canvas, { skin, parts }: Anatomy): Map<string, Float32Array> {
  const bare = maskOf(canvas, { ...SKIN, spots: skin });
  const masks = new Map<string, Float32Array>();
  for (const { name, ...where } of parts) {
    const mask = maskOf(canvas, where);
    if (where.in !== "backdrop") for (let at = 0; at < mask.length; at++) mask[at] *= 1 - bare[at];
    masks.set(name, mask);
  }
  masks.set("Skin", bare);
  return masks;
}

/** The recoloured card. */
export function grade(canvas: Canvas, masks: ReadonlyMap<string, Float32Array>, { parts, glow }: Look): Uint8ClampedArray<ArrayBuffer> {
  const lab = canvas.lab.slice();
  for (const [name, change] of Object.entries(parts)) {
    const mask = masks.get(name);
    if (mask) recolour(lab, mask, change);
  }
  const { width, height, alpha, figure } = canvas;
  const rgba = new Uint8ClampedArray(width * height * 4);
  const shine = glow && glow.strength > 0 ? parseInt(glow.color.slice(1), 16) : 0;
  const lamp = [LINEAR[shine >> 16], LINEAR[(shine >> 8) & 255], LINEAR[shine & 255]];
  for (let at = 0; at < alpha.length; at++) {
    const [r, g, b] = toLinear(lab[at * 3], lab[at * 3 + 1], lab[at * 3 + 2]);
    let lit = 0;
    if (glow && shine) {
      const [x, y] = [(at % width) / width, Math.floor(at / width) / width];
      const away = Math.hypot(x - glow.at[0], y - (glow.at[1] * height) / width) / glow.reach;
      // The figure stands in front of the light and only catches some of it.
      lit = glow.strength * Math.exp(-2.5 * away * away) * (1 - 0.72 * figure[at]);
    }
    rgba[at * 4] = encode(r + (1 - r) * lamp[0] * lit);
    rgba[at * 4 + 1] = encode(g + (1 - g) * lamp[1] * lit);
    rgba[at * 4 + 2] = encode(b + (1 - b) * lamp[2] * lit);
    rgba[at * 4 + 3] = alpha[at];
  }
  return rgba;
}

/** Light red, green and blue. A colour no screen can show loses colourfulness, not its hue. */
function toLinear(l: number, a: number, b: number): Lab {
  for (let keep = 1; ; keep -= 0.1) {
    const [p, q] = [a * keep, b * keep];
    const x = (l + 0.3963377774 * p + 0.2158037573 * q) ** 3;
    const y = (l - 0.1055613458 * p - 0.0638541728 * q) ** 3;
    const z = (l - 0.0894841775 * p - 1.291485548 * q) ** 3;
    const rgb: Lab = [
      4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z,
      -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z,
      -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z,
    ];
    const [r, g, w] = rgb;
    if (keep <= 0.05 || (r > -0.004 && g > -0.004 && w > -0.004 && r < 1.004 && g < 1.004 && w < 1.004)) return [clamp(rgb[0]), clamp(rgb[1]), clamp(rgb[2])];
  }
}

function recolour(lab: Float32Array, mask: Float32Array, { to, shade, amount = 0.5, calm = 0, light = 0, contrast = 0, vivid = 0 }: Change): void {
  let [sum, l, a, b] = [0, 0, 0, 0];
  for (let at = 0; at < mask.length; at++) {
    const part = mask[at];
    if (part < 0.05) continue;
    sum += part;
    l += lab[at * 3] * part;
    a += lab[at * 3 + 1] * part;
    b += lab[at * 3 + 2] * part;
  }
  if (sum < 1) return;
  [l, a, b] = [l / sum, a / sum, b / sum];
  const bright = to ? labOf(to) : null;
  const dark = shade ? labOf(shade) : bright;
  const far = bright ? amount : 0;
  const spread = (1 - calm) * (1 + vivid);
  const gamma = 2 ** -light;
  for (let at = 0; at < mask.length; at++) {
    const part = mask[at];
    if (part < 0.004) continue;
    const [l0, a0, b0] = [lab[at * 3], lab[at * 3 + 1], lab[at * 3 + 2]];
    // Darkening also dims white, as dusk does.
    const l1 = clamp(l + (clamp(l0) - l) * (1 + contrast)) ** gamma * (1 + 0.45 * Math.min(light, 0));
    // White stays white and black stays black.
    const room = step(l1, 0.02, 0.3) * (1 - 0.65 * step(l1, 0.88, 1));
    let [a1, b1] = [a * (1 - far) * (1 + vivid) + (a0 - a) * spread, b * (1 - far) * (1 + vivid) + (b0 - b) * spread];
    if (bright && dark) {
      const mix = step(l0, l - 0.22, l + 0.22);
      a1 += far * (dark[1] + (bright[1] - dark[1]) * mix);
      b1 += far * (dark[2] + (bright[2] - dark[2]) * mix);
    }
    lab[at * 3] += (l1 - l0) * part;
    lab[at * 3 + 1] += (a1 - a0) * room * part;
    lab[at * 3 + 2] += (b1 - b0) * room * part;
  }
}
