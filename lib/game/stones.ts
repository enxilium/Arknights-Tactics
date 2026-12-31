// The two stones that Wang brings. To their player a stone is a unit with a tile, moved like any other, which can
// also stand on the enemy's half. It is nothing else a unit is: it has no place in the team, holds nothing and does
// not fight. So stones are kept beside the board, and `Game.unitAt` never finds one.
import type { Fighter } from "./combat.ts";
import type { Game, OwnedUnit, Player, Spot } from "./game.ts";
import { arenaAt, BOARD_SIZE, distance, farHalf, type Hex } from "./hex.ts";
import { percent } from "./skills/kit.ts";
import type { TraitCode } from "./trait-kit.ts";

export type StoneId = "white-stone" | "black-stone";
export type Stone = OwnedUnit & { id: StoneId; /** Its place, which may be on the enemy's half. */ tile: number };

/** Where they lie at first: in the middle of the player's second row, and of the enemy's front row. */
export const STONE_HOME: Record<StoneId, number> = { "white-stone": 10, "black-stone": BOARD_SIZE + 3 };
/** How far from it a stone is felt. */
const REACH = 1;

/** What stones lie on, in a match or in the playground. */
type Ground = Pick<Player, "board" | "bench" | "stones">;

export const newStones = (uid: () => number): Stone[] =>
  (Object.keys(STONE_HOME) as StoneId[]).map((id) => ({ uid: uid(), id, star: 1, items: [], tile: STONE_HOME[id] }));

/** A stone as whoever watches counts its tile: their own half first, and then the other one. */
export type Laid = { uid: number; black: boolean; tile: number; /** Whether it is the other player's. */ enemy: boolean };
export const laid = ({ uid, id, tile }: Stone, enemy: boolean): Laid =>
  ({ uid, black: id === "black-stone", tile: enemy ? (tile + BOARD_SIZE) % (2 * BOARD_SIZE) : tile, enemy });

const apart = (a: number, b: number) => distance(arenaAt(a, 0), arenaAt(b, 0));
/** The player's own tiles without a unit or another stone, nearest first. */
const freeNear = ({ board, stones }: Ground, stone: Stone): number[] =>
  board.flatMap((unit, tile) => (unit || stones.some((other) => other !== stone && other.tile === tile) ? [] : [tile]))
    .sort((a, b) => apart(a, stone.tile) - apart(b, stone.tile));

/** Moves stones off tiles that a unit or the other stone has taken. */
export function settleStones(player: Ground): void {
  const { board, stones } = player;
  stones.forEach((stone, index) => {
    if ((farHalf(stone.tile) || !board[stone.tile]) && !stones.slice(0, index).some(({ tile }) => tile === stone.tile)) return;
    stone.tile = freeNear(player, stone)[0] ?? stone.tile;
  });
}

/** Whether a stone may go from one tile to another. From the enemy's half it cannot trade places with a unit, which has to stay on its own. */
export const stoneFits = (board: Ground["board"], from: number, to: number): boolean =>
  Number.isInteger(to) && to >= 0 && to < 2 * BOARD_SIZE && to !== from && !(farHalf(from) && board[to]);

/** Moves whatever stands in one place to another, and what was there back in return. `stones` are those in play. */
export function trade(player: Ground, stones: Stone[], from: Spot, to: Spot): void {
  const at = (spot: Spot) => stones.find(({ tile }) => spot.area === "board" && tile === spot.index);
  const [stone, met] = [at(from), at(to)];
  const [unit, other] = [player[from.area][from.index] ?? null, player[to.area][to.index] ?? null];
  // Units never leave their half. One that stands on a stone, on a full board, stays as the stone goes over.
  if (!farHalf(from.index) && !farHalf(to.index)) {
    player[to.area][to.index] = unit;
    player[from.area][from.index] = other;
  }
  if (stone) stone.tile = to.index;
  // From the bench there is no tile to trade, so the stone moves aside.
  if (met && from.area === "board") met.tile = from.index;
  if (stones.length) settleStones(player);
}

/** Where most of the player's units would feel the white stone, as near as possible to where it lies. */
export function crowdedTile(ground: Ground, white: Stone): number {
  const felt = (tile: number) => ground.board.filter((unit, index) => unit && apart(index, tile) <= REACH).length;
  const [best] = freeNear(ground, white).sort((a, b) => felt(b) - felt(a));
  return best !== undefined && felt(best) > felt(white.tile) ? best : white.tile;
}

/** Bots lay the white stone where most of their units feel it. The black one stays before the enemy's front. */
export function tendStones(game: Game, player: Player): void {
  const white = game.stones(player).find(({ id }) => id === "white-stone");
  if (white) game.move(player, { area: "board", index: white.tile }, { area: "board", index: crowdedTile(player, white) });
}

export const BOARDMASTER: TraitCode = {
  name: "Boardmaster",
  text: "Wang brings a white and a black stone, which can be placed on any tile, also on the enemy's side. Allies within {reach} of the white stone deal {amp} more damage and take {guard} less. Enemies within {reach} of the black stone deal {amp} less and take {guard} more.",
  numbers: {
    amp: percent("Damage dealt", 10),
    guard: percent("Damage taken", 10),
    reach: { label: "Reach", value: REACH, as: "count", noun: ["tile", "tiles"] },
  },
  begin(f, n) {
    const [white, black] = [f.stone("white"), f.stone("black")];
    /** The share for someone who feels a stone at this moment. */
    const feels = (stone: Hex | null, one: Fighter, points: number) => (stone && distance(stone, one.hex) <= n.reach ? points / 100 : 0);
    return {
      more: (source, target) => feels(white, source, n.amp) + feels(black, target, n.guard),
      less: (target, source) => feels(white, target, n.guard) + feels(black, source, n.amp),
    };
  },
};
