// Finds the face in a painting by looking for the character's avatar, which the game cut
// out of the same painting, at every size it could have there.
import { decodePng, type Crop } from "./png.ts";
import { fitFrame } from "./frame.ts";

type Picture = { width: number; height: number; rgba: Uint8Array };
/** Red, green, blue and how solid each pixel is, all from 0 to 1. */
type Small = { width: number; height: number; at: Float32Array };

/** Averages a picture down to another size. */
function shrink({ width, height, rgba }: Picture, wide: number): Small {
  const tall = Math.max(1, Math.round((height * wide) / width));
  const at = new Float32Array(wide * tall * 4);
  for (let y = 0; y < tall; y++) {
    const [top, bottom] = [Math.floor((y * height) / tall), Math.max(Math.ceil(((y + 1) * height) / tall), 1)];
    for (let x = 0; x < wide; x++) {
      const [left, right] = [Math.floor((x * width) / wide), Math.max(Math.ceil(((x + 1) * width) / wide), 1)];
      const sum = [0, 0, 0, 0];
      let count = 0;
      const stepY = Math.max(1, (bottom - top) >> 2);
      const stepX = Math.max(1, (right - left) >> 2);
      for (let v = top; v < bottom; v += stepY)
        for (let u = left; u < right; u += stepX) {
          const from = (v * width + u) * 4;
          const solid = rgba[from + 3] / 255;
          for (let c = 0; c < 3; c++) sum[c] += (rgba[from + c] / 255) * solid;
          sum[3] += solid;
          count++;
        }
      const to = (y * wide + x) * 4;
      for (let c = 0; c < 4; c++) at[to + c] = sum[c] / count;
    }
  }
  return { width: wide, height: tall, at };
}

/** How alike two pictures are at one place, from -1 to 1. Only the avatar's solid pixels count. */
function likeness(big: Small, face: Small, left: number, top: number): number {
  let [n, a, b, aa, bb, ab] = [0, 0, 0, 0, 0, 0];
  for (let y = 0; y < face.height; y++)
    for (let x = 0; x < face.width; x++) {
      const f = (y * face.width + x) * 4;
      if (face.at[f + 3] < 0.9) continue;
      const g = ((top + y) * big.width + left + x) * 4;
      for (let c = 0; c < 3; c++) {
        const [p, q] = [face.at[f + c], big.at[g + c]];
        n++; a += p; b += q; aa += p * p; bb += q * q; ab += p * q;
      }
    }
  const spread = Math.sqrt((aa - (a * a) / n) * (bb - (b * b) / n));
  return spread > 0 ? (ab - (a * b) / n) / spread : -1;
}

/** Where the avatar sits in the painting, in the painting's pixels, and how sure that is. */
export function findFace(painting: Buffer, avatar: Buffer): { x: number; y: number; width: number; sure: number } | null {
  const [whole, face] = [decodePng(painting), decodePng(avatar)];
  let best = { x: 0, y: 0, width: 0, sure: -1 };
  const search = (size: number, widths: number[], near?: typeof best) => {
    const small = shrink(face, size);
    for (const width of widths) {
      const scale = size / width;
      const big = shrink(whole, Math.round(whole.width * scale));
      const [reachX, reachY] = [big.width - small.width, big.height - small.height];
      const [fromX, toX] = near ? [near.x * scale - 3, near.x * scale + 3] : [0, reachX];
      const [fromY, toY] = near ? [near.y * scale - 3, near.y * scale + 3] : [0, reachY];
      for (let y = Math.max(0, Math.floor(fromY)); y <= Math.min(reachY, toY); y++)
        for (let x = Math.max(0, Math.floor(fromX)); x <= Math.min(reachX, toX); x++) {
          const sure = likeness(big, small, x, y);
          if (sure > best.sure) best = { x: x / scale, y: y / scale, width, sure };
        }
    }
  };
  const widths: number[] = [];
  for (let width = whole.width * 0.04; width < whole.width * 0.95; width *= 1.1) widths.push(width);
  search(14, widths);
  const rough = best;
  best = { ...best, sure: -1 };
  search(40, [0.88, 0.92, 0.96, 1, 1.04, 1.08, 1.12].map((share) => rough.width * share), rough);
  return best.width ? best : null;
}

/** Below this the avatar was probably cut from another picture. */
export const SURE = 0.68;

/** The card's frame around a face, as wide and as high above it as on the cards framed by hand. */
export function frameOf(size: readonly [number, number], face: { x: number; y: number; width: number }): Crop {
  return fitFrame(size, [face.x - face.width * 0.46, face.y - face.width * 0.17, face.width * 1.9]);
}
