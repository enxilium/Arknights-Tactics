// Every colour has one job. The same values are CSS variables in play.css.
import type { Cost } from "@/lib/game/set";

export const COLOR = {
  text: "#ffffff",
  ink: "#0b0d10",
  /** Actions and selection. */
  act: "#00b0f0",
  /** Money and warnings. */
  gold: "#ffd21f",
  /** Enemies and losses. */
  enemy: "#ff5b38",
  /** Allied health. */
  health: "#8fdcff",
  mana: "#b4e04a",
  heal: "#7ff0b0",
  arts: "#cfa8ff",
  star: "#e8edf2",
};

/** The game's own rarity colours. */
export const COST_COLOR: Record<Cost, string> = {
  1: "#a7afb9",
  2: "#c3d84a",
  3: "#27b4f2",
  4: "#c9a1ea",
  5: "#ffa62b",
};

/** Lit face, middle face and shaded face of each loot crystal. */
export const ORB_COLOR = {
  common: ["#ffffff", "#aab4bf", "#58626d"],
  rare: ["#d8f6ff", "#27b4f2", "#0b4a78"],
  epic: ["#fff3cc", "#ffb52e", "#8a4708"],
} as const;
