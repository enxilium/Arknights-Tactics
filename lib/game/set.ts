// Set 1, transcribed from the design document. Values marked "placeholder" are
// not in the document and are expected to change.

export type Cost = 1 | 2 | 3 | 4 | 5;
export type Role =
  | "tank"
  | "fighter"
  | "assassin"
  | "marksman"
  | "caster"
  | "healer"
  | "support";

export type SpriteSource = "aceship" | "fexli" | "arkmodels";

export type UnitDef = {
  id: string;
  name: string;
  cost: Cost;
  traits: string[];
  role: Role;
  range: number;
  sprite: { source: SpriteSource; asset: string };
  /** Fills in for a unit that has no combat sprite. */
  standInFor?: string;
};

export type TraitDef = {
  id: string;
  name: string;
  /** Unit counts at which the trait levels up. Empty when not designed yet. */
  tiers: number[];
  effects: string[];
  /** Whether the effect changes combat. The rest are waiting for numbers. */
  live: boolean;
};

export const TRAITS: TraitDef[] = [
  {
    id: "ursus",
    name: "Ursus",
    tiers: [2, 4, 6, 8, 10],
    effects: [
      "Dethroning: the highest-health enemy becomes a revolutionary target and takes more damage.",
      "Ignition: every third hit burns. When a target dies, the next highest-health enemy is marked.",
      "Bloodshed: one more target. Damage to targets splashes one tile.",
      "Silence: every third hit on a target grants 2 seconds of invisibility.",
      "Shattering: every enemy is a target. Defeating one speeds up the whole team.",
    ],
    live: false,
  },
  { id: "kazdel", name: "Kazdel", tiers: [2, 4, 6, 8, 10], effects: [], live: false },
  { id: "sui", name: "Sui", tiers: [3, 6, 9], effects: [], live: false },
  {
    id: "laterano",
    name: "Laterano",
    tiers: [2, 4, 6, 8, 10],
    effects: [
      "Gain two Marks of Empathy. Holders gain bonuses that fit their role.",
      "Marks of Empathy are 20% stronger.",
      "Gain another Mark of Empathy.",
      "When a holder dies, the remaining holders become heroic.",
      "The Law Beckons.",
    ],
    live: false,
  },
  { id: "yan", name: "Yan", tiers: [3, 6, 9], effects: [], live: false },
  {
    id: "abyssal",
    name: "Abyssal Hunters",
    tiers: [2, 3, 4],
    effects: [
      "Select a Hunter's Tool.",
      "Select another Hunter's Tool.",
      "Your Hunter's Tools are improved.",
    ],
    live: false,
  },
  {
    id: "karlan",
    name: "Karlan",
    tiers: [3, 4, 5],
    effects: [
      "Collect Silver Shards from losses and takedowns. Double down or cash out at each breakpoint.",
      "Gain more Silver Shards per loss.",
      "Gain more Silver Shards per loss.",
    ],
    live: false,
  },
  {
    id: "marksman",
    name: "Marksman",
    tiers: [2, 4, 6],
    effects: [
      "Marksmen gain 10% attack damage and deal 20% more damage to tanks.",
      "Marksmen gain 25% attack damage and deal 20% more damage to tanks.",
      "Marksmen gain 50% attack damage and deal 20% more damage to tanks.",
    ],
    live: true,
  },
  {
    id: "vanguard",
    name: "Vanguard",
    tiers: [2, 4, 6],
    effects: [
      "Your units gain a 5% max health shield below half health. Vanguards gain double.",
      "Your units gain a 10% max health shield below half health. Vanguards gain double.",
      "Your units gain a 15% max health shield below half health. Vanguards gain double.",
    ],
    live: true,
  },
  { id: "brawler", name: "Brawler", tiers: [], effects: [], live: false },
  { id: "caster", name: "Caster", tiers: [], effects: [], live: false },
  { id: "farmer", name: "Farmer", tiers: [], effects: [], live: false },
];

