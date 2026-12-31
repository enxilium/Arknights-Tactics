import { useEffect, useMemo, useRef, useState } from "react";
import { Portrait, tint } from "@/app/play/card";
import { COST_COLOR } from "@/app/play/palette";
import { typeClass } from "@/app/play/type";
import { artUrl } from "@/lib/art";
import { checkSet } from "@/lib/game/check-set";
import { carryToForms, labelOf } from "@/lib/game/forms";
import { replaceSet, type Cost, type SetData, type UnitDef } from "@/lib/game/set";
import { setText } from "@/lib/game/set-text";
import type { Added } from "@/lib/add-unit";
import type { Pick, Splash } from "@/lib/splashes";
import { typing } from "./fields";
import { AddUnit } from "./add";
import { Splashes } from "./splash";
import { Traits } from "./traits";
import { UnitEditor } from "./unit";
import "@/app/play/play.css";
import "./editor.css";

const TABS = { units: "Units", traits: "Traits", splashes: "Splashes" } as const;
type Tab = keyof typeof TABS;
export type SetFile = { set: SetData; version: string };

const COSTS: Cost[] = [1, 2, 3, 4, 5];
/** Unsaved work outlives a reload, which the development server does by itself now and then. */
const KEPT = "set-editor";
function keptDraft(): SetFile | null {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEPT) ?? "null");
    return Array.isArray(kept?.set?.units) && Array.isArray(kept.set.traits) ? kept : null;
  } catch {
    return null;
  }
}

