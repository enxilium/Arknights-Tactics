// Which effects each unit and enemy uses, and when. Covering one means adding a row
// here, then running `npm run effects`. Names are the game's own, except the few that
// `builtin.ts` draws, which any row may use too.

import { UNIT_BY_ID } from "../game/set.ts";

export type Start = {
  effect: string;
  /** "clip" keeps time with the attacker's animation. "hit" waits for the blow. */
  with: "clip" | "hit";
  /**
   * The spot in the effect, in tiles, that belongs at the end of the weapon. With "hit"
   * it points at the target, and with "clip" it stays on the weapon.
   */
  muzzle?: [number, number];
};
export type Moves = {
  /** Plays on the attacker once, as a skill begins. */
  open?: Start[];
  /** Plays on the attacker with each attack, and with a skill's strike unless `strike` is given. */
  start?: Start[];
  strike?: Start[];
  /** Plays on the attacker each time a held skill does its part again. */
  tick?: Start[];
  /** Flies to the target. Without one, a ranged unit's shot is drawn by its role. */
  trail?: string;
  /** Drawn from the attacker to the target while a blow travels, and a moment longer. */
  line?: string;
  /** Lies on the floor between two units a skill joins. */
  link?: string;
  /** Plays on the target when it lands. */
  hit?: string[];
  /** Takes the place of `hit` for a blow that stands out, such as a skill's last one. */
  burst?: string[];
  /** Draws `hit` larger or smaller, where the game's own size covers too much here. */
  scale?: number;
  /** Each blow takes the next of these, for skills whose blows look different. */
  cuts?: string[];
  /** Plays on whoever a skill heals. */
  mend?: string[];
  /** Stay on whoever a skill marks, for as long as the skill says. */
  aura?: string[];
  /** Takes the place of `aura` on anyone but its user. */
  mark?: string[];
  /** Lies over a place that a skill holds. */
  whirl?: string[];
  /** Tears across part of the board. Drawn to the right, and this many times its size. */
  swipe?: { effect: string; scale: number };
  /** Who stands beside its user when a skill calls for them. A sprite saved by `npm run effects`. */
  summon?: string;
  /** One stands on each side, not only behind. */
  pair?: boolean;
};
export type Recipe = {
  /** Colours our own effects where this unit has none, such as a missing trail. */
  color?: [number, number, number];
  attack: Moves;
  /** The look of each skill, by the code it runs, and of attacks that a magazine loads. Enemies have no ability, so they leave this out. */
  skills?: Record<string, Moves>;
  /** What its finale at three stars shows in place of parts of its skill. */
  finale?: Moves & {
    /** How many times its usual size its user grows to. */
    grows?: number;
  };
};

/** Keeps time with the animation. */
const clip = (effect: string): Start => ({ effect, with: "clip" });
/** Keeps time with the animation and stays on the weapon. */
const held = (effect: string, x = 0, y = 0): Start => ({ effect, with: "clip", muzzle: [x, y] });
/** Swings from where the attacker stands, as the blow lands. */
const swing = (effect: string): Start => ({ effect, with: "hit" });
/** Leaves the end of the weapon and points at the target. */
const shot = (effect: string, x = 0, y = 0): Start => ({ effect, with: "hit", muzzle: [x, y] });

