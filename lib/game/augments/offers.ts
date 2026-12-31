// Which augments a player is offered.
import { EMBLEM_TRAITS, traitsOf } from "../items.ts";
import type { Rng } from "../rng.ts";
import { AUGMENT_ROUNDS, RARITIES, RARITY, type AugmentRound, type Rarity } from "../rules.ts";
import { baseOf, heroOf } from "../set.ts";
import { countTraits, type Fielded } from "../traits.ts";
import { augment, AUGMENTS, type AugmentDef, type Taken } from "./list.ts";
import { HERO_AUGMENTS, versionsOf } from "./versions.ts";

/** What each of the three cards may be. Goods are items and gold. */
export type Slot = "combat" | "goods" | "any";
/** At 2-1 there is too little strength on offer to keep a card for it. */
export const slotsAt = (round: AugmentRound): readonly Slot[] => (round === "2-1" ? ["goods", "goods", "any"] : ["combat", "goods", "any"]);
export type Card = { take: Taken; slot: Slot; rerolled: boolean };

/** Whoever is choosing. */
type Chooser = { board: readonly (Exclude<Fielded, string> | null)[]; augments: readonly Taken[]; seen: readonly string[] };

const SWORN_KIN = 4;
/** Different units of an origin that its augment needs. */
const CREW = 2;
const DOSSIER = 3;
/** Never held together: some would be pointless, and the last two would remake one module for ever. */
const APART: readonly [string, string][] = [
  ["cash-in-hand", "savings-account"], ["cash-in-hand", "lungmen-investor"], ["cash-in-hand", "trust-fund"],
  ["workshop-habit", "salvage-yard"],
];

/** The rarities of a match's three offers. */
export function rollRarities(rng: Rng): Rarity[] {
  const keys = Object.keys(RARITIES);
  return [...keys[rng.weighted(Object.values(RARITIES))]].map((letter) => RARITY[letter]);
}

/** So many rarities lower. Nothing is below silver. */
export function lowered(rarity: Rarity, by: number): Rarity {
  const order: Rarity[] = ["silver", "gold", "prismatic"];
  return order[Math.max(0, order.indexOf(rarity) - by)];
}

const fieldedTraits = ({ board }: Chooser) => countTraits(board.flatMap((unit) => unit ?? []));

/** Traits a player fields that have an emblem. */
export function fieldedEmblems(chooser: Chooser): string[] {
  const all = new Set(EMBLEM_TRAITS().map(({ id }) => id));
  return fieldedTraits(chooser).flatMap(({ def }) => (all.has(def.id) ? [def.id] : []));
}

/** How many different units with a trait someone fields, emblem holders included. */
const unitsOf = ({ board }: Chooser, trait: string) =>
  new Set(board.flatMap((unit) => (unit && traitsOf(unit.id, unit.items).includes(trait) ? [baseOf(unit.id)] : []))).size;

/** The origins Sworn Kin would name now. */
export function swornKin(chooser: Chooser): string[] {
  const emblems = fieldedEmblems(chooser);
  const growing = fieldedTraits(chooser)
    .map(({ def, tier }) => ({ def, tier, units: unitsOf(chooser, def.id) }))
    .filter(({ def, tier, units }) => def.kind === "origin" && emblems.includes(def.id) && units >= SWORN_KIN && tier < def.tiers.length);
  const most = Math.max(...growing.map(({ units }) => units));
  return growing.filter(({ units }) => units === most).map(({ def }) => def.id);
}

/** The stage whose numbers an augment has if it is given at some point of a match: the last one so far, or the next that offers it. */
export function stageOf(id: string, stage: number): AugmentRound {
  const { rounds } = augment(id);
  const now = AUGMENT_ROUNDS[Math.min(Math.max(stage, 2), 4) - 2];
  return rounds.find((round) => round >= now) ?? rounds.at(-1)!;
}

/** How a card is remembered, so that it does not come back. */
export const cardKey = ({ id, version }: Taken): string => (version && versionsOf(id).length ? `${id}/${version}` : id);

const isHero = (id: string) => Object.hasOwn(HERO_AUGMENTS, id);

function possible(chooser: Chooser, { id, rounds, origin }: AugmentDef, round: AugmentRound): boolean {
  if (!rounds.includes(round)) return false;
  const has = (other: string) => chooser.augments.some((one) => one.id === other);
  if (APART.some(([a, b]) => (a === id && has(b)) || (b === id && has(a)))) return false;
  if (isHero(id)) return !!heroOf(HERO_AUGMENTS[id]) && !chooser.augments.some((one) => isHero(one.id));
  if (origin) return unitsOf(chooser, origin) >= CREW;
  if (id === "sworn-kin") return swornKin(chooser).length > 0;
  return id !== "open-dossier" || fieldedEmblems(chooser).length >= DOSSIER;
}

/** Versions a player has not been shown. */
const fresh = ({ seen }: Chooser, id: string) => versionsOf(id).filter((version) => !seen.includes(`${id}/${version}`));

/** One of an augment's versions. Half of all Crests and Crowns are of a trait the player fields. */
export function chooseVersion(chooser: Chooser, id: string, rng: Rng): string | undefined {
  if (id === "sworn-kin") {
    const kin = swornKin(chooser);
    return kin.length ? rng.pick(kin) : undefined;
  }
  const all = versionsOf(id);
  if (!all.length) return undefined;
  const left = fresh(chooser, id);
  const open = left.length ? left : all;
  const own = id === "crest" || id === "crown" ? fieldedEmblems(chooser).filter((trait) => open.includes(trait)) : [];
  return rng.pick(own.length && rng.chance(0.5) ? own : open);
}

/** Draws a card. `shown` are the augments already on the table. */
export function drawCard(chooser: Chooser, rarity: Rarity, round: AugmentRound, slot: Slot, shown: readonly string[], rng: Rng): Taken {
  const open = AUGMENTS.filter((one) => one.rarity === rarity && !shown.includes(one.id) && possible(chooser, one, round)
    // One hero at a time.
    && !(isHero(one.id) && shown.some(isHero)));
  const unseen = open.filter(({ id }) => (versionsOf(id).length ? fresh(chooser, id).length > 0 : !chooser.seen.includes(id)));
  const fits = (list: AugmentDef[]) => list.filter(({ kind }) => slot === "any" || (kind === "combat") === (slot === "combat"));
  // The right kind first, then any kind, and only then something seen before.
  const from = [fits(unseen), unseen, fits(open), open].find((list) => list.length)!;
  const { id } = from[rng.weighted(from.map(({ weight = 1 }) => weight))];
  const version = chooseVersion(chooser, id, rng);
  return version === undefined ? { id, at: round, count: 0 } : { id, version, at: round, count: 0 };
}
