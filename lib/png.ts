// Reads PNG files and cuts portraits out of full illustrations.
import { inflateSync } from "node:zlib";
import { cardCut } from "./frame.ts";
import { encodePng } from "./unity/texture.ts";

/** The left and top edge and the width of the frame around a face, in pixels of the full picture. It is four wide to three tall. */
export type Crop = readonly [x: number, y: number, width: number];

/** Reads the kinds of PNG that game art and its masks use: eight bits each of red, green and blue, with or without alpha, or of grey. */
export function decodePng(file: Buffer): { width: number; height: number; rgba: Uint8Array } {
  if (file.readUInt32BE(0) !== 0x89504e47) throw new Error("not a PNG");
  const [width, height] = [file.readUInt32BE(16), file.readUInt32BE(20)];
  const channels = ({ 0: 1, 2: 3, 6: 4 } as Record<number, number>)[file[25]];
  if (file[24] !== 8 || !channels || file[28] !== 0) throw new Error("this kind of PNG is not supported");
  const parts: Buffer[] = [];
  for (let at = 8; at < file.length; at += file.readUInt32BE(at) + 12)
    if (file.toString("latin1", at + 4, at + 8) === "IDAT") parts.push(file.subarray(at + 8, at + 8 + file.readUInt32BE(at)));
  const rows = inflateSync(Buffer.concat(parts));
  const line = width * channels;
  const bytes = new Uint8Array(line * height);
  for (let y = 0; y < height; y++) {
    const filter = rows[y * (line + 1)];
    for (let x = 0; x < line; x++) {
      const at = y * line + x;
      const left = x < channels ? 0 : bytes[at - channels];
      const up = y ? bytes[at - line] : 0;
      const corner = x < channels || !y ? 0 : bytes[at - line - channels];
      bytes[at] = rows[at + y + 1] + predict(filter, left, up, corner);
    }
  }
  if (channels === 4) return { width, height, rgba: bytes };
  const rgba = new Uint8Array(width * height * 4);
  for (let at = 0; at < width * height; at++) {
    for (let c = 0; c < 3; c++) rgba[at * 4 + c] = bytes[at * channels + (channels === 3 ? c : 0)];
    rgba[at * 4 + 3] = 255;
  }
  return { width, height, rgba };
}

/** What a row's filter expects a byte to be, from the bytes around it. */
function predict(filter: number, left: number, up: number, corner: number): number {
  if (filter === 0) return 0;
  if (filter === 1) return left;
  if (filter === 2) return up;
  if (filter === 3) return (left + up) >> 1;
  const [a, b, c] = [Math.abs(up - corner), Math.abs(left - corner), Math.abs(left + up - 2 * corner)];
  return a <= b && a <= c ? left : b <= c ? up : corner;
}

/** Cuts a card's art out of an illustration. Anything beyond the illustration's edge is left clear. */
export function cropPng(file: Buffer, crop: Crop): Buffer {
  const { left, top, width, height } = cardCut(crop);
  const picture = decodePng(file);
  const rgba = new Uint8Array(width * height * 4);
  const [from, to] = [Math.max(left, 0), Math.min(left + width, picture.width)];
  for (let y = Math.max(top, 0); y < Math.min(top + height, picture.height); y++)
    rgba.set(
      picture.rgba.subarray((y * picture.width + from) * 4, (y * picture.width + to) * 4),
      ((y - top) * width + from - left) * 4,
    );
  return encodePng(width, height, rgba);
}