const unit = (
  id: string,
  name: string,
  cost: Cost,
  traits: string[],
  role: Role,
  range: number,
  source: SpriteSource,
  asset: string,
  standInFor?: string,
): UnitDef => ({
  id,
  name,
  cost,
  traits,
  role,
  range,
  sprite: { source, asset },
  ...(standInFor ? { standInFor } : {}),
});

export const UNITS: UnitDef[] = [
  // Ursus
  unit("talulah", "Talulah", 5, ["ursus"], "fighter", 1, "fexli", "char_4247_oxi"),
  unit("patriot", "Patriot", 4, ["ursus"], "tank", 1, "arkmodels", "1506_patrt"),
  unit("raidian", "Raidian", 3, ["ursus"], "support", 3, "fexli", "char_4195_radian"),
  unit("frostnova", "FrostNova", 3, ["ursus"], "caster", 4, "arkmodels", "1505_frstar"),
  unit("crownslayer", "Crownslayer", 2, ["ursus"], "assassin", 1, "fexli", "char_1502_crosly"),
  unit("faust", "Faust", 2, ["ursus", "marksman"], "marksman", 4, "arkmodels", "1508_faust"),
  unit("zima", "Zima", 1, ["ursus"], "fighter", 1, "aceship", "char_115_headbr"),
  unit("mephisto", "Mephisto", 1, ["ursus"], "healer", 4, "arkmodels", "1507_mephi"),
  // Kazdel
  unit("theresa", "Theresa", 5, ["kazdel"], "caster", 4, "arkmodels", "3006_tersia"),
  unit("theresis", "Theresis", 4, ["kazdel"], "fighter", 1, "arkmodels", "1276_telex"),
  unit("closure", "Closure", 2, ["kazdel"], "support", 3, "fexli", "char_4228_closur"),
  unit("logos", "Logos", 3, ["kazdel"], "caster", 4, "fexli", "char_4133_logos"),
  unit("warfarin", "Warfarin", 3, ["kazdel"], "healer", 4, "aceship", "char_171_bldsk"),
  unit("mudrock", "Mudrock", 3, ["kazdel"], "tank", 1, "aceship", "char_311_mudrok"),
  unit("ines", "Ines", 2, ["kazdel"], "assassin", 1, "fexli", "char_4087_ines"),
  unit("w", "W", 1, ["kazdel"], "marksman", 4, "aceship", "char_113_cqbw"),
  unit("hoederer", "Hoederer", 2, ["kazdel"], "fighter", 1, "fexli", "char_4088_hodrer"),
  unit("damazti", "Damazti Cluster", 1, ["kazdel"], "tank", 1, "arkmodels", "1541_wdslms"),
  unit("nightingale", "Nightingale", 2, ["kazdel"], "healer", 4, "aceship", "char_179_cgbird"),
  unit("stormeye", "Stormeye", 1, ["kazdel"], "marksman", 4, "aceship", "char_511_asnipe"),
  // Sui. Every cost in this group is a placeholder.
  unit("shu", "Shu", 4, ["sui", "farmer"], "tank", 1, "fexli", "char_2025_shu"),
  unit("dusk", "Dusk", 3, ["sui"], "caster", 4, "aceship", "char_2015_dusk"),
  unit("nian", "Nian", 2, ["sui"], "tank", 1, "aceship", "char_2014_nian"),
  unit("wang", "Wang", 4, ["sui"], "assassin", 1, "fexli", "char_2027_wang"),
  unit("shuo", "Chongyue", 5, ["sui"], "fighter", 1, "fexli", "char_2024_chyue"),
  unit("ling", "Ling", 4, ["sui"], "caster", 4, "aceship", "char_2023_ling"),
  unit("yu", "Yu", 3, ["sui"], "tank", 1, "fexli", "char_2026_yu"),
  unit("zuole", "Zuo Le", 1, ["sui"], "fighter", 1, "fexli", "char_4121_zuole", "Jie"),
  unit("leizi", "Leizi", 2, ["sui"], "caster", 4, "aceship", "char_306_leizi", "Jun"),
  // Laterano
  unit("lemuen", "Lemuen", 4, ["laterano", "marksman"], "marksman", 5, "fexli", "char_4193_lemuen"),
  unit("exusiai", "Exusiai", 1, ["laterano", "marksman"], "marksman", 4, "aceship", "char_103_angel"),
  unit("miksaparato", "Sankta Miksaparato", 5, ["laterano", "vanguard"], "tank", 1, "fexli", "char_4194_rmixer"),
  unit("enforcer", "Enforcer", 3, ["laterano", "caster"], "caster", 3, "aceship", "char_4036_forcer"),
  unit("executor", "Executor", 1, ["laterano", "brawler"], "fighter", 2, "aceship", "char_279_excu"),
  unit("andoain", "Andoain", 4, ["laterano", "brawler"], "fighter", 2, "arkmodels", "1527_martyr"),
  unit("insider", "Insider", 3, ["laterano"], "marksman", 4, "fexli", "char_498_inside"),
  unit("mostima", "Mostima", 2, ["laterano"], "caster", 4, "aceship", "char_213_mostma"),
  // Yan. Costs other than Ch'en and Hoshiguma are placeholders.
  unit("chen", "Ch'en", 5, ["yan"], "fighter", 1, "aceship", "char_010_chen"),
  unit("lin", "Lin", 3, ["yan"], "caster", 3, "fexli", "char_4080_lin"),
  unit("swire", "Swire", 2, ["yan"], "fighter", 1, "aceship", "char_308_swire"),
  unit("waaifu", "Waai Fu", 1, ["yan"], "assassin", 1, "aceship", "char_243_waaifu"),
  unit("jaye", "Jaye", 1, ["yan"], "assassin", 1, "aceship", "char_272_strong"),
  unit("hoshiguma", "Hoshiguma", 4, ["yan", "vanguard"], "tank", 1, "aceship", "char_136_hsguma"),
  // Abyssal Hunters
  unit("gladiia", "Gladiia", 5, ["abyssal"], "assassin", 1, "aceship", "char_474_glady"),
  unit("ulpianus", "Ulpianus", 4, ["abyssal"], "tank", 1, "fexli", "char_4145_ulpia"),
  unit("skadi", "Skadi", 2, ["abyssal"], "fighter", 1, "aceship", "char_263_skadi"),
  unit("specter", "Specter", 1, ["abyssal"], "fighter", 1, "aceship", "char_143_ghost"),
  // Karlan
  unit("silverash", "SilverAsh", 4, ["karlan"], "fighter", 2, "aceship", "char_172_svrash"),
  unit("cliffheart", "Cliffheart", 3, ["karlan"], "assassin", 2, "aceship", "char_173_slchan"),
  unit("pramanix", "Pramanix", 3, ["karlan"], "support", 4, "aceship", "char_174_slbell"),
  unit("gnosis", "Gnosis", 2, ["karlan"], "caster", 4, "aceship", "char_206_gnosis"),
  unit("degenbrecher", "Degenbrecher", 1, ["karlan"], "fighter", 1, "fexli", "char_4116_blkkgt"),
];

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

export const NPCS: NpcDef[] = [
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

export const UNIT_BY_ID = new Map(UNITS.map((item) => [item.id, item]));
export const NPC_BY_ID = new Map(NPCS.map((item) => [item.id, item]));
export const TRAIT_BY_ID = new Map(TRAITS.map((item) => [item.id, item]));

export function unitDef(id: string): UnitDef {
  const def = UNIT_BY_ID.get(id);
  if (!def) throw new Error(`Unknown unit: ${id}`);
  return def;
}

export function npcDef(id: string): NpcDef {
  const def = NPC_BY_ID.get(id);
  if (!def) throw new Error(`Unknown NPC: ${id}`);
  return def;
}
