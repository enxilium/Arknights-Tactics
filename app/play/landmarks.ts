// What stands on the platform for an origin that gathers something over the match: Ursus's chest of loot, Karlan's Tear
// on its ice and the stone where Kazimierz plants its arms. This file says what each consists of at any count, and where
// it stands. props.ts draws them and moves them from one form to the next.
import { cornersOf, CORNERS, type Corner, type Gatherer } from "../../lib/game/corners.ts";
import { ROWS } from "../../lib/game/hex.ts";
import { SHARDS } from "../../lib/game/rules.ts";
import { tallyOf, type Gathered, type Tally } from "../../lib/game/tally.ts";
import { chestAt, CHESTS } from "../../lib/game/ursus.ts";
import type { PropPart } from "../../lib/prop-art.ts";
import type { Camera, Point } from "./camera.ts";
import { inside } from "./savings.ts";

/** `by` is whose it is, and `won` how many rewards there have been, for an origin that counts them. */
export type Landmark = { kind: Gatherer; by: number; rival: boolean; corner: Corner; tally: Tally; won: number };

/** One for each origin that gathers something and is active. */
export function landmarksOf(player: Gathered, by: number, rival: boolean): Landmark[] {
  return cornersOf(player.board.flatMap((unit) => unit ?? [])).flatMap(({ kind, corner }) => {
    const tally = tallyOf(player, kind);
    return tally ? [{ kind, by, rival, corner, tally, won: kind === "ursus" ? player.chests : kind === "karlan" ? player.milestone : 0 }] : [];
  });
}

// ---- Where ---------------------------------------------------------------------

type View = Pick<Camera, "project" | "depth" | "tile" | "width">;
/** Where the foot of one is, and how large a tile is there. Its count must not reach past `rim`, where the coins stand. */
export type Site = Point & { size: number; rim: number };

/** Tiles from the middle to the outermost tile that one may stand beside, and how much room it likes to have there. */
const BESIDE = 3.28;
const ROOM = 0.94;
/** How many rows farther back the coins are that its count is level with. */
const ABOVE = 1.6;

/** The opponent's stand as they see them, turned half a circle. `coins` is whether the stands for interest lie beside the platform. */
export function siteOf(camera: View, { corner, rival }: Pick<Landmark, "corner" | "rival">, coins = true): Site {
  const { x, y } = CORNERS[corner];
  const [side, row] = rival ? [-Math.sign(x), ROWS - 1 - y] : [Math.sign(x), y];
  // In a narrow window the coins stand closer to the middle, and leave less room.
  const room = coins ? Math.max(ROOM / 2, Math.min(ROOM, inside(camera) - BESIDE)) : ROOM;
  const place = { x: side * Math.min(Math.abs(x), BESIDE + room / 2), y: row };
  const rim = coins ? camera.project({ x: side * inside(camera), y: row - ABOVE }).x : side * Infinity;
  return { ...camera.project(place), size: camera.tile * camera.depth(row) * Math.max(0.7, Math.min(1, room / ROOM)), rim };
}

/** Each with its place. The farthest comes first, since what is nearer is drawn over it. */
export const sitesFor = (camera: View, landmarks: readonly Landmark[], coins = true): { landmark: Landmark; at: Site }[] =>
  landmarks.map((landmark) => ({ landmark, at: siteOf(camera, landmark, coins) })).sort((a, b) => a.at.y - b.at.y);

// ---- What ----------------------------------------------------------------------

/** One picture. Everything counts in tiles from the foot of the whole, and up is positive. */
export type Piece = {
  /** Stays the same while the piece does, whatever picture it has. */
  id: string;
  part: PropPart;
  x: number;
  y: number;
  high: number;
  /** In radians, around its own foot. */
  turn?: number;
  flip?: boolean;
  /** The light it gives off. */
  glow?: string;
};
/** From back to front, with half the width of the shadow and where the count goes. */
export type Stage = { pieces: Piece[]; shade: number; head: number };

/** How far along the way to the next reward, from the one before. */
export function partOf({ kind, tally: { have, need }, won }: Pick<Landmark, "kind" | "tally" | "won">): number {
  if (need === undefined) return 0;
  const from = !won ? 0 : kind === "ursus" ? chestAt(won - 1).need : kind === "karlan" ? SHARDS[won - 1].need : 0;
  return Math.max(0, Math.min(1, (have - from) / (need - from)));
}

/** How far along a chest stands ajar. */
const AJAR = 0.7;
/** The counts at which each gets something new. */
export const STEPS: Record<Gatherer, readonly number[]> = {
  ursus: CHESTS.map(({ need }) => need),
  karlan: SHARDS.map(({ need }) => need),
  kazimierz: [100, 250, 500, 750, 1000],
};
const passed = (steps: readonly number[], have: number): number => steps.filter((step) => have >= step).length;

/** Whether one is about to pay out: a chest that will not stay shut, or a Tear whose shards can be cashed in. */
export function restless(landmark: Pick<Landmark, "kind" | "tally" | "won">): boolean {
  const { kind, tally: { have, need } } = landmark;
  if (kind === "ursus") return partOf(landmark) > AJAR;
  return kind === "karlan" && need !== undefined && have >= need;
}

