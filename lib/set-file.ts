// Reads and writes the set file for the editor. Only for the server.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { checkSet, type Problem } from "./game/check-set.ts";
import { setText } from "./game/set-text.ts";
import type { SetData, UnitDef } from "./game/set.ts";
import type { Clip, SkillClips } from "./game/timing.ts";
import { inTurn, replace } from "./repository.ts";
import type { ClipInfo } from "./spine-convert.ts";
import { readClips } from "./sprite-file.ts";

const FILE = path.join(process.cwd(), "lib/game/set.json");
const MANIFEST = path.join(process.cwd(), "public/set/manifest.json");

export type Views = Partial<Record<"battle" | "back" | "base", { skeleton: string; atlas: string; textures: string[] }>>;
export type Manifest = Record<string, Views>;

export const versionOf = (text: string) => createHash("sha256").update(text).digest("hex").slice(0, 16);

export async function readSet(file = FILE): Promise<{ set: SetData; version: string }> {
  const text = await readFile(file, "utf8");
  return { set: JSON.parse(text), version: versionOf(text) };
}

export function readManifest(): Manifest {
  try {
    return JSON.parse(readFileSync(MANIFEST, "utf8"));
  } catch {
    return {};
  }
}

export const saveManifest = (id: string, views: Views) =>
  replace(MANIFEST, JSON.stringify({ ...readManifest(), [id]: views }, null, 1));

/** The clips of a unit's downloaded sprite. Null when there is no sprite here. */
export function clipsOf(id: string, view: "battle" | "back" = "battle"): ClipInfo[] | null {
  const files = readManifest()[id]?.[view];
  try {
    return files ? readClips(files.skeleton) : null;
  } catch {
    return null;
  }
}

const round = (value: number) => Math.round(value * 1000) / 1000;
export const clipOf = ({ name, duration, hits }: Pick<ClipInfo, "name" | "duration" | "hits">): Clip =>
  ({ name, duration: round(duration), hits: hits.map(round) });

/** Fights follow the lengths and hits in the set, so these are copied from the sprites and never typed in. */
export function withTimings(set: SetData, find: (id: string) => Pick<ClipInfo, "name" | "duration" | "hits">[] | null): { set: SetData; problems: Problem[] } {
  const problems: Problem[] = [];
  const units = set.units.map((unit): UnitDef => {
    const known = Object.keys(unit.skill.clips).length || unit.choices ? find(unit.id) : null;
    if (!known) return unit;
    const timed = (used: SkillClips): SkillClips => Object.fromEntries((Object.entries(used) as [keyof SkillClips, Clip][]).map(([key, clip]) => {
      const found = known.find(({ name }) => name === clip.name);
      if (!found) problems.push({ unit: unit.id, text: `${unit.name}: the sprite has no clip named ${clip.name}.` });
      return [key, found ? clipOf(found) : clip];
    }));
    const choices = unit.choices?.map((one) => ({ ...one, clips: timed(one.clips) }));
    return { ...unit, skill: { ...unit.skill, clips: timed(unit.skill.clips) }, ...(choices ? { choices } : {}) };
  });
  return { set: { ...set, units }, problems };
}

export type Saved = { set: SetData; version: string } | { problems: Problem[] } | { changed: true };

/** Writes a set that was edited from `base`. Does nothing if the file has changed since, or if the set has problems. */
export const saveSet = (base: unknown, value: unknown, file = FILE): Promise<Saved> =>
  inTurn(async () => {
    const checked = checkSet(value);
    if (checked.problems.length) return { problems: checked.problems };
    const timed = withTimings(checked.set, file === FILE ? clipsOf : () => null);
    if (timed.problems.length) return { problems: timed.problems };
    if (versionOf(await readFile(file, "utf8")) !== base) return { changed: true };
    const text = setText(timed.set);
    await replace(file, text);
    return { set: timed.set, version: versionOf(text) };
  });
