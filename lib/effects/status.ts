// What is on someone in a fight looks the same whoever put it there. The game's own art for each kind is
// imported into one pack, which belongs to no unit. Without it, our own rings pulse in the same colours.
import type { Ailment, Boost } from "../game/status.ts";
import type { Quad } from "./data.ts";
import type { Recipe } from "./recipes.ts";

/** The name of the pack, where a unit's would be. */
export const STATUS_PACK = "status";

/** What stays for as long as it is on someone. */
export type Lasting = Exclude<Ailment, "despot" | "reaved"> | "frozen" | "undying";
/** What flares up once, as it comes or grows. A glow on everyone for a whole fight would hide who has just been helped. */
export type Flare = Exclude<Boost, "undying"> | "shield" | "aid" | "finish";

type Look = {
  effect: string;
  /** Of our own ring, in its place. */
  tint: Quad;
  /** Its size, and how far above the floor it is, in tiles. The game's own place for it unless given. */
  scale?: number;
  height?: number;
  /** Lights up the game's own art, which was made for a brighter floor. */
  lit?: number;
  /** It is a symbol on the floor, so several stand in a row in front of the feet instead of on top of each other. */
  mark?: true;
};

export const LASTING: Record<Lasting, Look> = {
  burn: { effect: "buff_burn", tint: [1, 0.42, 0.12, 1] },
  stun: { effect: "buff_stun", tint: [1, 0.92, 0.45, 1], height: 0.92, scale: 0.8 },
  frozen: { effect: "buff_frozen", tint: [0.6, 0.85, 1, 1] },
  slow: { effect: "common_slow_01", tint: [0.35, 0.65, 1, 1], mark: true },
  armor: { effect: "buff_defdown", tint: [0.35, 0.5, 0.95, 1], mark: true, scale: 1.7, lit: 2.4 },
  resist: { effect: "buff_magic_resistance_down", tint: [0.7, 0.4, 1, 1], mark: true, scale: 1.7, lit: 2.2 },
  weak: { effect: "buff_weak", tint: [0.45, 0.6, 0.9, 1], mark: true, scale: 1.5, lit: 2.4 },
  fragile: { effect: "buff_ fragile_01", tint: [0.5, 0.45, 1, 1], scale: 1.3, lit: 2 },
  wound: { effect: "buff_poison", tint: [0.35, 0.8, 0.3, 1] },
  disarmed: { effect: "common_disarm_icon", tint: [1, 0.6, 0.2, 1], mark: true, scale: 1.3, lit: 3 },
  undying: { effect: "common_immortal_01", tint: [1, 0.85, 0.35, 1] },
};

export const FLARES: Record<Flare, Look & { /** Seconds until it goes. */ time: number }> = {
  might: { effect: "buff_atkup", tint: [1, 0.3, 0.2, 1], time: 0.9 },
  guard: { effect: "buff_defup", tint: [0.4, 0.85, 1, 1], time: 0.9 },
  haste: { effect: "common_speedup_01", tint: [0.7, 1, 0.3, 1], time: 0.9 },
  shield: { effect: "common_shield_01", tint: [1, 1, 1, 1], time: 0.8 },
  aid: { effect: "common_ignite_support", tint: [0.35, 1, 0.5, 1], time: 1.4 },
  finish: { effect: "common_darkdamage_hit", tint: [0.7, 0.2, 1, 1], time: 1 },
};

/** What to import for the pack. */
export const STATUS_RECIPE: Recipe = {
  attack: { hit: [...new Set([...Object.values(LASTING), ...Object.values(FLARES)].map(({ effect }) => effect))] },
};
