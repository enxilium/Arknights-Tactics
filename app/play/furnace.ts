// Draws Kazdel's Soul Furnace on its tile: a pit of embers inside an iron rim.
import type { Fight } from "../../lib/game/combat.ts";
import type { OwnedUnit } from "../../lib/game/game.ts";
import { toArena, type Hex } from "../../lib/game/hex.ts";
import { FURNACE } from "../../lib/game/kazdel.ts";
import { activeTrait } from "../../lib/game/traits.ts";
import type { Point } from "./camera.ts";
import { COLOR } from "./palette.ts";

/** Where furnaces show, and whether each has someone to burn. */
export type Furnace = { hex: Hex; lit: boolean };

/** The viewed player's while planning. In a fight, only those that were fed. */
export function furnaces(board: (OwnedUnit | null)[], fight: Fight | null): Furnace[] {
  if (fight) return fight.fighters.filter(({ sacrificed }) => sacrificed).map(({ side, tile }) => ({ hex: toArena(tile, side), lit: true }));
  const fielded = board.flatMap((unit) => unit ?? []);
  return activeTrait(fielded, "kazdel") ? [{ hex: toArena(FURNACE, 0), lit: board[FURNACE] !== null && fielded.length > 1 }] : [];
}

type Floor = {
  /** Traces a tile's outline at a share of its size. */
  path(at: Point, size: number): void;
  project(point: Point): Point;
  /** A tile's width on screen. */
  tile: number;
  now: number;
};

export function drawFurnace(context: CanvasRenderingContext2D, at: Point, lit: boolean, { path, project, tile, now }: Floor): void {
  const centre = project(at);
  const breath = lit ? 0.85 + Math.sin(now * 3) * 0.15 : 0.45;
  path(at, 0.9);
  context.globalAlpha = 0.85;
  context.fillStyle = COLOR.ink;
  context.fill();
  const glow = context.createRadialGradient(centre.x, centre.y, 0, centre.x, centre.y, tile * 0.45);
  glow.addColorStop(0, COLOR.furnace);
  glow.addColorStop(1, `${COLOR.furnace}00`);
  path(at, 0.66);
  context.globalAlpha = breath;
  context.fillStyle = glow;
  context.fill();
  context.globalAlpha = 1;
  context.strokeStyle = context.fillStyle = COLOR.furnace;
  context.lineWidth = lit ? 3 : 2;
  path(at, 0.9);
  context.stroke();
  // A fang on each side of the rim points at whoever is to be burnt.
  for (let side = 0; side < 6; side++) {
    const angle = (side * Math.PI) / 3;
    const point = (reach: number, turn: number) => project({ x: at.x + Math.cos(angle + turn) * reach, y: at.y + (Math.sin(angle + turn) * reach) / 0.866 });
    const [left, tip, right] = [point(0.42, -0.2), point(lit ? 0.24 : 0.31, 0), point(0.42, 0.2)];
    context.beginPath();
    context.moveTo(left.x, left.y);
    context.lineTo(tip.x, tip.y);
    context.lineTo(right.x, right.y);
    context.fill();
  }
}
