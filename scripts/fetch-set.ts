// Downloads the sprites and official art used by the current set into public/set
// (ignored by Git).
// Every source is pinned to a commit. Finished files are kept, so it can resume.
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { ART } from "../lib/art.ts";
import { NPCS, UNITS } from "../lib/game/set.ts";
import { spineVersion } from "../public/spine-player.js";

const RAW = "https://raw.githubusercontent.com";
const REPOSITORY = {
  aceship: `${RAW}/Aceship/Arknight-Images/0b28f9562fcadbd644c6225f8f8aefbb500b4d22`,
  fexli: `${RAW}/fexli/ArknightsResource/d414c94f2fa2de1506901760ff9ccd823b864050`,
};
const ACESHIP = `${REPOSITORY.aceship}/spineassets/character`;
const FEXLI = `${REPOSITORY.fexli}/spine`;
const ARKMODELS = `${RAW}/isHarryh/Ark-Models/6b73b6549b8bfbd12418ab0ce1813d71dec21a8f/models_enemies`;
const OUT = path.join(import.meta.dirname, "../public/set");
const LIMIT = 32 * 1024 * 1024;

type View = { skeleton: string; atlas: string; textures: string[] };
type Job = { key: string; view: "battle" | "back" | "base"; base: string; stem: string };

/** Asset ids carry a variant suffix, but variants may share another file name. */
let enemyFiles: Record<string, { assetList: Record<string, string> }> = {};

async function download(url: string): Promise<Buffer> {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { "User-Agent": "set-asset-fetch" },
        signal: AbortSignal.timeout(60_000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const bytes = Buffer.from(await response.arrayBuffer());
      if (!bytes.length || bytes.length > LIMIT) throw new Error("unexpected size");
      return bytes;
    } catch (error) {
      if (attempt >= 3) throw new Error(`${url}: ${(error as Error).message}`);
    }
  }
}

async function saved(target: string, url: string): Promise<Buffer> {
  try {
    if ((await stat(target)).size > 0) return await readFile(target);
  } catch {
    /* Not downloaded yet. */
  }
  const bytes = await download(url);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(`${target}.part`, bytes);
  await rename(`${target}.part`, target);
  return bytes;
}

async function run(job: Job): Promise<View> {
  const folder = path.join(OUT, job.key, job.view);
  const local = (file: string) => `/set/${job.key}/${job.view}/${encodeURIComponent(file)}`;
  const get = (file: string) =>
    saved(path.join(folder, file), `${job.base}/${encodeURIComponent(file)}`);
  const [skeleton, atlas] = await Promise.all([
    get(`${job.stem}.skel`),
    get(`${job.stem}.atlas`),
  ]);
  if (skeleton[0] !== 123) spineVersion(new Uint8Array(skeleton));
  const pages = atlas
    .toString("utf8")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /^[^:/\\]+\.png$/i.test(line));
  if (!pages.length) throw new Error(`${job.key}: the atlas names no texture`);
  for (const page of pages) {
    const image = await get(page);
    if (image.readUInt32BE(0) !== 0x89504e47)
      throw new Error(`${job.key}: ${page} is not a PNG`);
  }
  return {
    skeleton: local(`${job.stem}.skel`),
    atlas: local(`${job.stem}.atlas`),
    textures: pages.map(local),
  };
}

function enemyJob(key: string, asset: string): Job {
  const files = enemyFiles[asset]?.assetList;
  if (!files?.[".skel"]) throw new Error(`${key}: ${asset} is not in Ark-Models`);
  return {
    key,
    view: "battle",
    base: `${ARKMODELS}/${asset}`,
    stem: files[".skel"].replace(/\.skel$/, ""),
  };
}

function jobs(): Job[] {
  const list: Job[] = [];
  for (const unit of UNITS) {
    const { source, asset } = unit.sprite;
    if (source === "arkmodels") list.push(enemyJob(unit.id, asset));
    else if (source === "aceship") {
      list.push({ key: unit.id, view: "battle", base: `${ACESHIP}/${asset}/front`, stem: asset });
      list.push({ key: unit.id, view: "back", base: `${ACESHIP}/${asset}/back`, stem: asset });
      // Stormeye was never given a base sprite.
      if (unit.id !== "stormeye")
        list.push({ key: unit.id, view: "base", base: `${ACESHIP}/${asset}/build`, stem: `build_${asset}` });
    } else {
      list.push({ key: unit.id, view: "battle", base: `${FEXLI}/${asset}/${asset}/Front`, stem: asset });
      list.push({ key: unit.id, view: "back", base: `${FEXLI}/${asset}/${asset}/Back`, stem: asset });
      list.push({ key: unit.id, view: "base", base: `${FEXLI}/${asset}/build_${asset}/Spine`, stem: `build_${asset}` });
    }
  }
  for (const npc of NPCS) list.push(enemyJob(`npc-${npc.id}`, npc.asset));
  return list;
}

enemyFiles = JSON.parse(
  (await download(`${ARKMODELS.replace(/\/models_enemies$/, "")}/models_data.json`)).toString("utf8"),
).data;

const queue = jobs();
const artQueue = [...ART];
const total = queue.length;
const manifest: Record<string, Partial<Record<Job["view"], View>>> = {};
const failures: string[] = [];
await Promise.all(
  Array.from({ length: 8 }, async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      try {
        (manifest[job.key] ??= {})[job.view] = await run(job);
      } catch (error) {
        failures.push(`${job.key} (${job.view}): ${(error as Error).message}`);
      }
    }
    for (let art = artQueue.shift(); art; art = artQueue.shift()) {
      const target = path.join(OUT, "art", art.file);
      try {
        const image = await saved(target, `${REPOSITORY[art.from]}/${art.source}`);
        if (image.readUInt32BE(0) !== 0x89504e47) throw new Error("not a PNG");
      } catch (error) {
        failures.push(`${art.file}: ${(error as Error).message}`);
      }
    }
  }),
);
await mkdir(OUT, { recursive: true });
await writeFile(path.join(OUT, "manifest.json"), JSON.stringify(manifest, null, 1));
const files = total + ART.length;
console.log(`${files - failures.length} of ${files} sprites and images ready in public/set`);
for (const failure of failures) console.error(`Failed: ${failure}`);
if (failures.length) process.exitCode = 1;
