// The geometry of cards that the pointer can go into.

type Span = { top: number; bottom: number };

/** Where details stand beside a row of a card, in the card's own space. They reach into the half of the screen with more room. */
export const besideRow = (row: Span, card: Span, screen: number): { top: number } | { bottom: number } =>
  row.top + row.bottom < screen ? { top: row.top - card.top } : { bottom: card.bottom - row.bottom };

/** Pixels in one move. Slower than this, the pointer is settling on something. */
const QUICK = 4;

/** Whether a move of the pointer is on its way to a card on the left. */
export const crossing = (x: number, y: number): boolean => x <= -QUICK && -x > Math.abs(y);
