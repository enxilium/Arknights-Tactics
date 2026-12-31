// Turns kinds of compressed texture that texture.ts cannot read into PNG files. macOS reads
// them itself, so this wraps the pixels in a file it knows and lets it convert them.
// The game's phone version uses ASTC and ETC2, and the newest desktop sprites use BC7.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

/** Unity's number for each ASTC block size. */
const ASTC: Record<number, number> = { 48: 4, 49: 5, 50: 6, 51: 8, 52: 10, 53: 12, 54: 4, 55: 5, 56: 6, 57: 8, 58: 10, 59: 12 };
/** ETC2 with and without alpha: OpenGL's number for the format, its plain one, and bytes for each 4 by 4 block. */
const ETC: Record<number, [format: number, plain: number, bytes: number]> = { 45: [0x9274, 0x1907, 8], 47: [0x9278, 0x1908, 16] };

const BC7 = 25;

const three = (value: number) => [value & 255, (value >> 8) & 255, value >> 16];

/** The same pixels in a file of their own kind. Null for any other format. */
export function wrapTexture(format: number, width: number, height: number, bytes: Uint8Array): { ending: string; file: Buffer } | null {
  const block = ASTC[format];
  if (block) {
    const size = Math.ceil(width / block) * Math.ceil(height / block) * 16;
    const head = [0x13, 0xab, 0xa1, 0x5c, block, block, 1, ...three(width), ...three(height), ...three(1)];
    return { ending: "astc", file: Buffer.concat([Buffer.from(head), bytes.subarray(0, size)]) };
  }
  if (format === BC7) {
    const size = Math.ceil(width / 4) * Math.ceil(height / 4) * 16;
    const head = Buffer.alloc(148);
    head.write("DDS ", 0, "latin1");
    head.write("DX10", 84, "latin1");
    for (const [at, value] of [[4, 124], [8, 0x81007], [12, height], [16, width], [20, size], [28, 1], [76, 32], [80, 4], [108, 0x1000], [128, 98], [132, 3], [140, 1]])
      head.writeUInt32LE(value, at);
    return { ending: "dds", file: Buffer.concat([head, bytes.subarray(0, size)]) };
  }
  const etc = ETC[format];
  if (!etc) return null;
  const size = Math.ceil(width / 4) * Math.ceil(height / 4) * etc[2];
  const numbers = [0x04030201, 0, 1, 0, etc[0], etc[1], width, height, 0, 0, 1, 1, 0, size];
  const head = Buffer.alloc(12 + numbers.length * 4);
  head.set([0xab, 0x4b, 0x54, 0x58, 0x20, 0x31, 0x31, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a]);
  numbers.forEach((value, index) => head.writeUInt32LE(value, 12 + index * 4));
  return { ending: "ktx", file: Buffer.concat([head, bytes.subarray(0, size)]) };
}

/** Null when the format is not one of these. Unity stores the bottom row first. */
export function systemTexture(format: number, width: number, height: number, bytes: Uint8Array): Buffer | null {
  const wrapped = wrapTexture(format, width, height, bytes);
  if (!wrapped) return null;
  if (process.platform !== "darwin") throw new Error(`Texture format ${format} can only be read on a Mac`);
  const folder = mkdtempSync(path.join(tmpdir(), "texture-"));
  try {
    const [from, to] = [path.join(folder, `in.${wrapped.ending}`), path.join(folder, "out.png")];
    writeFileSync(from, wrapped.file);
    execFileSync("/usr/bin/sips", ["-s", "format", "png", "-f", "vertical", from, "--out", to], { stdio: "pipe" });
    return readFileSync(to);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}
