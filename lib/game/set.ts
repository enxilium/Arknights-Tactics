// Set 1. Units and traits live in set.json, which /debug/set edits. Enemies are here.
import set from "./set.json" with { type: "json" };
import type { Recipe } from "../effects/recipes.ts";
import type { SkillClips } from "./timing.ts";

export type Cost = 1 | 2 | 3 | 4 | 5;
export const ROLES = ["tank", "fighter", "assassin", "marksman", "caster", "healer", "support"] as const;
export type Role = (typeof ROLES)[number];

/**
 * What a unit does in a team, as its panel tells the player. The first word is the stat its kit grows with.
 * Casters, marksmen, supports and specialists fight from the back, and tanks, fighters and assassins at the front.
 */
export const JOBS = {
  "attack-tank": "Attack Tank", "arts-tank": "Arts Tank",
  "attack-caster": "Attack Caster", "arts-caster": "Arts Caster",
  "attack-marksman": "Attack Marksman", "arts-marksman": "Arts Marksman",
  "attack-fighter": "Attack Fighter", "arts-fighter": "Arts Fighter",
  "attack-assassin": "Attack Assassin", "arts-assassin": "Arts Assassin",
  "attack-support": "Attack Support", "arts-support": "Arts Support",
  // Specialists are the units without SP.
  "attack-specialist": "Attack Specialist",
} as const;
export type Job = keyof typeof JOBS;

/** Where a unit stands best: the two rows that meet the enemy, or the two behind them. */
export const LINES = { front: "Frontline", back: "Backline" } as const;
export const lineOf = ({ range }: Pick<UnitDef, "range">): keyof typeof LINES => (range > 2 ? "back" : "front");
/** The row it stands best in, from the front. A fighter with some reach stands behind the first. */
export const rowOf = ({ range }: Pick<UnitDef, "range">): number => (range > 2 ? 3 : range > 1 ? 1 : 0);

export type SpriteSource = "aceship" | "fexli" | "arkmodels";

/** What a unit starts with at one star and cost 1, before items. */
export type RoleStats = {
  hp: number;
  attack: number;
  speed: number;
  armor: number;
  resist: number;
  maxSp: number;
  sp: number;
};

export const TAKEN_BY = ["augment", "takedowns"] as const;

export type UnitDef = {
  id: string;
  name: string;
  cost: Cost;
  traits: string[];
  /** Which stats it starts from. Players see its `job` instead. */
  role: Role;
  job: Job;
  range: number;
  /** `attack` names the clip for ordinary attacks, where the usual choice is wrong. */
  sprite: { source: SpriteSource; asset: string; attack?: string };
  /** Replaces some of the role's stats. */
  stats?: Partial<RoleStats>;
  skill: {
    /** Which entry of SKILLS it runs. */
    code: string;
    name: string;
    /** Replaces some of that entry's numbers. */
    numbers: Record<string, number>;
    clips: SkillClips;
    /** Which look of its recipe it has, when that is not named after the code. */
    look?: string;
  };
  /** The skills a unit added in the editor can pick from. The others have theirs in choices.ts. */
  choices?: { look: string; name: string; clips: SkillClips }[];
  /** Descriptions written in the editor, by the look of the skill. Braces hold numbers. */
  texts?: Record<string, string>;
  /** Fills in for a unit that has no combat sprite. */
  standInFor?: string;
  /** The unit this is a form of. Only that one is sold. */
  formOf?: string;
  /** How a form is taken: with a hero augment, or once its unit has enough takedowns. Without it, the owner chooses the form. */
  takenBy?: (typeof TAKEN_BY)[number];
  /** The battle effects of a unit added in the editor. The others have theirs in recipes.ts. */
  effects?: Recipe;
};

export type TraitDef = {
  id: string;
  name: string;
  /** Where a unit is from, or what it does in a fight wherever it is from. */
  kind: "origin" | "class";
  /** Unit counts at which the trait levels up. Empty when not designed yet. */
  tiers: number[];
  /** What each level does. Braces hold numbers. */
  effects: string[];
  /** Which entry of TRAIT_CODE it runs. Without one it only counts units. */
  code?: string;
  /** Each number at each level. */
  numbers?: Record<string, number[]>;
  /** Its symbol in the art repositories. The first traits have theirs in art.ts. */
  icon?: { from: "aceship" | "fexli"; source: string };
};

export type SetData = { units: UnitDef[]; traits: TraitDef[] };

const { units, traits } = set as unknown as SetData;
/** Everyone who can fight, forms included. */
export const ALL_UNITS = [...units];
/** The units the shop sells. */
export const UNITS = units.filter(({ formOf }) => !formOf);
export const TRAITS = [...traits];

export type NpcDef = {
  id: string;
  name: string;
  asset: string;
  hp: number;
  damage: number;
  attackSpeed: number;
  armor: number;
  resist: number;
  range: number;
  /** Its attacks are arts, not physical. */
  arts?: true;
};

const npc = (
  id: string,
  name: string,
  asset: string,
  hp: number,
  damage: number,
  attackSpeed: number,
  armor: number,
  resist: number,
  range: number,
): NpcDef => ({ id, name, asset, hp, damage, attackSpeed, armor, resist, range });

