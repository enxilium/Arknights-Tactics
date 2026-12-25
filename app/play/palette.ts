// Every colour has one job. The same values are CSS variables in play.css.
import type { Cost } from "@/lib/game/set";

export const COLOR = {
  text: "#f3f6ef",
  accent: "#3ecfe0",
  gold: "#f4b93b",
  health: "#5fd07a",
  enemy: "#f0604d",
  mana: "#4c9ff5",
  arts: "#c39bff",
  star: "#dfeaf2",
  shadow: "#070d13",
  barBack: "#0a1118",
  platformFar: "#22394a",
  platformNear: "#2d4a5c",
  platformEdge: "#152633",
  tileOwn: "#3a6076",
  tileOwnLine: "#5b8ba3",
  tileFar: "#38434f",
  tileFarLine: "#56626f",
  bench: "#1d3343",
  benchLine: "#40657a",
  drop: "#3ecfe024",
  dropOver: "#3ecfe08c",
};

export const COST_COLOR: Record<Cost, string> = {
  1: "#93a7b5",
  2: "#46b26f",
  3: "#4a8fe7",
  4: "#b365e3",
  5: "#eda62f",
};

/** Highlight, body and shade of each loot orb. */
export const ORB_COLOR = {
  common: ["#ffffff", "#a9bcca", "#4a5e6d"],
  rare: ["#e0fbff", "#35b5e6", "#0d4a78"],
  epic: ["#fff6d8", "#f4b02e", "#8a4a08"],
} as const;
