import { useEffect, useRef, useState } from "react";
import { JobName, Mark, tint } from "@/app/play/card";
import { SkillText } from "@/app/play/hud";
import { COST_COLOR } from "@/app/play/palette";
import { artUrl, CLASS_BY_ROLE, traitIcon } from "@/lib/art";
import { CHOICES, choicesOf, lookOf, type Option } from "@/lib/game/choices";
import { MOST_RANGE, MOST_TEXT, STAT_LIMITS } from "@/lib/game/check-set";
import { unitStats, usualStats } from "@/lib/game/combat";
import { labelOf } from "@/lib/game/forms";
import { JOBS, ROLES, type Cost, type Job, type RoleStats, type SetData, type UnitDef } from "@/lib/game/set";
import { describeSkill, fromNames, skillNumbers, SKILLS, toNames, type NumberDef, type Skill } from "@/lib/game/skills";
import type { SkillClips } from "@/lib/game/timing";
import type { Facts } from "@/lib/unit-facts";
import { Amount, entry, Field, StatButtons } from "./fields";
import { Stage } from "./stage";
import { inOrder } from "./traits";

const STATS: Record<keyof RoleStats, { name: string; step: number }> = {
  hp: { name: "Health", step: 10 },
  attack: { name: "Attack", step: 1 },
  speed: { name: "Attack speed", step: 0.01 },
  armor: { name: "Armor", step: 1 },
  resist: { name: "Resistance", step: 1 },
  sp: { name: "Starting SP", step: 5 },
  maxSp: { name: "Full SP", step: 5 },
};
const UNIT: Record<NumberDef["as"], string> = { attack: "%", power: "", percent: "%", seconds: "s", count: "" };
const STEP: Record<NumberDef["as"], number> = { attack: 5, power: 5, percent: 5, seconds: 0.1, count: 1 };

/** The clips a skill has a use for, by what they are for. */
const SLOTS: { key: keyof SkillClips; name: string; used: (skill: Skill) => boolean }[] = [
  { key: "open", name: "Opening", used: () => true },
  { key: "hold", name: "While held", used: (skill) => !!skill.hold },
  { key: "strike", name: "Strike", used: (skill) => !!skill.hit },
  { key: "attack", name: "Attacks during it", used: (skill) => !!skill.stance },
  { key: "idle", name: "Rest during it", used: (skill) => !!skill.stance },
];

/** The same clips, moved to where another skill uses them. */
function fitted(skill: Skill, clips: SkillClips): SkillClips {
  const main = clips.strike ?? clips.attack ?? clips.hold;
  const next: SkillClips = { ...clips };
  if (skill.hit) next.strike ??= main;
  else if (skill.stance) next.attack ??= main;
  return Object.fromEntries(SLOTS.filter(({ key, used }) => next[key] && used(skill)).map(({ key }) => [key, next[key]]));
}

/** What the server knows about the unit's sources. */
function useFacts({ id, sprite: { source, asset } }: UnitDef): Facts | string | null {
  const [facts, setFacts] = useState<Facts | string | null>(null);
  useEffect(() => {
    const stop = new AbortController();
    fetch(`/api/debug/set?${new URLSearchParams({ unit: id, source, asset })}`, { signal: stop.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        setFacts(await response.json());
      })
      .catch(() => stop.signal.aborted || setFacts("What is known about this unit could not be read."));
    return () => stop.abort();
  }, [id, source, asset]);
  return facts;
}

/** Each unit's skills as they were left, so switching away and back loses nothing. */
const left = new Map<string, UnitDef["skill"]>();

/** What the game says about a skill, or what ours does where it says nothing in English. */
function Told({ unit, option, official, index }: { unit: UnitDef; option: Option; official: Facts["official"]; index: number }) {
  const found = official.find(({ name }) => name === option.name) ?? (official.length === (unit.choices ?? CHOICES[unit.id])?.length ? official[index] : undefined);
  // Skills the English game does not have yet come with Chinese text only.
  if (found && !/\p{Script=Han}/u.test(found.text)) return found.text;
  const { attack, power } = unitStats(unit.id, 1, []);
  return describeSkill({ ...unit, skill: { ...unit.skill, code: option.code, numbers: option.numbers } }, { attack, power, star: 1 }).map(({ text }) => text).join("");
}

