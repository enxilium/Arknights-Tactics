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

export function distance(a: Hex, b: Hex): number {
  const aq = a.col - (a.row - (a.row & 1)) / 2;
  const bq = b.col - (b.row - (b.row & 1)) / 2;
  const dq = aq - bq;
  const dr = a.row - b.row;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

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
