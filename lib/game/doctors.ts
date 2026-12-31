// The Doctor each player walks around the board: where it may go, and what it meets there.
// Everyone's place is told as that player sees it, with their own half at the near side.
import { COLS, placeOf, ROW_GAP, ROWS, type Hex, type Place } from "./hex.ts";
import * as R from "./rules.ts";

export type Doctor = {
  at: Place;
  /** Where it is walking, or the carousel unit it is after. */
  goal: Place | { option: number } | null;
  /** Whose board it is visiting, or null on its own. Its place is told as whoever lives there sees it. */
  host: number | null;
  /** Seconds until a bot's Doctor next goes for a stroll. */
  rest: number;
};

const CENTRE: Place = { x: (COLS - 0.5) / 2, y: ((ROWS - 1) / 2) * ROW_GAP };
/** The platform in tiles from the middle of the board. stage.ts paints it in rows. */
export const PLATFORM = { side: 4.3, far: -0.95, front: 7.75 };
/** How far feet stay from its edge. */
const MARGIN = 0.25;
/** Beside the near row, where nobody is fielded. */
export const HOME: Place = { x: -0.5, y: (ROWS - 1) * ROW_GAP };

/** The carousel's ring of units, and the wider one where players wait. It is a little flat, as it is drawn. */
export const RING = { x: CENTRE.x, y: 3.4 * ROW_GAP, units: 2.15, waiting: 3.75, turn: 0.28 };

/** Seconds after a fight ends until the winner's Doctor lets go of a shot, and until it hits the loser's. */
export const SHOT = { leaves: 0.2, lands: 0.75 };

const gap = (a: Place, b: Place) => Math.hypot(a.x - b.x, a.y - b.y);

export const newDoctor = (): Doctor => ({ at: { ...HOME }, goal: null, host: null, rest: 3 });

export function sendHome(doctor: Doctor, home: Place = HOME): void {
  doctor.at = { ...home };
  doctor.goal = null;
  doctor.host = null;
}

/** The nearest place on the platform. */
export function onPlatform({ x, y }: Place): Place {
  const side = PLATFORM.side - MARGIN;
  return {
    x: Math.min(CENTRE.x + side, Math.max(CENTRE.x - side, x)),
    y: Math.min((PLATFORM.front - MARGIN) * ROW_GAP, Math.max((PLATFORM.far + MARGIN) * ROW_GAP, y)),
  };
}

/** The same place as the player across the board sees it. */
export const across = ({ x, y }: Place): Place => ({ x: CENTRE.x * 2 - x, y: CENTRE.y * 2 - y });

/** Takes a Doctor closer to a place. True once it is there. */
export function approach(doctor: Doctor, to: Place, seconds: number): boolean {
  const left = gap(doctor.at, to);
  const step = R.WALK_SPEED * seconds;
  if (left <= step) {
    doctor.at = { ...to };
    return true;
  }
  doctor.at = { x: doctor.at.x + ((to.x - doctor.at.x) / left) * step, y: doctor.at.y + ((to.y - doctor.at.y) / left) * step };
  return false;
}

export const touches = ({ at }: Doctor, place: Place, reach: number): boolean => gap(at, place) <= reach;

/** The one closest to a Doctor. */
export function nearest<T extends { hex: Hex }>({ at }: Doctor, things: T[]): T | null {
  return things.reduce<T | null>((best, one) => (best && gap(at, placeOf(best.hex)) <= gap(at, placeOf(one.hex)) ? best : one), null);
}

const onRing = (angle: number, radius: number): Place => ({
  x: RING.x + Math.cos(angle) * radius,
  y: RING.y + Math.sin(angle) * radius * ROW_GAP,
});

/** Where a unit is after the ring has turned for some seconds, and its angle. */
export function ringPlace(index: number, count: number, seconds: number): Place & { angle: number } {
  const angle = (index / count) * Math.PI * 2 + seconds * RING.turn;
  return { ...onRing(angle, RING.units), angle };
}

/** Where a player waits to be let go. The first stands nearest the viewer. */
export const waitingPlace = (index: number, count: number): Place => onRing((index / count + 0.25) * Math.PI * 2, RING.waiting);
