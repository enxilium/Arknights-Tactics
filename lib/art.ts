// Which official image the interface shows for each thing in the game.
import { ARENA_BY_TRAIT } from "./arenas.ts";
import type { Taken } from "./game/augments/list.ts";
import { emblemOf, lentOf } from "./game/items.ts";
import { TRAIT_BY_ID, TRAITS, type Role, type TraitDef } from "./game/set.ts";
import type { Repository } from "./repository.ts";

export type ArtKind = "arena" | "emblem" | "portrait" | "npc" | "player" | "trait" | "class" | "material" | "ui" | "prop";

export const TRAIT_ICON: Record<string, [Repository, string]> = {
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

export const artUrl = (kind: ArtKind, id: string | number) => `/set/art/${kind}/${id}.png`;

/** An item without a face of its own: an emblem, or what a trait lends, which are drawn for this project. */
export function itemUrl(id: string): string {
  const trait = emblemOf({ parts: [id] });
  if (trait) return traitIcon(trait);
  return lentOf({ parts: [id] }) ? `/icons/${id}.svg` : artUrl("material", id);
}

/** Augments that come in a version for each trait, whose symbol they show. */
export const OF_A_TRAIT = ["crest", "crown", "sworn-kin"];

/** A white symbol for an augment, drawn for this project or its trait's. */
export const augmentIcon = ({ id, version }: Pick<Taken, "id" | "version">): string =>
  OF_A_TRAIT.includes(id) && version ? traitIcon(version) : `/icons/augment/${id}.svg`;

/** The scenery behind a unit whose own art has gaps: its faction's arena. */
export const homeUrl = (traits: readonly string[]) =>
  artUrl("arena", traits.map((trait) => ARENA_BY_TRAIT.get(trait)).find((home) => home) ?? "rhodes");

/** Where a chosen icon is saved. Its name says which picture it is, so a new choice never shows the old one. */
export const iconFile = ({ from, source }: NonNullable<TraitDef["icon"]>) => `${from}-${source.replace(/\//g, "-")}`;

/** A white symbol for a trait: the one chosen for it, its faction emblem, class icon or our own drawing. */
export function traitIcon(id: string): string {
  const icon = TRAIT_BY_ID.get(id)?.icon;
  if (icon) return artUrl("trait", iconFile(icon));
  const home = ARENA_BY_TRAIT.get(id);
  if (home) return artUrl("emblem", home);
  return TRAIT_ICON[id] ? artUrl("trait", id) : `/icons/${id}.svg`;
}

/** Traits whose symbol is drawn for this project. */
export const DRAWN_TRAITS = TRAITS.filter(({ id }) => traitIcon(id).startsWith("/icons/")).map(({ id }) => id);
