// The arena is 7 columns by 8 rows. Odd rows sit half a tile to the right.
// Each player owns rows 0 to 3, where row 0 is the front line.
export const COLS = 7;
export const HALF_ROWS = 4;
export const ROWS = HALF_ROWS * 2;
export const BOARD_SIZE = COLS * HALF_ROWS;

export type Hex = { col: number; row: number };

export const hexIndex = (hex: Hex) => hex.row * COLS + hex.col;
export const hexAt = (index: number): Hex => ({
  col: index % COLS,
  row: Math.floor(index / COLS),
});

/**
 * Places a player's own tile in the arena. The home side fills the lower half
 * and the away side is turned half a circle, so both face each other.
 */
export function toArena(boardIndex: number, side: 0 | 1): Hex {
  const { col, row } = hexAt(boardIndex);
  return side === 0
    ? { col, row: HALF_ROWS + row }
    : { col: COLS - 1 - col, row: HALF_ROWS - 1 - row };
}

/** Tiles past the player's own 28 are the enemy's half, each counted as the enemy does. */
export const farHalf = (tile: number): boolean => tile >= BOARD_SIZE;
/** Where a tile of either half is in the arena, for the player of a side. */
export const arenaAt = (tile: number, side: 0 | 1): Hex => (farHalf(tile) ? toArena(tile - BOARD_SIZE, side ? 0 : 1) : toArena(tile, side));

export function distance(a: Hex, b: Hex): number {
  const aq = a.col - (a.row - (a.row & 1)) / 2;
  const bq = b.col - (b.row - (b.row & 1)) / 2;
  const dq = aq - bq;
  const dr = a.row - b.row;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

/** A place on the board in tiles, where one row is as far from the next as it looks. */
export type Place = { x: number; y: number };
export const ROW_GAP = Math.sqrt(3) / 2;
export const placeOf = ({ col, row }: Hex): Place => ({ x: col + (row & 1) / 2, y: row * ROW_GAP });
/** The left and right edges of the board, just past the outermost tiles. */
export const EDGES = { left: -0.6, right: COLS + 0.1 };

const NEIGHBOURS: number[][] = Array.from({ length: COLS * ROWS }, (_, index) => {
  const { col, row } = hexAt(index);
  const shift = row & 1;
  return [
    { col: col - 1, row },
    { col: col + 1, row },
    { col: col - 1 + shift, row: row - 1 },
    { col: col + shift, row: row - 1 },
    { col: col - 1 + shift, row: row + 1 },
    { col: col + shift, row: row + 1 },
  ]
    .filter((hex) => hex.col >= 0 && hex.col < COLS && hex.row >= 0 && hex.row < ROWS)
    .map(hexIndex);
});

/** The tiles that touch this one. */
export const neighbours = (hex: Hex): Hex[] => NEIGHBOURS[hexIndex(hex)].map(hexAt);

/**
 * First step of the shortest open path that brings `from` within `range` of
 * `target`. Returns null when there is no way through.
 */
export function stepToward(
  from: Hex,
  target: Hex,
  range: number,
  blocked: (index: number) => boolean,
): Hex | null {
  const start = hexIndex(from);
  const firstStep = new Map<number, number>([[start, -1]]);
  let frontier = [start];
  while (frontier.length) {
    const next: number[] = [];
    let best = -1;
    for (const index of frontier) {
      for (const neighbour of NEIGHBOURS[index]) {
        if (firstStep.has(neighbour) || blocked(neighbour)) continue;
        firstStep.set(neighbour, index === start ? neighbour : firstStep.get(index)!);
        if (distance(hexAt(neighbour), target) <= range) {
          if (best < 0) best = firstStep.get(neighbour)!;
        }
        next.push(neighbour);
      }
    }
    if (best >= 0) return hexAt(best);
    frontier = next;
  }
  return null;
}
