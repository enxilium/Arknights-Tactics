// Downloads a unit's or enemy's sprite into public/set, from the pinned repositories.
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { spineVersion } from "../public/spine-player.js";
import { viewsOf } from "./catalog.ts";
import type { UnitDef } from "./game/set.ts";
import { download, filesIn, MODELS, readJson, REPOSITORY } from "./repository.ts";
import type { Views } from "./set-file.ts";

export const OUT = path.join(/* turbopackIgnore: true */ process.cwd(), "public/set");

/** Downloads a file unless it is already here. */
export async function saved(target: string, url: string, prepare = (bytes: Buffer) => bytes): Promise<Buffer> {
  try {
    if ((await stat(target)).size > 0) return await readFile(target);
  } catch {
    /* Not downloaded yet. */
  }
  const bytes = prepare(await download(url));
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(`${target}.part`, bytes);
  await rename(`${target}.part`, target);
  return bytes;
}

let models: Promise<Record<string, { assetList: Record<string, string> }>> | undefined;

/** Where each view is, without the ending. */
async function partsOf({ source, asset }: UnitDef["sprite"], key: string): Promise<Partial<Record<keyof Views, string>>> {
  if (source === "arkmodels") {
    models ??= readJson(`${MODELS}/models_data.json`).then(({ data }) => data);
    models.catch(() => (models = undefined));
    const skeleton = (await models)[asset]?.assetList[".skel"];
    if (!skeleton) throw new Error(`${asset} is not in Ark-Models`);
    return { battle: `${MODELS}/models_enemies/${asset}/${skeleton.replace(/\.skel$/, "")}` };
  }
  if (source === "aceship") {
    const folder = `${REPOSITORY.aceship}/spineassets/character/${asset}`;
    // Stormeye was never given a base sprite.
    return { battle: `${folder}/front/${asset}`, back: `${folder}/back/${asset}`, ...(key === "stormeye" ? {} : { base: `${folder}/build/build_${asset}` }) };
  }
  const views = viewsOf(await filesIn("spine"), asset);
  if (!views.battle) throw new Error(`${asset} has no combat sprite`);
  return Object.fromEntries(Object.entries(views).map(([view, file]) => [view, `${REPOSITORY.fexli}/spine/${file}`]));
}

/** Every view the sprite has. Files already here are kept, so it can resume. */
export async function fetchSprite(key: string, sprite: UnitDef["sprite"]): Promise<Views> {
  const made = Object.entries(await partsOf(sprite, key)).map(async ([view, from]) => {
    const [base, stem] = [path.posix.dirname(from), path.posix.basename(from)];
    const local = (file: string) => `/set/${key}/${view}/${encodeURIComponent(file)}`;
    const get = (file: string) => saved(path.join(/* turbopackIgnore: true */ OUT, key, view, file), `${base}/${encodeURIComponent(file)}`);
    const [skeleton, atlas] = await Promise.all([get(`${stem}.skel`), get(`${stem}.atlas`)]);
    if (skeleton[0] !== 123) spineVersion(new Uint8Array(skeleton));
    const pages = atlas.toString("utf8").split(/\r?\n/).map((line) => line.trim()).filter((line) => /^[^:/\\]+\.png$/i.test(line));
    if (!pages.length) throw new Error(`${view}: the atlas names no texture`);
    for (const page of pages) if ((await get(page)).readUInt32BE(0) !== 0x89504e47) throw new Error(`${view}: ${page} is not a PNG`);
    return [view, { skeleton: local(`${stem}.skel`), atlas: local(`${stem}.atlas`), textures: pages.map(local) }] as const;
  });
  return Object.fromEntries(await Promise.all(made));
}
