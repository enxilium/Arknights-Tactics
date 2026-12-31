// Copies the current set's battle effects and the client's cursor out of your own Arknights install into
// public/set/effects (ignored by Git). The game's folder is only read.
//   npm run effects                    finds the usual install
//   npm run effects -- "/path/to/Arknights_Data"
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { EFFECTS, GameEffects, USUAL_GAME } from "../lib/effects/game-files.ts";
import { allMoves, RECIPES, type Recipe } from "../lib/effects/recipes.ts";
import { STATUS_PACK, STATUS_RECIPE } from "../lib/effects/status.ts";
import type { SummonFiles } from "../lib/effects/summons.ts";
import { ALL_UNITS, SUI } from "../lib/game/set.ts";
import { replace } from "../lib/repository.ts";
import type { Manifest } from "../lib/set-file.ts";

const folder = process.argv[2] ?? USUAL_GAME;
const game = await GameEffects.open(folder);
if (!game) {
  console.error(`No Arknights files were found in ${folder}. Pass the game's Arknights_Data folder.`);
  process.exit(1);
}

const building = `${EFFECTS}.part`;
await rm(building, { recursive: true, force: true });
await mkdir(building, { recursive: true });

const index: string[] = [];
const recipes: Record<string, Recipe> = { [STATUS_PACK]: STATUS_RECIPE, ...RECIPES, ...Object.fromEntries(ALL_UNITS.flatMap(({ id, effects }) => (effects ? [[id, effects]] : []))) };
for (const [unit, recipe] of Object.entries(recipes))
  try {
    const pack = await game.pack(unit, recipe);
    const text = JSON.stringify(pack);
    await writeFile(path.join(building, `${unit}.json`), text);
    index.push(unit);
    console.log(
      `${unit}: ${Object.keys(pack.effects).length} effects, ${pack.textures.length} images, ${pack.meshes.length} meshes, ${Math.round(text.length / 1024)} KB`,
    );
  } catch (error) {
    game.problems.push(`${unit}: ${(error as Error).message}`);
  }
// Whoever a skill or trait calls has a sprite, listed the way the units' own are.
const summons: Manifest = {};
async function keep(name: string, { skeleton, atlas, pages }: SummonFiles): Promise<void> {
  const folder = name.replace(/^npc-/, "");
  await mkdir(path.join(building, "summons", folder), { recursive: true });
  const put = async (file: string, bytes: Buffer) => {
    await writeFile(path.join(building, "summons", folder, file), bytes);
    return `/set/effects/summons/${folder}/${encodeURIComponent(file)}`;
  };
  const textures = await Promise.all(pages.map((page) => put(page.name, page.image)));
  summons[name] = { battle: { skeleton: await put(`${folder}.skel`, skeleton), atlas: await put(`${folder}.atlas`, atlas), textures } };
}
for (const name of new Set(Object.values(recipes).flatMap(allMoves).flatMap(({ summon }) => summon ?? []))) {
  const files = await game.summon(name);
  if (files) await keep(name, files);
}
const beast = await game.enemy(SUI.asset);
if (beast) {
  await keep(`npc-${SUI.id}`, beast);
  await replace(path.join(EFFECTS, "../art/npc", `${SUI.id}.png`), beast.icon);
}
const cursor = await game.cursor();
if (cursor) await replace(path.join(EFFECTS, "../art/ui/cursor.png"), cursor);
await writeFile(path.join(building, "summons.json"), JSON.stringify(summons));
for (const [file, bytes] of game.images) await writeFile(path.join(building, file), bytes);
await writeFile(path.join(building, "index.json"), JSON.stringify(index));
await rm(EFFECTS, { recursive: true, force: true });
await rename(building, EFFECTS);
console.log(`Saved ${game.images.size} images and ${Object.keys(summons).length} summons to public/set/effects.`);
if (game.problems.length) console.log(`Left out:\n${[...new Set(game.problems)].map((problem) => `  ${problem}`).join("\n")}`);
