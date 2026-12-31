// The paintings each unit could show, and the one it does. Only for the server.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fitFrame } from "./frame.ts";
import { cropPng, type Crop } from "./png.ts";
import { download, inTurn, replace, REPOSITORY } from "./repository.ts";

export type Splash = {
  /** Its file in the art repository, without the extension. */
  source: string;
  name: string;
  /** The other form of the character it shows, or that it comes from the story. */
  set?: string;
  /** A smaller copy, when there is one. */
  small?: string;
  size: readonly [width: number, height: number];
  /** The suggested frame around the face. */
  crop: Crop;
};
export type Pick = { source: string; crop: Crop };

const LIST = path.join(process.cwd(), "lib/splashes.json");
const PICKS = path.join(process.cwd(), "lib/portraits.json");
const CARDS = path.join(process.cwd(), "public/set/art/portrait");
const CACHE = path.join(process.cwd(), ".cache/splashes");

/** Every painting each unit could show. */
export const readSplashes = async (): Promise<Record<string, Splash[]>> => JSON.parse(await readFile(LIST, "utf8"));
export const readPicks = async (): Promise<Record<string, Pick>> => JSON.parse(await readFile(PICKS, "utf8"));

/** A painting from the list, downloaded the first time it is asked for. Null for anything else. */
export async function painting(source: string): Promise<Buffer | null> {
  if (!Object.values(await readSplashes()).flat().some((one) => one.source === source || one.small === source)) return null;
  return storePainting(source);
}

/** Downloads a painting unless it is already here. Only for sources that come from the repository's own list. */
export async function storePainting(source: string): Promise<Buffer> {
  const file = path.join(CACHE, `${source}.png`);
  try {
    return await readFile(file);
  } catch {
    const bytes = await download(`${REPOSITORY.fexli}/${source}.png`);
    await replace(file, bytes);
    return bytes;
  }
}

const rows = (items: readonly unknown[], indent: string) => items.map((item) => `${indent}${JSON.stringify(item)}`).join(",\n");

/** Records which paintings a unit could show. */
export const saveSplashes = (id: string, list: Splash[]): Promise<void> =>
  inTurn(async () => {
    const all = Object.entries({ ...(await readSplashes()), [id]: list });
    await replace(LIST, `{\n${all.map(([unit, own]) => `  ${JSON.stringify(unit)}: [\n${rows(own, "    ")}\n  ]`).join(",\n")}\n}\n`);
  });

/** Reads a pick sent by the browser. Null unless it frames part of one of that unit's paintings. */
export async function checkPick(id: unknown, source: unknown, crop: unknown): Promise<{ id: string; pick: Pick } | null> {
  const splashes = await readSplashes();
  if (typeof id !== "string" || !Object.hasOwn(splashes, id)) return null;
  const splash = splashes[id].find((entry) => entry.source === source);
  if (!splash || !Array.isArray(crop) || crop.length !== 3 || !crop.every(Number.isInteger)) return null;
  const frame = crop as unknown as Crop;
  if (fitFrame(splash.size, frame).some((value, index) => value !== frame[index])) return null;
  return { id, pick: { source: splash.source, crop: frame } };
}

/** Cuts the unit's new card and records the choice. One at a time, so no choice is lost. */
export const savePick = (id: string, pick: Pick): Promise<void> =>
  inTurn(async () => {
    const card = cropPng((await painting(pick.source))!, pick.crop);
    const picks = { ...(await readPicks()), [id]: pick };
    await replace(path.join(CARDS, `${id}.png`), card);
    const rows = Object.entries(picks).map(([unit, value]) => `  ${JSON.stringify(unit)}: ${JSON.stringify(value)}`);
    await replace(PICKS, `{\n${rows.join(",\n")}\n}\n`);
  });
