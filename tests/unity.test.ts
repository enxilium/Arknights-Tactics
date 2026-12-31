import assert from "node:assert/strict";
import { test } from "node:test";
import { inflateSync } from "node:zlib";
import { Library, unpackLz4, type Archive } from "../lib/unity/bundle.ts";
import { systemTexture, wrapTexture } from "../lib/unity/system-texture.ts";
import { crc32, decodeTexture, encodePng } from "../lib/unity/texture.ts";

test("both kinds of compressed block unpack, including copies that overlap themselves", () => {
  // "ab", then 7 characters copied from 2 back, then "c".
  const text = "abababababc".slice(0, 9) + "c";
  assert.equal(unpackLz4(Uint8Array.from([0x23, 97, 98, 2, 0, 0x10, 99]), 10).toString(), text);
  assert.equal(unpackLz4(Uint8Array.from([0x32, 97, 98, 0, 2, 0x01, 99]), 10, true).toString(), text);
  // Lengths of 15 and up continue in the following bytes.
  const long = Uint8Array.from([0xf0, 255, 5, ...Array(275).fill(120)]);
  assert.equal(unpackLz4(long, 275).toString(), "x".repeat(275));
});

test("damaged blocks are refused", () => {
  assert.throws(() => unpackLz4(Uint8Array.from([0x23, 97, 98, 9, 0]), 9), /damaged/);
  assert.throws(() => unpackLz4(Uint8Array.from([0x20, 97, 98]), 5), /damaged/);
});

const pixel = (rgba: Uint8Array, x: number, y: number) => [...rgba.subarray((y * 4 + x) * 4, (y * 4 + x) * 4 + 4)];

test("compressed textures decode, with the bottom row stored first", () => {
  // Red and blue. Index 0 is red, and the first stored row uses blue.
  const color = [0x00, 0xf8, 0x1f, 0x00, 0b01010101, 0, 0, 0];
  const plain = decodeTexture(10, 4, 4, Uint8Array.from(color));
  assert.deepEqual(pixel(plain, 0, 3), [0, 0, 255, 255]);
  assert.deepEqual(pixel(plain, 0, 0), [255, 0, 0, 255]);
  // Alpha steps from 255 to 0: index 1 is the second value.
  const alpha = [255, 0, 0b00001001, 0, 0, 0, 0, 0];
  const clear = decodeTexture(12, 4, 4, Uint8Array.from([...alpha, ...color]));
  assert.deepEqual([0, 1, 2].map((x) => pixel(clear, x, 3)[3]), [0, 0, 255]);
  // With the colours the other way round, DXT1's last index is see-through.
  const cut = decodeTexture(10, 4, 4, Uint8Array.from([0x1f, 0x00, 0x00, 0xf8, 0b11, 0, 0, 0]));
  assert.equal(pixel(cut, 0, 3)[3], 0);
  assert.throws(() => decodeTexture(25, 4, 4, new Uint8Array(16)), /not supported/);
});

test("PNG files hold the pixels they were given", () => {
  const rgba = Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8]);
  const file = encodePng(2, 1, rgba);
  assert.equal(file.subarray(1, 4).toString(), "PNG");
  const at = file.indexOf("IDAT");
  const size = file.readUInt32BE(at - 4);
  assert.deepEqual([...inflateSync(file.subarray(at + 4, at + 4 + size))], [0, ...rgba]);
  assert.equal(crc32(Buffer.from("123456789")), 0xcbf43926);
});

test("other textures are wrapped in a file that says their size", () => {
  const pixels = new Uint8Array(4096);
  const astc = wrapTexture(50, 10, 7, pixels)!;
  assert.deepEqual([...astc.file.subarray(0, 16)], [0x13, 0xab, 0xa1, 0x5c, 6, 6, 1, 10, 0, 0, 7, 0, 0, 1, 0, 0]);
  assert.equal(astc.file.length, 16 + 2 * 2 * 16, "blocks at the edges count whole");
  const etc = wrapTexture(47, 8, 4, pixels)!;
  assert.deepEqual([etc.ending, etc.file.readUInt32LE(28), etc.file.readUInt32LE(36), etc.file.readUInt32LE(40)], ["ktx", 0x9278, 8, 4]);
  const bc7 = wrapTexture(25, 8, 8, pixels)!;
  assert.deepEqual([bc7.ending, bc7.file.length, bc7.file.readUInt32LE(12), bc7.file.readUInt32LE(128)], ["dds", 148 + 64, 8, 98]);
  assert.equal(wrapTexture(10, 4, 4, pixels), null);
});

test("macOS reads them the right way up", { skip: process.platform !== "darwin" && "only on a Mac" }, () => {
  // Two ASTC blocks of one colour each: the first stored row is red, the second blue.
  const plain = (red: number, blue: number) => [0xfc, 0xfd, 255, 255, 255, 255, 255, 255, red, red, 0, 0, blue, blue, 255, 255];
  const file = systemTexture(48, 4, 8, Uint8Array.from([...plain(255, 0), ...plain(0, 255)]))!;
  assert.deepEqual([file.readUInt32BE(16), file.readUInt32BE(20)], [4, 8]);
  assert.equal(systemTexture(10, 4, 4, new Uint8Array(8)), null);
});

test("an archive without field lists is read by those of another, except for scripts", () => {
  const field = (type: string, name: string, children: object[] = []) => ({ depth: 0, type, name, aligned: false, children });
  const type = field("Texture2D", "Base", [field("int", "m_Width")]);
  const archive = (name: string, described: boolean) =>
    ({ name, bytes: Buffer.from([7, 0, 0, 0]), links: [], objects: new Map([28, 114].map((classId) => [String(classId), { classId, type: described ? type : null, start: 0 }])) }) as unknown as Archive;
  const [loose, bundled] = [archive("loose", false), archive("bundled", true)];
  const library = new Library();
  library.add({ archives: [loose], resources: new Map() });
  assert.throws(() => library.get({ archive: loose, id: "28" }), /no field list/);
  library.add({ archives: [bundled], resources: new Map() });
  assert.deepEqual(library.get({ archive: loose, id: "28" }), { m_Width: 7 });
  assert.throws(() => library.get({ archive: loose, id: "114" }), /no field list/);
});

test("of two versions of a file, the first that has an object provides it", () => {
  const archive = (ids: string[], links: string[] = []) =>
    ({ name: "shared", links, objects: new Map(ids.map((id) => [id, { classId: 28 }])) }) as unknown as Archive;
  const [update, original] = [archive(["1"]), archive(["1", "2"])];
  const user = { ...archive([], ["shared"]), name: "user" } as Archive;
  const library = new Library();
  for (const one of [update, original, user]) library.add({ archives: [one], resources: new Map() });
  assert.equal(library.follow(user, { m_FileID: 1, m_PathID: "1" })?.archive, update);
  assert.equal(library.follow(user, { m_FileID: 1, m_PathID: "2" })?.archive, original);
  assert.equal(library.follow(user, { m_FileID: 1, m_PathID: "3" }), null);
});
