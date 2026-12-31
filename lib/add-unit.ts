// Makes a unit out of an operator or enemy from the catalogue: downloads its sprite and
// paintings, copies its effects from the local game, and suggests everything else. The set
// itself is left alone, so whoever asked decides whether to keep the unit.
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { assetOf, entryOf, type Entry } from "./catalog.ts";
import { EFFECTS, effectKey, GameEffects } from "./effects/game-files.ts";
import { RECIPES, type Recipe } from "./effects/recipes.ts";
import { lookNamed, suggestRecipe } from "./effects/suggest.ts";
import { findFace, frameOf, SURE } from "./face.ts";
import { fitFrame } from "./frame.ts";
import { slug } from "./game/check-set.ts";
import { NPC_BY_ID, type Cost, type Job, type Role, type UnitDef } from "./game/set.ts";
import type { Clip, SkillClips } from "./game/timing.ts";
import type { Crop } from "./png.ts";
import { download, ENGLISH, filesIn, inTurn, readJson, replace, REPOSITORY } from "./repository.ts";
import { clipOf, readManifest, saveManifest } from "./set-file.ts";
import { readPicks, readSplashes, savePick, saveSplashes, storePainting, type Pick as Picked, type Splash } from "./splashes.ts";
import { fetchSprite } from "./sprite-fetch.ts";
import { readClips } from "./sprite-file.ts";

export type Added = { unit: UnitDef; splashes: Splash[]; pick: Picked | null };

const ROLE_OF: Record<string, Role> = {
  TANK: "tank", WARRIOR: "fighter", PIONEER: "fighter", SPECIAL: "assassin",
  SNIPER: "marksman", CASTER: "caster", MEDIC: "healer", SUPPORT: "support",
};
/** What each class mostly does. A person decides once the skill is written. */
const JOB_OF: Record<Role, Job> = {
  tank: "attack-tank", fighter: "attack-fighter", assassin: "attack-assassin", marksman: "attack-marksman",
  caster: "arts-caster", healer: "arts-support", support: "arts-support",
};
const REACH: Record<Role, number> = { tank: 1, fighter: 1, assassin: 1, marksman: 4, caster: 4, healer: 4, support: 4 };
const PLAIN: Record<Role, string> = {
  tank: "plain-shield", fighter: "plain-blow", assassin: "plain-ambush", marksman: "plain-shot",
  caster: "plain-blast", healer: "plain-mend", support: "plain-rally",
};
const TRAIT_OF: Record<string, string> = {
  SNIPER: "marksman", PIONEER: "vanguard", CASTER: "caster", TANK: "protector", WARRIOR: "swordmaster",
  SPECIAL: "ambusher", MEDIC: "supporter", SUPPORT: "ritualist",
};

/** Cost, role and the traits that already exist and fit. */
export function suggestPlace(entry: Pick<Entry, "kind" | "rarity" | "factions" | "melee">, traits: readonly string[]) {
  const role = ROLE_OF[entry.kind] ?? (entry.melee ? "fighter" : "caster");
  const cost: Cost = entry.rarity
    ? (Math.min(5, Math.max(1, entry.rarity - 2)) as Cost)
    : entry.kind === "BOSS" ? 5 : entry.kind === "ELITE" ? 3 : 1;
  const wanted = [...entry.factions.map((name) => name.toLowerCase()), TRAIT_OF[entry.kind]];
  return { role, cost, range: REACH[role], traits: traits.filter((id) => wanted.includes(id)) };
}

type Found = { number: number; clips: SkillClips };

/** The clips that go with each of the character's skills, and the latest skill that has its own. */
export function suggestClips(clips: readonly (Clip & { hidden?: boolean })[], skills: number): Found & { all: Found[] } {
  const shown = clips.filter(({ duration, hidden }) => duration > 0 && !hidden);
  const named = (pattern: string) => shown.find(({ name }) => new RegExp(`^${pattern}$`, "i").test(name));
  const pair = (stem: string): SkillClips | null => {
    const strike = named(stem) ?? named(`${stem}_(Loop|Attack)(_1)?`);
    if (!strike) return null;
    const open = named(`${stem}_(Begin|Start)`);
    return { ...(open ? { open: clipOf(open) } : {}), strike: clipOf(strike) };
  };
  const any = pair("Skill") ?? pair("Skill_\\d") ?? pair("Attack") ?? pair("Attack_?\\d?") ?? {};
  // Enemies do not say how many abilities they have, but their clips are numbered too.
  const own = [1, 2, 3, 4].map((number) => pair(`Skill_?0?${number}`));
  const last = Math.max(skills || own.findLastIndex(Boolean) + 1, 1);
  const all = Array.from({ length: last }, (_, index) => ({ number: index + 1, clips: own[index] ?? any }));
  const best = own.slice(0, last).findLastIndex(Boolean);
  return { ...all[best < 0 ? last - 1 : best], all };
}

