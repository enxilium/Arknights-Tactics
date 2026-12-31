import { useEffect, useMemo, useState } from "react";
import { TraitName } from "@/app/play/card";
import { typeClass } from "@/app/play/type";
import { ALL_UNITS, TRAITS, type UnitDef } from "@/lib/game/set";
import { labelOf } from "@/lib/game/forms";
import type { Look } from "@/lib/grade";
import { anatomyOf, lookIn, PAINTED, type Chosen, type Direction, type Looks } from "@/lib/looks";
import { typing } from "../set/fields";
import { Adjust } from "./adjust";
import { Graded } from "./graded";
import "@/app/play/play.css";
import "./looks.css";

const ORIGINS = TRAITS.filter(({ kind }) => kind === "origin");
const membersOf = (origin: string): UnitDef[] => ALL_UNITS.filter(({ traits }) => traits.includes(origin)).sort((a, b) => a.cost - b.cost);

/** What has been picked by unit, and every look that was adjusted, by unit and direction. */
type Work = { picked: Record<string, string>; edits: Record<string, Look> };
const keyOf = (id: string, from: string) => `${id}/${from}`;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Unsaved work outlives a reload, which the development server does by itself now and then. */
const KEPT = "card-colours";
function start(chosen: Looks["chosen"]): Work {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEPT) ?? "null");
    if (kept?.picked && kept.edits) return kept;
  } catch {
    // What was kept cannot be read, so the file's own picks are shown.
  }
  const each = Object.entries(chosen);
  return {
    picked: Object.fromEntries(each.map(([id, { from }]) => [id, from])),
    edits: Object.fromEntries(each.map(([id, { from, look }]) => [keyOf(id, from), look])),
  };
}

