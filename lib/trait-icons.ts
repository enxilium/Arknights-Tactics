// The symbols a trait can take: faction logos, classes and their branches. Only for the server.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { CLASS_BY_ROLE, iconFile } from "./art.ts";
import type { TraitDef } from "./game/set.ts";
import { download, filesIn, replace, REPOSITORY } from "./repository.ts";

export type Icon = NonNullable<TraitDef["icon"]>;
const FOLDER = path.join(process.cwd(), "public/set/art/trait");

export async function icons(): Promise<Icon[]> {
  const [logos, branches] = await Promise.all([filesIn("camplogo"), filesIn("ui/subclass", "aceship")]);
  const named = (files: string[], from: Icon["from"], folder: string, wanted: RegExp) =>
    files.filter((file) => wanted.test(file)).map((file) => ({ from, source: `${folder}/${file.slice(0, -4)}` }));
  return [
    // These four are pictures on a solid triangle, which is all that would show in one colour.
    ...named(logos, "fexli", "camplogo", /^logo_(?!(laios|mujica|sees|rhodes_override)\.)\w+\.png$/),
    ...[...Object.values(CLASS_BY_ROLE), "vanguard"].map((name) => ({ from: "aceship" as const, source: `classes/class_${name}` })),
    ...named(branches, "aceship", "ui/subclass", /^sub_\w+_icon\.png$/),
  ];
}

/** Keeps the picture where the game looks for it, so a chosen icon is already there. */
export async function iconImage(from: string, source: string): Promise<Buffer | null> {
  const icon = (await icons()).find((one) => one.from === from && one.source === source);
  if (!icon) return null;
  const file = path.join(FOLDER, `${iconFile(icon)}.png`);
  try {
    return await readFile(file);
  } catch {
    const bytes = await download(`${REPOSITORY[icon.from]}/${icon.source}.png`);
    if (bytes.readUInt32BE(0) !== 0x89504e47) throw new Error(`${source} is not a PNG`);
    await replace(file, bytes);
    return bytes;
  }
}
