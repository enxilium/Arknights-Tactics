// The team planner: up to ten units and the traits they would make together.
import { useState } from "react";
import { traitIcon } from "@/lib/art";
import { arrivesAs } from "@/lib/game/heroes";
import { formsOf, TRAIT_BY_ID, TRAITS, UNITS, unitDef, type Cost, type UnitDef } from "@/lib/game/set";
import { countTraits } from "@/lib/game/traits";
import { PLAN_SIZE } from "@/lib/plan";
import { Mark, Money, Portrait, tint } from "./card";
import { COST_COLOR } from "./palette";
import type { Session } from "./session";

const COSTS = [1, 2, 3, 4, 5] as const satisfies Cost[];
const has = (unit: UnitDef, trait: string) => unit.traits.includes(trait) || formsOf(unit.id).some(({ traits }) => traits.includes(trait));

/** The traits a plan reaches first, then those it only starts. */
function Traits({ plan }: { plan: string[] }) {
  return (
    <ul className="reached" aria-label="Traits of this team">
      {countTraits(plan).map(({ def, count, tier }) => (
        <li key={def.id} data-tier={Math.min(tier, 4)}>
          <Mark url={traitIcon(def.id)} />
          <span>{def.name}</span>
          <b>{count}{def.tiers[tier] ? <small>/{def.tiers[tier]}</small> : null}</b>
        </li>
      ))}
    </ul>
  );
}

export function Planner({ session }: { session: Session }) {
  const { plan } = session;
  /** The unit pointed at, and the trait whose units are picked out. */
  const [seen, setSeen] = useState<UnitDef | null>(null);
  const [trait, setTrait] = useState<string | null>(null);
  if (!session.planning) return null;
  /** Its hero, for a player with the augment for it. */
  const shown = (id: string) => unitDef(arrivesAs(session.me, id));
  const full = plan.length === PLAN_SIZE;
  return (
    <section className="planner" role="dialog" aria-label="Team planner">
      <header>
        <h2>Team planner</h2>
        <b>{plan.length}<small>/{PLAN_SIZE}</small></b>
        <p style={seen ? tint(COST_COLOR[seen.cost]) : undefined}>
          {seen ? (
            <>
              <strong>{seen.name}</strong>
              <Money amount={seen.cost} />
              {seen.traits.map((id) => <span key={id}><Mark url={traitIcon(id)} />{TRAIT_BY_ID.get(id)?.name ?? id}</span>)}
            </>
          ) : trait ? <strong>{TRAIT_BY_ID.get(trait)!.name}</strong> : null}
        </p>
        <button disabled={!plan.length} onClick={() => session.clearPlan()}>Clear</button>
        <button aria-label="Close" onClick={() => session.togglePlanner()}>×</button>
      </header>
      <ol className="team">
        {Array.from({ length: PLAN_SIZE }, (_, index) => {
          const unit = plan[index] ? shown(plan[index]) : null;
          return (
            <li key={index} style={unit ? tint(COST_COLOR[unit.cost]) : undefined}>
              {unit ? (
                <button aria-label={`Take out ${unit.name}`} onClick={() => session.togglePlan(plan[index])}>
                  <Portrait className="likeness" unit={unit} />
                  <span>{unit.name}</span>
                </button>
              ) : null}
            </li>
          );
        })}
      </ol>
      <Traits plan={plan.map((id) => shown(id).id)} />
      <div className="filter" role="group" aria-label="Pick out a trait">
        {TRAITS.map(({ id, name }) => (
          <button key={id} aria-pressed={trait === id} aria-label={name} title={name} onClick={() => setTrait(trait === id ? null : id)}>
            <Mark url={traitIcon(id)} />
          </button>
        ))}
      </div>
      <div className="roster" onPointerLeave={() => setSeen(null)}>
        {COSTS.map((cost) => (
          <ul key={cost} style={tint(COST_COLOR[cost])} aria-label={`Cost ${cost}`}>
            {UNITS.filter((unit) => unit.cost === cost).map((unit) => {
              const planned = plan.includes(unit.id);
              const own = shown(unit.id);
              return (
                <li key={unit.id}>
                  <button
                    aria-pressed={planned}
                    aria-label={own.name}
                    data-dim={(trait !== null && !has(own, trait)) || undefined}
                    disabled={full && !planned}
                    onClick={() => session.togglePlan(unit.id)}
                    onPointerEnter={() => setSeen(own)}
                    onFocus={() => setSeen(own)}
                  >
                    <Portrait className="likeness" unit={own} />
                  </button>
                </li>
              );
            })}
          </ul>
        ))}
      </div>
    </section>
  );
}
