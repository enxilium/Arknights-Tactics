// Every official image the interface and arenas use, and where it comes from.
// The download script and the interface share this list.
import { ARENA_BY_TRAIT, ARENA_IDS, ARENAS } from "./arenas.ts";
import { COMPONENTS } from "./game/items.ts";
import { NPCS, TRAITS, UNITS, type Role } from "./game/set.ts";

export type ArtKind = "arena" | "emblem" | "portrait" | "npc" | "player" | "trait" | "class" | "item" | "ui";
export type ArtFile = { file: string; from: "fexli" | "aceship"; source: string };

/** Units without an official portrait use their official square icon. */
const ICON_ONLY: Record<string, string> = {
  talulah: "avatar/ASSISTANT/char_4247_oxi",
  frostnova: "avatar/ASSISTANT/char_1505_frstar",
  closure: "avatar/ASSISTANT/char_4228_closur",
  wang: "avatar/ASSISTANT/char_2027_wang",
};

const TRAIT_ICON: Record<string, [ArtFile["from"], string]> = {
  marksman: ["aceship", "classes/class_sniper"],
  vanguard: ["aceship", "classes/class_vanguard"],
  caster: ["aceship", "classes/class_caster"],
  brawler: ["aceship", "ui/subclass/sub_fighter_icon"],
};

export const CLASS_BY_ROLE: Record<Role, string> = {
  tank: "defender",
  fighter: "guard",
  assassin: "specialist",
  marksman: "sniper",
  caster: "caster",
  healer: "medic",
  support: "supporter",
};

const ITEM_ICON: Record<string, string> = {
  steel: "MTL_SL_IRON3",
  bow: "MTL_SL_PG2",
  rod: "MTL_DIAMOND_SHD",
  sugar: "MTL_SL_STRG3",
  rock: "MTL_SL_G3",
  polymer: "MTL_SL_RUSH3",
  kohl: "MTL_SL_ALCOHOL1",
  device: "MTL_SL_BOSS3",
};

/** In seat order. The first seat is the person playing. */
const PLAYER_ICON = [
  "002_amiya", "003_kalts", "4065_judge", "197_poca", "264_f12yin", "017_huang", "102_texas", "362_saga",
];

const file = (kind: ArtKind, id: string | number, from: ArtFile["from"], source: string): ArtFile => ({
  file: `${kind}/${id}.png`,
  from,
  source: `${source}.png`,
});

export const ART: ArtFile[] = [
  ...ARENA_IDS.flatMap((id) => [
    file("arena", id, "fexli", `avgs/bg/${ARENAS[id].backdrop}`),
    file("emblem", id, "fexli", `camplogo/${ARENAS[id].emblem}`),
  ]),
  ...UNITS.map(({ id, sprite }) =>
    file("portrait", id, "fexli",
      ICON_ONLY[id] ?? (sprite.source === "arkmodels" ? `enemy/enemy_${sprite.asset}` : `charpor/${sprite.asset}_1`)),
  ),
  ...NPCS.map(({ id, asset }) => file("npc", id, "fexli", `enemy/enemy_${asset}`)),
  ...PLAYER_ICON.map((asset, seat) => file("player", seat, "fexli", `avatar/ASSISTANT/char_${asset}`)),
  ...Object.entries(TRAIT_ICON).map(([id, [from, source]]) => file("trait", id, from, source)),
  ...Object.values(CLASS_BY_ROLE).map((name) => file("class", name, "aceship", `classes/class_${name}`)),
  ...COMPONENTS.map(({ id }) => file("item", id, "fexli", `items/${ITEM_ICON[id]}`)),
  file("ui", "lmd", "fexli", "items/GOLD"),
  file("ui", "exp", "fexli", "items/EXP_PLAYER"),
];

export const artUrl = (kind: ArtKind, id: string | number) => `/set/art/${kind}/${id}.png`;

/** A white symbol for a trait: its faction emblem, class icon or our own drawing. */
export function traitIcon(id: string): string {
  const home = ARENA_BY_TRAIT.get(id);
  if (home) return artUrl("emblem", home);
  return TRAIT_ICON[id] ? artUrl("trait", id) : `/icons/${id}.svg`;
}

/** Traits whose symbol is drawn for this project. */
export const DRAWN_TRAITS = TRAITS.filter(({ id }) => traitIcon(id).startsWith("/icons/")).map(({ id }) => id);
