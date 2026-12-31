import { useState, useSyncExternalStore, type ComponentPropsWithoutRef, type ReactNode } from "react";
import type { Session } from "./session";

/** Redraws a part of the interface as the clock runs. Everything else waits until something happens. */
export const useBeat = (session: Session) => useSyncExternalStore(session.subscribe, session.beat);

/**
 * An entry of a list with a card beside it. The card is only built while the entry is pointed at or reached by
 * keyboard, since a full board has dozens of them. play.css decides when it shows.
 */
export function Hint({ card, open, children, ...rest }: Omit<ComponentPropsWithoutRef<"li">, "onPointerEnter" | "onPointerLeave" | "onFocus" | "onBlur"> & { card: () => ReactNode; open?: boolean }) {
  const [over, setOver] = useState(false);
  const [focused, setFocused] = useState(false);
  return (
    <li {...rest} onPointerEnter={() => setOver(true)} onPointerLeave={() => setOver(false)} onFocus={({ target }) => setFocused(target.matches(":focus-visible"))} onBlur={() => setFocused(false)}>
      {children}
      {over || focused || open ? card() : null}
    </li>
  );
}
