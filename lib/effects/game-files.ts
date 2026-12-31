// Reads battle effects out of your own Arknights install. The game's folder is only read,
// and what comes out goes to public/set/effects, which Git ignores.
import { existsSync, readdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { Library, openArchive, openBundle, type Archive, type Fields } from "../unity/bundle.ts";
import { systemTexture } from "../unity/system-texture.ts";
import { decodeTexture, encodePng } from "../unity/texture.ts";
import { BUILTIN } from "./builtin.ts";
import { Converter } from "./convert.ts";
import type { EffectPack } from "./data.ts";
import { readSummon, summonsIn, type SummonFiles } from "./summons.ts";
import { allMoves, namedEffects, type Recipe } from "./recipes.ts";

export const USUAL_GAME = path.join(homedir(), "Library/Application Support/com.lumisxh.arknights-client/Games/global/Arknights_Data");
export const EFFECTS = path.join(process.cwd(), "public/set/effects");

/** Battle files of units the global game does not have yet. See scripts/fetch-unreleased.ts. */
export const UNRELEASED = path.join(process.cwd(), ".cache/unreleased");
export const UNRELEASED_FILES = [
  "battle/prefabs/effects/oxi.ab", "charpack/char_4247_oxi.ab", "[uc]shaders.ab", "battle/prefabs/[uc]skills.ab", "battle/prefabs/[uc]projectiles.ab",
  // Images several effects share. The install has these too, but older.
  ...["trail", "flow", "star", "lighting", "mask"].map((name) => `refs/fx/texture/${name}.ab`),
];

/** Files updated since the install take the place of the originals. */
const rootsOf = (game: string) => {
  const own = [path.join(game, "PersistentData/Bundles"), path.join(game, "StreamingAssets/AB/Windows")].filter(existsSync);
  return own.length ? [...own, UNRELEASED].filter(existsSync) : [];
};

/** The part of an asset's name its effects are called by, such as "chen" in char_010_chen. */
export function effectKey(asset: string): string {
  const key = asset.replace(/^char_/, "").split("_")[1] ?? "";
  return SPELLED[key] ?? key;
}
/** Some effects go by another name than their sprites. */
const SPELLED: Record<string, string> = { angel: "angle", radian: "raidian" };
/** Whose effect it is, from its name. */
const ownerOf = (name: string) => name.replace(/^enemy_/, "").split("_")[0];

const OPERATORS = "battle/prefabs/effects";
type Prefab = { archive: Archive; id: string };

export class GameEffects {
  readonly problems: string[] = [];
  /** The images of every pack made so far, by file name. */
  readonly images = new Map<string, Buffer>();
  private library = new Library();
  private prefabs = new Map<string, Prefab>();
  private opened = new Set<string>();
  private called: Map<string, Prefab> | null = null;

  private game: string;
  private roots: string[];

  private constructor(game: string, roots: string[]) {
    this.game = game;
    this.roots = roots;
  }

  /** Null when there is no game there. */
  static async open(game = USUAL_GAME): Promise<GameEffects | null> {
    const roots = rootsOf(game);
    if (!roots.length) return null;
    const files = new GameEffects(game, roots);
    for (const file of [...files.locate("[uc]shaders.ab"), ...files.under("refs/fx")])
      try {
        files.library.add(openBundle(await readFile(file)));
      } catch (error) {
        files.problems.push(`${path.basename(file)}: ${(error as Error).message}`);
      }
    return files;
  }

  private locate = (file: string) => this.roots.map((root) => path.join(root, file)).filter(existsSync);
  private under = (folder: string): string[] =>
    this.roots.flatMap((root) => {
      const top = path.join(root, folder);
      if (!existsSync(top)) return [];
      return readdirSync(top, { recursive: true, encoding: "utf8" })
        .filter((file) => file.endsWith(".ab"))
        .map((file) => path.join(top, file));
    });

  /** Saves an image once, however many units use it. */
  private save = (name: string, texture: Fields, archive: Archive): { file: string; clamp?: true } => {
    const { m_Width: width, m_Height: height, m_TextureFormat: format, m_StreamData: stream } = texture;
    const file = `${name.replace(/[^\w-]+/g, "_")}-${width}x${height}.png`;
    if (!this.images.has(file)) {
      const bytes = texture["image data"].length ? texture["image data"] : this.library.resource(archive, stream);
      if (!bytes) throw new Error("its pixels were not found");
      this.images.set(file, systemTexture(format, width, height, bytes) ?? encodePng(width, height, decodeTexture(format, width, height, bytes)));
    }
    return { file, ...(texture.m_TextureSettings.m_WrapU === 1 ? { clamp: true as const } : {}) };
  };

  private async read(file: string): Promise<void> {
    if (this.opened.has(file)) return;
    this.opened.add(file);
    const converter = new Converter(this.library, this.save);
    for (const archive of this.library.add(openBundle(await readFile(file))))
      for (const [name, id] of converter.prefabs(archive)) if (!this.prefabs.has(name)) this.prefabs.set(name, { archive, id });
  }

  private async operator(key: string): Promise<void> {
    for (const file of this.locate(`${OPERATORS}/${key}.ab`)) await this.read(file);
  }
  /** Those of enemies and summons are spread over shared packs. */
  private async others(): Promise<void> {
    for (const file of this.under("pkgrps").filter((one) => /^btl_pfb_fx_(enemy|token)_/.test(path.basename(one)))) await this.read(file);
  }

  /** Every effect the game has for one character. */
  async namesOf(key: string, enemy: boolean): Promise<string[]> {
    if (!/^\w+$/.test(key)) return [];
    await this.operator(key);
    if (enemy) await this.others();
    return [...this.prefabs.keys()].filter((name) => ownerOf(name) === key && (enemy || !name.startsWith("enemy_")));
  }

  /** The key of every character with effects of its own. */
  async characters(): Promise<string[]> {
    await this.others();
    const files = this.roots.map((root) => path.join(root, OPERATORS)).filter(existsSync).flatMap((folder) => readdirSync(folder));
    return [...[...this.prefabs.keys()].map(ownerOf), ...files.filter((file) => file.endsWith(".ab")).map((file) => file.slice(0, -3))];
  }

  private async find(name: string): Promise<Prefab | undefined> {
    await this.operator(name.split("_")[0]);
    if (!this.prefabs.has(name)) await this.others();
    return this.prefabs.get(name);
  }

  /** The sprite of someone a skill calls. Null, and a problem, when the game has none by that name. */
  async summon(name: string): Promise<SummonFiles | null> {
    if (!this.called) {
      this.called = new Map();
      for (const file of this.under("pkgrps").filter((one) => /^btl_pfb_tokens/.test(path.basename(one))))
        for (const archive of this.library.add(openBundle(await readFile(file))))
          for (const [short, id] of summonsIn(this.library, archive)) if (!this.called.has(short)) this.called.set(short, { archive, id });
    }
    const found = this.called.get(name);
    try {
      if (!found) throw new Error("not in the game's files");
      return readSummon(this.library, found.archive, found.id);
    } catch (error) {
      this.problems.push(`${name}: ${(error as Error).message}`);
      return null;
    }
  }

  /** An enemy's sprite and icon, such as those of 1526_sfsui. Null, and a problem, when the game lacks them. */
  async enemy(asset: string): Promise<(SummonFiles & { icon: Buffer }) | null> {
    const short = asset.replace(/^\d+_/, "");
    const open = async (folder: string, name: RegExp, wanted: (archive: Archive) => boolean) => {
      for (const file of this.under(folder).filter((one) => name.test(path.basename(one)))) {
        const bundle = openBundle(await readFile(file));
        if (!bundle.archives.some(wanted)) continue;
        this.library.add(bundle);
        return bundle.archives.find(wanted)!;
      }
      throw new Error("not in the game's files");
    };
    try {
      let root = "";
      const probe = new Library();
      const body = await open("battle", /^enm_pfb_\d+\.ab$/, (archive) => {
        probe.add({ archives: [archive], resources: new Map() });
        root = summonsIn(probe, archive).get(short) ?? "";
        return root !== "";
      });
      // Its drawing is in one of a few large packs that the body points at.
      const missing = new Set(body.links);
      for (const file of this.under("refs/arts").filter((one) => /^enm_art_\d+\.ab$/.test(path.basename(one)))) {
        const bundle = openBundle(await readFile(file));
        if (bundle.archives.some(({ name }) => missing.has(name))) this.library.add(bundle);
      }
      let picture = "";
      const icons = await open("spritepack", /^icon_enemies_\d+\.ab$/, (archive) => {
        probe.add({ archives: [archive], resources: new Map() });
        const [found] = [...archive.objects].filter(([id, { classId }]) => classId === 28 && probe.get({ archive, id }).m_Name === `enemy_${asset}`);
        picture = found?.[0] ?? "";
        return found !== undefined;
      });
      const texture = this.library.get({ archive: icons, id: picture });
      const { m_Width: width, m_Height: height, m_TextureFormat: format } = texture;
      const bytes = texture["image data"].length ? texture["image data"] : this.library.resource(icons, texture.m_StreamData);
      if (!bytes) throw new Error("its icon was not found");
      const icon = systemTexture(format, width, height, bytes) ?? encodePng(width, height, decodeTexture(format, width, height, bytes));
      return { ...readSummon(this.library, body, root), icon };
    } catch (error) {
      this.problems.push(`${asset}: ${(error as Error).message}`);
      return null;
    }
  }

  /** The client's own cursor. Of its three sizes, the middle one is sharp at the size browsers allow. */
  async cursor(): Promise<Buffer | null> {
    const name = "cursor_medium";
    try {
      for (const file of readdirSync(this.game).filter((one) => /^sharedassets\d+\.assets$/.test(one))) {
        const bytes = await readFile(path.join(this.game, file));
        if (!bytes.includes(name)) continue;
        const [archive] = this.library.add({ archives: [openArchive(file, bytes)], resources: new Map() });
        for (const [id, { classId }] of archive.objects) {
          const texture = classId === 28 ? this.library.get({ archive, id }) : null;
          if (texture?.m_Name !== name) continue;
          const { m_Width: width, m_Height: height, m_TextureFormat: format } = texture;
          return encodePng(width, height, decodeTexture(format, width, height, texture["image data"]));
        }
      }
      throw new Error("not in the game's files");
    } catch (error) {
      this.problems.push(`${name}: ${(error as Error).message}`);
      return null;
    }
  }

  /** Everything a unit's recipe names, ready to play. */
  async pack(unit: string, recipe: Recipe): Promise<EffectPack> {
    const converter = new Converter(this.library, this.save);
    for (const name of new Set(allMoves(recipe).flatMap(namedEffects))) {
      if (BUILTIN.effects[name]) continue;
      const prefab = await this.find(name);
      if (prefab) converter.add(name, prefab.archive, prefab.id);
      else this.problems.push(`${unit}: ${name} is not in the game's files`);
    }
    this.problems.push(...converter.problems.map((problem) => `${unit}: ${problem}`));
    return converter.pack;
  }
}

let characters: Promise<Set<string>> | undefined;
/** Whose effects could be copied. Empty without the game. Looked up once, because it opens many files. */
export const charactersWithEffects = (): Promise<Set<string>> =>
  (characters ??= GameEffects.open().then(async (game) => new Set(game ? await game.characters() : [])));