export default function CardColours({ file, at }: { file: Looks; at: string }) {
  const [saved, setSaved] = useState(file.chosen);
  const [{ picked, edits }, setWork] = useState(() => start(file.chosen));
  const [origin, setOrigin] = useState(() => (ORIGINS.some(({ id }) => id === at) ? at : ORIGINS[0].id));
  const [adjusting, setAdjusting] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState("");

  /** Every direction of every origin with a look for each member, and one that leaves them as painted. */
  const directions = useMemo(
    () =>
      Object.fromEntries(
        ORIGINS.map(({ id }): [string, Direction[]] => {
          const members = membersOf(id);
          const plain: Direction = { id: PAINTED, name: "As painted", about: "", colors: [], units: Object.fromEntries(members.map((unit) => [unit.id, { parts: {} }])) };
          const own = (file.directions[id] ?? []).map((one) => ({ ...one, units: Object.fromEntries(members.map((unit) => [unit.id, lookIn(one, unit.id)])) }));
          return [id, [plain, ...own]];
        }),
      ),
    [file],
  );
  const originOf = (unit: UnitDef) => unit.traits.find((trait) => directions[trait])!;
  const baseOf = (unit: UnitDef, from: string): Look => (directions[originOf(unit)].find(({ id }) => id === from) ?? directions[originOf(unit)][0]).units[unit.id];
  const lookOf = (unit: UnitDef, from: string): Look => edits[keyOf(unit.id, from)] ?? baseOf(unit, from);
  const fromOf = (unit: UnitDef): string => picked[unit.id] ?? PAINTED;
  const chosenOf = (unit: UnitDef): Chosen | null => {
    const [from, look] = [fromOf(unit), lookOf(unit, fromOf(unit))];
    return from === PAINTED && !look.glow && !Object.keys(look.parts).length ? null : { from, look };
  };
  const unsaved = ALL_UNITS.filter((unit) => unit.traits.some((trait) => directions[trait]) && !same(chosenOf(unit), saved[unit.id] ?? null));

  useEffect(() => sessionStorage.setItem(KEPT, JSON.stringify({ picked, edits })), [picked, edits]);

  const pick = (units: UnitDef[], from: string) =>
    setWork((work) => ({ ...work, picked: { ...work.picked, ...Object.fromEntries(units.map(({ id }) => [id, from])) } }));
  const edit = (unit: UnitDef, from: string, look: Look | null) =>
    setWork((work) => {
      const next = { ...work.edits };
      if (look) next[keyOf(unit.id, from)] = look;
      else delete next[keyOf(unit.id, from)];
      return { ...work, edits: next };
    });
  const show = (id: string) => {
    setOrigin(id);
    setAdjusting(null);
    history.replaceState(null, "", `?trait=${id}`);
  };

  const save = async () => {
    if (saving || !unsaved.length) return;
    setSaving(true);
    setProblem("");
    const chosen = Object.fromEntries(unsaved.map((unit) => [unit.id, chosenOf(unit)]));
    try {
      const response = await fetch("/api/debug/looks", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chosen }) });
      if (!response.ok) throw new Error((await response.json()).error);
      setSaved((all) => {
        const next = { ...all };
        for (const [id, one] of Object.entries(chosen))
          if (one) next[id] = one;
          else delete next[id];
        return next;
      });
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "The cards could not be saved. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const members = membersOf(origin);
  const unit = members.find(({ id }) => id === adjusting);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void save();
      } else if (unit && event.key === "Escape") setAdjusting(null);
      else if (unit && !typing(event) && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
        const next = members[members.indexOf(unit) + (event.key === "ArrowLeft" ? -1 : 1)];
        if (!next) return;
        // Or the card that was clicked would stay outlined.
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        setAdjusting(next.id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const columns = { gridTemplateColumns: `200px repeat(${members.length}, minmax(0, 232px))` };
  return (
    <main className={`game looks ${typeClass}`}>
      <header>
        <div role="tablist" aria-label="Origins">
          {ORIGINS.map(({ id }) => (
            <button key={id} role="tab" aria-selected={id === origin} data-unsaved={unsaved.some(({ traits }) => traits.includes(id)) || undefined} onClick={() => show(id)}><TraitName id={id} /></button>
          ))}
        </div>
        {problem ? <p role="alert">{problem}</p> : null}
        <button className="save" disabled={!unsaved.length || saving} onClick={save}>{saving ? "Saving" : unsaved.length ? `Save ${unsaved.length} ${unsaved.length === 1 ? "card" : "cards"}` : "Saved"}</button>
      </header>
      <section className="row picks" style={columns} aria-label="Your picks">
        <div>
          <h1>Your picks</h1>
          <button className="switch-view" onClick={() => setAdjusting(unit ? null : members[0].id)}>{unit ? "Back to directions" : "Adjust"}</button>
        </div>
        {members.map((one) => (
          <button key={one.id} className="shot" aria-pressed={one === unit} aria-label={`Adjust ${labelOf(one)}`} onClick={() => setAdjusting(one.id)}>
            <Graded unit={one.id} anatomy={anatomyOf(file, one.id)} look={lookOf(one, fromOf(one))} />
            <b>{labelOf(one)}</b>
          </button>
        ))}
      </section>
      {unit ? (
        <Adjust
          key={unit.id}
          unit={unit}
          anatomy={anatomyOf(file, unit.id)}
          directions={directions[origin]}
          from={fromOf(unit)}
          look={lookOf(unit, fromOf(unit))}
          base={baseOf(unit, fromOf(unit))}
          painted={directions[origin][0].units[unit.id]}
          onPick={(from) => pick([unit], from)}
          onLook={(look) => edit(unit, fromOf(unit), look)}
        />
      ) : (
        <div className="directions">
          {directions[origin].map(({ id, name, about, colors }) => (
            <section key={id} className="row" style={columns} aria-label={name}>
              <div>
                <h2>{name}</h2>
                {colors.length ? <span className="colors" aria-hidden="true">{colors.map((color) => <i key={color} style={{ background: color }} />)}</span> : null}
                {about ? <p>{about}</p> : null}
                <button className="all" disabled={members.every((one) => fromOf(one) === id)} onClick={() => pick(members, id)}>Use for all</button>
              </div>
              {members.map((one) => (
                <button key={one.id} className="shot" aria-pressed={fromOf(one) === id} aria-label={`${labelOf(one)}: ${name}`} onClick={() => pick([one], id)}>
                  <Graded unit={one.id} anatomy={anatomyOf(file, one.id)} look={lookOf(one, id)} />
                </button>
              ))}
            </section>
          ))}
        </div>
      )}
    </main>
  );
}
