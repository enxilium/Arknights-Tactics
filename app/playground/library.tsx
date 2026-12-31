// Everything that can be put on the board: units, items, and the augments that change a fight.
import { memo, useMemo, useState, type CSSProperties, type PointerEvent } from "react";
import { traitIcon } from "@/lib/art";
import type { Comp } from "@/lib/comps";
import { augment, textOf, type AugmentDef } from "@/lib/game/augments/list";
import { labelOf, ownTraits } from "@/lib/game/forms";
import { itemEffect, itemName } from "@/lib/game/items";
import { unitStats, type Side } from "@/lib/game/combat";
import { copiesForStar } from "@/lib/game/rules";
import { JOBS, TRAIT_BY_ID, unitDef, type UnitDef } from "@/lib/game/set";
import { countTraits } from "@/lib/game/traits";
import { Field, FIGHT_AUGMENTS, FIGHTERS, GOODS, type Parts } from "@/lib/playground";
import { JobName, Mark, Money, Portrait, Rank, StatText, tint, TraitName } from "../play/card";
import { SkillText } from "../play/hud";
import { ItemCard, itemLabel, ItemTile } from "../play/items";
import { COST_COLOR } from "../play/palette";
import type { Sandbox, Taken } from "./sandbox";

export const TABS = { units: "Units", items: "Items", augments: "Augments", saved: "Saved" } as const;
export type Tab = keyof typeof TABS;
export const SIDES = ["Blue", "Red"] as const;

/** What a pointer does to an entry. A click comes through onClick as ever. */
export type Grip = {
  onPointerDown(event: PointerEvent<HTMLElement>, what: Taken): void;
  onPointerMove(event: PointerEvent<HTMLElement>): void;
  onPointerUp(event: PointerEvent<HTMLElement>): void;
  onPointerCancel(): void;
  /** Does what a click asks for, unless it was the end of a drag. */
  click(run: () => void): void;
};

type Seen = ({ kind: "unit"; unit: UnitDef } | { kind: "item"; parts: Parts }) & { style: CSSProperties };

const GROUPS = { markOne: "Mark I", markTwo: "Mark II", markThree: "Mark III", emblems: "Emblems", lent: "Trait items" } as const;
const RARITIES = { silver: "Silver", gold: "Gold", prismatic: "Prismatic" } as const;

const traitName = (id: string) => TRAIT_BY_ID.get(id)?.name ?? id;
/** Whether every word is somewhere in what an entry is about. */
const meets = (query: string, ...about: string[]) => {
  const text = about.join(" ").toLowerCase().replaceAll("’", "'");
  return query.toLowerCase().replaceAll("’", "'").split(/\s+/).every((word) => text.includes(word));
};

/** Beside the entry, on whichever side of it there is more room. */
function beside(element: HTMLElement): CSSProperties {
  const { top, bottom } = element.getBoundingClientRect();
  return top < window.innerHeight / 2 ? { top: Math.max(8, top) } : { bottom: Math.max(8, window.innerHeight - bottom) };
}

