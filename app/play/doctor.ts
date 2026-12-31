// How a Doctor is drawn: one picture cut into a body and two shoes, which walk, breathe and turn.
import type { Place } from "@/lib/game/hex";
import type { Point } from "./camera";

export const PICTURE = "/doctor.png";
/** The picture's size, and its parts as left, top, right and bottom.*/
const SHEET = { wide: 212, tall: 333 };
const BODY = [0, 0, 212, 311] as const;
const SHOES = [[49, 308, 106, 333], [107, 308, 167, 333]] as const;
/** The black hem, stretched into the legs that show under the coat at each step, and how high they reach. */
const HEM = [64, 304, 92, 306] as const;
const HIP = 285;
/** What it stands on: between the shoes, and their soles. */
const SOLE = { x: 107, y: 331 };

/** Height in tiles. */
export const TALL = 0.95;
/** Steps a tile, and how high the body bounces, how high a foot lifts and how far it swings, in parts of its height. */
const STEPS = 1.6;
const BOUNCE = 0.05;
const LIFT = 0.075;
const SWING = 0.075;
/** Radians it rocks from foot to foot. */
const ROCK = 0.09;
/** Seconds to turn round, and to settle into standing. */
const TURN = 0.16;
const EASE = 0.12;
/** Seconds to draw back for a shot and to stand up again after it, to get over a hit, and that a hit lights it up. */
const WIND = 0.2;
const RECOVER = 0.35;
const STAGGER = 0.6;
const FLASH = 0.28;
/** Seconds a Doctor takes to come down onto a board, to leap off it, and to crouch for that or give as it lands. */
export const LANDS = 0.3;
export const LEAPS = 0.32;
const CROUCH = 0.1;
const GIVE = 0.24;
/** How high above the board it comes from and goes to, in tiles, and how much of its height it gives. */
const HIGH = 4.5;
const SQUASH = 0.16;

/** Whether a Doctor this many pixels tall, whose feet are at `foot`, hides a short line of text around a point. */
export const covers = (foot: Point, tall: number, { x, y }: Point): boolean => Math.abs(x - foot.x) < tall * 0.55 && y < foot.y && y > foot.y - tall * 1.08;

/** One part on screen: its corners from the top left round, and where they are in the picture from 0 to 1. */
export type Part = { corners: [Point, Point, Point, Point]; cut: readonly [left: number, top: number, right: number, bottom: number] };

export class Gait {
  private at: Place | null = null;
  /** Steps taken. */
  private steps = 0;
  /** 1 while walking and 0 while standing. */
  private pace = 0;
  /** 1 looks left, as the picture does, and -1 right. */
  private way: 1 | -1 = -1;
  private turned = -1;
  seen = true;
  /** Radians it leans to the right, and tiles it is pushed there, by a shot it fires or takes. */
  lean = 0;
  push = 0;
  /** How brightly it is lit by a hit, from 0 to 1. */
  flash = 0;
  /** Tiles above the floor, and how far it is pressed together, from 0 to 1. */
  lift = 0;
  private pressed = 0;

  /** Comes down onto the board. Seconds count from when it was first sent there. */
  arrive(since: number): void {
    const part = Math.min(1, since / LANDS);
    this.lift = HIGH * (1 - part * part);
    const landed = (since - LANDS) / GIVE;
    this.pressed = landed > 0 && landed < 1 ? Math.sin(Math.PI * Math.sqrt(landed)) : 0;
  }

  /** Leaps off the board. */
  leave(since: number): void {
    const part = Math.max(0, since - CROUCH) / (LEAPS - CROUCH);
    this.lift = HIGH * part * part;
    this.pressed = part ? 0 : Math.sin((Math.PI / 2) * Math.min(1, since / CROUCH));
  }

  /** Fires a shot this way, 1 being right, or takes one that flies that way. Seconds count from the moment it happens. */
  shoot(way: number, since: number): void {
    this.way = way > 0 ? -1 : 1;
    // It leans back, then throws itself forward.
    const back = Math.sin(Math.PI * Math.min(1, Math.max(0, 1 + since / WIND)));
    const on = since > 0 ? 1 - Math.min(1, since / RECOVER) : 0;
    this.lean = way * (on * 0.24 - back * 0.16);
    this.push = way * (on * 0.1 - back * 0.05);
  }

  hit(way: number, since: number): void {
    const part = Math.min(1, since / STAGGER);
    const thrown = Math.sin(Math.PI * Math.sqrt(part));
    this.lean = way * thrown * 0.42;
    this.push = way * thrown * 0.3;
    this.flash = Math.max(0, 1 - since / FLASH);
  }

  /** Watches where the Doctor is on screen, in tiles. */
  follow(at: Place, delta: number): void {
    const [dx, dy] = this.at ? [at.x - this.at.x, at.y - this.at.y] : [0, 0];
    this.at = at;
    const far = Math.hypot(dx, dy);
    // Anything longer is a change of scene.
    const walking = far > 1e-4 && far < 1;
    if (walking) this.steps += far * STEPS;
    if (walking && Math.abs(dx) > far * 0.2) this.way = dx < 0 ? 1 : -1;
    const ease = (from: number, to: number, time: number) => from + Math.min(Math.max(to - from, -delta / time), delta / time);
    this.pace = ease(this.pace, walking ? 1 : 0, EASE);
    this.turned = ease(this.turned, this.way, TURN / 2);
  }

  /** The parts from back to front, standing at a point on screen this many pixels tall. */
  parts(foot: Point, tall: number, now: number): Part[] {
    const scale = tall / SHEET.tall;
    const { pace, lean } = this;
    const pushed = (this.push * tall) / TALL;
    const stride = Math.sin(this.steps * Math.PI);
    const width = this.turned || 0.01;
    const [thin, wide] = [1 - this.pressed * SQUASH, 1 + this.pressed * SQUASH];
    const ground = foot.y - (this.lift * tall) / TALL;
    const breath = 1 + Math.sin(now * 2.2) * 0.012 * (1 - pace);
    /** `area` is where a part goes, if that is not where it was cut from. */
    const part = (cut: readonly number[], shift: Point, angle = 0, stretch = 1, area = cut): Part => {
      const [sin, cos] = [Math.sin(angle + lean), Math.cos(angle + lean)];
      const corner = (x: number, y: number): Point => {
        const [px, py] = [(x - SOLE.x) * scale * wide, (y - SOLE.y) * scale * stretch * thin];
        return { x: foot.x + (px * cos - py * sin) * width + shift.x + pushed, y: ground + px * sin + py * cos + shift.y };
      };
      const [left, top, right, bottom] = area;
      return {
        corners: [corner(left, top), corner(right, top), corner(right, bottom), corner(left, bottom)],
        cut: [cut[0] / SHEET.wide, cut[1] / SHEET.tall, cut[2] / SHEET.wide, cut[3] / SHEET.tall],
      };
    };
    const feet = SHOES.flatMap((shoe, index) => {
      const phase = (this.steps + index) * Math.PI;
      // A lifted foot swings forward, and one on the ground stays behind.
      const shift = { x: Math.cos(phase) * SWING * tall * pace * width, y: -Math.max(0, Math.sin(phase)) * LIFT * tall * pace };
      const middle = (shoe[0] + shoe[2]) / 2;
      return [part(HEM, shift, 0, 1, [middle - 14, HIP, middle + 14, shoe[1] + 4]), part(shoe, shift)];
    });
    return [...feet, part(BODY, { x: 0, y: -Math.abs(stride) * BOUNCE * tall * pace }, stride * ROCK * pace, breath)];
  }
}
