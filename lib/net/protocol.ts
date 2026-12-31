// What browsers and the match server say to each other. Nothing here knows about sockets.
import type { FightSetup, Side } from "../game/combat.ts";
import type { Doctor } from "../game/doctors.ts";
import type { Carousel, Phase, Player, Spot } from "../game/game.ts";
import type { Place } from "../game/hex.ts";
import type { Item } from "../game/items.ts";

export const MAX_PEOPLE = 8;
/** How far behind the server fights are shown, in seconds, so that what happens in them arrives in time. */
export const LAG = 0.25;
const NAME_LENGTH = 16;
const MAX_TEXT = 2048;
/** No vowels, so that a code never spells a word. */
const LETTERS = "BCDFGHJKLMNPQRSTVWXZ";

/** One of the player's actions: the method of Game that it is, and what follows the player there. */
export type Act =
  | ["buy", number, Spot?]
  | ["reroll" | "buyXp" | "toggleLock"]
  | ["trade", number]
  | ["move", Spot, Spot]
  | ["sell" | "strip", Spot]
  | ["equip", number, Spot, number?]
  | ["join", number, number]
  | ["takeForm" | "choose", number, string]
  | ["rerollCard", number, number]
  | ["steer", Place | { option: number }]
  | ["visit", number];

export type ToServer =
  /** The key is a browser's secret. Whoever has it gets its seat back. */
  | { t: "join"; name: string; key: string }
  | { t: "start" }
  | { t: "act"; act: Act }
  /** Shows that someone is still there. */
  | { t: "ping" };

export type Lobby = {
  code: string;
  people: { name: string; here: boolean }[];
  /** Places in `people`. */
  you: number;
  host: number;
  /** Whether a match is on that people are still in. */
  playing: boolean;
};

export type Refusal = "missing" | "full" | "elsewhere" | "closed";

export type ToClient =
  | ({ t: "lobby" } & Lobby)
  | { t: "refused"; why: Refusal }
  | ({ t: "match" } & Patch);

/** An item given in a fight. It counts from the step after `step`. */
export type Gear = { match: number; step: number; fighter: number; items: Item[] };
export type WireMatch = { home: number; away: number | null; ghost: boolean; setup: FightSetup };
export type Ending = { match: number; damage: [number, number]; endedAt: number; winner: Side | null };

/** What changed in a match. Whatever is missing is as it was. */
export type Patch = {
  /** Seconds the match has run on the server. */
  at: number;
  /** Set when this is all there is to know, which starts a browser's copy afresh. */
  seat?: number;
  /** Which match of the lobby it is. Comes with the seat. */
  game?: number;
  clock?: { stage: number; round: number; phase: Phase; ends: number; total: number; champion: number | null };
  players?: Record<number, Partial<Player>>;
  doctors?: Record<number, Pick<Doctor, "at" | "goal" | "host">>;
  carousel?: Carousel | null;
  /** The fights of a round, when they began, and everyone's health then. */
  fights?: { began: number; matches: WireMatch[]; entered: [number, number][] };
  gear?: Gear[];
  endings?: Ending[];
};

// ---- Reading ------------------------------------------------------------------

type Check = (value: unknown) => boolean;
const record = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const whole: Check = (value) => Number.isSafeInteger(value) && (value as number) >= 0;
const text: Check = (value) => typeof value === "string" && value.length <= 64;
const spot: Check = (value) => record(value) && (value.area === "board" || value.area === "bench") && whole(value.index);
const goal: Check = (value) => record(value) && ("option" in value ? whole(value.option) : Number.isFinite(value.x) && Number.isFinite(value.y));

/** What follows each action's name. The last one of `buy` and of `equip` may be left out. */
const SHORTER = new Set(["buy", "equip"]);
const ACTS = new Map<string, Check[]>([
  ["buy", [whole, spot]],
  ["reroll", []],
  ["buyXp", []],
  ["toggleLock", []],
  ["trade", [whole]],
  ["move", [spot, spot]],
  ["sell", [spot]],
  ["strip", [spot]],
  ["equip", [whole, spot, whole]],
  ["join", [whole, whole]],
  ["takeForm", [whole, text]],
  ["choose", [whole, text]],
  ["rerollCard", [whole, whole]],
  ["steer", [goal]],
  ["visit", [whole]],
]);

function isAct(value: unknown): value is Act {
  if (!Array.isArray(value)) return false;
  const [name, ...rest] = value;
  const checks = ACTS.get(name);
  if (!checks || rest.length > checks.length || rest.length < checks.length - (SHORTER.has(name) ? 1 : 0)) return false;
  return rest.every((one, index) => checks[index](one));
}

/** Reads what a browser sent. Null when it is not something a browser may say. */
export function readMessage(sent: string): ToServer | null {
  if (sent.length > MAX_TEXT) return null;
  let value: unknown;
  try {
    value = JSON.parse(sent);
  } catch {
    return null;
  }
  if (!record(value)) return null;
  const { t, name, key, act } = value;
  if (t === "start" || t === "ping") return { t };
  if (t === "act" && isAct(act)) return { t, act };
  if (t === "join" && typeof name === "string" && typeof key === "string" && /^[\w-]{16,64}$/.test(key)) return { t, name: cleanName(name), key };
  return null;
}

export function cleanName(name: string): string {
  const tidy = name.replace(/[\p{Cf}\p{Cs}]|(?!\s)\p{Cc}/gu, "").replace(/\s+/g, " ").trim();
  return [...tidy].slice(0, NAME_LENGTH).join("").trim() || "Doctor";
}

export const newCode = (random: () => number): string => Array.from({ length: 4 }, () => LETTERS[Math.floor(random() * LETTERS.length)]).join("");

/** The code someone typed. Null when it cannot be one. */
export function readCode(typed: string): string | null {
  const code = typed.trim().toUpperCase();
  return code.length === 4 && [...code].every((letter) => LETTERS.includes(letter)) ? code : null;
}