export const Library = memo(function Library({ box, tab, onTab, query, onQuery, grip, side, taken, comps, dropped, loaded }: {
  box: Sandbox;
  tab: Tab;
  onTab: (tab: Tab) => void;
  query: string;
  onQuery: (query: string) => void;
  grip: Grip;
  side: Side;
  /** The chosen side's augments, by id. */
  taken: string;
  comps: Comp[];
  dropped: Sandbox["dropped"];
  /** The saved team that the chosen side fields. */
  loaded: string | null;
}) {
  const [seen, setSeen] = useState<Seen | null>(null);
  const moving = { onPointerMove: grip.onPointerMove, onPointerUp: grip.onPointerUp, onPointerCancel: grip.onPointerCancel };
  const units = FIGHTERS.filter((unit) => meets(query, unit.name, JOBS[unit.job], ...unit.traits.map(traitName)));
  const goods = Object.entries(GOODS()).map(([group, list]) => ({
    name: GROUPS[group as keyof typeof GROUPS],
    list: list.filter((parts) => meets(query, itemName({ parts }), itemEffect({ parts }) ?? "")),
  }));
  const augments = FIGHT_AUGMENTS.filter(({ id, name }) => meets(query, name, textOf({ id, count: 0 })));
  const teams = useMemo(() => comps.map(({ name, team }) => ({ name, field: Field.decode(team)! })), [comps]);
  const saved = teams.filter(({ name, field }) => meets(query, name, ...field.fielded(0).flatMap(({ id }) => [unitDef(id).name, ...unitDef(id).traits.map(traitName)])));
  const nothing = { saved: saved.length + Number(!!dropped), units: units.length, items: goods.flatMap(({ list }) => list).length, augments: augments.length }[tab] === 0;
  return (
    <section className="library" aria-label="Library">
      <header>
        <div className="tabs" role="tablist">
          {(Object.keys(TABS) as Tab[]).map((key) => <button key={key} role="tab" aria-selected={tab === key} onClick={() => onTab(key)}>{TABS[key]}</button>)}
        </div>
        <input type="search" value={query} placeholder={{ units: "Name, trait or role", items: "Name or effect", augments: "Name or effect", saved: "Name, unit or trait" }[tab]} aria-label="Search" onChange={({ target }) => onQuery(target.value)} />
        {tab === "items" ? null : (
          <div className="sides" role="group" aria-label="Add to">
            {SIDES.map((name, index) => <button key={name} data-side={index} aria-pressed={side === index} onClick={() => box.choose(index as Side)}>{name}</button>)}
          </div>
        )}
      </header>
      <div className="shelf" key={tab} onPointerLeave={() => setSeen(null)} onScroll={() => setSeen(null)}>
        {nothing ? <p className="nothing">{tab === "saved" && !comps.length ? "No saved teams yet." : `Nothing matches “${query}”.`}</p> : null}
        {tab === "units" ? [1, 2, 3, 4, 5].map((cost) => {
          const tier = units.filter((unit) => unit.cost === cost);
          return tier.length ? (
            <ul key={cost} className="people" style={tint(COST_COLOR[cost as 1])} aria-label={`Cost ${cost}`}>
              {tier.map((unit) => (
                <li key={unit.id}>
                  <button
                    aria-label={labelOf(unit)}
                    onClick={() => grip.click(() => box.put(unit.id))}
                    onPointerDown={(event) => grip.onPointerDown(event, { kind: "unit", id: unit.id })}
                    onPointerEnter={({ currentTarget }) => setSeen({ kind: "unit", unit, style: beside(currentTarget) })}
                    {...moving}
                  >
                    <Portrait className="likeness" unit={unit} />
                    <span>{ownTraits(unit).map((id) => <Mark key={id} url={traitIcon(id)} />)}{unit.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null;
        }) : null}
        {tab === "items" ? goods.map(({ name, list }) => list.length ? (
          <section key={name}>
            <h3>{name}</h3>
            <ul className="goods">
              {list.map((parts) => (
                <li key={parts.join("+")}>
                  <button
                    className="item"
                    aria-label={itemLabel({ uid: 0, parts })}
                    onClick={() => grip.click(() => box.give(parts))}
                    onPointerDown={(event) => grip.onPointerDown(event, { kind: "item", parts })}
                    onPointerEnter={({ currentTarget }) => setSeen({ kind: "item", parts, style: beside(currentTarget) })}
                    {...moving}
                  >
                    <ItemTile parts={parts} />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null) : null}
        {tab === "augments" ? (Object.keys(RARITIES) as AugmentDef["rarity"][]).map((rarity) => {
          const tier = augments.filter((one) => one.rarity === rarity);
          return tier.length ? (
            <section key={rarity} data-rarity={rarity}>
              <h3>{RARITIES[rarity]}</h3>
              <ul className="boons">
                {tier.map(({ id, name }) => (
                  <li key={id}>
                    <button data-side={side} aria-pressed={taken.split(",").includes(id)} onClick={() => box.edit((field) => field.toggleAugment(side, id))}>
                      <strong>{name}</strong>
                      <span><StatText text={textOf({ id, count: 0 })} /></span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null;
        }) : null}
        {tab === "saved" ? (
          <ul className="comps">
            {[...saved.map(({ name, field }) => <SavedTeam key={name} box={box} name={name} field={field} side={side} loaded={loaded === name} />)]
              .toSpliced(dropped?.index ?? 0, 0, ...(dropped ? [(
                <li key=" dropped" className="dropped">
                  <span>{dropped.comp.name} removed</span>
                  <button className="plain" onClick={() => box.putBack()}>Put back</button>
                </li>
              )] : []))}
          </ul>
        ) : null}
      </div>
      {seen?.kind === "item" ? <ItemCard className="shown" style={seen.style} item={{ uid: 0, parts: seen.parts }} /> : null}
      {seen?.kind === "unit" ? <UnitCard unit={seen.unit} style={seen.style} /> : null}
    </section>
  );
});

/** A saved team: its name, what it costs, who is in it and the traits they reach. A click fields it. */
const SavedTeam = memo(function SavedTeam({ box, name, field, side, loaded }: { box: Sandbox; name: string; field: Field; side: Side; loaded: boolean }) {
  const units = field.fielded(0).sort((a, b) => unitDef(b.id).cost - unitDef(a.id).cost || b.star - a.star);
  const reached = countTraits(field.lineup(0).flatMap((unit) => unit ?? [])).filter(({ tier }) => tier);
  return (
    <li>
      <button className="comp" data-side={side} aria-pressed={loaded} onClick={() => box.load(name)}>
        <span className="title"><strong>{name}</strong><Money amount={units.reduce((sum, { id, star }) => sum + unitDef(id).cost * copiesForStar(star), 0)} /></span>
        <span className="faces">
          {units.map(({ uid, id, star }) => (
            <span key={uid} style={tint(COST_COLOR[unitDef(id).cost])} title={labelOf(unitDef(id))}>
              <Portrait className="likeness" unit={unitDef(id)} />
              {star > 1 ? <Rank star={star} /> : null}
            </span>
          ))}
        </span>
        <span className="kin">{reached.map(({ def, count }) => <span key={def.id}><Mark url={traitIcon(def.id)} />{def.name} <b>{count}</b></span>)}</span>
        {field.teams[0].augments.length ? <span className="with">{field.teams[0].augments.map(({ id }) => augment(id).name).join(", ")}</span> : null}
      </button>
      <button className="drop" aria-label={`Remove ${name}`} onClick={() => box.forget(name)}>×</button>
    </li>
  );
});

/** Who a unit is and what it does with one star. */
function UnitCard({ unit, style }: { unit: UnitDef; style: CSSProperties }) {
  return (
    <div className="paper itemcard shown who" style={style}>
      <header><strong>{labelOf(unit)}</strong><Money amount={unit.cost} /></header>
      <p className="kin"><JobName job={unit.job} />{unit.traits.map((id) => <span key={id}><TraitName id={id} /></span>)}</p>
      <p><b>{unit.skill.name}</b></p>
      <SkillText def={unit} might={{ ...unitStats(unit.id, 1, []), star: 1 }} />
    </div>
  );
}
