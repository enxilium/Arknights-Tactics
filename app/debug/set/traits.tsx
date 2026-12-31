import { useEffect, useRef, useState, type FormEvent } from "react";
import { Mark, Portrait, StatText, tint } from "@/app/play/card";
import { COST_COLOR } from "@/app/play/palette";
import { ARENA_BY_TRAIT, ARENAS } from "@/lib/arenas";
import { traitIcon } from "@/lib/art";
import { slug } from "@/lib/game/check-set";
import { labelOf } from "@/lib/game/forms";
import type { SetData, TraitDef, UnitDef } from "@/lib/game/set";
import { TRAIT_CODE } from "@/lib/game/trait-code";
import { countsStars, describeTrait, valuesOf } from "@/lib/game/traits";
import { Amount, Field, StatButtons } from "./fields";

type Icon = NonNullable<TraitDef["icon"]>;
const iconUrl = ({ from, source }: Icon) => `/api/debug/set/icon?${new URLSearchParams({ from, source })}`;

/** A unit's origin comes before its classes, as the set lists them. */
export const inOrder = ({ traits }: SetData, own: string[]) => traits.filter(({ id }) => own.includes(id)).map(({ id }) => id);
const KINDS = { origin: "Origin", class: "Class" } as const;

export function Traits({ set, trait, onOpen, onEdit }: { set: SetData; trait: TraitDef | undefined; onOpen: (id: string) => void; onEdit: (set: SetData) => void }) {
  const [name, setName] = useState("");
  const { units } = set;
  const traits = [...set.traits.filter(({ kind }) => kind === "origin"), ...set.traits.filter(({ kind }) => kind !== "origin")];
  const divide = traits.find(({ kind }) => kind !== "origin");
  const sorted = [...units].sort((a, b) => a.cost - b.cost);
  const open = useRef<HTMLTableCellElement>(null);
  useEffect(() => {
    open.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [trait?.id]);
  const id = slug(name);
  const taken = traits.some((one) => one.id === id);

  const toggle = (unitId: string, traitId: string) =>
    onEdit({
      ...set,
      units: units.map((unit) =>
        unit.id !== unitId ? unit
          : { ...unit, traits: inOrder(set, unit.traits.includes(traitId) ? unit.traits.filter((one) => one !== traitId) : [...unit.traits, traitId]) }),
    });
  const add = (event: FormEvent) => {
    event.preventDefault();
    if (!id || taken) return;
    onEdit({ ...set, traits: [...traits, { id, name: name.trim(), kind: "class", tiers: [2, 4, 6], effects: [], icon: { from: "fexli", source: "camplogo/logo_rhodes" } }] });
    onOpen(id);
    setName("");
  };

  return (
    <>
      <div className="web">
        <table style={{ minWidth: 232 + 72 * traits.length }}>
          <thead>
            <tr>
              <td>
                <form onSubmit={add}>
                  <input aria-label="New trait" placeholder="New trait" value={name} maxLength={40} aria-invalid={taken || undefined} onChange={({ target }) => setName(target.value)} />
                  <button disabled={!id || taken}>Add</button>
                </form>
              </td>
              {traits.map((one) => {
                const count = mostOf(one, units);
                const most = one.tiers.at(-1);
                const short = most !== undefined && count < most;
                return (
                  <th key={one.id} ref={one === trait ? open : undefined} data-open={one === trait || undefined} data-divide={one === divide || undefined}>
                    <button onClick={() => onOpen(one.id)} title={short ? `The last breakpoint needs ${most}` : undefined}>
                      <Mark url={traitIcon(one.id)} />
                      <span>{one.name}</span>
                      <b data-short={short || undefined}>{count}{most === undefined ? "" : `/${most}`}</b>
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {sorted.map((unit) => (
              <tr key={unit.id}>
                <th style={tint(COST_COLOR[unit.cost])}><span><b>{unit.cost}</b><Portrait className="thumb" unit={unit} />{labelOf(unit)}</span></th>
                {traits.map((one) => {
                  const has = unit.traits.includes(one.id);
                  return (
                    <td key={one.id} data-open={one === trait || undefined} data-divide={one === divide || undefined}>
                      <button aria-pressed={has} aria-label={`${labelOf(unit)}: ${one.name}`} onClick={() => toggle(unit.id, one.id)}>
                        {has ? <Mark url={traitIcon(one.id)} /> : null}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {trait ? (
        <TraitEditor
          key={trait.id} trait={trait} members={mostOf(trait, units)}
          onChange={(change) => onEdit({ ...set, traits: traits.map((one) => (one === trait ? { ...one, ...change } : one)) })}
          onRemove={() =>
            onEdit({
              units: units.map((unit) => (unit.traits.includes(trait.id) ? { ...unit, traits: unit.traits.filter((one) => one !== trait.id) } : unit)),
              traits: traits.filter((one) => one !== trait),
            })
          }
        />
      ) : null}
    </>
  );
}

/** Stars a unit can have. */
const MAX_STAR = 3;

/** The highest count a team could reach with everyone in the set, heroes left out. */
const mostOf = (trait: TraitDef, units: readonly UnitDef[]) =>
  new Set(units.filter((unit) => !unit.takenBy && unit.traits.includes(trait.id)).map((unit) => unit.formOf ?? unit.id)).size * (countsStars(trait) ? MAX_STAR : 1);

function TraitEditor({ trait, members, onChange, onRemove }: {
  trait: TraitDef;
  members: number;
  onChange: (change: Partial<TraitDef>) => void;
  onRemove: () => void;
}) {
  const { tiers } = trait;
  const list = useRef<HTMLOListElement>(null);
  /** The text that was last typed in. */
  const writing = useRef<HTMLTextAreaElement>(null);
  const known = trait.code ? TRAIT_CODE[trait.code] : null;
  const home = ARENA_BY_TRAIT.get(trait.id);
  /** The places of each number's values: its levels, or 1, 2 and 3 stars. */
  const placesOf = (code = trait.code) => Array.from({ length: valuesOf({ code, tiers }) }, (_, index) => index);
  /** Each number at each of them, whether the set gives it or not. */
  const numbers = Object.fromEntries(Object.entries(known?.numbers ?? {}).map(([key, { value }]) => [key, placesOf().map((index) => trait.numbers?.[key]?.[index] ?? value)]));
  const texts = tiers.map((_, index) => trait.effects[index] ?? "");
  const levels = (change: { tiers?: number[]; effects?: string[]; numbers?: Record<string, number[]> }) => {
    const effects = change.effects ?? texts;
    const next = change.numbers ?? numbers;
    onChange({ tiers: change.tiers ?? tiers, effects: effects.some(Boolean) ? effects : [], numbers: Object.keys(next).length ? next : undefined });
  };
  const each = <T,>(change: (list: T[]) => T[]) => Object.fromEntries(Object.entries(numbers).map(([key, list]) => [key, known?.byStar ? list : (change(list as T[]) as number[])]));

  return (
    <aside aria-label={trait.name}>
      <input className="title" aria-label="Name" placeholder="Name" value={trait.name} maxLength={40} onChange={({ target }) => onChange({ name: target.value })} />
      <IconPicker trait={trait} onChange={(icon) => onChange({ icon })} />
      <Field name="Kind">
        <div className="chips" role="group" aria-label="Kind">
          {(Object.keys(KINDS) as TraitDef["kind"][]).map((kind) => (
            <button key={kind} aria-pressed={trait.kind === kind} onClick={() => onChange({ kind })}>{KINDS[kind]}</button>
          ))}
        </div>
      </Field>
      {home ? <Field name="Arena"><p>{ARENAS[home].name}</p></Field> : null}
      <Field name="Effect">
        <select
          aria-label="Effect" value={trait.code ?? ""}
          onChange={({ target }) => {
            const next = TRAIT_CODE[target.value];
            onChange(next
              ? {
                  code: target.value,
                  effects: tiers.map(() => next.text),
                  numbers: Object.fromEntries(Object.entries(next.numbers).map(([key, { value }]) => [key, placesOf(target.value).map((index) => value * (index + 1))])),
                }
              : { code: undefined, numbers: undefined });
          }}
        >
          <option value="">None in fights</option>
          {Object.entries(TRAIT_CODE).map(([key, { name }]) => <option key={key} value={key}>{name}</option>)}
        </select>
      </Field>
      <Field name="Breakpoints">
        <StatButtons onInsert={(marker) => {
          const field = writing.current?.isConnected ? writing.current : list.current?.querySelector("textarea");
          if (!field || field.value.length + marker.length > field.maxLength) return;
          field.focus();
          field.setRangeText(marker, field.selectionStart, field.selectionEnd, "end");
          field.dispatchEvent(new Event("input", { bubbles: true }));
        }} />
        <ol ref={list} className="levels" onFocus={({ target }) => { if (target instanceof HTMLTextAreaElement) writing.current = target; }}>
          {tiers.map((need, index) => (
            <li key={index} data-short={need > members || undefined}>
              <header>
                <Amount label={`Units for level ${index + 1}`} value={need} low={1} high={99} unit={countsStars(trait) ? "stars" : "units"} onChange={(next) => levels({ tiers: tiers.map((one, at) => (at === index ? next : one)) })} />
                <button
                  aria-label={`Remove level ${index + 1}`}
                  onClick={() => levels({ tiers: tiers.filter((_, at) => at !== index), effects: texts.filter((_, at) => at !== index), numbers: each((list) => list.filter((_, at) => at !== index)) })}
                >
                  ×
                </button>
              </header>
              {known ? (
                <ul className="numbers">
                  {Object.entries(known.numbers).map(([key, { label, as }]) => (
                    <li key={key} data-stars={known.byStar}>
                      <span>{label} <code>{`{${key}}`}</code></span>
                      {(known.byStar ? placesOf() : [index]).map((place) => (
                        <Amount
                          key={place} label={known.byStar ? `${label} at ${place + 1} stars` : label} value={numbers[key][place]} unit={as === "percent" ? "%" : ""}
                          onChange={(next) => levels({ numbers: { ...numbers, [key]: numbers[key].map((one, at) => (at === place ? next : one)) } })}
                        />
                      ))}
                    </li>
                  ))}
                </ul>
              ) : null}
              <textarea
                aria-label={`Text of level ${index + 1}`} rows={3} maxLength={400} value={texts[index]}
                onChange={({ target }) => levels({ effects: texts.map((one, at) => (at === index ? target.value : one)) })}
              />
              {/[{[]/.test(texts[index]) ? <p><StatText text={describeTrait({ ...trait, numbers }, index + 1)} /></p> : null}
            </li>
          ))}
        </ol>
        <button
          className="add"
          onClick={() =>
            levels({ tiers: [...tiers, (tiers.at(-1) ?? 0) + 2], effects: [...texts, texts.at(-1) ?? ""], numbers: tiers.length ? each((list) => [...list, list.at(-1)!]) : Object.fromEntries(Object.entries(known?.numbers ?? {}).map(([key, { value }]) => [key, placesOf().length ? placesOf().map(() => value) : [value]])) })
          }
        >
          Add a breakpoint
        </button>
      </Field>
      <button className="remove" onClick={onRemove}>Remove from the set</button>
    </aside>
  );
}

function IconPicker({ trait, onChange }: { trait: TraitDef; onChange: (icon: Icon) => void }) {
  const [icons, setIcons] = useState<Icon[] | string | null>(null);
  const box = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open || icons) return;
    fetch("/api/debug/set/icon")
      .then(async (response) => {
        const answer = await response.json();
        setIcons(response.ok ? answer : (answer.error as string));
      })
      .catch(() => setIcons("The icons could not be listed."));
  }, [open, icons]);
  return (
    <details className="icons" ref={box} onToggle={({ currentTarget }) => setOpen(currentTarget.open)}>
      <summary><Mark url={traitIcon(trait.id)} />Change icon</summary>
      {typeof icons === "string" ? <p>{icons}</p> : icons ? (
        <div>
          {icons.map((icon) => {
            const label = icon.source.split("/").at(-1)!.replace(/^(logo|class|sub)_|_icon$/g, "");
            return (
              <button
                key={icon.source} title={label} aria-label={label} aria-pressed={trait.icon?.source === icon.source}
                onClick={() => {
                  onChange(icon);
                  if (box.current) box.current.open = false;
                }}
              >
                <Mark url={iconUrl(icon)} />
              </button>
            );
          })}
        </div>
      ) : <p>Loading</p>}
    </details>
  );
}
