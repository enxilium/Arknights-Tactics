// Every colour has one job. The same values are CSS variables in play.css.
import type { Holder } from "@/lib/game/modules";
import type { Cost } from "@/lib/game/set";
import type { StatusKind } from "@/lib/game/status";

export const COLOR = {
  text: "#ffffff",
  ink: "#1c1c1c",
  paper: "#f3f3f2",
  night: "#141414",
  /** Actions and selection. */
  act: "#1793d1",
  /** The count of units while there is room for more. */
  count: "#a9e2ff",
  /** Enemies, losses and what cannot be afforded. */
  enemy: "#f0562b",
  /** Stars, critical hits and gold. */
  star: "#ffd91a",
  /** Allied health. */
  health: "#4fa8f2",
  sp: "#a3d13c",
  heal: "#8fe3a8",
  arts: "#c9a6ff",
  /** Whom a trait has marked. */
  mark: "#ff4f8b",
  /** How far a Mark of Empathy has grown. */
  empathy: "#ffd96b",
  /** What a trait gives its whole team: more damage, or less taken. */
  amp: "#ffa31a",
  guard: "#dfeaf5",
  /** Planted tiles. */
  soil: "#4c7a2e",
  /** Kazdel's Soul Furnace. */
  furnace: "#ff8a1f",
};

/** Lit and shaded metal for one, two and three stars. */
export const METAL: Record<number, readonly [string, string]> = {
  1: ["#f0a873", "#a65f38"],
  2: ["#e6f3fb", "#8b9fb0"],
  3: ["#ffe076", "#c98a1c"],
};

/** Parts of a health bar, each lit from above. */
export const BAR = {
  plate: "#0d0f12e6",
  solid: "#0d0f12",
  empty: ["#2b3037", "#1d2126"],
  health: ["#8fd0ff", "#3b93e6"],
  enemy: ["#ff8a5f", "#db4218"],
  shield: ["#ffffff", "#c9d3dd"],
  sp: ["#d2f26b", "#93c62c"],
  rounds: ["#ffc79a", "#e07a34"],
  notes: ["#f3c4ff", "#b65ada"],
  stun: ["#fff08a", "#ffd91a"],
  /** SP that someone needs only because Ursus reaves it. */
  reaved: ["#c23a52", "#7a1830"],
} as const;

/** What is on a unit in a fight, close to its look on the board but dark enough to read on paper. */
export const STATUS_COLOR: Record<StatusKind, string> = {
  despot: "#b3203f", reaved: "#5f8a12", burn: "#d2491a", stun: "#a07c00", slow: "#2368c4", armor: "#3a55b8", resist: "#7a3fc0",
  weak: "#4d6a96", fragile: "#5b4bd0", wound: "#8f1626", disarmed: "#b5651d", might: "#c4311f", guard: "#137f9e", haste: "#4b8a16", undying: "#a8790a",
};

/** The game's own rarity colours. */
export const COST_COLOR: Record<Cost, string> = {
  1: "#a7afb9",
  2: "#c3d84a",
  3: "#27b4f2",
  4: "#c9a1ea",
  5: "#ffa62b",
};

/** The stone on a shop card, from its darkest face to its brightest. */
export const GEM: Record<Exclude<Cost, 1>, readonly string[]> = {
  2: ["#5b6d0c", "#93ab22", "#c3d84a", "#dcef72", "#f7ffc4"],
  3: ["#07528c", "#0c84cb", "#27b4f2", "#7fd8ff", "#dcf6ff"],
  4: ["#5b2a99", "#9156d2", "#c08cf0", "#dfc3f8", "#f8efff"],
  5: ["#a94206", "#ee7a12", "#ffa62b", "#ffd078", "#fff3d6"],
};

/** The dark metal of the blades beside each stone, from the card's edge down. */
export const BLADE = ["#5b6470", "#2c323a", "#191d22"] as const;

/** The dark line between the pieces of a crest. */
export const SEAM = "#0b0c0f";

/** Marks who a module suits. Dark enough for white text. */
export const HOLDER_COLOR: Record<Holder, string> = {
  tank: "#2f7fc1",
  fighter: "#c94f24",
  assassin: "#b0305c",
  marksman: "#a87900",
  caster: "#7a52bd",
  carry: "#5c5c5c",
  healer: "#2b8a57",
};

/** Lit face, middle face and shaded face of each loot crystal. */
export const ORB_COLOR = {
  common: ["#ffffff", "#aab4bf", "#58626d"],
  rare: ["#d8f6ff", "#27b4f2", "#0b4a78"],
  epic: ["#fff3cc", "#ffb52e", "#8a4708"],
} as const;
