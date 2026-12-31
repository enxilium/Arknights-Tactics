import assert from "node:assert/strict";
import { test } from "node:test";
import { deflateSync } from "node:zlib";
import { cropPng, decodePng } from "../lib/png.ts";
import { crc32, encodePng } from "../lib/unity/texture.ts";

/** Two pixels wide, one row for each of the five ways PNG can store a row. */
const PIXELS = Uint8Array.from({ length: 40 }, (_, index) => (index * 37 + 11) & 255);

function filtered(): Buffer {
  const at = (row: number, byte: number) => (row < 0 || byte < 0 ? 0 : PIXELS[row * 8 + byte]);
  const rows = Array.from({ length: 5 }, (_, row) => [
    row,
    ...Array.from({ length: 8 }, (_, byte) => {
      const [left, up, corner] = [at(row, byte - 4), at(row - 1, byte), at(row - 1, byte - 4)];
      const guess = left + up - corner;
      const near = [left, up, corner].reduce((best, value) =>
        Math.abs(guess - value) < Math.abs(guess - best) ? value : best);
      return (at(row, byte) - [0, left, up, (left + up) >> 1, near][row]) & 255;
    }),
  ]);
  const chunk = (name: string, body: Buffer) => {
    const named = Buffer.concat([Buffer.from(name), body]);
    const [size, sum] = [Buffer.alloc(4), Buffer.alloc(4)];
    size.writeUInt32BE(body.length);
    sum.writeUInt32BE(crc32(named));
    return Buffer.concat([size, named, sum]);
  };
  const file = encodePng(2, 5, PIXELS);
  const data = deflateSync(Buffer.from(rows.flat()));
  // The pixels may be split over several chunks.
  return Buffer.concat([file.subarray(0, 33), chunk("IDAT", data.subarray(0, 9)), chunk("IDAT", data.subarray(9)), chunk("IEND", Buffer.alloc(0))]);
}

test("PNG files decode whichever way their rows are stored", () => {
  assert.deepEqual(decodePng(encodePng(2, 5, PIXELS)), { width: 2, height: 5, rgba: PIXELS });
  assert.deepEqual(decodePng(filtered()), { width: 2, height: 5, rgba: PIXELS });
  assert.throws(() => decodePng(Buffer.from("not a picture, but long enough to hold a header")), /PNG/);
});

test("PNG files without colour or alpha decode too", () => {
  const plain = (kind: number, row: number[]) => {
    const chunk = (name: string, body: Buffer) => {
      const named = Buffer.concat([Buffer.from(name), body]);
      const [size, sum] = [Buffer.alloc(4), Buffer.alloc(4)];
      size.writeUInt32BE(body.length);
      sum.writeUInt32BE(crc32(named));
      return Buffer.concat([size, named, sum]);
    };
    const header = Buffer.from([0, 0, 0, 2, 0, 0, 0, 1, 8, kind, 0, 0, 0]);
    return Buffer.concat([encodePng(2, 5, PIXELS).subarray(0, 8), chunk("IHDR", header), chunk("IDAT", deflateSync(Buffer.from([0, ...row]))), chunk("IEND", Buffer.alloc(0))]);
  };
  assert.deepEqual([...decodePng(plain(0, [7, 200])).rgba], [7, 7, 7, 255, 200, 200, 200, 255]);
  assert.deepEqual([...decodePng(plain(2, [1, 2, 3, 4, 5, 6])).rgba], [1, 2, 3, 255, 4, 5, 6, 255]);
});

test("a card's art reaches left of the frame, and is clear beyond the picture", () => {
  const { width, height, rgba } = decodePng(cropPng(encodePng(2, 5, PIXELS), [1, -1, 4]));
  assert.deepEqual([width, height], [7, 4]);
  /** Counted from the frame's own left edge. */
  const pixel = (x: number, y: number) => [...rgba.subarray((y * 7 + x + 3) * 4, (y * 7 + x + 4) * 4)];
  assert.deepEqual(pixel(-1, 1), [...PIXELS.subarray(0, 4)], "left of the frame");
  assert.deepEqual(pixel(-2, 1), [0, 0, 0, 0], "left of the picture");
  assert.deepEqual(pixel(0, 0), [0, 0, 0, 0], "above the picture");
  assert.deepEqual(pixel(0, 1), [...PIXELS.subarray(4, 8)]);
  assert.deepEqual(pixel(1, 1), [0, 0, 0, 0], "right of the picture");
});
