// Turns Unity's compressed textures into PNG files.
import { deflateSync } from "node:zlib";

const DXT1 = 10;
const DXT5 = 12;
const RGBA32 = 4;

/** RGBA, top row first. Unity stores the bottom row first. */
export function decodeTexture(format: number, width: number, height: number, bytes: Uint8Array): Uint8Array {
  const out = new Uint8Array(width * height * 4);
  const put = (x: number, y: number, r: number, g: number, b: number, a: number) => {
    if (x < width && y < height) out.set([r, g, b, a], ((height - 1 - y) * width + x) * 4);
  };
  if (format === RGBA32) {
    for (let y = 0, at = 0; y < height; y++)
      for (let x = 0; x < width; x++, at += 4) put(x, y, bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]);
    return out;
  }
  if (format !== DXT1 && format !== DXT5) throw new Error(`Texture format ${format} is not supported`);
  const word = (at: number) => bytes[at] | (bytes[at + 1] << 8);
  const alphas = new Array<number>(16).fill(255);
  let at = 0;
  for (let top = 0; top < height; top += 4)
    for (let left = 0; left < width; left += 4) {
      if (format === DXT5) {
        const [low, high] = [bytes[at], bytes[at + 1]];
        const steps = [low, high];
        if (low > high) for (let step = 1; step < 7; step++) steps.push(((7 - step) * low + step * high) / 7);
        else {
          for (let step = 1; step < 5; step++) steps.push(((5 - step) * low + step * high) / 5);
          steps.push(0, 255);
        }
        for (let pixel = 0; pixel < 16; pixel++) {
          const bit = pixel * 3;
          const pair = word(at + 2 + (bit >> 3));
          alphas[pixel] = Math.round(steps[(pair >> (bit & 7)) & 7]);
        }
        at += 8;
      }
      const [first, second] = [word(at), word(at + 2)];
      const open = (color: number) => [
        ((color >> 11) * 255) / 31, (((color >> 5) & 63) * 255) / 63, ((color & 31) * 255) / 31, 255,
      ];
      const [a, b] = [open(first), open(second)];
      const blend = (part: number) => a.map((value, index) => value + (b[index] - value) * part);
      const colors =
        format === DXT5 || first > second ? [a, b, blend(1 / 3), blend(2 / 3)] : [a, b, blend(1 / 2), [0, 0, 0, 0]];
      for (let pixel = 0; pixel < 16; pixel++) {
        const [r, g, blue, alpha] = colors[(bytes[at + 4 + (pixel >> 2)] >> ((pixel & 3) * 2)) & 3];
        put(left + (pixel & 3), top + (pixel >> 2), r + 0.5, g + 0.5, blue + 0.5, alpha === 0 ? 0 : alphas[pixel]);
      }
      at += 8;
    }
  return out;
}

const CRC = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1;
  return value;
});

/** Also how Unity shortens the names of animated parts. */
export function crc32(bytes: Uint8Array): number {
  let value = 0xffffffff;
  for (const byte of bytes) value = CRC[(value ^ byte) & 255] ^ (value >>> 8);
  return (value ^ 0xffffffff) >>> 0;
}

export function encodePng(width: number, height: number, rgba: Uint8Array): Buffer {
  const chunk = (name: string, body: Buffer) => {
    const named = Buffer.concat([Buffer.from(name, "latin1"), body]);
    const out = Buffer.alloc(body.length + 12);
    out.writeUInt32BE(body.length, 0);
    named.copy(out, 4);
    out.writeUInt32BE(crc32(named), body.length + 8);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 6, 0, 0, 0], 8);
  const rows = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++)
    rows.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
