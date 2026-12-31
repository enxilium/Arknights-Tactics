// Downloads the sprites and official art used by the current set into public/set
// (ignored by Git).
// Every source is pinned to a commit. Finished files are kept, so it can resume.
import path from "node:path";
import { ART } from "../lib/art-files.ts";
import { finishCard, readLooks } from "../lib/cards.ts";
import { ALL_UNITS, NPCS, type UnitDef } from "../lib/game/set.ts";
import { cropPng } from "../lib/png.ts";
import { fetchProp, PROP_ART, type PropPart } from "../lib/prop-art.ts";
import { replace, REPOSITORY } from "../lib/repository.ts";
import type { Manifest } from "../lib/set-file.ts";
import { fetchSprite, OUT, saved } from "../lib/sprite-fetch.ts";

const queue: [key: string, sprite: UnitDef["sprite"]][] = [
  ...ALL_UNITS.map(({ id, sprite }) => [id, sprite] as [string, UnitDef["sprite"]]),
  ...NPCS.map(({ id, asset }) => [`npc-${id}`, { source: "arkmodels", asset }] as [string, UnitDef["sprite"]]),
];
const artQueue = [...ART];
const props = Object.keys(PROP_ART) as PropPart[];
const total = queue.length + ART.length + props.length;
const manifest: Manifest = {};
const failures: string[] = [];
await Promise.all([
  ...props.map((part) => fetchProp(part).catch((error: Error) => void failures.push(`prop ${part}: ${error.message}`))),
  ...Array.from({ length: 8 }, async () => {
    for (let job = queue.shift(); job; job = queue.shift())
      try {
        manifest[job[0]] = await fetchSprite(...job);
      } catch (error) {
        failures.push(`${job[0]}: ${(error as Error).message}`);
      }
    for (let art = artQueue.shift(); art; art = artQueue.shift())
      try {
        const { crop } = art;
        const image = await saved(path.join(OUT, "art", art.file), `${REPOSITORY[art.from]}/${art.source}`, (bytes) => (crop ? cropPng(bytes, crop) : bytes));
        if (image.readUInt32BE(0) !== 0x89504e47) throw new Error("not a PNG");
      } catch (error) {
        failures.push(`${art.file}: ${(error as Error).message}`);
      }
  }),
]);
for (const id of Object.keys((await readLooks()).chosen))
  await finishCard(id).catch((error: Error) => console.error(`${id} keeps its original colours: ${error.message}`));
await replace(path.join(OUT, "manifest.json"), JSON.stringify(manifest, null, 1));
console.log(`${total - failures.length} of ${total} sprites and images ready in public/set`);
for (const failure of failures) console.error(`Failed: ${failure}`);
if (failures.length) process.exitCode = 1;