export const RECIPES: Record<string, Recipe> = {
  // ---- Ursus ----
  talulah: {
    color: [1, 0.4, 0.08],
    attack: { start: [swing("oxi_attack_start_01")], hit: ["oxi_attack_hit_01"] },
    skills: {
      frostfire: { start: [swing("oxi_skill_01_start_01")], hit: ["oxi_skill_01_hit_01"] },
      snowsquall: { strike: [swing("oxi_skill_02_start_01")], start: [swing("oxi_attack_start_01")], hit: ["oxi_attack_hit_01"], burst: ["oxi_skill_02_hit_01"], aura: ["oxi_skill_02_buff_01"] },
      corona: { open: [clip("oxi_skill_03_start_01")], trail: "oxi_skill_03_trail_01", hit: ["oxi_skill_03_hit_01"], aura: ["oxi_skill_03_buff_01"] },
    },
    finale: { mark: ["common_ignite_attack"] },
  },
  patriot: {
    color: [0.75, 0.08, 0.1],
    attack: { start: [clip("patrt_attack_02_start")], hit: ["patrt_attack_02_hit"] },
    skills: {
      marching: { open: [clip("patrt_skill_01_start")], start: [clip("patrt_attack_01_start")], hit: ["patrt_attack_01_hit"], aura: ["patrt_skill_01_buff"] },
      ruination: { strike: [clip("patrt_skill_01_start")], trail: "bolt", start: [clip("patrt_attack_02_start")], hit: ["patrt_attack_02_hit"], burst: ["patrt_skill_01_hit"], aura: ["patrt_buff_03_range"] },
    },
  },
  raidian: {
    attack: { start: [clip("raidian_attack_start_01")], trail: "raidian_attack_trail_01", hit: ["raidian_attack_hit_01"] },
    skills: {
      grooveline: { start: [clip("raidian_skill1_start_01")], trail: "raidian_skill1_trail_01", hit: ["raidian_skill1_hit_01"], aura: ["raidian_skill1_buff_01"], summon: "radian_tower1" },
      ringland: { start: [clip("raidian_skill2_start_01")], trail: "raidian_skill2_trail_01", hit: ["raidian_skill2_hit_01"], aura: ["raidian_skill2_buff_01"], summon: "radian_tower2" },
      handinhand: { start: [clip("raidian_skill3_start_01")], trail: "raidian_skill3_trail_01", hit: ["raidian_skill3_hit_01"], aura: ["raidian_skill3_buff_01"], summon: "radian_tower3" },
    },
  },
  frostnova: {
    color: [0.15, 0.55, 1],
    attack: { start: [shot("frstar2_attack_01_start")], trail: "frstar2_attack_01_trail", hit: ["frstar2_attack_01_hit"] },
    skills: {
      icenova: { start: [swing("frstar2_attack_02_start")], trail: "frstar2_attack_01_trail", hit: ["frstar2_attack_01_hit", "blast"] },
      frozenground: { start: [clip("firstar_skill_02_start")], hit: ["firstar_skill_02_range"] },
      winterscar: { start: [shot("frstar2_attack_01_start")], trail: "frstar2_attack_01_trail", hit: ["frstar2_attack_01_hit"], aura: ["frstar2_buff_01_start"] },
    },
  },
  crownslayer: {
    attack: { start: [swing("crosly_attack_a_start")], hit: ["crosly_attack_01_hit"] },
    skills: {
      smokemirrors: { start: [swing("crosly_skill_01_a_start")], hit: ["crosly_skill_01_hit"], aura: ["crosly_skill_01_buff"] },
      smokebomb: { strike: [swing("crosly_skill_02_end_hit")], hit: ["crosly_attack_01_hit"], aura: ["crosly_skill_02_buff", "crosly_skill_02_range"] },
      smokescreen: { hit: ["crosly_skill_03_hit"], aura: ["crosly_skill_03_range"] },
    },
  },
  faust: {
    attack: { start: [swing("faust_attack_01_start")], trail: "faust_attack_01_trail", hit: ["faust_attack_01_hit"] },
    skills: {
      crossbolt: { start: [swing("faust_skill_01_start")], trail: "faust_skill_01_trail", hit: ["faust_skill_01_hit"] },
      ballista: { trail: "faust_attack_01_trail", hit: ["faust_attack_01_hit"] },
    },
  },
  zima: {
    color: [0.1, 0.6, 0.65],
    attack: { start: [clip("headbr_attack_01_start")], hit: ["headbr_attack_01_hit"] },
    skills: {
      charge: { start: [clip("headbr_attack_01_start")], hit: ["headbr_attack_01_hit"], aura: ["common_charge_cost_start_01"] },
      ursusroar: { start: [clip("headbr_attack_01_start")], hit: ["headbr_attack_01_hit"], aura: ["guard"] },
    },
  },
  mephisto: {
    color: [0.35, 0.9, 0.2],
    attack: { start: [clip("mephi_attack_01_start")] },
    skills: {
      chorus: { start: [clip("mephi_attack_01_start")], mend: ["mephi_attack_01_hit"] },
    },
  },

  // ---- Kazdel ----
  theresis: {
    color: [1, 0.1, 0.08],
    // His own cut opens a moment after the blow, so ours marks the blow itself.
    attack: { start: [swing("enemy_telex_attack_start_02")], hit: ["spark", "enemy_telex_attack_hit"] },
    skills: {
      unstoppable: { start: [swing("enemy_telex_attack_start_02")], hit: ["burst", "enemy_telex_attack_hit"] },
    },
  },
  closure: {
    attack: { start: [swing("closur_attack_start_01")], trail: "closur_attack_trail_01", hit: ["closur_attack_hit_01"] },
    skills: {
      recursion: { start: [swing("closur_attack_start_01")], aura: ["closur_skill_01_shied_01"] },
      expansion: { start: [swing("closur_skill_02_start_01")], trail: "closur_skill_02_trail_01", hit: ["closur_skill_02_hit_01"], aura: ["closur_skill_02_buff_01"] },
      qed: { start: [swing("closur_skill_03_start_01")], trail: "closur_skill_02_trail_01", hit: ["closur_skill_03_hit_01"] },
    },
  },
  logos: {
    attack: { start: [swing("logos_attack_start_01")], trail: "logos_attack_trail_01", hit: ["logos_attack_hit_01"] },
    skills: {
      perish: { start: [swing("logos_skill1_start_01")], trail: "logos_skill1_trail_01", hit: ["logos_skill1_hit_01"], burst: ["logos_skill1_hit_02"], aura: ["logos_skill1_buff_01"] },
      synecdoche: { open: [clip("logos_skill2_start_01")], line: "logos_skill2_line_01", hit: ["logos_skill2_hitloop_01"], aura: ["logos_skill2_buff_01"] },
      acuity: { open: [clip("logos_skill3_start_02")], start: [swing("logos_skill3_start_01_r")], trail: "logos_skill3_trail_01", hit: ["logos_skill3_hit_01"] },
    },
  },
  warfarin: {
    color: [1, 0.08, 0.12],
    // Healers strike with our own spark, because their own hits are healing effects.
    attack: { start: [swing("bldsk_attack_01_start")] },
    skills: {
      triage: { start: [swing("bldsk_skill_01_start")], mend: ["bldsk_skill_01_hit"] },
      plasma: { start: [swing("bldsk_skill_01_start")], mend: ["bldsk_attack_01_hit"], aura: ["bldsk_skill_02_buff"] },
    },
  },
  mudrock: {
    attack: { start: [shot("mudrok_attack_01_start")], hit: ["mudrok_attack_01_hit"] },
    skills: {
      defup: { start: [shot("mudrok_attack_01_start")], hit: ["mudrok_attack_01_hit"], mend: [], aura: ["common_ignite_defense"] },
      cragsplitter: { start: [swing("mudrok_skill_02_range")], hit: ["mudrok_attack_01_hit"], mend: ["common_heal_hit_01"] },
      bloodline: { strike: [swing("mudrok_skill_03_awake")], start: [shot("mudrok_attack_01_start")], hit: ["mudrok_skill_03_hit"], aura: ["mudrok_skill_03_sleep"] },
    },
  },
  ines: {
    attack: { start: [swing("ines_attack_start_01")], hit: ["ines_attack_hit_01"] },
    skills: {
      shadowraid: { start: [swing("ines_skill_01_start_01")], hit: ["ines_skill_01_hit_01"], aura: ["ines_skill_01_debuff_01"] },
      murkynight: { open: [clip("ines_skill_02_start_01")], start: [swing("ines_skill_02_start_02")], hit: ["ines_skill_02_hit_01"], aura: ["ines_skill_02_buff_02"] },
      solitary: { start: [swing("ines_skill_03_start_01")], hit: ["ines_skill_01_hit_01"], burst: ["ines_skill_03_label_hit_01"], line: "ines_skill_03_pulllabel_line_01", aura: ["ines_skill_03_buff_01"] },
    },
  },
  w: {
    attack: { start: [shot("cqbw_attack_01_start", 0.36, 0.56)], trail: "cqbw_attack_01_trail_01", hit: ["cqbw_attack_01_hit_01"] },
    skills: {
      kingofhearts: { start: [shot("cqbw_skill_01_start", 0.36, 0.56)], trail: "cqbw_skill_01_trail", hit: ["cqbw_skill_01_hit"] },
      jackinthebox: { start: [clip("cqbw_skill_02_start")], hit: ["cqbw_skill_02_hit_01"], aura: ["cqbw_skill_02_buff"] },
      dtwelve: { start: [clip("cqbw_skill_03_start")], hit: ["cqbw_skill_03_hit"], aura: ["cqbw_skill_03_buff"] },
    },
  },
  hoederer: {
    attack: { start: [swing("hodrer_attack_01_start_01")], hit: ["hodrer_attack_01_hit_01"] },
    skills: {
      unquenchable: { start: [swing("hodrer_skill_01_start_01")], hit: ["hodrer_skill_01_hit_01"] },
      cinderandash: { start: [swing("hodrer_skill_02_start_a_01")], hit: ["hodrer_skill_02_hit_a_01"], aura: ["hodrer_skill_02_buff_01"] },
      fogofwar: { start: [swing("hodrer_skill_03_start_front_l_01")], hit: ["hodrer_skill_03_01_hit_01"] },
    },
  },
  damazti: {
    attack: { start: [swing("enemy_wdslm_attack_start_01")], hit: ["enemy_wdslm_attack_hit"] },
    skills: {
      mimicry: { aura: ["enemy_wdslm_buff_01"] },
      manyselves: { start: [clip("enemy_wdslm_skill_02_start_01")], hit: ["enemy_wdslm_skill_02_hit_01"] },
    },
  },
  nightingale: {
    color: [0.2, 0.72, 1],
    attack: { start: [clip("cgbird_attack_01_start")] },
    skills: {
      healup: { start: [clip("cgbird_attack_01_start")], mend: ["cgbird_attack_01_hit"], aura: ["common_ignite_support"] },
      artsshield: { start: [clip("cgbird_attack_01_start")], mend: ["cgbird_attack_01_hit"], aura: ["cgbird_skill_02_buff"] },
      sanctuary: { start: [clip("cgbird_attack_01_start")], mend: ["cgbird_attack_01_hit"], aura: ["cgbird_skill_03_range"] },
    },
  },
  stormeye: {
    color: [0.1, 0.55, 0.65],
    attack: { start: [swing("asnipe_attack_01_start")], trail: "asnipe_attack_01_trail", hit: ["asnipe_attack_01_hit"] },
    skills: {
      pronation: { start: [swing("asnipe_attack_01_start")], trail: "asnipe_attack_01_trail", hit: ["asnipe_attack_01_hit"] },
    },
  },

  // ---- Sui ----
  shu: {
    attack: { start: [swing("shu_attack_start")], hit: ["shu_attack_hit"] },
    skills: {
      verdantwisdom: { start: [swing("shu_skill_01_start")], hit: ["shu_attack_hit"], mend: ["shu_skill_01_hit"] },
      harvest: { start: [swing("shu_skill_02_start")], mend: ["shu_skill_02_hit"], aura: ["shu_skill_02_buff"] },
      samsara: { open: [clip("shu_skill_03_start")], start: [swing("shu_skill_03_attack_start")], hit: ["shu_skill_03_attack_hit"], mend: ["shu_skill_03_hit"], aura: ["shu_skill_03_buff"] },
    },
  },
  dusk: {
    color: [0.1, 0.6, 0.55],
    attack: { start: [swing("dusk_attack_01_start")], hit: ["dusk_attack_01_hit"], scale: 0.85 },
    skills: {
      transcendental: { start: [swing("dusk_skill_01_start")], hit: ["dusk_skill_01_hit"], scale: 0.85 },
      flowingink: { hit: ["dusk_skill_02_hit"], scale: 0.85, tick: [swing("dusk_skill_02_start")], aura: ["dusk_skill_02_range"] },
      imageoverform: { start: [swing("dusk_skill_03_start")], hit: ["dusk_skill_03_hit"], scale: 0.8, summon: "dusk_drgn" },
    },
  },
  nian: {
    attack: { start: [swing("nian_attack_01_start")], hit: ["nian_attack_01_hit"] },
    skills: {
      tinburning: { start: [swing("nian_skill_01_start")], hit: ["nian_skill_01_hit"], aura: ["common_ignite_attack"] },
      copperseal: { open: [clip("nian_skill_02_start")], hit: ["nian_attack_01_hit"], aura: ["nian_skill_02_buff_02"] },
      irondefense: { start: [swing("nian_skill_03_start")], hit: ["nian_attack_01_hit"], aura: ["nian_skill_03_buff"] },
    },
  },
  wang: {
    attack: { start: [swing("wang_attack_01_start")], hit: ["wang_attack_01_hit"] },
    skills: {
      momentum: { start: [swing("wang_attack_01_start")], hit: ["token_wang_skill_01_hit"], aura: ["token_wang_skill_01_hit_buff"] },
      linkedstars: { start: [swing("wang_attack_01_start")], link: "token_wang_skill_02_hit", hit: ["token_wang_skill_02_hit_02"] },
      calamity: { open: [clip("wang_skill_03_range_start")], start: [swing("wang_attack_01_start")], hit: ["token_wang_skill_03_hit", "token_wang_skill_03_hit_02"] },
    },
    finale: { burst: ["token_wang_skill_03_hit"] },
  },
  shuo: {
    attack: { start: [swing("chyue_attack_start_a")], hit: ["chyue_attack_hit_01"] },
    skills: {
      abundant: { start: [swing("chyue_skill_01_start_01")], hit: ["chyue_skill_01_hit_01"], burst: ["chyue_skill_01_hit_02"] },
      whisk: { open: [clip("chyue_skill_02_start_01")], start: [swing("chyue_skill_02_start_02")], hit: ["chyue_skill_02_hit_01"] },
      anatta: { strike: [swing("chyue_skill_03_start_01")], start: [swing("chyue_skill_03_start_02")], hit: ["chyue_skill_03_hit_01"], scale: 0.85 },
    },
  },
  ling: {
    attack: { trail: "ling_skill_01_trail_01", hit: ["ling_skill_01_hit_01"] },
    skills: {
      sipsofwine: { start: [clip("ling_skill_01_start_01")], trail: "ling_skill_01_trail_01", hit: ["ling_skill_01_hit_01"], aura: ["common_ignite_attack"], summon: "ling_soul1", burst: ["ling_skill_01_hit_01"] },
      melodies: { start: [shot("ling_skill_02_start_01")], trail: "ling_skill_02_trail_01", hit: ["ling_skill_02_hit_01"], summon: "ling_soul2" },
      remainoneself: { start: [clip("ling_skill_03_start_01")], trail: "ling_skill_03_trail_01", hit: ["ling_skill_03_hit_01"], aura: ["ling_skill_03_buff_front_01", "ling_skill_03_buff_front_02"], summon: "ling_soul3" },
    },
  },
  yu: {
    attack: { start: [swing("yu_attack_01")], hit: ["yu_hit_01"] },
    skills: {
      todayshost: { start: [swing("yu_skill1_attack_01")], hit: ["yu_skill1_hit_01"], aura: ["yu_skill1_buff_01"] },
      gifts: { start: [swing("yu_skill2_attack_01")], hit: ["yu_skill2_hit_01"], aura: ["yu_skill2_buff_01"] },
      stovespalm: { start: [swing("yu_skill3_attack_01")], hit: ["yu_skill3_hit_01"], aura: ["yu_skill3_buff_01"] },
    },
  },
  zuole: {
    attack: { start: [swing("zuole_attack_start_01")], hit: ["zuole_attack_hit_01"] },
    skills: {
      fiendslayer: { start: [clip("zuole_skill_01_start_02")], hit: ["zuole_skill_01_hit_01"] },
      risktaker: { start: [swing("zuole_skill_02_start_01")], hit: ["zuole_skill_02_hit_01"], aura: ["zuole_skill_02_buff_01", "zuole_skill_02_buff_02"] },
      blessings: { start: [clip("zuole_skill_03_start_01_front_01")], cuts: ["zuole_skill_03_hit_01", "zuole_skill_03_hit_02"] },
    },
  },
  leizi: {
    color: [1, 0.12, 0.25],
    attack: { start: [held("leizi_attack_01_start")], trail: "leizi_attack_01_trail", hit: ["leizi_attack_01_hit"] },
    skills: {
      atkup: { start: [held("leizi_attack_01_start")], trail: "leizi_attack_01_trail", line: "leizi_attack_02_line", hit: ["leizi_attack_01_hit"], aura: ["common_ignite_attack"] },
      thunderclap: { start: [held("leizi_skill_02_start")], trail: "leizi_skill_02_trail", line: "leizi_skill_02_line", hit: ["leizi_skill_02_hit"] },
    },
  },

  // ---- Laterano ----
  lemuen: {
    attack: { start: [swing("lemuen_attack_start_01")], trail: "lemuen_attack_trail_01", hit: ["lemuen_attack_hit_02"] },
    skills: {
      salveetiam: { start: [swing("lemuen_skill_01_start_01")], trail: "lemuen_skill_01_trail_01", hit: ["lemuen_skill_01_hit_01"], aura: ["lemuen_skill_01_buff_01"] },
      honesta: { open: [clip("lemuen_skill_02_start_01")], start: [swing("lemuen_skill_02_start_02")], trail: "lemuen_skill_02_trail_02", hit: ["lemuen_skill_02_hit_01"], aura: ["lemuen_skill_02_crosshair_01"] },
      mementomori: { start: [clip("lemuen_skill_03_start_01")], trail: "lemuen_skill_03_trail_02", hit: ["lemuen_skill_03_hit_01"], aura: ["lemuen_skill_03_crosshair_02"] },
    },
  },
  exusiai: {
    color: [1, 0.5, 0.08],
    attack: { start: [shot("angle_attack_01_start")], hit: ["angle_attack_01_hit"] },
    skills: {
      charging: { start: [shot("angle_skill_01_start")], trail: "angle_skill_01_trail", hit: ["angle_attack_02_hit"] },
      shooting: { start: [shot("angle_attack_01_start")], hit: ["angle_attack_01_hit"], aura: ["angle_skill_02_buff"] },
      overloading: { start: [shot("angle_attack_01_start")], hit: ["angle_attack_01_hit"], aura: ["angle_skill_03_buff"] },
    },
  },
  miksaparato: {
    attack: { start: [swing("rmixer_attack_start_01")], hit: ["rmixer_attack_hit_01"] },
    // His own shields rely on the 3D scene to cut them out, and show as squares here.
    skills: {
      examiner: { start: [swing("rmixer_skill_01_start_01")], hit: ["rmixer_skill_01_hit_01"] },
      chainsaw: { start: [swing("rmixer_skill_02_start_01")], hit: ["rmixer_skill_02_hit_01"] },
      preaching: { start: [swing("rmixer_skill_03_range_01")], hit: ["rmixer_attack_hit_01"], aura: ["rmixer_skill_03_buff_01"] },
    },
  },
  enforcer: {
    color: [1, 0.45, 0.08],
    attack: { start: [shot("flash")], hit: ["forcer_attack_01_hit"] },
    skills: {
      deterring: { start: [shot("forcer_skill_01_start")], hit: ["forcer_attack_01_hit"] },
      staggering: { start: [shot("forcer_skill_02_start")], hit: ["forcer_skill_02_hit"] },
    },
  },
  executor: {
    color: [1, 0.45, 0.08],
    attack: { start: [shot("excu_attack_01_start")], hit: ["excu_attack_01_hit"] },
    skills: {
      muzzleselegy: { start: [shot("excu_attack_01_start")], hit: ["excu_attack_01_hit"], aura: ["common_ignite_attack"] },
      finaljourney: { start: [shot("excu_skill_02_start")], hit: ["excu_attack_02_hit"] },
    },
  },
  "executor-the-ex-foedere": {
    color: [0.55, 0.8, 1],
    attack: { start: [swing("excu2_attack_01_start_01")], hit: ["excu2_attack_01_hit_01"] },
    skills: {
      testament: { start: [swing("excu2_attack_01_start_01")], hit: ["excu2_attack_01_hit_01"], aura: ["excu2_skill_01_buff_01"] },
      closecombat: { start: [swing("excu2_skill_02_start_01")], hit: ["excu2_skill_02_hit_01"], aura: ["excu2_skill_02_buff_01"] },
      damnatus: { start: [swing("excu2_skill_03_start_01")], hit: ["excu2_skill_03_hit_01"], burst: ["excu2_skill_03_aim_hit"], aura: ["excu2_skill_03_buff_01"] },
    },
  },
  andoain: {
    attack: { start: [swing("enemy_martyr_attack_start_01")], trail: "enemy_martyr_attack_trail", hit: ["enemy_martyr_attack_hit"] },
    skills: {
      bouncing: { start: [swing("enemy_martyr_skill_start_01")], trail: "enemy_martyr_skill_trail", hit: ["enemy_martyr_skill_hit"] },
      lightuntosufferers: { start: [swing("enemy_martyr_attack_start_01")], trail: "enemy_martyr_attack_trail", hit: ["enemy_martyr_attack_hit"], aura: ["enemy_martyr_beidong_range"] },
      ashestoashes: { start: [clip("enemy_martyr_skill_02_start_01")], trail: "enemy_martyr_skill_02_trail", hit: ["enemy_martyr_skill_02_hit"], aura: ["enemy_martyr_skill_02_buff_02"] },
    },
  },
  insider: {
    attack: { start: [shot("inside_attack_01_start_front")], trail: "inside_attack_01_trail_front", hit: ["inside_attack_01_hit"] },
    skills: {
      donttrouble: { start: [shot("inside_skill_01_start_front")], trail: "inside_skill_01_trail_front", hit: ["inside_skill_01_hit"] },
      problemsolver: { start: [shot("inside_skill_02_start_front")], trail: "inside_skill_02_trail_front", hit: ["inside_attack_01_hit"] },
    },
  },
  arene: {
    attack: { start: [shot("spikes_attack_01_start")], trail: "spikes_attack_01_trail", hit: ["spikes_attack_01_hit"] },
    skills: {
      justkidding: { start: [shot("spikes_skill_01_start")], trail: "spikes_attack_01_trail", hit: ["spikes_skill_01_hit"] },
      deadlyprank: { start: [shot("spikes_skill_02_start")], trail: "spikes_attack_01_trail", hit: ["spikes_skill_02_hit"], aura: ["spikes_skill_02_buff"] },
    },
  },
  mostima: {
    color: [0.1, 0.35, 1],
    attack: { start: [clip("mostma_attack_01_start_02")], hit: ["mostma_attack_01_hit"] },
    skills: {
      atkup: { start: [clip("mostma_attack_01_start_02")], hit: ["mostma_attack_01_hit"], aura: ["common_ignite_attack"] },
      lockoftime: { open: [clip("mostma_skill_02_start")], hit: ["mostma_skill_02_hit"], aura: ["mostma_skill_02_range"] },
      chronology: { start: [clip("mostma_skill_03_start_02")], hit: ["mostma_skill_03_hit"] },
    },
  },

  // ---- Yan ----
  chen: {
    attack: { start: [clip("chen_attack_01_start")], hit: ["chen_attack_01_hit"] },
    skills: {
      sheathed: { start: [clip("chen_skill_01_start")], hit: ["chen_skill_01_hit"] },
      unsheath: { start: [clip("chen_skill_02_start")], hit: ["chen_skill_02_hit"] },
      shadowless: { start: [clip("chen_skill_03_start")], cuts: Array.from({ length: 10 }, (_, cut) => `chen_skill_03_hit_${String(cut + 1).padStart(2, "0")}`), scale: 0.72 },
    },
    finale: { cuts: Array.from({ length: 9 }, (_, cut) => `chen_skill_03_hit_0${cut + 1}`), burst: ["chen_skill_03_hit_10"], scale: 1 },
  },
  lin: {
    color: [0.2, 0.5, 1],
    attack: { hit: ["lin_skill_01_hit_01"] },
    skills: {
      elegance: { start: [clip("lin_skill_01_weapon_01")], hit: ["lin_skill_01_hit_01"], aura: ["lin_skill_01_buff_01"] },
      shelter: { hit: ["lin_skill_02_hit_01"], aura: ["lin_skill_02_buff_01"] },
      lighttails: { start: [swing("lin_skill_03_start_a_01")], hit: ["lin_skill_03_hit_01"], aura: ["lin_skill_03_buff_01"] },
    },
  },
  swire: {
    color: [1, 0.5, 0.05],
    attack: { start: [shot("swire_attack_01_start", 0.4, 0)], hit: ["swire_attack_01_hit"] },
    skills: {
      dispatch: { start: [shot("swire_attack_01_start", 0.4, 0)], hit: ["swire_attack_01_hit"], aura: ["swire_skill_01_buff"] },
      cooperative: { start: [shot("swire_attack_01_start", 0.4, 0)], hit: ["swire_attack_01_hit"], aura: ["swire_skill_02_buff"] },
    },
  },
  waaifu: {
    color: [0.1, 0.55, 0.75],
    attack: { start: [swing("waaifu_attack_01_start")], hit: ["waaifu_attack_01_hit"] },
    skills: {
      oneinch: { start: [swing("waaifu_attack_01_start")], hit: ["waaifu_attack_01_hit"], aura: ["common_ignite_attack"] },
      sevenkick: { start: [swing("waaifu_attack_01_start")], hit: ["waaifu_skill_02_hit"] },
    },
  },
  jaye: {
    attack: { start: [swing("strong_attack_01_start")], hit: ["strong_attack_01_hit"] },
    skills: {
      shellsplitter: { start: [swing("strong_skill_02_start")], hit: ["strong_skill_02_hit"], aura: ["strong_skill_02_buff"] },
      sashimi: { start: [swing("strong_skill_02_start")], hit: ["strong_skill_02_hit"], mend: ["mend"] },
    },
  },
  hoshiguma: {
    attack: { start: [held("hsguma_attack_01_start")], hit: ["hsguma_attack_01_hit"] },
    skills: {
      warpath: { start: [held("hsguma_attack_01_start")], hit: ["hsguma_attack_01_hit"], aura: ["common_ignite_attack"] },
      thorns: { start: [held("hsguma_attack_01_start")], hit: ["hsguma_attack_01_hit"], burst: ["spark"], aura: ["hsguma_skill_02_buff"] },
      saw: { open: [held("hsguma_skill_03_start")], hit: ["hsguma_skill_03_hit"], aura: ["hsguma_skill_03_buff"] },
    },
  },
  jieyun: {
    color: [0.95, 0.6, 0.25],
    attack: { trail: "bdhkgt_attack_trail_01", hit: ["bdhkgt_attack_hit_01"] },
    skills: {
      seekingpath: { start: [swing("bdhkgt_skill_01_start_01")], trail: "bdhkgt_skill_01_trail_01", hit: ["bdhkgt_skill_01_hit_01"], aura: ["common_ignite_attack"] },
      dustofdays: { open: [clip("bdhkgt_skill_02_start_01")], hit: ["bdhkgt_skill_02_hit_01"], aura: ["bdhkgt_skill_02_loop_01"] },
    },
  },
  qiubai: {
    color: [0.65, 0.85, 1],
    attack: { start: [swing("qiubai_attack_start_01")], trail: "qiubai_attack_trail_01", hit: ["qiubai_attack_hit_01"] },
    skills: {
      haltingfeather: { start: [swing("qiubai_attack_start_01")], trail: "qiubai_attack_trail_01", hit: ["qiubai_attack_hit_01"], burst: ["qiubai_skill_01_buff_boom"], aura: ["qiubai_skill_01_buff"] },
      holdingshadow: { strike: [swing("qiubai_skill_02_start_02")], start: [swing("qiubai_attack_combat_a_start_01")], hit: ["qiubai_attack_combat_a_hit_01"], burst: ["qiubai_skill_02_hit_01"], aura: ["qiubai_skill_03_buff_02"] },
      questioningsnow: { start: [swing("qiubai_skill_03_start_01")], trail: "qiubai_skill_03_trail_01", hit: ["qiubai_skill_03_hit_01"], aura: ["qiubai_skill_03_buff_01"] },
    },
  },
  lee: {
    color: [1, 0.7, 0.2],
    attack: { start: [swing("lmlee_attack_01_start")], hit: ["lmlee_attack_01_hit"] },
    skills: {
      sternadmonishment: { start: [swing("lmlee_attack_01_start")], hit: ["lmlee_attack_01_hit"], aura: ["lmlee_skill_01_buff"] },
      exorciseevil: { start: [swing("lmlee_skill_02_start")], hit: ["lmlee_skill_02_hit"], burst: ["lmlee_skill_02_debuff_hit"], aura: ["lmlee_skill_02_debuff"] },
      honoredguest: { start: [swing("lmlee_skill_03_start")], hit: ["lmlee_skill_03_hit"], aura: ["lmlee_skill_03_buff"] },
    },
  },

  // ---- No origin ----
  reed: {
    color: [1, 0.35, 0.12],
    attack: { start: [swing("reed2_attack_start")], trail: "reed2_attack_trail" },
    skills: {
      swiftstrike: { start: [swing("reed2_attack_start")], trail: "reed2_skill_01_trail", aura: ["common_ignite_attack"] },
      witherandthrive: { start: [clip("reed2_skill_02_start")], trail: "reed2_skill_02_fireball_02", hit: ["reed2_skill_02_fireball_hit"], aura: ["reed2_skill_02_fireball_01"] },
      emberoflife: { open: [clip("reed2_skill_03_start_02")], start: [swing("reed2_skill_03_start")], trail: "reed2_skill_03_trail", hit: ["reed2_skill_03_hit"], burst: ["reed2_debuff_boom_01"], aura: ["reed2_debuff_01"] },
    },
  },

  // ---- Kazimierz ----
  ashlock: {
    color: [1, 0.55, 0.15],
    attack: { start: [swing("ashlok_attack_01_start")], hit: ["ashlok_attack_01_hit"] },
    skills: {
      atkup: { start: [swing("ashlok_attack_01_start")], hit: ["ashlok_attack_01_hit"], aura: ["common_ignite_attack"] },
      bombardment: { start: [shot("ashlok_skill_02_start")], hit: ["ashlok_skill_02_hit"], aura: ["ashlok_skill_02_buff"] },
    },
  },
  gravel: {
    color: [0.7, 0.4, 0.9],
    attack: { start: [swing("gravel_attack_01_start")], hit: ["gravel_attack_01_hit"] },
    skills: {
      shadowassault: { start: [swing("gravel_attack_01_start")], hit: ["gravel_attack_01_hit"], aura: ["gravel_skill_01_buff"] },
      ratswarm: { start: [swing("gravel_attack_01_start")], hit: ["gravel_attack_01_hit"], aura: ["gravel_skill_02_buff"] },
    },
  },
  flametail: {
    color: [1, 0.35, 0.1],
    attack: { start: [swing("flamtl_attack_01_start_01")], hit: ["flamtl_attack_01_hit_01"] },
    skills: {
      quickintuition: { start: [swing("flamtl_attack_01_start_01")], hit: ["flamtl_attack_01_hit_01"], aura: ["flamtl_skill_01_buff_01"] },
      pinussylvestris: { start: [swing("flamtl_skill_02_start_01")], hit: ["flamtl_skill_02_hit_01"], aura: ["flamtl_buff_01"] },
      flameheart: { start: [swing("flamtl_skill_03_attack_start_01")], hit: ["flamtl_skill_03_attack_01_hit_01"], aura: ["flamtl_skill_03_buff_01"] },
    },
  },
  fartooth: {
    color: [0.35, 0.8, 0.75],
    attack: { start: [shot("fartth_attack_01_start")], trail: "fartth_attack_01_trail", hit: ["fartth_attack_01_hit"] },
    skills: {
      swiftstrike: { start: [shot("fartth_skill_01_start")], trail: "fartth_skill_01_trail", hit: ["fartth_skill_01_hit"], aura: ["common_ignite_attack"] },
      allysupport: { start: [shot("fartth_skill_02_start")], trail: "fartth_skill_02_trail", hit: ["fartth_skill_02_hit"], aura: ["fartth_skill_02_buff"] },
      feathershine: { start: [shot("fartth_skill_03_start")], trail: "fartth_skill_03_trail_02", hit: ["fartth_skill_03_hit_01"], aura: ["fartth_skill_03_buff_02"] },
    },
  },
  blemishine: {
    color: [1, 0.85, 0.35],
    attack: { start: [swing("blemsh_attack_01_start")], hit: ["blemsh_attack_01_hit"] },
    skills: {
      surging: { start: [swing("blemsh_skill_01_start")], hit: ["blemsh_skill_01_hit"], mend: ["blemsh_skill_01_hit_02"] },
      deterringradiance: { start: [swing("blemsh_skill_02_start")], hit: ["blemsh_attack_01_hit"], mend: ["blemsh_skill_02_hit"], aura: ["blemsh_skill_02_range"] },
      divineavatar: { start: [swing("blemsh_skill_03_start")], hit: ["blemsh_skill_03_hit"], mend: ["blemsh_skill_01_hit_02"], aura: ["blemsh_skill_03_buff_02"] },
    },
  },
  nearl: {
    color: [1, 0.8, 0.3],
    attack: { start: [swing("nearl2_attack_01_start")], hit: ["nearl2_attack_01_hit"] },
    skills: {
      flamingedge: { start: [swing("nearl2_skill_01_start")], hit: ["nearl2_attack_01_hit"], aura: ["nearl2_skill_01_buff"] },
      nightscouring: { start: [swing("nearl2_skill_02_start")], hit: ["nearl2_skill_02_hit"], aura: ["nearl2_skill_02_buff"] },
      blazingsun: { start: [swing("nearl2_skill_03_start")], hit: ["nearl2_skill_03_hit_01"], burst: ["nearl2_skill_03_hit_02"], aura: ["nearl2_skill_03_buff"], summon: "nearl2_sword" },
    },
  },
  mlynar: {
    color: [1, 0.75, 0.3],
    attack: { start: [swing("mlynar_skill_01_start_01")], hit: ["mlynar_attack_01_hit_01"] },
    skills: {
      unvoicedanger: { start: [swing("mlynar_skill_01_start_01")], hit: ["mlynar_skill_01_hit_01"], aura: ["mlynar_skill_01_buff_01"] },
      unresolvedsorrow: { start: [swing("mlynar_skill_02_start_01")], hit: ["mlynar_skill_02_hit_01"], aura: ["mlynar_skill_02_buff_01"] },
      unbrilliantglory: { start: [swing("mlynar_skill_03_start_01")], hit: ["mlynar_skill_03_hit_01"], aura: ["mlynar_skill_03_buff_01"] },
    },
    finale: { aura: ["mlynar_skill_03_buff_01"], scale: 1.6 },
  },

  // ---- Siracusa ----
  suzuran: {
    color: [1, 0.7, 0.35],
    attack: { start: [clip("lisa_attack_01_start")], trail: "lisa_attack_01_trail", hit: ["lisa_attack_01_hit"] },
    skills: {
      dobest: { start: [clip("lisa_attack_01_start")], trail: "lisa_attack_01_trail", hit: ["lisa_attack_01_hit"], aura: ["common_ignite_attack"] },
      frolic: { start: [clip("lisa_skill_02_start")], trail: "lisa_skill_02_trail", hit: ["lisa_attack_01_hit"], aura: ["lisa_skill_02_buff"] },
      foxfirehaze: { mend: ["lisa_skill_03_buff"], aura: ["lisa_skill_03_buff_02"] },
    },
  },
  aosta: {
    color: [0.9, 0.2, 0.25],
    attack: { start: [shot("aosta_attack_01_start")], hit: ["aosta_attack_01_hit"] },
    skills: {
      swiftstrike: { start: [shot("aosta_attack_01_start")], hit: ["aosta_attack_01_hit"], aura: ["common_ignite_attack"] },
      shadownails: { start: [shot("aosta_skill_02_start")], hit: ["aosta_skill_02_hit"], aura: ["aosta_skill_02_buff"] },
    },
  },
  vulpisfoglia: {
    color: [0.95, 0.3, 0.45],
    attack: { start: [swing("vulpis_attack_start_01")], hit: ["vulpis_attack_hit_01"] },
    skills: {
      discreet: { start: [swing("vulpis_skill_01_start_01")], hit: ["vulpis_skill_01_hit_01"] },
      damoclean: { start: [swing("vulpis_skill_02_start_01")], hit: ["vulpis_skill_02_hit_01"] },
      volpenascosta: { start: [swing("vulpis_skill_03_start_01")], hit: ["vulpis_skill_03_hit_01"], aura: ["vulpis_skill_03_buff_01"] },
    },
  },
  vigil: {
    color: [0.45, 0.65, 0.95],
    attack: { start: [shot("vigil_attack_start_01")], hit: ["vigil_attack_hit"] },
    skills: {
      packleaderscall: { open: [clip("vigil_skill_01_start_01")], hit: ["vigil_token_attack_hit_1"], aura: ["vigil_skill_01_start_02"], summon: "vigil_wolf" },
      packleadersgift: { start: [clip("vigil_skill_02_start_01")], hit: ["vigil_token_attack_hit_1"], burst: ["vigil_token_attack_hit_extra"], mend: ["vigil_token_heal"], summon: "vigil_wolf" },
      packdignity: { start: [shot("vigil_skill_03_a_start_01")], hit: ["vigil_skill_03_hit_1"], aura: ["vigil_skill_03_buff_f_1"] },
    },
  },
  penance: {
    color: [0.85, 0.25, 0.3],
    attack: { start: [swing("judge_attack_start_01")], hit: ["judge_attack_hit_01"] },
    skills: {
      lastword: { start: [swing("judge_skill_01_start_01")], hit: ["judge_skill_01_hit_01"] },
      stoicatonement: { hit: ["judge_skill_02_hit_01"], aura: ["judge_skill_02_range_01"] },
      trialofthorns: { start: [swing("judge_skill_03_start_01")], hit: ["judge_skill_03_hit_01"], aura: ["judge_skill_03_buff_01"] },
    },
  },
  lappland: {
    color: [0.85, 0.9, 1],
    attack: { start: [shot("whitw2_attack_01_start")], trail: "whitw2_attack_01_trail", hit: ["whitw2_hit_01"] },
    skills: {
      lament: { start: [shot("whitw2_skill_01_start_01")], trail: "whitw2_skill_01_trail_01", hit: ["whitw2_hit_01"], aura: ["whitw2_skill_01_buff_01"] },
      hurricanechase: { start: [shot("whitw2_skill_02_start_01")], trail: "whitw2_skill_02_trail_01", hit: ["whitw2_hit_01"], aura: ["whitw2_skill_02_buff_01"] },
      finalecatastrofe: { strike: [clip("whitw2_skill_03_start_01")], start: [shot("whitw2_attack_01_start")], trail: "whitw2_skill_03_trail_01", hit: ["whitw2_skill_03_token_hit_01"], aura: ["whitw2_skill_03_mark_01"] },
    },
    finale: { trail: "whitw2_skill_03_token_trail_01", mark: ["whitw2_token_01", "whitw2_skill_03_mark_01"] },
  },

  // ---- Abyssal ----
  gladiia: {
    attack: { start: [swing("glady_attack_01_start_02")], hit: ["glady_attack_01_hit"] },
    skills: {
      parting: { start: [clip("glady_skill_01_start")], trail: "glady_skill_01_trail", line: "glady_skill_01_line", hit: ["glady_skill_01_hit"] },
      grasp: { start: [clip("glady_skill_02_start")], trail: "glady_skill_02_trail", line: "glady_skill_02_line", hit: ["glady_skill_01_hit"], aura: ["glady_skill_02_buff"] },
      maelstrom: { open: [clip("glady_skill_03_start")], hit: ["glady_skill_01_hit"], aura: ["glady_skill_03_range_02"] },
    },
    finale: { whirl: ["glady_skill_03_range_02", "glady_skill_03_range_04"] },
  },
  ulpianus: {
    attack: { start: [swing("ulpia_attack_start_01")], hit: ["ulpia_attack_hit_01"] },
    skills: {
      contact: { start: [swing("ulpia_skill_01_range_01")], trail: "ulpia_skill_01_trail_01", hit: ["ulpia_attack_hit_01"] },
      boundaries: { start: [swing("ulpia_skill_02_start_01")], hit: ["ulpia_skill_02_hit_01"], mend: [], aura: ["ulpia_skill_02_buff_01"] },
      paths: { strike: [clip("ulpia_skill_03_start_01")], start: [swing("ulpia_attack_start_01")], hit: ["ulpia_skill_03_hit_01"], aura: ["ulpia_skill_03_buff_01"] },
    },
  },
  skadi: {
    attack: { start: [swing("skadi_attack_01_start")], hit: ["skadi_attack_01_hit"] },
    skills: {
      swiftstrike: { start: [swing("skadi_attack_01_start")], hit: ["skadi_attack_01_hit"], aura: ["common_ignite_attack"] },
      wavestrike: { strike: [swing("skadi_skill_02_start")], start: [swing("skadi_attack_01_start")], hit: ["skadi_attack_01_hit"], aura: ["skadi_skill_02_start_02"] },
      tidalelegy: { start: [swing("skadi_attack_02_start")], hit: ["skadi_attack_02_hit"], aura: ["skadi_skill_03_buff"] },
    },
  },
  specter: {
    color: [1, 0.4, 0.05],
    attack: { start: [held("ghost_attack_01_start", 0.4)], hit: ["ghost_attack_01_hit"] },
    skills: {
      atkup: { start: [held("ghost_attack_01_start", 0.4)], hit: ["ghost_attack_01_hit"], aura: ["common_ignite_attack"] },
      bonefracture: { start: [held("ghost_attack_01_start", 0.4)], hit: ["ghost_attack_01_hit"], aura: ["ghost_skill_02_buff"] },
    },
  },

  // ---- Karlan ----
  silverash: {
    color: [0.35, 0.6, 1],
    attack: { start: [clip("svrash_attack_01_start")], hit: ["svrash_attack_01_hit"] },
    skills: {
      powerstrike: { trail: "svrash_skill_01_trail", hit: ["svrash_skill_01_hit"] },
      survival: { start: [clip("svrash_attack_01_start")], hit: ["svrash_attack_01_hit"], mend: [], aura: ["svrash_skill_02_buff"] },
      truesilver: { start: [clip("svrash_skill_03_start_02")], hit: ["svrash_skill_03_hit"] },
    },
  },
  cliffheart: {
    attack: { trail: "slchan_attack_01_trail", hit: ["slchan_attack_01_hit"] },
    skills: {
      chainhook: { start: [clip("slchan_skill_01_start")], line: "slchan_skill_01_line", hit: ["slchan_skill_01_hit"] },
      bindingchains: { start: [clip("slchan_skill_01_start")], line: "slchan_skill_02_line", hit: ["slchan_skill_02_hit"] },
    },
  },
  pramanix: {
    color: [0.2, 0.5, 1],
    attack: { trail: "slbell_attack_01_trail", hit: ["slbell_attack_01_hit"] },
    skills: {
      echolocation: { open: [clip("slbell_skill_01_start")], hit: ["slbell_attack_01_hit"], aura: ["slbell_skill_01_range"] },
      deterrent: { hit: ["slbell_attack_01_hit"], aura: ["slbell_skill_02_range"] },
    },
  },
  gnosis: {
    attack: { start: [swing("gnosis_attack_start")], trail: "gnosis_attack_trail", hit: ["gnosis_attack_hit"] },
    skills: {
      cogitation: { start: [swing("gnosis_skill_01_start")], trail: "gnosis_skill_01_trail", hit: ["gnosis_skill_01_hit"] },
      zeropoint: { start: [swing("gnosis_skill_02_start")], trail: "gnosis_skill_02_trail", hit: ["gnosis_skill_02_hit"] },
      hypothermia: { tick: [swing("gnosis_skill_03_start")], strike: [clip("gnosis_skill_03_end")], trail: "gnosis_skill_03_trail", hit: ["gnosis_skill_03_hit"], burst: ["gnosis_skill_03_end_hit"], aura: ["gnosis_skill_03_buff_01"] },
    },
  },
  degenbrecher: {
    attack: { start: [clip("blkkgt_attack_start_01")], hit: ["blkkgt_attack_hit_1"] },
    skills: {
      pureforce: { start: [clip("blkkgt_skill_01_start_01")], cuts: ["blkkgt_skill_01_hit_01", "blkkgt_skill_01_hit_02"], scale: 0.9 },
      derision: { start: [clip("blkkgt_skill_02_start_01")], cuts: ["blkkgt_skill_02_hit_1", "blkkgt_skill_02_hit_2"], scale: 0.9 },
      returntosilence: { open: [clip("blkkgt_skill_03_start_01")], strike: [clip("blkkgt_skill_03_end")], hit: ["blkkgt_skill_03_hit_1"], burst: ["blkkgt_skill_03_hit_2"], scale: 0.9 },
    },
  },

  // ---- Amiya's forms ----
  "exusiai-covenant": {
    color: [1, 0.35, 0.12],
    attack: { start: [shot("angel2_attack_loop_start_01")], trail: "angel2_attack_loop_trail_01", hit: ["angel2_attack_loop_hit_01"] },
    skills: {
      guaranteed: { start: [shot("angel2_skill_3_loop_start_01")], trail: "angel2_skill_3_loop_trail_01", hit: ["angel2_skill_3_loop_hit_01"] },
    },
  },
  "zima-tide": {
    color: [0.95, 0.2, 0.3],
    attack: { start: [clip("headb2_attack_start_01")], hit: ["headb2_attack_hit"] },
    skills: {
      neverbow: { open: [clip("headb2_skill_02_start_01")], start: [clip("headb2_skill_02_start_02")], hit: ["headb2_attack_hit"], aura: ["headb2_skill_02_buff_01"] },
    },
  },
  "skadi-heart": {
    color: [0.95, 0.12, 0.3],
    attack: { hit: ["skadi2_skill_01_hit"] },
    skills: {
      tides: { open: [clip("skadi2_skill_03_begin_start")], hit: ["skadi2_skill_03_buff_02"], aura: ["skadi2_skill_03_buff"] },
    },
  },
  wisadel: {
    color: [1, 0.16, 0.14],
    attack: { start: [shot("wisdel_attack_a_start", -0.16, 0.59)], trail: "wisdel_attack_01_trail", hit: ["wisdel_attack_01_hit"] },
    skills: {
      explosivedawn: { open: [clip("wisdel_skill_03_up_start")], start: [swing("wisdel_skill_03_start")], trail: "wisdel_skill_03_trail", hit: ["wisdel_skill_03_hit"], aura: ["wisdel_skill_03_buff_f"], summon: "wisdel_wward", pair: true },
    },
  },
  "amiya-caster": {
    color: [0.85, 0.1, 0.16],
    attack: { trail: "enemy_skzamy_attack_a_trail_01", hit: ["enemy_skzamy_attack_a_hit_01"] },
    skills: {
      premonition: { open: [clip("enemy_skzamy_a_skill_start_01")], aura: ["enemy_skzamy_revive_loop_02", "enemy_skzamy_buff_02"], hit: ["enemy_skzamy_attack_a_hit_01"] },
    },
    finale: {
      open: [clip("enemy_skzamy_b_skill_start_01")], start: [clip("enemy_skzamy_attack_b_start_01")],
      trail: "enemy_skzamy_attack_b_trail_01", hit: ["enemy_skzamy_attack_b_hit_01"],
    },
  },
  "amiya-guard": {
    attack: { start: [clip("amiya2_attack_01_start")], hit: ["amiya2_attack_01_hit"] },
    skills: {
      yingxiao: {
        start: [clip("amiya2_skill_02_start_01")],
        cuts: [1, 2, 3, 4, 5, 6, 7, 8, 9].map((number) => `amiya2_skill_02_hit_0${number}`),
        burst: ["amiya2_skill_02_hit_10"],
      },
    },
  },
  "amiya-medic": {
    attack: { start: [shot("amiya3_attack_01_start")], trail: "amiya3_attack_01_trail", hit: ["amiya3_attack_01_hit"] },
    skills: {
      visionofmercy: {
        strike: [clip("amiya3_skill_02_start")], start: [shot("amiya3_attack_01_start")], trail: "amiya3_attack_01_trail",
        hit: ["amiya3_attack_01_hit"], burst: ["amiya3_skill_02_hit"], aura: ["amiya3_skill_02_buff"],
      },
    },
    finale: { mark: ["amiya3_skill_02_hit_buff"], scale: 1.4 },
  },

  // ---- Blacksteel ----
  liskarm: {
    color: [0.35, 0.7, 1],
    attack: { start: [clip("liskam_attack_01_start")] },
    skills: {
      counterarc: { open: [clip("liskam_skill_02_start")], hit: ["common_061_numb_hit_01"], aura: ["liskam_skill_02_buff"] },
    },
  },
  // The game draws nothing of her own, so she borrows from others who swing something heavy.
  vanilla: {
    attack: { start: [clip("headbr_attack_01_start")], hit: ["headbr_attack_01_hit"] },
    skills: {
      reinforcement: { start: [clip("hammer_attack_02_start")], hit: ["headbr_attack_01_hit"] },
    },
  },
  jessica: {
    attack: { start: [clip("jesica_attack_01_start")], hit: ["jesica_attack_01_hit"] },
    skills: {
      smokecover: { start: [clip("jesica_skill_01_start")], hit: ["jesica_skill_01_hit"], aura: ["jesica_skill_02_buff"] },
    },
  },
  franka: {
    attack: { start: [clip("franka_attack_01_start")], hit: ["franka_attack_01_hit"] },
    skills: {
      vorpaledge: { start: [clip("franka_skill_02_start")], hit: ["franka_attack_01_hit"], burst: ["franka_skill_02_hit"], aura: ["franka_skill_02_buff"] },
    },
  },

  // ---- Of no origin ----
  ebenholz: {
    color: [0.75, 0.35, 0.85],
    attack: { start: [clip("ebnhlz_attack_start_01")], trail: "ebnhlz_attack_trail_orange", hit: ["ebnhlz_attack_hit_orange"] },
    skills: {
      desolateechoes: { start: [clip("ebnhlz_skill_02_start")], trail: "ebnhlz_attack_trail_red", hit: ["ebnhlz_skill_03_hit_red"], burst: ["ebnhlz_attack_hit_red"] },
    },
  },
  kaltsit: {
    color: [0.45, 0.95, 0.6],
    attack: { start: [shot("kalts_attack_01_start")], trail: "kalts_attack_01_trail", hit: ["kalts_attack_01_hit"] },
    skills: {
      tacticalcoordination: { start: [shot("kalts_attack_01_start")], mend: ["kalts_attack_01_hit"], aura: ["kalts_skill_02_buff"] },
    },
  },
  mon3tr: {
    color: [0.45, 0.95, 0.6],
    attack: { start: [swing("monstr_skill_03_start_01")], hit: ["monstr_skill_03_hit"], scale: 0.45 },
    skills: {
      stratagemmeltdown: { open: [clip("monstr_skill_03_begin_01")], start: [swing("monstr_skill_03_start_01")], hit: ["monstr_skill_03_hit"], mend: ["monstr_skill_03_heal"], aura: ["monstr_skill_03_buff_01"], scale: 0.75 },
    },
    finale: { swipe: { effect: "monstr_skill_03_start_01", scale: 2.4 }, scale: 1.2, grows: 3 },
  },

  // ---- Enemies ----
  "npc-slug": { attack: { hit: ["common_enemy_hit_01"] } },
  "npc-slug-alpha": { attack: { hit: ["common_enemy_hit_01"] } },
  "npc-hound": { attack: { hit: ["common_enemy_hit_01"] } },
  "npc-hound-pro": { attack: { hit: ["common_enemy_hit_01"] } },
  "npc-soldier": { attack: { hit: ["common_enemy_hit_01"] } },
  "npc-shieldguard": { attack: { hit: ["common_enemy_hit_01"] } },
  "npc-crossbowman": { attack: { trail: "common_gongjian_trail_01", hit: ["common_hit_01"] } },
  "npc-wizard": { attack: { trail: "common_magic_trail_01_m", hit: ["common_magic_hit_01_m"] } },
  "npc-sarkaz-caster": { attack: { trail: "common_magic_trail_01_m", hit: ["common_magic_hit_01_m"] } },
  "npc-senior-caster": { attack: { start: [clip("aoemag_attack_01_start")], trail: "common_magic_trail_01_m", hit: ["common_magic_hit_01_m"] } },
  "npc-crusher": { attack: { start: [clip("hammer_attack_02_start")], hit: ["hammer_attack_01_hit"] } },
  "npc-crusher-leader": { attack: { start: [clip("hammer_attack_02_start")], hit: ["hammer_attack_01_hit", "hammer_skill_01_range"] } },
  "npc-colossus": { attack: { hit: ["enemy_mdgint_attack_01_hit"] } },
  "npc-suit-lypa": { attack: { start: [clip("enemy_lypa_attack_start")], hit: ["enemy_lypa_attack_hit"] } },
  "npc-suit-lyacpa": { attack: { start: [clip("enemy_lyacpa_attack_start_01")], hit: ["enemy_lyacpa_attack_hit"] } },
  "npc-suit-lybgpa": { attack: { start: [clip("enemy_lybgpa_attack_start")], hit: ["enemy_lybgpa_attack_hit"] } },
  "npc-furnace-theresa": { attack: { trail: "enemy_tersia_skill_01_buff_01", hit: ["enemy_tersia_skill_01_hit_01"] } },
  "npc-sui-beast": { attack: { start: [clip("enemy_sfsui_attack_01_start")], hit: ["enemy_sfsui_attack_01_hit"] } },
  "npc-winters-scar": {
    attack: { start: [shot("frstar2_attack_01_start")], trail: "frstar2_attack_01_trail", hit: ["frstar2_attack_01_hit"] },
  },
};

/** What a unit or enemy uses. A unit added in the editor brings its own. */
export const recipeOf = (id: string): Recipe | undefined => UNIT_BY_ID.get(id)?.effects ?? RECIPES[id];

/** Every effect a set of moves names. */
export function namedEffects({ open = [], start = [], strike = [], tick = [], trail, line, link, hit = [], burst = [], cuts = [], mend = [], aura = [], mark = [], whirl = [] }: Moves): string[] {
  return [
    ...[...open, ...start, ...strike, ...tick].map(({ effect }) => effect),
    ...[trail, line, link].filter((name) => name !== undefined), ...hit, ...burst, ...cuts, ...mend, ...aura, ...mark, ...whirl,
  ];
}

/** Every set of moves in a recipe. */
export const allMoves = ({ attack, skills = {}, finale }: Recipe): Moves[] => [attack, ...Object.values(skills), ...(finale ? [finale] : [])];
