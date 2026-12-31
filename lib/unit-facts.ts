// What is known about a unit's sources: its clips, its official texts and what it lacks.
// Only for the set editor.
import { existsSync } from "node:fs";
import path from "node:path";
import { entryOf, type OfficialSkill } from "./catalog.ts";
import { RECIPES } from "./effects/recipes.ts";
import type { UnitDef } from "./game/set.ts";
import type { Clip } from "./game/timing.ts";
import { clipOf, clipsOf, readManifest } from "./set-file.ts";
import { chooseClips } from "./spine-convert.ts";
import { readPicks } from "./splashes.ts";

export type Gap = { what: string; why: string };
export type Facts = { clips: Clip[]; official: OfficialSkill[]; gaps: Gap[] };

export async function factsOf({ id, sprite: { source, asset, attack } }: Pick<UnitDef, "id" | "sprite">): Promise<Facts> {
  const enemy = source === "arkmodels";
  const gaps: Gap[] = [];
  const lacks = (what: string, why: string) => gaps.push({ what, why });
  const views = readManifest()[id];
  if (!views?.battle) lacks("Sprite", "It is not downloaded. Run npm run assets.");
  else if (!views.back) lacks("Back view", "None exists, so it fights side-on.");
  if (views?.battle && !views.base && !enemy) lacks("Walking view", "None exists, so it stands still on the carousel.");

  const clips = clipsOf(id) ?? [];
  if (clips.length && !chooseClips(clips, attack).attack) lacks("Attack clip", "None was found by name. Choose one under Clips.");

  let official: OfficialSkill[] = [];
  try {
    const entry = await entryOf(asset);
    official = entry?.official ?? [];
    if (enemy) lacks("Operator skill", official.length ? "It is an enemy, so the game only describes its abilities." : "It is an enemy, and the game does not describe its abilities.");
    else if (entry && !entry.english) lacks("English skill text", "The sources only have it in Chinese.");
  } catch (error) {
    console.error("Official texts could not be read:", error);
    lacks("Official text", `It could not be downloaded. ${(error as Error).message}`);
  }
  if (!existsSync(path.join(process.cwd(), `public/set/effects/${id}.json`))) {
    if (Object.hasOwn(RECIPES, id)) lacks("Effects", "They are not copied from the game yet. Run npm run effects.");
    else lacks("Effects of its own", "None were found in your copy of the game, so it uses the plain ones for its role.");
  }
  const art = (await readPicks())[id]?.source;
  if (!art) lacks("Card art", "No painting is chosen.");
  else if (art.startsWith("enemy/")) lacks("Illustration", "Its card shows the small picture from the enemy handbook.");
  else if (art.startsWith("avgs/")) lacks("Elite art", "Its card shows story art.");
  return { clips: clips.map(clipOf), official, gaps };
}
