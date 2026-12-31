// The editor's form controls.
import { useState, type ReactNode } from "react";
import { StatMark } from "@/app/play/card";
import { STATS, type Stat } from "@/lib/game/skills";

/**
 * A number. What is typed only counts once it fits, and leaving the field puts the last one
 * that did back. With `usual`, a number that differs from it can be put back in one click.
 */
export function Amount({ value, usual, onChange, low = 0, high = 100000, step = 1, label, unit }: {
  value: number;
  usual?: number;
  onChange: (value: number) => void;
  low?: number;
  high?: number;
  step?: number;
  label: string;
  unit?: string;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  const fits = (text: string) => text !== "" && Number(text) >= low && Number(text) <= high && (step % 1 !== 0 || Number.isInteger(Number(text)));
  return (
    <span className="amount">
      {usual !== undefined && value !== usual ? <button title={`Back to ${usual}`} aria-label={`${label}: back to ${usual}`} onClick={() => onChange(usual)}>{usual}</button> : null}
      <input
        type="number" aria-label={label} value={typed ?? value} min={low} max={high} step={step}
        aria-invalid={(typed !== null && !fits(typed)) || undefined}
        onChange={({ target }) => {
          setTyped(target.value);
          if (fits(target.value)) onChange(Number(target.value));
        }}
        onBlur={() => setTyped(null)}
      />
      {unit === undefined ? null : <i>{unit}</i>}
    </span>
  );
}

export function Field({ name, children }: { name: string; children: ReactNode }) {
  return <section className="field"><h3>{name}</h3>{children}</section>;
}

/** Puts a stat into a text, which shows it as its symbol. The text keeps the focus, so it goes where the cursor is. */
export function StatButtons({ onInsert }: { onInsert: (marker: string) => void }) {
  return (
    <div className="symbols" role="group" aria-label="Insert a stat">
      {(Object.keys(STATS) as Stat[]).map((stat) => (
        <button key={stat} aria-label={STATS[stat]} onMouseDown={(event) => event.preventDefault()} onClick={() => onInsert(`[${stat}]`)}><StatMark stat={stat} /></button>
      ))}
    </div>
  );
}

/** Whether keys pressed now are meant for a form control. */
export const typing = ({ target }: KeyboardEvent) => target instanceof HTMLElement && !!target.closest("input, select, textarea, dialog");

/** An object with one entry changed, or left out when there is no value for it. */
export function entry<T extends object, K extends keyof T>(all: T, key: K, value: T[K] | undefined): T {
  const next = { ...all, [key]: value };
  if (value === undefined) delete next[key];
  return next;
}