function ursus(landmark: Landmark): Stage {
  const { won } = landmark;
  const large = won > 2;
  const ajar = restless(landmark);
  const pieces: Piece[] = [];
  if (won > 3) pieces.push({ id: "bars-left", part: "bars", x: -0.4, y: 0.1, high: 0.26 });
  if (won > 4) pieces.push({ id: "bars-right", part: "bars", x: 0.42, y: 0.1, high: 0.3 });
  pieces.push({ id: "chest", part: large ? (ajar ? "tuskAjar" : "tusk") : ajar ? "snowAjar" : "snow", x: 0, y: 0, high: large ? (ajar ? 0.8 : 0.78) : ajar ? 0.58 : 0.56 });
  const piles: Omit<Piece, "id">[][] = [
    [{ part: "goldFlat", x: 0.26, y: -0.04, high: 0.1 }],
    [{ part: "goldSmall", x: 0.34, y: -0.05, high: 0.17 }],
    [{ part: "goldFlat", x: -0.3, y: -0.04, high: 0.11 }],
    [{ part: "goldSmall", x: -0.4, y: -0.06, high: 0.2 }, { part: "goldFlat", x: -0.2, y: -0.09, high: 0.11 }],
    [{ part: "goldSmall", x: 0.42, y: -0.07, high: 0.26 }, { part: "goldFlat", x: 0.14, y: -0.11, high: 0.13 }],
  ];
  piles.slice(0, won).forEach((heaps, chest) => heaps.forEach((heap, index) => pieces.push({ id: `pile-${chest}-${index}`, ...heap })));
  return { pieces, shade: large ? 0.5 : 0.38, head: large ? 1 : 0.76 };
}

/** How far the ice under a Tear has grown: once for each milestone passed up, and once more when the last one is reached. */
export const iceOf = ({ won, tally: { have, need } }: Pick<Landmark, "tally" | "won">): number =>
  Math.min(SHARDS.length, won + Number(won === SHARDS.length - 1 && need !== undefined && have >= need));

function karlan(landmark: Landmark): Stage {
  const won = iceOf(landmark);
  const seat = [0, 0.1, 0.2, 0.32, 0.44, 0.56][won];
  const pieces: Piece[] = [];
  if (won > 2) pieces.push({ id: "ice-3", part: "ice", x: -0.22, y: 0.1, high: 0.4, flip: true });
  if (won > 3) pieces.push({ id: "ice-4", part: "ice", x: 0.22, y: 0.1, high: 0.54 });
  if (won > 4) pieces.push({ id: "ice-5", part: "ice", x: -0.16, y: 0.12, high: 0.72, flip: true });
  if (won) pieces.push({ id: "ice-1", part: "ice", x: 0.02, y: 0.03, high: [0, 0.22, 0.32, 0.44, 0.54, 0.64][won], flip: won % 2 === 0 });
  pieces.push({ id: "tear", part: "tear", x: 0, y: seat, high: 0.56 });
  if (won > 1) pieces.push({ id: "ice-2", part: "ice", x: -0.16, y: -0.03, high: 0.3, flip: true });
  if (won > 3) pieces.push({ id: "ice-6", part: "ice", x: 0.2, y: -0.06, high: 0.36 });
  return { pieces, shade: 0.22 + 0.055 * won, head: seat + 0.76 };
}

function kazimierz({ tally: { have } }: Landmark): Stage {
  const step = passed(STEPS.kazimierz, have);
  const pieces: Piece[] = [];
  if (step) pieces.push({ id: "lance-left", part: "lance", x: -0.1, y: 0.08, high: 1.02, turn: 0.02 });
  if (step > 3) pieces.push({ id: "lance-right", part: "lance", x: 0.1, y: 0.08, high: 1.02, turn: -0.02, flip: true });
  if (step > 1) pieces.push({ id: "flag-left", part: "flag", x: -0.26, y: 0.4, high: 0.38, turn: -0.12 });
  if (step > 3) pieces.push({ id: "flag-right", part: "flag", x: 0.26, y: 0.4, high: 0.38, turn: 0.12, flip: true });
  pieces.push(step > 4 ? { id: "stone", part: "sword", x: 0, y: 0, high: 1.2, glow: "#ffe9a8" } : { id: "stone", part: "rock", x: 0, y: 0, high: 0.4 });
  if (step > 2) pieces.push(step > 4 ? { id: "helm", part: "helm", x: 0.27, y: -0.05, high: 0.36 } : { id: "helm", part: "helm", x: 0, y: 0.14, high: 0.36 });
  return { pieces, shade: 0.33, head: step > 4 ? 1.32 : step ? 1.14 : 0.56 };
}

const STAGES: Record<Gatherer, (landmark: Landmark) => Stage> = { ursus, karlan, kazimierz };
export const stageOf = (landmark: Landmark): Stage => STAGES[landmark.kind](landmark);

export const countOf = ({ tally: { have, need } }: Landmark): string => (need === undefined ? `${have}` : `${have} / ${need}`);

/** Its name, and what brings more. Stats go in brackets, as in the text of a trait. */
export const ABOUT: Record<Gatherer, { name: string; text: (landmark: Landmark) => string }> = {
  ursus: { name: "Ursus War Chest", text: () => "Take down the Despot, the enemy with the highest max [health], to gain Infamy." },
  karlan: { name: "Karlan Silver Tear", text: () => "Lose to players or defeat enemies with Karlan units to gain Silver Shards. Cash out or double down at each breakpoint." },
  kazimierz: {
    name: "Kazimierz Victory Stone",
    // Only enough knights have a breakpoint, and they gain it in another way.
    text: ({ tally: { need } }) => need === undefined
      ? "Every death in a player combat grants [glory]. It strengthens Kazimierz units."
      : "Win player combats to increase your [glory].",
  },
};
