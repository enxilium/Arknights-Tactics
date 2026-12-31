// Cuts the units' cards out of their paintings and recolours them. Only for the server and scripts.
import { execFile } from "node:child_process";
import { access, mkdir, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { homeUrl } from "./art.ts";
import { ALL_UNITS } from "./game/set.ts";
import { dissect, grade, prepare, type Look, type Picture } from "./grade.ts";
import { anatomyOf, printLooks, type Chosen, type Home, type Looks } from "./looks.ts";
import { cropPng, decodePng } from "./png.ts";
import { inTurn, replace } from "./repository.ts";
import { readPicks, storePainting } from "./splashes.ts";
import { crc32, encodePng } from "./unity/texture.ts";

const run = promisify(execFile);
const FILE = path.join(process.cwd(), "lib/looks.json");
const CACHE = path.join(process.cwd(), ".cache/cards");
const CARDS = path.join(process.cwd(), "public/set/art/portrait");
const TOOL = path.join(CACHE, "figure");

export const readLooks = async (): Promise<Looks> => JSON.parse(await readFile(FILE, "utf8"));

const there = (file: string) => access(file).then(() => true, () => false);

/** The card as it was painted, and where its figure is. Kept until the unit gets another splash or frame. */
async function original(id: string): Promise<{ art: Picture; figure: Picture }> {
  const pick = (await readPicks())[id];
  if (!pick) throw new Error(`${id} has no splash`);
  const name = path.join(CACHE, `${id}-${crc32(Buffer.from(JSON.stringify(pick))).toString(16)}`);
  await mkdir(CACHE, { recursive: true });
  if (!(await there(`${name}.png`))) await replace(`${name}.png`, cropPng(await storePainting(pick.source), pick.crop));
  if (!(await there(`${name}-figure.png`))) await findFigure(`${name}.png`, `${name}-figure.png`);
  return { art: decodePng(await readFile(`${name}.png`)), figure: decodePng(await readFile(`${name}-figure.png`)) };
}

let tool: Promise<void> | null = null;
async function buildTool(): Promise<void> {
  if (!(await there(TOOL))) await run("swiftc", ["-O", path.join(process.cwd(), "scripts/figure.swift"), "-o", TOOL]);
}

async function findFigure(art: string, mask: string): Promise<void> {
  tool ??= buildTool();
  try {
    await tool;
    await run(TOOL, [art, mask]);
  } catch (error) {
    tool = null;
    await rm(mask, { force: true });
    throw new Error("Finding the figure needs a Mac with Xcode's command line tools.", { cause: error });
  }
}

/** Lays a card's art over its faction's home, which shows wherever the painting has gaps. */
function settle(art: Picture, behind: Picture, [x, y, zoom, flip]: Home): Picture {
  const { width, height } = art;
  const rgba = new Uint8Array(width * height * 4);
  const scale = Math.min(behind.width / width, behind.height / height) / zoom;
  const [left, top] = [(behind.width - width * scale) * x, (behind.height - height * scale) * y];
  for (let row = 0; row < height; row++)
    for (let column = 0; column < width; column++) {
      const at = (row * width + column) * 4;
      const solid = art.rgba[at + 3] / 255;
      const u = Math.min(left + (flip ? width - 1 - column : column) * scale, behind.width - 1.001);
      const v = Math.min(top + row * scale, behind.height - 1.001);
      const [u0, v0] = [Math.floor(u), Math.floor(v)];
      const from = (v0 * behind.width + u0) * 4;
      for (let c = 0; c < 3; c++) {
        const above = behind.rgba[from + c] * (1 - u + u0) + behind.rgba[from + 4 + c] * (u - u0);
        const below = behind.rgba[from + behind.width * 4 + c] * (1 - u + u0) + behind.rgba[from + behind.width * 4 + 4 + c] * (u - u0);
        rgba[at + c] = art.rgba[at + c] * solid + (above * (1 - v + v0) + below * (v - v0)) * (1 - solid);
      }
      rgba[at + 3] = 255;
    }
  return { width, height, rgba };
}

export type Sheet = { card: Picture; mask: Uint8Array };

/** What a unit's looks start from: its card with nothing left clear, and its figure in grey. */
export async function sheetOf(id: string, looks?: Looks): Promise<Sheet> {
  const unit = ALL_UNITS.find((one) => one.id === id);
  if (!unit) throw new Error(`There is no unit called ${id}`);
  const { home } = anatomyOf(looks ?? (await readLooks()), id);
  const { art, figure } = await original(id);
  const behind = decodePng(await readFile(path.join(process.cwd(), "public", homeUrl(unit.traits))));
  const mask = new Uint8Array(art.width * art.height);
  for (let at = 0; at < mask.length; at++) mask[at] = (figure.rgba[at * 4] * art.rgba[at * 4 + 3]) / 255;
  return { card: settle(art, behind, home ?? [0.5, 0.5, 1, false]), mask };
}

/** A unit's card in a look, as a PNG. */
async function dress(id: string, look: Look, looks: Looks): Promise<Buffer> {
  const { card, mask } = await sheetOf(id, looks);
  const canvas = prepare(card, mask);
  const rgba = grade(canvas, dissect(canvas, anatomyOf(looks, id)), look);
  return encodePng(card.width, card.height, new Uint8Array(rgba.buffer));
}

/** Writes the card the game shows, in the look chosen for it or as it was painted. */
export async function finishCard(id: string): Promise<void> {
  const looks = await readLooks();
  const look = looks.chosen[id]?.look;
  if (look) return replace(path.join(CARDS, `${id}.png`), await dress(id, look, looks));
  const pick = (await readPicks())[id];
  if (pick) await replace(path.join(CARDS, `${id}.png`), cropPng(await storePainting(pick.source), pick.crop));
}

/** Records the looks of some units, or that they look as painted, and writes their cards. */
export const saveChosen = (changes: Record<string, Chosen | null>): Promise<void> =>
  inTurn(async () => {
    const looks = await readLooks();
    const chosen = { ...looks.chosen };
    for (const [id, one] of Object.entries(changes))
      if (one) chosen[id] = one;
      else delete chosen[id];
    await replace(FILE, printLooks({ ...looks, chosen }));
    for (const id of Object.keys(changes)) await finishCard(id);
  });
