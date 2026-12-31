// Each character's own skills, in the game's order. Picking one in the set editor sets the
// code, the name and the clips together. Its look is in effects/recipes.ts under the same
// code. Characters with a single ability are left out, since there is nothing to choose.
import type { UnitDef } from "./set.ts";
import type { Clip, SkillClips } from "./timing.ts";

export type Choice = { code: string; name: string; /** The clip for each part, by name. */ clips: Partial<Record<keyof SkillClips, string>>; /** Where this one starts out from other numbers than the skill itself, which several share. */ numbers?: Record<string, number> };

export const CHOICES: Record<string, Choice[]> = {
  talulah: [
    { code: "frostfire", name: "Snow in the Flames", clips: { strike: "Skill_1" } },
    { code: "snowsquall", name: "Severing Snowsquall", clips: { strike: "Skill_2_Cambat", attack: "Skill_2_Attack" } },
    { code: "corona", name: "Blazing Corona", clips: { open: "Skill_3_Begin", hold: "Skill_3_Loop" } },
  ],
  patriot: [
    { code: "marching", name: "Marching Stance", clips: { open: "Skill", attack: "Attack_1" } },
    { code: "ruination", name: "Ruination Stance", clips: { strike: "Skill", attack: "Attack_2", idle: "Idle_2" } },
  ],
  raidian: [
    { code: "grooveline", name: "Groove Line", clips: { open: "Skill_1_Begin", attack: "Skill_1_Loop", idle: "Skill_1_Idle" } },
    { code: "ringland", name: "Ringed Scaleland", clips: { open: "Skill_2_Begin", attack: "Skill_2_Loop", idle: "Skill_2_Idle" } },
    { code: "handinhand", name: "Hand in Hand", clips: { open: "Skill_3_Begin", attack: "Skill_3_Loop", idle: "Skill_3_Idle" } },
  ],
  frostnova: [
    { code: "icenova", name: "Ice Nova", clips: { strike: "Skill_1" } },
    { code: "frozenground", name: "Frozen Ground", clips: { strike: "Skill_1" } },
    { code: "winterscar", name: "Winter's Scar", clips: { hold: "Skill_2", attack: "Attack" } },
  ],
  crownslayer: [
    { code: "smokemirrors", name: "Smoke and Mirrors", clips: { attack: "Skill_1_A" } },
    { code: "smokebomb", name: "Smokebomb Blast", clips: { hold: "Skill_2_Idle", strike: "Skill_2_End" } },
    { code: "smokescreen", name: "Smokescreen Execution", clips: { hold: "Skill_3_Loop" } },
  ],
  faust: [
    { code: "crossbolt", name: "Special Bolt", clips: { strike: "Skill_1" } },
    { code: "ballista", name: "Hidden Ballista", clips: { strike: "Skill_2" } },
  ],
  zima: [
    { code: "charge", name: "Charge γ", clips: { strike: "Attack" } },
    { code: "ursusroar", name: "Ursus's Roar", clips: { attack: "Attack" } },
  ],
  closure: [
    { code: "recursion", name: "Recursive Strategy", clips: { strike: "Attack_Loop" } },
    { code: "expansion", name: "Model Expansion", clips: { open: "Skill_2_Begin", attack: "Skill_2_Loop", idle: "Skill_2_Idle" } },
    { code: "qed", name: "Q.E.D.", clips: { open: "Skill_3_Begin", attack: "Skill_3_Loop", idle: "Skill_3_Idle" } },
  ],
  logos: [
    { code: "perish", name: "Perish", clips: { open: "Skill_1_Begin", attack: "Skill_1_Attack", idle: "Skill_1_Idle" } },
    { code: "synecdoche", name: "Synecdoche", clips: { open: "Skill_2_Begin", hold: "Skill_2_Loop" } },
    { code: "acuity", name: "Extended Acuity", clips: { open: "Skill_3_Begin", attack: "Skill_3_Attack", idle: "Skill_3_Idle" } },
  ],
  warfarin: [
    { code: "triage", name: "Emergency Triage", clips: { strike: "Attack" } },
    { code: "plasma", name: "Unstable Plasma", clips: { strike: "Attack", attack: "Attack" } },
  ],
  mudrock: [
    { code: "defup", name: "DEF Up γ", clips: { attack: "Attack" } },
    { code: "cragsplitter", name: "Crag Splitter", clips: { strike: "Skill_1" } },
    { code: "bloodline", name: "Bloodline of Desecrated Earth", clips: { open: "Skill_2_Begin", hold: "Skill_2_Sleep", strike: "Skill_2_Awake" } },
  ],
  ines: [
    { code: "shadowraid", name: "Shadow Raid", clips: { strike: "Attack" } },
    { code: "murkynight", name: "Murky Night", clips: { open: "Skill_2_Begin", attack: "Skill_2_Attack", idle: "Skill_2_Idle" } },
    { code: "solitary", name: "Solitary Return", clips: { strike: "Start_Skill", attack: "Combat" } },
  ],
  w: [
    { code: "kingofhearts", name: "King of Hearts", clips: { strike: "Skill_1" } },
    { code: "jackinthebox", name: "Jack in the Box", clips: { strike: "Skill_2" } },
    { code: "dtwelve", name: "D12", clips: { strike: "Skill_3" } },
  ],
  hoederer: [
    { code: "unquenchable", name: "Unquenchable Front", clips: { strike: "Skill_1" } },
    { code: "cinderandash", name: "Burden of Cinder and Ash", clips: { open: "Skill_2_Begin", attack: "Skill_2_Loop_A", idle: "Skill_2_Idle" } },
    { code: "fogofwar", name: "Fog of War Upon Death's Door", clips: { open: "Skill_3_Begin", attack: "Skill_3_Loop", idle: "Skill_3_Idle" } },
  ],
  damazti: [
    { code: "mimicry", name: "Borrowed Shape", clips: { strike: "2_Skill" } },
    { code: "manyselves", name: "Many Selves", clips: { strike: "2_Skill_2" } },
  ],
  nightingale: [
    { code: "healup", name: "Healing Up γ", clips: { attack: "Attack" } },
    { code: "artsshield", name: "Arts Shield", clips: { strike: "Attack" } },
    { code: "sanctuary", name: "Sanctuary", clips: { attack: "Attack" } },
  ],
  shu: [
    { code: "verdantwisdom", name: "Verdant Wisdom", clips: { strike: "Attack_2" } },
    { code: "harvest", name: "Bountiful Harvest", clips: { open: "Skill_2_Begin", attack: "Skill_2_Attack", idle: "Skill_2_Idle" } },
    { code: "samsara", name: "Samsara", clips: { open: "Skill_3_Begin", attack: "Skill_3_Attack_1", idle: "Skill_3_Idle" } },
  ],
  dusk: [
    { code: "transcendental", name: "Transcendental Stroke", clips: { strike: "Attack" } },
    { code: "flowingink", name: "Flowing Ink", clips: { open: "Skill2_Begin", hold: "Skill2_Loop" } },
    { code: "imageoverform", name: "Image over Form", clips: { attack: "Skill3_Attack" } },
  ],
  nian: [
    { code: "tinburning", name: "Tin Burning", clips: { attack: "Attack_Loop" } },
    { code: "copperseal", name: "Copper Seal", clips: { open: "Skill_1_Begin", hold: "Skill_1_Loop" } },
    { code: "irondefense", name: "Iron Defense", clips: { open: "Skill_2_Begin", attack: "Skill_2_Loop", idle: "Skill_2_Idle" } },
  ],
  wang: [
    { code: "momentum", name: "Seizing Momentum", clips: { strike: "Attack_1_A" } },
    { code: "linkedstars", name: "Linked Stars", clips: { strike: "Attack_2_A" } },
    { code: "calamity", name: "Calamity of the Board", clips: { open: "Skill_3_Begin", strike: "Skill_3_Attack_A" } },
  ],
  shuo: [
    { code: "abundant", name: "Abundant", clips: { strike: "Skill_1" } },
    { code: "whisk", name: "Whisk", clips: { open: "Skill_2_Begin", strike: "Skill_2_End" } },
    { code: "anatta", name: "Anatta", clips: { strike: "Skill_3", attack: "Skill_3_Loop_A", idle: "Skill_3_Idle" } },
  ],
  ling: [
    { code: "sipsofwine", name: "Sips of Wine", clips: { attack: "Attack" } },
    { code: "melodies", name: "Amidst Pleasant Melodies", clips: { strike: "Skill_02" } },
    { code: "remainoneself", name: "To Remain Oneself", clips: { open: "Skill_03_Begin", attack: "Skill_03_Loop", idle: "Skill_03_Idle" } },
  ],
  yu: [
    { code: "todayshost", name: "Today's Host", clips: { attack: "Skill_1" } },
    { code: "gifts", name: "For Guests, Bounteous Gifts", clips: { attack: "Skill_2" } },
    { code: "stovespalm", name: "Enter the Stove's Palm", clips: { strike: "Skill_3_Begin", attack: "Skill_3_Loop", idle: "Skill_3_Idle" } },
  ],
  zuole: [
    { code: "fiendslayer", name: "Fiendslayer", clips: { open: "Skill_1_Begin", strike: "Skill_1_Loop" } },
    { code: "risktaker", name: "Risktaker", clips: { open: "Skill_2_Begin", attack: "Skill_2_Loop", idle: "Skill_2_Idle" } },
    { code: "blessings", name: "Blessings Unto Yan", clips: { strike: "Skill_3" } },
  ],
  leizi: [
    { code: "atkup", name: "ATK Up γ", clips: { attack: "Attack" }, numbers: { atk: 220 } },
    { code: "thunderclap", name: "Thunderclap", clips: { attack: "Attack" } },
  ],
  lemuen: [
    { code: "salveetiam", name: "Salvē Etiam", clips: { open: "Skill_1_Begin", attack: "Skill_1_Loop", idle: "Skill_1_Idle" } },
    { code: "honesta", name: "Honesta Missio", clips: { open: "Skill_2_Begin", hold: "Skill_2_Idle", strike: "Skill_2_End" } },
    { code: "mementomori", name: "Salutatio Sclopeti: Memento Mori", clips: { open: "Skill_3_Begin", hold: "Skill_3_Idle", strike: "Skill_3_End" } },
  ],
  exusiai: [
    { code: "charging", name: "Charging Mode", clips: { strike: "Attack" } },
    { code: "shooting", name: "Shooting Mode", clips: { attack: "Attack" } },
    { code: "overloading", name: "Overloading Mode", clips: { attack: "Attack" } },
  ],
  miksaparato: [
    { code: "examiner", name: "Gun-Knight Examiner-in-Chief", clips: { open: "Skill_Begin", strike: "Skill_Loop" } },
    { code: "chainsaw", name: "Eight-Armed Chainsaw Guy", clips: { open: "Skill_2_Begin", attack: "Skill_2_Loop", idle: "Skill_2_Idle" } },
    { code: "preaching", name: "Pre-Retirement Preaching", clips: { open: "Skill_3_Begin", hold: "Skill_3_Idle" } },
  ],
  enforcer: [
    { code: "deterring", name: "Deterring Shot", clips: { strike: "Skill" } },
    { code: "staggering", name: "Staggering Shot", clips: { strike: "Skill" } },
  ],
  executor: [
    { code: "muzzleselegy", name: "Muzzle's Elegy", clips: { attack: "Attack" } },
    { code: "finaljourney", name: "Final Journey", clips: { open: "Skill_Right_Begin", attack: "Skill_Right_Loop" } },
  ],
  "executor-the-ex-foedere": [
    { code: "testament", name: "Testament Exacted", clips: { attack: "Attack_B" } },
    { code: "closecombat", name: "Close Combat", clips: { open: "Skill_2_Begin", attack: "Skill_2_Attack_A", idle: "Skill_2_Idle" } },
    { code: "damnatus", name: "Damnatus Ex Foedere", clips: { open: "Skill_3_Begin", attack: "Skill_3_Attack_A", idle: "Skill_3_Idle" } },
  ],
  andoain: [
    { code: "bouncing", name: "Ricochet", clips: { strike: "Attack1" } },
    { code: "lightuntosufferers", name: "Light Unto Sufferers", clips: { strike: "Attack2" } },
    { code: "ashestoashes", name: "From Dust Unto Dust", clips: { open: "Skill_1_Begin", hold: "Skill_1_Loop", strike: "Skill_1_End" } },
  ],
  insider: [
    { code: "donttrouble", name: "'Don't Invite Trouble'", clips: { open: "Skill_1_Begin", attack: "Skill_1_Loop", idle: "Skill_1_Idle" } },
    { code: "problemsolver", name: "'Problem Solver'", clips: { open: "Skill_2_Begin", attack: "Skill_2_Loop", idle: "Skill_2_Idle" } },
  ],
  arene: [
    { code: "justkidding", name: "Just Kidding", clips: { attack: "Skill_01" } },
    { code: "deadlyprank", name: "Deadly Prank", clips: { attack: "Skill_02" } },
  ],
  mostima: [
    { code: "atkup", name: "ATK Up γ", clips: { attack: "Attack" }, numbers: { atk: 220 } },
    { code: "lockoftime", name: "Lock of Shattered Time", clips: { open: "Skill_Begin", hold: "Skill_Loop" } },
    { code: "chronology", name: "Key of Chronology", clips: { open: "Skill_2_Begin", attack: "Skill_2_Loop", idle: "Skill_2_Idle" } },
  ],
  chen: [
    { code: "sheathed", name: "Sheathed Strike", clips: { strike: "Skill" } },
    { code: "unsheath", name: "Chi Xiao - Unsheath", clips: { strike: "Skill_2" } },
    { code: "shadowless", name: "Chi Xiao - Shadowless", clips: { strike: "Skill_3" } },
  ],
  lin: [
    { code: "elegance", name: "Elegance", clips: { open: "Skill_1_Begin", attack: "Skill_1_Loop", idle: "Skill_1_Idle" } },
    { code: "shelter", name: "Shelter", clips: { open: "Skill_2_Begin", hold: "Skill_2_Loop" } },
    { code: "lighttails", name: "Riving Lighttails", clips: { open: "Skill_3_Begin", attack: "Skill_3_Attack_A", idle: "Skill_3_Idle" } },
  ],
  swire: [
    { code: "dispatch", name: "Command and Dispatch", clips: { attack: "Attack" } },
    { code: "cooperative", name: "Cooperative Combat", clips: { attack: "Attack" } },
  ],
  waaifu: [
    { code: "oneinch", name: "One-inch Punch", clips: { attack: "Attack" } },
    { code: "sevenkick", name: "Seven-styles Kick", clips: { strike: "Attack" } },
  ],
  jaye: [
    { code: "shellsplitter", name: "Shell Splitter", clips: { attack: "Skill" } },
    { code: "sashimi", name: "Sashimi Platter", clips: { attack: "Skill" } },
  ],
  hoshiguma: [
    { code: "warpath", name: "Warpath", clips: { attack: "Attack" } },
    { code: "thorns", name: "Thorns", clips: { attack: "Attack" } },
    { code: "saw", name: "Saw of Strength", clips: { open: "Skill_Begin", hold: "Skill" } },
  ],
  gladiia: [
    { code: "parting", name: "Waterless Parting of the Great Ocean", clips: { strike: "Skill_1_Begin" } },
    { code: "grasp", name: "Waterless Grasp of the Raging Seas", clips: { open: "Skill_2_Startup", attack: "Skill_2_Begin", idle: "Skill_2_Idle" } },
    { code: "maelstrom", name: "Waterless Dance of the Shattered Maelstrom", clips: { open: "Skill_3_Begin", hold: "Skill_3_Loop" } },
  ],
  ulpianus: [
    { code: "contact", name: "Contact Must Be Made", clips: { strike: "Skill_1_Begin" } },
    { code: "boundaries", name: "Boundaries Must Be Kept", clips: { open: "Skill_2_Begin", attack: "Skill_2_Loop", idle: "Skill_2_Idle" } },
    { code: "paths", name: "Paths Must Be Opened", clips: { strike: "Skill_3_Begin", attack: "Skill_3_Loop", idle: "Skill_3_Idle" } },
  ],
  skadi: [
    { code: "swiftstrike", name: "Swift Strike γ", clips: { attack: "Attack" }, numbers: { atk: 90, speed: 90 } },
    { code: "wavestrike", name: "Wave Strike", clips: { strike: "Attack", attack: "Attack" } },
    { code: "tidalelegy", name: "Tidal Elegy", clips: { attack: "Attack" } },
  ],
  specter: [
    { code: "atkup", name: "ATK Up γ", clips: { attack: "Attack" } },
    { code: "bonefracture", name: "Bone Fracture", clips: { attack: "Attack" } },
  ],
  silverash: [
    { code: "powerstrike", name: "Power Strike γ", clips: { strike: "Attack" } },
    { code: "survival", name: "Rules of Survival", clips: { attack: "Combat" } },
    { code: "truesilver", name: "Truesilver Slash", clips: { attack: "Skill" } },
  ],
  cliffheart: [
    { code: "chainhook", name: "Chain Hook", clips: { strike: "Skill_Start" } },
    { code: "bindingchains", name: "Binding Chains", clips: { strike: "Skill_Start" } },
  ],
  pramanix: [
    { code: "echolocation", name: "Echolocation", clips: { open: "Skill_Start", hold: "Skill_Loop" } },
    { code: "deterrent", name: "Natural Deterrent", clips: { open: "Skill_Start", hold: "Skill_Loop" } },
  ],
  gnosis: [
    { code: "cogitation", name: "High-Speed Cogitation", clips: { strike: "Skill" } },
    { code: "zeropoint", name: "Zero-Point Burst", clips: { strike: "Skill_3" } },
    { code: "hypothermia", name: "Hypothermia", clips: { open: "Skill_4_Begin", hold: "Skill_4_Loop", strike: "Skill_4_End" } },
  ],
  degenbrecher: [
    { code: "pureforce", name: "Pure Force", clips: { strike: "Skill_1" } },
    { code: "derision", name: "Silent Derision", clips: { strike: "Skill_2" } },
    { code: "returntosilence", name: "Return To Silence", clips: { open: "Skill_3_Begin", hold: "Skill_3_Loop", strike: "Skill_3_End" } },
  ],
  ashlock: [
    { code: "atkup", name: "ATK Up γ", clips: { attack: "Attack01" } },
    { code: "bombardment", name: "Focused Bombardment", clips: { attack: "Skill_Loop", idle: "Skill_Idle" } },
  ],
  gravel: [
    { code: "shadowassault", name: "Shadow Assault", clips: { attack: "Attack" } },
    { code: "ratswarm", name: "Rat Swarm", clips: { attack: "Attack" } },
  ],
  flametail: [
    { code: "quickintuition", name: "Quick Intuition", clips: { strike: "Attack" } },
    { code: "pinussylvestris", name: "Pinus Sylvestris", clips: { strike: "Skill_1" } },
    { code: "flameheart", name: "Flameheart", clips: { open: "Skill_2_Begin", attack: "Skill_2_Loop", idle: "Skill_2_Idle" } },
  ],
  fartooth: [
    { code: "swiftstrike", name: "Swift Strike γ", clips: { attack: "Attack_Loop" } },
    { code: "allysupport", name: "Ally Support", clips: { attack: "Attack_Loop" } },
    { code: "feathershine", name: "Feathershine Arrows", clips: { open: "Skill3_Begin", attack: "Skill3_Loop", idle: "Skill3_Idle" } },
  ],
  blemishine: [
    { code: "surging", name: "Surging Brilliance", clips: { strike: "Skill_1" } },
    { code: "deterringradiance", name: "Deterring Radiance", clips: { attack: "Skill_2" } },
    { code: "divineavatar", name: "Divine Avatar", clips: { attack: "Skill_3" } },
  ],
  nearl: [
    { code: "flamingedge", name: "Flaming Edge", clips: { open: "Skill_1_Begin", attack: "Skill_1_Loop", idle: "Skill_1_Idle" } },
    { code: "nightscouring", name: "Night-Scouring Gleam", clips: { attack: "Attack_Loop" } },
    { code: "blazingsun", name: "Blazing Sun's Obeisance", clips: { attack: "Skill_3", idle: "Skill_3_Idle" } },
  ],
  mlynar: [
    { code: "unvoicedanger", name: "Unvoiced Anger", clips: { open: "Skill_1_Start", attack: "Skill_1_Loop", idle: "Skill_1_Idle" } },
    { code: "unresolvedsorrow", name: "Unresolved Sorrow", clips: { open: "Skill_2_Start", attack: "Skill_2_Loop", idle: "Skill_2_Idle" } },
    { code: "unbrilliantglory", name: "Unbrilliant Glory", clips: { open: "Skill_3_Start", attack: "Skill_3_Loop", idle: "Skill_3_Idle" } },
  ],
  suzuran: [
    { code: "dobest", name: "I'll Do My Best", clips: { attack: "Attack" } },
    { code: "frolic", name: "Childhood Frolic", clips: { attack: "Skill2" } },
    { code: "foxfirehaze", name: "Foxfire Haze", clips: { open: "Skill3_Begin", hold: "Skill3_Loop" } },
  ],
  aosta: [
    { code: "swiftstrike", name: "Swift Strike γ", clips: { attack: "Attack" }, numbers: { atk: 90, speed: 80 } },
    { code: "shadownails", name: "Shadow Nails", clips: { attack: "Skill" } },
  ],
  vulpisfoglia: [
    { code: "discreet", name: "Discreet Discipline", clips: { strike: "Skill_1" } },
    { code: "damoclean", name: "Damoclean Interrogation", clips: { strike: "Skill_2" } },
    { code: "volpenascosta", name: "La Volpe Nascosta", clips: { open: "Skill_3_Begin", attack: "Skill_3_Loop", idle: "Skill_3_Idle" } },
  ],
  vigil: [
    { code: "packleaderscall", name: "Packleader's Call", clips: { open: "Skill1" } },
    { code: "packleadersgift", name: "Packleader's Gift", clips: { strike: "Skill2" } },
    { code: "packdignity", name: "Packleader's Dignity", clips: { open: "Skill3_ABC_Idle_Into", attack: "Skill3_Attack_A", idle: "Skill3_Idle" } },
  ],
  penance: [
    { code: "lastword", name: "Last Word", clips: { open: "Skill_1_Begin", strike: "Skill_1_Attack" } },
    { code: "stoicatonement", name: "Stoic Atonement", clips: { open: "Skill_2_Begin", hold: "Skill_2_Loop" } },
    { code: "trialofthorns", name: "Trial of Thorns", clips: { open: "Skill_3_Begin", attack: "Skill_3_Attack", idle: "Skill_3_Idle" } },
  ],
  lappland: [
    { code: "lament", name: "Lament of the Apathetic", clips: { open: "Skill_1_Begin", attack: "Skill_1_Loop", idle: "Skill_1_Idle" } },
    { code: "hurricanechase", name: "Hurricane Chase", clips: { open: "Skill_2_Begin", attack: "Skill_2_Loop", idle: "Skill_2_Idle" } },
    { code: "finalecatastrofe", name: "Finale: Catastrofe", clips: { strike: "Skill_3_Begin", attack: "Skill_3_Loop", idle: "Skill_3_Idle" } },
  ],
  jieyun: [
    { code: "seekingpath", name: "Seeking a Path", clips: { attack: "Attack" } },
    { code: "dustofdays", name: "Dust of Days Past", clips: { open: "Skill_2_Begin", hold: "Skill_2_Loop" } },
  ],
  qiubai: [
    { code: "haltingfeather", name: "Halting Feather", clips: { strike: "Attack" } },
    { code: "holdingshadow", name: "Holding Shadow", clips: { strike: "Skill_2", attack: "Combat_A" } },
    { code: "questioningsnow", name: "Questioning Snow", clips: { open: "Skill_3_Start", attack: "Skill_3_Loop", idle: "Skill_3_Idle" } },
  ],
  lee: [
    { code: "sternadmonishment", name: "Stern Admonishment", clips: { attack: "Attack" } },
    { code: "exorciseevil", name: "Exorcise Evil", clips: { strike: "Skill_2_Start", attack: "Skill_2_Attack" } },
    { code: "honoredguest", name: "Honored Guest", clips: { open: "Skill_3_Start", attack: "Skill_3_Loop", idle: "Skill_3_Idle" } },
  ],
  reed: [
    { code: "swiftstrike", name: "Swift Strike γ", clips: { attack: "Attack" }, numbers: { atk: 130, speed: 110 } },
    { code: "witherandthrive", name: "Wither and Thrive", clips: { strike: "Skill_2" } },
    { code: "emberoflife", name: "Ember of Life", clips: { open: "Skill_3_Begin", attack: "Skill_3_Attack", idle: "Skill_3_Loop" } },
  ],
  "amiya-caster": [
    { code: "premonition", name: "Premonition of Continuation", clips: { open: "A_Skill_Begin", hold: "A_Skill_Loop" } },
  ],
  "amiya-guard": [
    { code: "yingxiao", name: "Ying Xiao - Shadowless", clips: { strike: "Skill_2" } },
  ],
  "amiya-medic": [
    { code: "visionofmercy", name: "Vision of Mercy", clips: { strike: "Skill_2_Begin", attack: "Skill_2_Attack", idle: "Skill_2_Loop" } },
  ],
};

export type Option = { /** Which look it has. */ look: string; code: string; name: string; clips: SkillClips; numbers: Record<string, number> };

/** What a unit can pick from, with the clips its sprite really has. A unit added in the editor brings its own list. */
export function choicesOf(unit: Pick<UnitDef, "id" | "choices" | "skill">, clips: readonly Clip[]): Option[] {
  if (unit.choices) return unit.choices.map(({ look, name, clips: own }) => ({ look, code: unit.skill.code, name, clips: own, numbers: unit.skill.numbers }));
  return (CHOICES[unit.id] ?? []).map(({ code, name, clips: wanted, numbers = {} }) => ({
    look: code, code, name, numbers: { ...numbers },
    clips: Object.fromEntries(Object.entries(wanted).flatMap(([slot, clip]) => {
      const found = clips.find((one) => one.name === clip);
      return found ? [[slot, found]] : [];
    })),
  }));
}

/** Which look a unit's skill has. */
export const lookOf = ({ skill }: Pick<UnitDef, "skill">): string => skill.look ?? skill.code;