/** The skill's description. Pressing it opens its words, where each number is its name in braces. */
function Description({ unit, skill, onChange }: { unit: UnitDef; skill: Skill; onChange: (texts: UnitDef["texts"]) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const { attack, power } = unitStats(unit.id, 1, []);
  const look = lookOf(unit);
  const written = unit.texts?.[look];
  const write = (text: string) => {
    const next = fromNames(skill, text).trim();
    const texts = entry(unit.texts ?? {}, look, next && next !== skill.text ? next : undefined);
    onChange(Object.keys(texts).length ? texts : undefined);
  };
  const type = (text: string) => {
    setTyped(text);
    write(text);
  };
  const insert = (name: string) => {
    const { selectionStart, selectionEnd, value } = field.current!;
    field.current!.setRangeText(name, selectionStart, selectionEnd, "end");
    if (field.current!.value !== value) type(field.current!.value);
  };
  if (typed === null)
    return (
      <div className="told">
        <button aria-label="Edit the description" title="Edit the description" onClick={() => setTyped(toNames(skill, written ?? skill.text))}>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M11.5 1.5l3 3L5 14l-4 1 1-4z" /></svg>
        </button>
        <SkillText def={unit} might={{ attack, power, star: 1 }} />
        {written === undefined ? null : <button className="usual" onClick={() => write("")}>Use the original text</button>}
      </div>
    );
  return (
    <div className="telling" onBlur={({ currentTarget, relatedTarget }) => currentTarget.contains(relatedTarget) || setTyped(null)}>
      <textarea
        ref={field} autoFocus aria-label="Description" value={typed} maxLength={MOST_TEXT}
        onFocus={({ target }) => target.setSelectionRange(target.value.length, target.value.length)}
        onChange={({ target }) => type(target.value.replace(/\s*\n\s*/g, " "))}
        onKeyDown={(event) => {
          if (event.key !== "Enter" && event.key !== "Escape") return;
          event.preventDefault();
          setTyped(null);
        }}
      />
      <div role="group" aria-label="Insert a number">
        {Object.values(skill.numbers).map(({ label }) => (
          // The words keep the focus, so the number goes where the cursor is.
          <button key={label} onMouseDown={(event) => event.preventDefault()} onClick={() => insert(`{${label}}`)}>{`{${label}}`}</button>
        ))}
      </div>
      <StatButtons onInsert={insert} />
    </div>
  );
}

export function UnitEditor({ unit, set, owners, onChange, onRemove }: {
  unit: UnitDef;
  set: SetData;
  /** The units of the saved set, which the coded skills were written for. */
  owners: UnitDef[];
  onChange: (change: Partial<UnitDef>) => void;
  onRemove: () => void;
}) {
  const answer = useFacts(unit);
  const facts = typeof answer === "string" ? null : answer;
  const { skill } = unit;
  const code = SKILLS[skill.code];
  const stats = unitStats(unit.id, 1, []);
  const usual = usualStats(unit);
  const own = { ...usual, ...unit.stats };
  const change = (part: Partial<UnitDef["skill"]>) => onChange({ skill: { ...skill, ...part } });

  const setStat = (key: keyof RoleStats, value: number) => {
    const next = entry(unit.stats ?? {}, key, value === usual[key] ? undefined : value);
    onChange({ stats: Object.keys(next).length ? next : undefined });
  };
  const setNumber = (key: string, value: number) =>
    change({ numbers: entry(skill.numbers, key, value === code.numbers[key].value ? undefined : value) });
  const setClip = (key: keyof SkillClips, name: string) =>
    change({ clips: entry(skill.clips, key, facts?.clips.find((one) => one.name === name)) });
  const gaps = [
    ...(facts?.gaps ?? []),
    ...(skill.code.startsWith("plain-") ? [{ what: "Skill of its own", why: "It borrows a plain one until it is written in code." }] : []),
    ...(unit.standInFor ? [{ what: `Combat sprite of ${unit.standInFor}`, why: `${unit.name} stands in.` }] : []),
  ];
  const options = choicesOf(unit, facts?.clips ?? []);
  const look = lookOf(unit);
  const pick = (option: Option) => {
    const key = (name: string) => `${unit.id}:${name}`;
    left.set(key(look), skill);
    const saved = owners.find(({ id }) => id === unit.id);
    const before = left.get(key(option.look)) ?? (saved && lookOf(saved) === option.look ? saved.skill : undefined);
    const { code: next, name, clips, numbers } = option;
    onChange({ skill: before ?? { code: next, name, numbers, clips: unit.choices ? fitted(SKILLS[next], clips) : clips, ...(unit.choices ? { look: option.look } : {}) } });
  };
  const written = Object.keys(SKILLS).filter((key) => !key.startsWith("plain-"));
  const nameOf = (key: string) => {
    const found = Object.entries(CHOICES).find(([, list]) => list.some((one) => one.code === key));
    const owner = owners.find((one) => (found ? one.id === found[0] : one.skill.code === key));
    const name = found?.[1].find((one) => one.code === key)!.name ?? owner?.skill.name;
    return owner && name ? `${labelOf(owner)}: ${name}` : (name ?? key);
  };

  return (
    <>
      <div className="craft">
        <Stage key={unit.sprite.attack ?? ""} id={unit.id} name={unit.name} />
        <div className="skill">
          <input className="title" aria-label="Skill name" placeholder="Skill name" value={skill.name} maxLength={60} onChange={({ target }) => change({ name: target.value })} />
          {code ? <Description key={`${unit.id}:${look}`} unit={unit} skill={code} onChange={(texts) => onChange({ texts })} /> : null}
          {code ? (
            <ul className="numbers">
              {Object.entries(skillNumbers(unit)).map(([key, value]) => {
                const { label, as, value: usual } = code.numbers[key];
                return (
                  <li key={key} data-as={as}>
                    {label}
                    <Amount label={label} value={value} usual={usual} step={STEP[as]} unit={UNIT[as]} onChange={(next) => setNumber(key, next)} />
                  </li>
                );
              })}
            </ul>
          ) : null}
          {CHOICES[unit.id] ? null : <label className="choice">
            Behaviour
            <select
              value={skill.code}
              onChange={({ target }) => {
                // Words written for one behaviour would name numbers another does not have.
                const texts = skill.look && unit.texts ? entry(unit.texts, skill.look, undefined) : unit.texts;
                onChange({
                  skill: { ...skill, code: target.value, numbers: {}, clips: fitted(SKILLS[target.value], skill.clips) },
                  texts: texts && Object.keys(texts).length ? texts : undefined,
                });
              }}
            >
              {code ? null : <option value={skill.code}>None</option>}
              <optgroup label="Plain">
                {Object.keys(SKILLS).filter((key) => key.startsWith("plain-")).map((key) => (
                  <option key={key} value={key}>{key[6].toUpperCase() + key.slice(7)}</option>
                ))}
              </optgroup>
              <optgroup label="Written for a unit">
                {written.map((key) => <option key={key} value={key}>{nameOf(key)}</option>)}
              </optgroup>
            </select>
          </label>}
          {facts?.clips.length ? (
            <Field name="Clips">
              {SLOTS.filter(({ used }) => code && used(code)).map(({ key, name }) => (
                <label className="choice" key={key}>
                  {name}
                  <ClipSelect clips={facts.clips} value={skill.clips[key]?.name ?? ""} none="None" onChange={(clip) => setClip(key, clip)} />
                </label>
              ))}
              <label className="choice">
                Ordinary attack
                <ClipSelect
                  clips={facts.clips} value={unit.sprite.attack ?? ""} none="Found by name"
                  onChange={(clip) => onChange({ sprite: entry(unit.sprite, "attack", clip || undefined) })}
                />
              </label>
            </Field>
          ) : null}
        </div>
        <div className="official">
          <h2>{options.length > 1 ? "Skills to pick from" : "In Arknights"}</h2>
          {typeof answer === "string" ? <p>{answer}</p> : facts && options.length > 1 ? options.map((option, index) => (
            <button key={option.look} aria-pressed={option.look === look} disabled={!facts.clips.length} onClick={() => option.look === look || pick(option)}>
              <strong>{option.name}</strong>
              <span><Told unit={unit} option={option} official={facts.official} index={index} /></span>
            </button>
          )) : facts ? facts.official.map(({ name, text }) => (
            <article key={name} data-used={name === skill.name || undefined}>
              <h3>{name}</h3>
              <p>{text}</p>
            </article>
          )) : <p>Loading</p>}
        </div>
      </div>

      <aside aria-label={unit.name}>
        <input className="title" aria-label="Name" placeholder="Name" value={unit.name} maxLength={40} onChange={({ target }) => onChange({ name: target.value })} />
        {gaps.length ? (
          <Field name="Not available">
            <dl className="gaps">
              {gaps.map(({ what, why }) => <div key={what}><dt>{what}</dt><dd>{why}</dd></div>)}
            </dl>
          </Field>
        ) : null}
        {unit.takenBy ? <Field name="Taken"><p>{unit.takenBy === "augment" ? "With a hero augment" : "After enough takedowns at 3 stars"}</p></Field> : null}
        {/* A form costs what its unit does. */}
        {unit.formOf ? null : (
          <Field name="Cost">
            <div className="costs" role="group" aria-label="Cost">
              {([1, 2, 3, 4, 5] as Cost[]).map((cost) => (
                <button key={cost} style={tint(COST_COLOR[cost])} aria-pressed={unit.cost === cost} onClick={() => onChange({ cost })}>{cost}</button>
              ))}
            </div>
          </Field>
        )}
        {([["origin", "Origin"], ["class", "Class"]] as const).map(([kind, title]) => (
          <Field key={kind} name={title}>
            <div className="chips" role="group" aria-label={title}>
              {set.traits.filter((trait) => trait.kind === kind).map(({ id, name }) => {
                const has = unit.traits.includes(id);
                return (
                  <button key={id} aria-pressed={has} onClick={() => onChange({ traits: inOrder(set, has ? unit.traits.filter((one) => one !== id) : [...unit.traits, id]) })}>
                    <Mark url={traitIcon(id)} />{name}
                  </button>
                );
              })}
            </div>
          </Field>
        ))}
        <Field name="Role">
          <div className="chips" role="group" aria-label="Role">
            {(Object.keys(JOBS) as Job[]).map((job) => (
              <button key={job} aria-pressed={unit.job === job} onClick={() => onChange({ job })}><JobName job={job} /></button>
            ))}
          </div>
        </Field>
        <Field name="Base stats">
          <div className="chips" role="group" aria-label="Base stats">
            {ROLES.map((role) => (
              <button key={role} aria-pressed={unit.role === role} onClick={() => onChange({ role })}>
                <Mark url={artUrl("class", CLASS_BY_ROLE[role])} />{role[0].toUpperCase() + role.slice(1)}
              </button>
            ))}
          </div>
        </Field>
        <Field name="Stats">
          <table>
            <thead><tr><th /><th>Base</th><th>In play</th></tr></thead>
            <tbody>
              {(Object.keys(STATS) as (keyof RoleStats)[]).map((key) => {
                const { name, step } = STATS[key];
                const [low, high] = STAT_LIMITS[key];
                const played = stats[key];
                return (
                  <tr key={key}>
                    <th>{name}</th>
                    <td><Amount label={name} value={own[key]} usual={usual[key]} low={low} high={high} step={step} onChange={(next) => setStat(key, next)} /></td>
                    <td>{key === "speed" ? played.toFixed(2) : Math.round(played)}</td>
                  </tr>
                );
              })}
              <tr>
                <th>Range</th>
                <td><Amount label="Range" value={unit.range} low={1} high={MOST_RANGE} onChange={(range) => onChange({ range })} /></td>
                <td>{stats.range}</td>
              </tr>
            </tbody>
          </table>
        </Field>
        <button className="remove" onClick={onRemove}>Remove from the set</button>
      </aside>
    </>
  );
}

function ClipSelect({ clips, value, none, onChange }: { clips: Facts["clips"]; value: string; none: string; onChange: (name: string) => void }) {
  const missing = value && !clips.some(({ name }) => name === value);
  return (
    <select value={value} onChange={({ target }) => onChange(target.value)}>
      <option value="">{none}</option>
      {missing ? <option value={value}>{value} (missing)</option> : null}
      {clips.filter(({ duration }) => duration > 0).map(({ name, duration, hits }) => (
        <option key={name} value={name}>{name}, {duration.toFixed(1)} s{hits.length ? `, ${hits.length} ${hits.length === 1 ? "hit" : "hits"}` : ""}</option>
      ))}
    </select>
  );
}