/** Rises from the Soul Furnace for six Kazdel units, with the strength of the sacrifice. */
export const FURNACE_THERESA: NpcDef = { ...npc("furnace-theresa", "Theresa", "3006_tersia", 1, 0, 0.7, 0, 0, 4), arts: true };

/** Fights beside Blacksteel, which gives it its strength. One for each breakpoint. */
export const SUITS: readonly NpcDef[] = [
  npc("suit-lypa", "Experimental Power Armor", "1254_lypa", 1, 0, 0.6, 0, 0, 1),
  npc("suit-lyacpa", "R-11 Assault Power Armor", "1256_lyacpa", 1, 0, 0.6, 0, 0, 1),
  npc("suit-lybgpa", "R-31 Heavy Power Armor", "1255_lybgpa", 1, 0, 0.6, 0, 0, 1),
];

export const NPCS: NpcDef[] = [
  ...SUITS,
  FURNACE_THERESA,
  npc("slug", "Originium Slug", "1007_slime", 260, 16, 0.6, 0, 0, 1),
  npc("slug-alpha", "Originium Slug α", "1007_slime_2", 340, 20, 0.6, 5, 0, 1),
  npc("hound", "Hound", "1000_gopro", 320, 26, 0.9, 0, 0, 1),
  npc("soldier", "Soldier", "1002_nsabr", 420, 30, 0.65, 10, 0, 1),
  npc("crossbowman", "Crossbowman", "1003_ncbow", 300, 32, 0.65, 0, 0, 4),
  npc("shieldguard", "Heavy Defender", "1006_shield", 1150, 45, 0.5, 45, 10, 1),
  npc("wizard", "Caster", "1011_wizard", 650, 60, 0.6, 10, 30, 4),
  npc("hound-pro", "Rabid Hound Pro", "1000_gopro_3", 1000, 78, 1, 15, 10, 1),
  npc("senior-caster", "Senior Caster", "1018_aoemag", 1300, 105, 0.6, 20, 50, 4),
  npc("crusher", "Defense Crusher", "1045_hammer", 2300, 160, 0.5, 40, 20, 1),
  npc("sarkaz-caster", "Sarkaz Caster", "1022_dmage", 1700, 150, 0.65, 25, 60, 4),
  npc("crusher-leader", "Defense Crusher Leader", "1045_hammer_2", 3300, 220, 0.55, 50, 30, 1),
  npc("colossus", "Mudrock Colossus", "1092_mdgint", 5200, 260, 0.45, 70, 40, 1),
  npc("winters-scar", "FrostNova, 'Winter's Scar'", "1510_frstar2", 11000, 330, 0.75, 70, 80, 4),
];

/** Fights beside nine Sui units, which give it its strength. Its sprite comes from your install with the battle effects. */
export const SUI: NpcDef = npc("sui-beast", "Sui", "1526_sfsui", 1, 0, 0.6, 0, 0, 1);

export const UNIT_BY_ID = new Map(ALL_UNITS.map((item) => [item.id, item]));
export const NPC_BY_ID = new Map([...NPCS, SUI].map((item) => [item.id, item]));
export const TRAIT_BY_ID = new Map(TRAITS.map((item) => [item.id, item]));

/** Puts another set in place of the file's. The set editor does this to show a change before it is saved. */
export function replaceSet({ units, traits }: SetData): void {
  ALL_UNITS.splice(0, ALL_UNITS.length, ...units);
  UNITS.splice(0, UNITS.length, ...units.filter(({ formOf }) => !formOf));
  TRAITS.splice(0, TRAITS.length, ...traits);
  UNIT_BY_ID.clear();
  TRAIT_BY_ID.clear();
  for (const unit of units) UNIT_BY_ID.set(unit.id, unit);
  for (const trait of traits) TRAIT_BY_ID.set(trait.id, trait);
}

export function unitDef(id: string): UnitDef {
  const def = UNIT_BY_ID.get(id);
  if (!def) throw new Error(`Unknown unit: ${id}`);
  return def;
}

/** The unit a form belongs to, or the unit itself. The shop, the pool and copies go by this. */
export const baseOf = (id: string): string => UNIT_BY_ID.get(id)?.formOf ?? id;

/** The forms its owner chooses from. Empty for nearly every unit. */
export const formsOf = (id: string): UnitDef[] => ALL_UNITS.filter(({ formOf, takenBy }) => formOf === id && !takenBy);
const takenForm = (way: UnitDef["takenBy"]) => (id: string): UnitDef | undefined =>
  ALL_UNITS.find(({ formOf, takenBy }) => takenBy === way && formOf === baseOf(id));
/** The form that a hero augment gives a unit, if there is one. `id` may be any form of it. */
export const heroOf = takenForm("augment");
/** The form that a unit turns into once it has enough takedowns. */
export const evolutionOf = takenForm("takedowns");

export function npcDef(id: string): NpcDef {
  const def = NPC_BY_ID.get(id);
  if (!def) throw new Error(`Unknown NPC: ${id}`);
  return def;
}