/** An id that is free, or that this same character already had. */
export function idFor(entry: Pick<Entry, "name" | "asset">, taken: ReadonlySet<string>, ownerOf: (id: string) => string | null): string {
  const key = slug(effectKey(entry.asset) || entry.asset);
  const name = slug(entry.name) || key;
  const free = (id: string) => !taken.has(id) && !NPC_BY_ID.has(id) && (ownerOf(id) ?? entry.asset) === entry.asset;
  const id = [name, `${name}-${key}`.slice(0, 40), slug(entry.asset)].find(free);
  if (!id) throw new Error(`${entry.name} is already in the set.`);
  return id;
}

/** Which asset the sprite saved under an id is. */
function savedAsset(id: string): string | null {
  const url = readManifest()[id]?.battle?.skeleton;
  return url ? assetOf(path.basename(decodeURIComponent(url), ".skel")) : null;
}

/** Any paintings that cannot be read are left out. */
async function paintingsOf(entry: Entry): Promise<Splash[]> {
  const operator = entry.source === "fexli";
  const wanted = await (operator ? operatorPaintings(entry.asset) : enemyPaintings(entry.asset));
  const made = await Promise.all(wanted.map(async ({ face, ...splash }): Promise<Splash | null> => {
    try {
      const [bytes, avatar] = await Promise.all([
        storePainting(splash.source),
        face ? download(`${REPOSITORY.fexli}/avatar/ASSISTANT/${face}.png`).catch(() => null) : null,
      ]);
      // Skips the kinds of PNG the card cannot be cut from.
      if (bytes.readUInt32BE(0) !== 0x89504e47 || bytes[24] !== 8 || bytes[25] !== 6 || bytes[28] !== 0) return null;
      const size = [bytes.readUInt32BE(16), bytes.readUInt32BE(20)] as const;
      const found = avatar && findFace(bytes, avatar);
      const [wide] = size;
      const usual: Crop = splash.source.startsWith("enemy/") ? [0, wide * 0.08, wide] : operator ? [wide * 0.36, wide * 0.22, wide * 0.25] : [wide * 0.32, wide * 0.06, wide * 0.35];
      return { ...splash, size, crop: found && found.sure >= SURE ? frameOf(size, found) : fitFrame(size, usual) };
    } catch (error) {
      console.error("Painting left out:", (error as Error).message);
      return null;
    }
  }));
  return made.filter((splash) => splash !== null);
}

type Wanted = { source: string; name: string; set?: string; small?: string; face?: string };

async function operatorPaintings(asset: string): Promise<Wanted[]> {
  const files = (await filesIn("charpack")).map((file) => file.replace(/\.png$/, ""));
  const skins = await Promise.all([`${ENGLISH}/skin_table.json`, `${REPOSITORY.fexli}/gamedata/excel/skin_table.json`].map(readJson));
  const nameOf = (stem: string) => {
    for (const { charSkins } of skins)
      for (const skin of Object.values(charSkins) as { portraitId?: string; displaySkin: { skinName?: string } }[])
        if (skin.portraitId?.replace(/#/g, "_") === stem && skin.displaySkin.skinName) return skin.displaySkin.skinName;
    return null;
  };
  const own = files.filter((file) => file.startsWith(`${asset}_`) && !(file.endsWith("b") && files.includes(file.slice(0, -1))));
  const rank = (file: string) => (file === `${asset}_2` ? 0 : file === `${asset}_1` ? 1 : 2);
  return own.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b)).map((file) => ({
    source: `charpack/${file}`,
    name: file === `${asset}_2` ? "Elite 2" : file === `${asset}_1` ? "Elite 1" : (nameOf(file) ?? file.slice(asset.length + 1)),
    ...(files.includes(`${file}b`) ? { small: `charpack/${file}b` } : {}),
    face: file === `${asset}_1` ? asset : file,
  }));
}