export default function Editor({ file, splashes: firstSplashes, picks: firstPicks, at }: {
  file: SetFile;
  splashes: Record<string, Splash[]>;
  picks: Record<string, Pick>;
  at: { tab: string; unit: string; trait: string };
}) {
  /** What was kept, unless the file already says the same. */
  const [kept] = useState(() => {
    const found = keptDraft();
    return found && setText(found.set) !== setText(file.set) ? found : null;
  });
  const [saved, setSaved] = useState(file);
  const [{ draft, base, past }, setWork] = useState<{ draft: SetData; base: string; past: SetData[] }>({
    draft: kept?.set ?? file.set, base: kept?.version ?? file.version, past: [],
  });
  // The game's own code draws the cards, texts and fights here, so it must see the draft.
  useMemo(() => replaceSet(draft), [draft]);

  const [tab, setTab] = useState<Tab>(at.tab in TABS ? (at.tab as Tab) : "units");
  const [unitId, setUnitId] = useState(at.unit);
  const [traitId, setTraitId] = useState(at.trait);
  const [splashes, setSplashes] = useState(firstSplashes);
  const [picks, setPicks] = useState(firstPicks);
  const [adding, setAdding] = useState(false);
  /** Makes the browser fetch a card again after it is cut anew. */
  const [cuts, setCuts] = useState<Record<string, number>>({});
  const [find, setFind] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  /** The file as someone else left it, if it has changed under this draft. */
  const [other, setOther] = useState<SetFile | null>(kept && kept.version !== file.version ? file : null);

  const unit = draft.units.find(({ id }) => id === unitId) ?? draft.units[0];
  const trait = draft.traits.find(({ id }) => id === traitId) ?? draft.traits[0];
  const { problems, notes } = useMemo(() => checkSet(draft), [draft]);
  const dirty = useMemo(() => setText(draft) !== setText(saved.set), [draft, saved]);
  const before = useMemo(() => new Map(saved.set.units.map((one) => [one.id, JSON.stringify(one)])), [saved]);
  const order = COSTS.map((cost) => ({ cost, units: draft.units.filter((one) => one.cost === cost) }));
  const wanted = find.trim().toLowerCase();
  const shown = order.map(({ cost, units }) => ({ cost, units: units.filter((one) => labelOf(one).toLowerCase().includes(wanted)) }));

  const edit = (next: SetData) => setWork((now) => ({ ...now, draft: carryToForms(now.draft, next), past: [...now.past.slice(-199), now.draft] }));
  const changeUnit = (id: string, change: Partial<UnitDef>) =>
    edit({ ...draft, units: draft.units.map((one) => (one.id === id ? { ...one, ...change } : one)) });
  const undo = () => setWork((now) => (now.past.length ? { ...now, draft: now.past.at(-1)!, past: now.past.slice(0, -1) } : now));
  const take = (next: SetFile) => {
    setSaved(next);
    setWork({ draft: next.set, base: next.version, past: [] });
    setOther(null);
    setError("");
  };

  // The file may change while this page is in the background. Without unsaved work, just follow it.
  useEffect(() => {
    const look = async () => {
      if (saving) return;
      const found: SetFile | null = await fetch("/api/debug/set").then((response) => (response.ok ? response.json() : null)).catch(() => null);
      if (!found || found.version === (other ?? saved).version) return;
      if (dirty) return setOther(found);
      setSaved(found);
      // An edit made while this was looking stays, and meets the new file when it is saved.
      setWork((now) => (now.draft === draft ? { draft: found.set, base: found.version, past: [] } : now));
    };
    window.addEventListener("focus", look);
    return () => window.removeEventListener("focus", look);
  });

  useEffect(() => {
    if (dirty) sessionStorage.setItem(KEPT, JSON.stringify({ set: draft, version: base }));
    else sessionStorage.removeItem(KEPT);
  }, [dirty, draft, base]);
  useEffect(() => {
    const query = new URLSearchParams({ tab, unit: unit?.id ?? "", trait: trait?.id ?? "" });
    window.history.replaceState(null, "", `?${query}`);
  }, [tab, unit, trait]);

  const save = async (over = base) => {
    if (saving || !dirty || problems.length) return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/debug/set", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ base: over, set: draft }),
      });
      const result = await response.json();
      if (response.status === 409) return setOther(result.file);
      if (!response.ok) throw new Error(result.error);
      sessionStorage.removeItem(KEPT);
      setSaved(result);
      setOther(null);
      // Anything typed while it was saving stays, on top of what was saved.
      setWork((now) => ({ ...now, base: result.version, draft: now.draft === draft ? result.set : now.draft }));
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "The set could not be saved. Try again.");
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if ((event.metaKey || event.ctrlKey) && key === "s") {
        event.preventDefault();
        void save();
      } else if (typing(event)) return;
      else if ((event.metaKey || event.ctrlKey) && key === "z" && !event.shiftKey) {
        event.preventDefault();
        undo();
      } else if ((key === "arrowup" || key === "arrowdown") && tab !== "traits" && !event.metaKey && !event.altKey) {
        event.preventDefault();
        const list = shown.flatMap(({ units }) => units);
        const next = list[list.indexOf(unit) + (key === "arrowup" ? -1 : 1)];
        if (next) setUnitId(next.id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const added = ({ unit, splashes: list, pick }: Added) => {
    setSplashes((all) => ({ ...all, [unit.id]: list }));
    if (pick) setPicks((all) => ({ ...all, [unit.id]: pick }));
    setCuts((all) => ({ ...all, [unit.id]: (all[unit.id] ?? 0) + 1 }));
    // Other edits may have been made while it was downloading.
    setWork((now) => ({ ...now, draft: { ...now.draft, units: [...now.draft.units, unit] }, past: [...now.past, now.draft] }));
    setUnitId(unit.id);
    setFind("");
    setAdding(false);
  };

  /** Problems first. Notes do not keep a set from being saved. */
  const remarks = [...problems, ...notes];
  const [problem] = remarks;
  return (
    <main className={`game editor ${typeClass}`} data-tab={tab}>
      <header>
        <div role="tablist">
          {(Object.keys(TABS) as Tab[]).map((key) => (
            <button key={key} role="tab" aria-selected={tab === key} onClick={() => {
                setTab(key);
                setAdding(false);
              }}
            >
              {TABS[key]}
           </button>
          ))}
        </div>
        {error ? <p role="alert">{error}</p> : other ? (
          <p role="alert">The set file is newer than this draft. It has {other.set.units.length} units, the draft {draft.units.length}.</p>
        ) : problem ? (
          <button
            className="problem"
            data-note={problems.length ? undefined : true}
            onClick={() => {
              if (problem.unit) setUnitId(problem.unit);
              if (problem.trait) setTraitId(problem.trait);
              setTab(problem.trait ? "traits" : "units");
            }}
          >
            {problem.text}{remarks.length > 1 ? <b>+{remarks.length - 1}</b> : null}
          </button>
        ) : null}
        {other ? (
          <>
            <button className="quiet" onClick={() => take(other)}>Open the file</button>
            <button className="quiet" onClick={() => void save(other.version)}>Replace the file</button>
          </>
        ) : (
          <>
            <button className="quiet" disabled={!past.length} onClick={undo}>Undo</button>
            <button className="quiet" disabled={!dirty} onClick={() => edit(saved.set)}>Discard</button>
          </>
        )}
        <button className="save" disabled={!dirty || saving || !!problem || !!other} onClick={() => void save()}>{saving ? "Saving" : dirty ? "Save set" : "Saved"}</button>
      </header>

      {tab === "traits" ? (
        <Traits set={draft} trait={trait} onOpen={setTraitId} onEdit={edit} />
      ) : (
        <>
          <nav aria-label="Units">
            <input type="search" aria-label="Find a unit" placeholder="Find" value={find} onChange={({ target }) => setFind(target.value)} />
            <button aria-pressed={adding} onClick={() => setAdding(!adding)}>Add unit</button>
            <div>
              {shown.map(({ cost, units }) => (units.length ? (
                <section key={cost} style={tint(COST_COLOR[cost])}>
                  <h2>Cost {cost}<b>{units.filter((one) => !one.formOf).length}</b></h2>
                  {units.map((one) => (
                    <Row
                      key={one.id} unit={one} current={one === unit && !adding} cut={cuts[one.id] ?? 0}
                      changed={before.get(one.id) !== JSON.stringify(one)} onOpen={() => {
                        setUnitId(one.id);
                        setAdding(false);
                      }}
                    />
                  ))}
                </section>
              ) : null))}
            </div>
          </nav>
          {adding ? <AddUnit set={draft} saved={saved.set} onAdded={added} /> : !unit ? null : tab === "units" ? (
            <UnitEditor
              key={unit.id} unit={unit} set={draft} owners={saved.set.units}
              onChange={(change) => changeUnit(unit.id, change)}
              onRemove={() => edit({ ...draft, units: draft.units.filter((one) => one !== unit) })}
            />
          ) : (
            <Splashes
              unit={unit} list={splashes[unit.id] ?? []} pick={picks[unit.id]}
              onPick={(pick) => {
                setPicks((all) => ({ ...all, [unit.id]: pick }));
                setCuts((all) => ({ ...all, [unit.id]: (all[unit.id] ?? 0) + 1 }));
              }}
            />
          )}
        </>
      )}
    </main>
  );
}

function Row({ unit, current, changed, cut, onOpen }: { unit: UnitDef; current: boolean; changed: boolean; cut: number; onOpen: () => void }) {
  const row = useRef<HTMLButtonElement>(null);
  const opened = useRef(false);
  useEffect(() => {
    if (current) row.current?.scrollIntoView({ block: opened.current ? "nearest" : "center" });
    opened.current = true;
  }, [current]);
  const card = artUrl("portrait", unit.id);
  return (
    <button ref={row} aria-current={current || undefined} data-changed={changed || undefined} title={changed ? "Not saved" : undefined} onClick={onOpen}>
      <Portrait className="thumb" unit={unit} face={cut ? `${card}?cut=${cut}` : card} />
      {labelOf(unit)}
    </button>
  );
}
