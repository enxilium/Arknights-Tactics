// Fetches the few battle files of units the global game does not have yet, from the
// publisher's own update server, into .cache/unreleased (ignored by Git).
//   npm run effects:unreleased
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import { inflateRawSync } from "node:zlib";
import { UNRELEASED, UNRELEASED_FILES } from "../lib/effects/game-files.ts";
import { download, readJson, replace } from "../lib/repository.ts";

const VERSION = "https://ak-conf.hypergryph.com/config/prod/official/Android/version";
const SERVER = "https://ak.hycdn.cn/assetbundle/official/Android/assets";

/** The only file inside a zip. */
function unzip(zip: Buffer): Buffer {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  const entry = end < 0 ? -1 : zip.readUInt32LE(end + 16);
  if (entry < 0 || zip.readUInt32LE(entry) !== 0x02014b50) throw new Error("not a zip file");
  const [kind, packed, size, local] = [zip.readUInt16LE(entry + 10), zip.readUInt32LE(entry + 20), zip.readUInt32LE(entry + 24), zip.readUInt32LE(entry + 42)];
  const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
  const bytes = zip.subarray(start, start + packed);
  if (kind !== 0 && kind !== 8) throw new Error(`zip method ${kind} is not supported`);
  return kind === 0 ? bytes : inflateRawSync(bytes, { maxOutputLength: size });
}

type Listed = { name: string; md5: string };
const { resVersion } = await readJson(VERSION);
if (!/^[\w-]+$/.test(resVersion)) throw new Error("The update server's version could not be read.");
const { abInfos } = (await readJson(`${SERVER}/${resVersion}/hot_update_list.json`)) as { abInfos: Listed[] };
for (const wanted of UNRELEASED_FILES) {
  if (existsSync(path.join(UNRELEASED, wanted))) continue;
  // Names carry a part that changes with each release: oxi.814139.ab.
  const listed = abInfos.find(({ name }) => name.replace(/\.[0-9a-f]{6}\.ab$/, ".ab") === wanted);
  if (!listed) throw new Error(`${wanted} is not on the update server.`);
  const file = listed.name.replace(/\//g, "_").replace(/#/g, "__").replace(/\.ab$/, ".dat");
  const bytes = unzip(await download(`${SERVER}/${resVersion}/${encodeURIComponent(file)}`));
  if (createHash("md5").update(bytes).digest("hex") !== listed.md5) throw new Error(`${wanted} arrived damaged.`);
  await replace(path.join(UNRELEASED, wanted), bytes);
  console.log(`${wanted}: ${Math.round(bytes.length / 1024)} KB`);
}
