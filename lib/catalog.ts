// Every operator and enemy whose sprite can be downloaded, with the official texts about
// it. Only for the set editor: the texts are kept in .cache, which Git ignores.
import { ENGLISH, filesIn, MODELS, readJson, remember, REPOSITORY } from "./repository.ts";
import { skillDescription, type SkillLevel } from "./skill-metadata.ts";

export type OfficialSkill = { name: string; text: string };
/** What the search shows. */
export type Candidate = {
  source: "fexli" | "arkmodels";
  asset: string;
  name: string;
  /** Without an English release its texts are Chinese. */
  english: boolean;
  /** Stars, for operators only. */
  rarity?: number;
  /** The operator's class, or the enemy's rank. */
  kind: string;
  back: boolean;
  skills: number;
};
export type Entry = Candidate & {
  /** Its nation, group and team in the game. */
  factions: string[];
  melee: boolean;
  /** Whether it also has the side view used for walking about. */
  base: boolean;
  official: OfficialSkill[];
};

/* The game's own tables, which have no published types. */
/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
type Table = Record<string, any>;
const CHINESE = `${REPOSITORY.fexli}/gamedata/excel`;

const starsOf = (rarity: unknown) => (typeof rarity === "number" ? rarity + 1 : Number(String(rarity).at(-1)) || 1);
const plain = (text: string) => text.replace(/<[^>]*>/g, "").replace(/\\n/g, "\n").trim();

/** Whose combat sprite is spelled unlike the folder it is in. */
const SPELLED: Record<string, string> = { char_107_liskam: "char_107_liskarm" };
/** Whose sprite a file is, by its name. */
export const assetOf = (stem: string): string => Object.keys(SPELLED).find((asset) => SPELLED[asset] === stem) ?? stem;

/** Where the parts of an operator's sprite are. Folder names are not always spelled the same way. */
export function viewsOf(files: string[], asset: string): Partial<Record<"battle" | "back" | "base", string>> {
  const own = SPELLED[asset] ?? asset;
  const at = (folder: string, stem = own) => {
    const wanted = `${asset}/${stem}/${folder}/${stem}.skel`.toLowerCase();
    return files.find((file) => file.toLowerCase() === wanted)?.replace(/\.skel$/, "");
  };
  // A few operators have a single view, from the side.
  const battle = at("Front") ?? at("Spine");
  const [back, base] = [at("Back"), at("Spine", `build_${asset}`)];
  return { ...(battle ? { battle } : {}), ...(back ? { back } : {}), ...(base ? { base } : {}) };
}

/** The other forms an operator can take, which the game keeps in a table of their own. Each is named after its class. */
const formsIn = ({ infos, patchChars, patchDetailInfoList }: Table): Table =>
  Object.fromEntries(Object.values(infos as Table).flatMap(({ tmplIds }) => (tmplIds as string[]).filter((asset) => patchChars[asset]).map((asset) => {
    const info = patchChars[asset];
    const label = ` (${patchDetailInfoList[asset]?.infoParam ?? asset})`;
    return [asset, { ...info, name: info.name + label, appellation: info.appellation.trim() && info.appellation.trim() + label }];
  })));

export const catalog = (): Promise<Entry[]> =>
  remember("catalog/entries-3", async () => {
    const [files, operatorsKnown, operatorsHere, forms, formsHere, skills, skillsHere, beasts, beastsHere, models] = await Promise.all([
      filesIn("spine"),
      readJson(`${ENGLISH}/character_table.json`), readJson(`${CHINESE}/character_table.json`),
      readJson(`${ENGLISH}/char_patch_table.json`), readJson(`${CHINESE}/char_patch_table.json`),
      readJson(`${ENGLISH}/skill_table.json`), readJson(`${CHINESE}/skill_table.json`),
      readJson(`${ENGLISH}/enemy_handbook_table.json`), readJson(`${CHINESE}/enemy_handbook_table.json`),
      readJson(`${MODELS}/models_data.json`),
    ]) as [string[], Table, Table, Table, Table, Table, Table, Table, Table, Table];
    const people = { ...operatorsKnown, ...formsIn(forms) };
    const peopleHere = { ...operatorsHere, ...formsIn(formsHere) };

    const operators = [...new Set(files.map((file) => file.split("/")[0]))].flatMap((asset): Entry[] => {
      const info = people[asset] ?? peopleHere[asset];
      const views = viewsOf(files, asset);
      if (!asset.startsWith("char_") || !info || !views.battle) return [];
      const english = !!people[asset];
      const official = ((info.skills ?? []) as { skillId: string }[]).flatMap(({ skillId }) => {
        const level = ((english && skills[skillId]) || skillsHere[skillId])?.levels.at(-1) as SkillLevel | undefined;
        return level ? [{ name: level.name, text: plain(skillDescription(level)) }] : [];
      });
      return [{
        source: "fexli", asset, english,
        name: (english ? info.name : info.appellation.trim() || info.name) as string,
        rarity: starsOf(info.rarity), kind: info.profession, melee: info.position === "MELEE",
        factions: [info.nationId, info.groupId, info.teamId].filter(Boolean),
        back: !!views.back, base: !!views.base, skills: official.length, official,
      }];
    });

    const [known, knownHere] = [beasts.enemyData ?? beasts, beastsHere.enemyData ?? beastsHere] as Table[];
    const enemies = Object.entries(models.data as Table).flatMap(([asset, model]): Entry[] => {
      if (model.type !== "Enemy" || typeof model.assetList?.[".skel"] !== "string") return [];
      const english = !!known[model.assetId]?.name;
      const info = known[model.assetId] ?? knownHere[model.assetId];
      const lines = (info?.abilityList ?? []) as { text: string }[];
      const text = plain(lines.map((line) => line.text).join("\n"));
      return [{
        source: "arkmodels", asset, english, name: info?.name ?? model.name, melee: !/RANGED|ALL/.test(info?.attackType ?? ""),
        kind: info?.enemyLevel ?? model.skinGroupId.replace("Enemy", "").toUpperCase(),
        factions: [], back: false, base: false, skills: 0, official: text ? [{ name: "Abilities", text }] : [],
      }];
    });
    return [...operators, ...enemies];
  });

export const entryOf = async (asset: string): Promise<Entry | undefined> => (await catalog()).find((entry) => entry.asset === asset);

/** Its small square picture, or null for anything that is not in the catalogue. */
export async function faceOf(asset: string): Promise<string | null> {
  const entry = await entryOf(asset);
  if (!entry) return null;
  return entry.source === "fexli" ? `avatar/ASSISTANT/${asset}` : `enemy/enemy_${asset}`;
}

export const candidates = async (): Promise<Candidate[]> =>
  (await catalog()).map(({ source, asset, name, english, rarity, kind, back, skills }) => ({ source, asset, name, english, rarity, kind, back, skills }));
