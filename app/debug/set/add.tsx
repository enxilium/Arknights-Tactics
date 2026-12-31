import { useEffect, useRef, useState } from "react";
import type { Added } from "@/lib/add-unit";
import type { Candidate } from "@/lib/catalog";
import type { SetData } from "@/lib/game/set";

const API = "/api/debug/set/units";
const CLASS: Record<string, string> = {
  TANK: "Defender", WARRIOR: "Guard", PIONEER: "Vanguard", SPECIAL: "Specialist", SNIPER: "Sniper",
  CASTER: "Caster", MEDIC: "Medic", SUPPORT: "Supporter", BOSS: "Boss", ELITE: "Elite", NORMAL: "Normal",
};
const RANK: Record<string, number> = { BOSS: 3, ELITE: 2, NORMAL: 1 };
/** As many as anyone would look through before typing a name. */
const MOST = 120;

type Entry = Candidate & { effects: boolean };

/** What sets it apart from the others of its kind. What all enemies lack is said once, above them. */
const lacking = ({ source, back, english, effects, skills }: Entry): string[] => [
  ...(source === "fexli" && !back ? ["Back view"] : []),
  ...(source === "fexli" && !skills ? ["Skill"] : []),
  ...(english ? [] : ["English text"]),
  ...(effects ? [] : ["Own effects"]),
];

export function AddUnit({ set, saved, onAdded }: { set: SetData; saved: SetData; onAdded: (added: Added) => void }) {
  const [everyone, setEveryone] = useState<Entry[] | null>(null);
  const [source, setSource] = useState<Candidate["source"]>("fexli");
  const [find, setFind] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const stop = useRef<AbortController>(null);

  useEffect(() => {
    const leaving = new AbortController();
    stop.current = leaving;
    fetch(API, { signal: leaving.signal })
      .then(async (response) => {
        const answer = await response.json();
        if (!response.ok) throw new Error(answer.error);
        setEveryone(answer);
      })
      .catch((problem: Error) => leaving.signal.aborted || setError(problem.message));
    return () => leaving.abort();
  }, []);

  const here = new Set(set.units.map(({ sprite }) => sprite.asset));
  const wanted = find.trim().toLowerCase();
  const found = (everyone ?? [])
    .filter((one) => one.source === source && (one.name.toLowerCase().includes(wanted) || one.asset.toLowerCase().includes(wanted)))
    .sort((a, b) =>
      (wanted ? Number(b.name.toLowerCase().startsWith(wanted)) - Number(a.name.toLowerCase().startsWith(wanted)) : 0) ||
      (b.rarity ?? RANK[b.kind] ?? 0) - (a.rarity ?? RANK[a.kind] ?? 0) || a.name.localeCompare(b.name));

  const names = found.map(({ name }) => name);
  const shared = new Set(names.filter((name, index) => names.indexOf(name) !== index));

  const add = async (asset: string) => {
    const { signal } = stop.current!;
    setBusy(asset);
    setError("");
    try {
      const response = await fetch(API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ asset, taken: [...new Set([...set.units, ...saved.units].map(({ id }) => id))], traits: set.traits.map(({ id }) => id) }),
        signal,
      });
      const answer = await response.json();
      if (!response.ok) throw new Error(answer.error);
      onAdded(answer);
    } catch (problem) {
      if (signal.aborted) return;
      setError((problem as Error).message);
      setBusy("");
    }
  };

  return (
    <section className="adding" aria-label="Add a unit">
      <header>
        <input type="search" aria-label="Find an operator or enemy" placeholder="Name" autoFocus value={find} onChange={({ target }) => setFind(target.value)} />
        <div className="chips" role="group" aria-label="Kind">
          <button aria-pressed={source === "fexli"} onClick={() => setSource("fexli")}>Operators</button>
          <button aria-pressed={source === "arkmodels"} onClick={() => setSource("arkmodels")}>Enemies</button>
        </div>
        {error ? <p role="alert">{error}</p>
          : everyone ? <p><b>{found.length}</b>{source === "arkmodels" ? "No enemy has a back view or an operator skill." : ""}</p>
          : <p>Reading the catalogue</p>}
      </header>
      <ul>
        {found.slice(0, MOST).map((one) => {
          const lacks = lacking(one);
          return (
            <li key={one.asset}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`${API}?face=${encodeURIComponent(one.asset)}`} alt="" width={72} height={72} loading="lazy" />
              <div>
                <h3>{one.name}</h3>
                <p>{one.rarity ? <b>{"★".repeat(one.rarity)}</b> : null}{CLASS[one.kind] ?? ""}{shared.has(one.name) ? ` ${one.asset}` : ""}</p>
                {lacks.length ? <p className="lacks">Missing: {lacks.join(", ").toLowerCase().replace("english", "English")}</p> : null}
              </div>
              {here.has(one.asset) ? <span>In the set</span> : (
                <button disabled={!!busy} onClick={() => void add(one.asset)}>{busy === one.asset ? "Downloading" : "Add"}</button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