/** Bosses often have story art under the same number and name. */
async function enemyPaintings(asset: string): Promise<Wanted[]> {
  const [number, key = ""] = asset.split("_");
  const same = new RegExp(`^(?:avg|char)_${number}_${key.slice(0, 4)}\\w*$`, "i");
  const story = (await filesIn("avgs/npcs")).map((file) => file.replace(/\.png$/, "")).filter((file) => same.test(file));
  return [
    ...story.sort((a, b) => a.localeCompare(b, "en", { numeric: true })).slice(0, 8)
      .map((file, index) => ({ source: `avgs/npcs/${file}`, name: `Expression ${index + 1}`, set: "Story art" })),
    { source: `enemy/enemy_${asset}`, name: "Enemy handbook", ...(story.length ? { set: "Handbook" } : {}) },
  ];
}

/** Copies the unit's effects out of the local game. Null when it has none, or there is no game here. */
async function effectsOf(id: string, { asset, source }: Entry, skills: readonly number[], role: Role): Promise<Recipe | null> {
  const game = await GameEffects.open();
  if (!game) return null;
  const recipe = suggestRecipe(await game.namesOf(effectKey(source === "arkmodels" ? `char_${asset}` : asset), source === "arkmodels"), skills, role);
  if (!recipe) return null;
  const pack = await game.pack(id, recipe);
  for (const problem of game.problems) console.warn("Effect:", problem);
  for (const [file, bytes] of game.images) if (!existsSync(path.join(EFFECTS, file))) await replace(path.join(EFFECTS, file), bytes);
  await inTurn(async () => {
    const index = path.join(EFFECTS, "index.json");
    const packed: string[] = JSON.parse(await readFile(index, "utf8").catch(() => "[]"));
    await replace(path.join(EFFECTS, `${id}.json`), JSON.stringify(pack));
    if (!packed.includes(id)) await replace(index, JSON.stringify([...packed, id]));
  });
  return recipe;
}

/** `wanted` is an id to use in place of one made from the name. */
export async function addUnit(asset: string, taken: ReadonlySet<string>, traits: readonly string[], wanted?: string): Promise<Added> {
  const entry = await entryOf(asset);
  if (!entry) throw new Error("That operator or enemy is not in the sources.");
  const id = wanted ?? idFor(entry, taken, savedAsset);
  const known = savedAsset(id) === asset;
  const sprite: UnitDef["sprite"] = { source: entry.source, asset };

  const views = await fetchSprite(id, sprite);
  const all = readClips(views.battle!.skeleton);
  await inTurn(() => saveManifest(id, views));

  // One that was in the set before keeps the paintings and frame picked for it.
  let list = known ? ((await readSplashes())[id] ?? []) : [];
  let pick = known ? ((await readPicks())[id] ?? null) : null;
  if (!list.length || !pick) {
    list = await paintingsOf(entry);
    if (list.length) {
      await saveSplashes(id, list);
      pick = { source: list[0].source, crop: list[0].crop };
    }
  }
  if (pick) await savePick(id, pick);

  const place = suggestPlace(entry, traits);
  const { number, clips, all: each } = suggestClips(all, entry.source === "fexli" ? entry.skills : 0);
  const effects = known && Object.hasOwn(RECIPES, id) ? null : await effectsOf(id, entry, each.map((one) => one.number), place.role);
  const nameOf = (one: number) => ((entry.source === "fexli" && entry.official[one - 1]?.name) || (each.length > 1 ? `Skill ${one}` : "Skill")).slice(0, 60);
  return {
    splashes: list,
    pick,
    unit: {
      id, name: entry.name.slice(0, 40), ...place, job: JOB_OF[place.role], sprite,
      skill: { code: PLAIN[place.role], name: nameOf(number), numbers: {}, clips, look: lookNamed(number) },
      ...(each.length > 1 ? { choices: each.map((one) => ({ look: lookNamed(one.number), name: nameOf(one.number), clips: one.clips })) } : {}),
      ...(effects ? { effects } : {}),
    },
  };
}
