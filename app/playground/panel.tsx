// The right side of the playground: both teams, one unit up close, or how fights went.
import { useState, useSyncExternalStore } from "react";
import { artUrl, traitIcon } from "@/lib/art";
import { LONGEST_NAME } from "@/lib/comps";
import { augment } from "@/lib/game/augments/list";
import type { Fighter, Side } from "@/lib/game/combat";
import { noteRoom } from "@/lib/game/echoes";
import { labelOf } from "@/lib/game/forms";
import { isKnight } from "@/lib/game/glory";
import { itemName, traitsOf } from "@/lib/game/items";
import { describeBoss } from "@/lib/game/mob-boss";
import { copiesForStar, ITEMS_PER_UNIT } from "@/lib/game/rules";
import { npcDef, unitDef } from "@/lib/game/set";
import { skillName, STATS, type Stat } from "@/lib/game/skills";
import { countTraits } from "@/lib/game/traits";
import { GROWING, marginOf, type Purse } from "@/lib/playground";
import { Banner, JobName, Mark, Money, Portrait, Rank, Reach, StatMark, StatText, tint } from "../play/card";
import { Conditions, Meter, Notes, Scaling, SkillText, Tags, TraitTip, useOpened, Vacant } from "../play/hud";
import { HeldItem, itemLabel, ItemTile } from "../play/items";
import { STEPS } from "../play/landmarks";
import { COLOR, COST_COLOR } from "../play/palette";
import { SIDES } from "./library";
import { POSES } from "./poses";
import { GATHERS, type Sandbox } from "./sandbox";

/** The panel. `onTrait` looks a trait's units up in the library. */
export function Panel({ box, onTrait }: { box: Sandbox; onTrait: (name: string) => void }) {
  if (box.selected !== null) return <UnitPanel box={box} uid={box.selected} />;
  const has = box.fight || box.score || box.left;
  const panel = has ? box.panel : "teams";
  return (
    <aside className="panel">
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={panel === "teams"} onClick={() => box.show("teams")}>Teams</button>
        <button role="tab" aria-selected={panel === "results"} disabled={!has} onClick={() => box.show("results")}>Results</button>
      </div>
      {panel === "results" ? <Results box={box} /> : <Teams box={box} onTrait={onTrait} />}
    </aside>
  );
}

// ---- Teams -------------------------------------------------------------------


/** A side's units as its traits count them. */
const units = (box: Sandbox, side: Side) => box.plan.lineup(side).flatMap((unit) => unit ?? []);

/** A trait of one side that is pointed at, and how far down the window it is. */
type Pointed = { side: Side; id: string; top: number };

function Teams({ box, onTrait }: { box: Sandbox; onTrait: (name: string) => void }) {
  const { open, entry, leave, stay } = useOpened<Pointed>();
  const team = open ? units(box, open.side) : [];
  const trait = open && countTraits(team).find(({ def }) => def.id === open.id);
  const card = (side: Side) => <TeamCard box={box} side={side} onTrait={onTrait} open={open?.side === side ? open.id : null} entry={entry} />;
  // The card lies beside the list, which would cut it off.
  return (
    <div className="both" onPointerLeave={leave}>
      <div className="teams" onScroll={leave}>
        {card(1)}
        <button className="plain" disabled={!box.plan.fielded(0).length && !box.plan.fielded(1).length} onClick={() => box.swap()}>⇅ Swap sides</button>
        {card(0)}
      </div>
      {trait ? <div className="beside" style={{ top: open.top }} onPointerEnter={stay}><TraitTip key={`${open.side}${open.id}`} team={team} def={trait.def} tier={trait.tier} /></div> : null}
    </div>
  );
}

function TeamCard({ box, side, onTrait, open, entry }: {
  box: Sandbox;
  side: Side;
  onTrait: (name: string) => void;
  /** The trait whose card is open. */
  open: string | null;
  entry: ReturnType<typeof useOpened<Pointed>>["entry"];
}) {
  const { plan } = box;
  const team = plan.teams[side];
  const fielded = units(box, side);
  const name = box.savedAs(side);
  const other = side ? 0 : 1;
  const worth = fielded.reduce((sum, { id, star }) => sum + unitDef(id).cost * copiesForStar(star), 0);
  const empty = !fielded.length && !team.augments.length;
  // Only what makes a difference to this team is asked for.
  const purse: [keyof Purse, string][] = [
    ...box.landmarks.filter(({ kind, rival }) => rival === (side === 1) && kind !== "kazimierz").map(({ kind, tally }): [keyof Purse, string] => [GATHERS[kind], tally.name]),
    ...(fielded.some(({ id }) => isKnight(id)) ? [["glory", "Glory"] as [keyof Purse, string]] : []),
    ...(team.augments.some(({ id }) => id === "backs-to-the-wall") ? [["health", "Player health"] as [keyof Purse, string]] : []),
  ];
  return (
    <section className="team-card" data-side={side} aria-label={`${SIDES[side]} team`}>
      <header>
        <h2>{SIDES[side]}</h2>
        <span>{fielded.length} {fielded.length === 1 ? "unit" : "units"}</span>
        <span className="worth" title="What all copies of these units cost"><Money amount={worth} /></span>
        {name ? <p>{name}</p> : null}
      </header>
      <ul className="reached" aria-label="Traits">
        {countTraits(fielded).map(({ def, count, tier }) => (
          <li key={def.id} data-tier={Math.min(tier, 4)} data-open={open === def.id || undefined} {...entry((element) => ({ side, id: def.id, top: element.getBoundingClientRect().top }))}>
            <button onClick={() => onTrait(def.name)}>
              <Mark url={traitIcon(def.id)} />
              <span>{def.name}</span>
              <b>{count}{def.tiers[tier] ? <small>/{def.tiers[tier]}</small> : null}</b>
            </button>
          </li>
        ))}
      </ul>
      {team.augments.length ? (
        <ul className="chosen" aria-label="Augments">
          {team.augments.map(({ id, count }) => {
            const { name, rarity } = augment(id);
            return (
              <li key={id} data-rarity={rarity}>
                <span>{name}</span>
                {GROWING[id] ? <Amount label={GROWING[id]} value={count} onChange={(value) => box.edit((field) => field.count(side, id, value))} /> : null}
                <button aria-label={`Remove ${name}`} onClick={() => box.edit((field) => field.toggleAugment(side, id))}>×</button>
              </li>
            );
          })}
        </ul>
      ) : null}
      {purse.length ? (
        <div className="purses">
          {purse.map(([key, label]) => {
            const kind = box.landmarks.find((one) => one.rival === (side === 1) && GATHERS[one.kind] === key)?.kind;
            return (
              <div key={key} className="purse">
                <Amount label={label} value={team[key]} onChange={(value) => box.edit((field) => field.set(side, { [key]: value }))} />
                {kind ? (
                  <div className="steps" role="group" aria-label={`Show what happens on the board as ${label} reaches`}>
                    {STEPS[kind].map((step) => <button key={step} onClick={() => box.reach(side, kind, step)}>{step}</button>)}
                    {kind === "karlan" ? <button onClick={() => box.reach(side, kind, 0)}>Cash out</button> : null}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}
      <footer>
        <Saving box={box} side={side} disabled={!fielded.length} />
        <button className="plain" disabled={!plan.fielded(other).length} onClick={() => box.copy(other, side)}>Copy {SIDES[other]}</button>
        <button className="plain" disabled={empty} onClick={() => box.clear(side)}>Clear</button>
      </footer>
    </section>
  );
}

/** Asks for a name, then saves the team under it. */
function Saving({ box, side, disabled }: { box: Sandbox; side: Side; disabled: boolean }) {
  const [name, setName] = useState<string | null>(null);
  if (name === null || disabled) return <button className="plain" disabled={disabled} onClick={() => setName(box.nameFor(side))}>Save</button>;
  return (
    <form
      className="saving"
      onSubmit={(event) => {
        event.preventDefault();
        if (box.keep(side, name)) setName(null);
      }}
    >
      <input
        autoFocus value={name} maxLength={LONGEST_NAME} aria-label={`Name of the ${SIDES[side]} team`}
        onChange={({ target }) => setName(target.value)}
        onFocus={({ target }) => target.select()}
        onKeyDown={({ key }) => key === "Escape" && setName(null)}
      />
      <button className="plain" disabled={!name.trim()}>{box.taken(name) ? "Replace" : "Save"}</button>
    </form>
  );
}

function Amount({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  /** What is being typed, which may not be a number yet. */
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <label className="amount">
      <span>{label}</span>
      <input
        type="number" min={0} value={typed ?? value}
        onChange={({ target }) => {
          setTyped(target.value);
          if (target.value !== "") onChange(target.valueAsNumber);
        }}
        onBlur={() => setTyped(null)}
      />
    </label>
  );
}

// ---- One unit ----------------------------------------------------------------

function UnitPanel({ box, uid }: { box: Sandbox; uid: number }) {
  useSyncExternalStore(box.subscribe, box.beat);
  const unit = box.plan.unit(uid)!;
  const { side } = box.plan.seatOf(uid)!;
  // While no fight is on, these are the stats that one would begin with, traits and augments included.
  const live = box.fight?.fighters.find((one) => one.uid === uid);
  const fighter = live ?? box.plan.fight(1).fighters.find((one) => one.uid === uid)!;
  const def = unitDef(unit.id);
  const might = { attack: fighter.attack, power: fighter.power, star: unit.star, glory: isKnight(unit.id) ? fighter.renown : undefined };
  const kingpin = fighter.items.find(({ parts }) => parts[0] === "kingpin");
  const boss = kingpin ? describeBoss(unit.id, kingpin.level) : null;
  const rows: [Stat, string][] = [
    ["attack", String(Math.round(fighter.attack))],
    ["power", String(Math.round(fighter.power * 100))],
    ["speed", fighter.speed.toFixed(2)],
    ["armor", String(Math.round(fighter.armor))],
    ["resist", String(Math.round(fighter.resist))],
    ["crit", `${Math.round(fighter.crit * 100)}%`],
  ];
  return (
    <aside className="details" style={tint(COST_COLOR[def.cost])} aria-label={`${def.name}, ${SIDES[side]}`}>
      <Banner unit={def} star={unit.star}><Tags key={uid} team={units(box, side)} traits={traitsOf(unit.id, unit.items)} /></Banner>
      <button className="close" aria-label="Close" onClick={() => box.select(null)}>×</button>
      <div className="raise" role="group" aria-label="Star level">
        {[1, 2, 3].map((star) => <button key={star} aria-pressed={unit.star === star} onClick={() => box.edit((field) => field.raise(uid, star))}><Rank star={star} /></button>)}
      </div>
      <Meter kind="health" value={fighter.hp} max={fighter.maxHp} label="Health" />
      {fighter.maxSp ? <Meter kind="sp" value={fighter.sp} max={fighter.maxSp} label="SP" /> : null}
      {fighter.magazine ? <Meter kind="rounds" value={Math.floor(fighter.rounds)} max={fighter.magazine} label="Rounds" /> : null}
      <div className="paper record">
        <dl>{rows.map(([stat, value]) => <div key={stat}><dt><StatMark stat={stat} /><span aria-hidden="true">{STATS[stat]}</span></dt><dd>{value}</dd></div>)}</dl>
        {live && box.fight ? <Conditions list={box.fight.statusesOf(live)} /> : null}
        <div className="ability"><h3>{skillName(def, unit.star)}{live && noteRoom(def.traits) ? <Notes count={live.notes} /> : null}</h3><SkillText def={def} might={might} /><Scaling def={def} might={might} /></div>
        {boss ? <div className="ability"><h3>{boss.name}</h3><p><StatText text={boss.text} brief /></p></div> : null}
      </div>
      <div className="poses">
        {POSES.map(({ title, poses }) => (
          <section key={title}>
            <h3>{title}</h3>
            <div className="steps" role="group" aria-label={`Show on ${def.name}: ${title}`}>
              {poses.map(({ id, label }) => <button key={id} aria-pressed={box.posed(uid).has(id)} onClick={() => box.pose(uid, id)}>{label}</button>)}
            </div>
          </section>
        ))}
      </div>
      <div className="calling"><JobName job={def.job} /><Reach range={fighter.range} /></div>
      <ul className="held" aria-label="Items">
        {fighter.items.map((item) => (
          <HeldItem key={item.uid} item={item} holder={unit.id}>
            <button className="item" aria-label={`Take off ${itemName(item)}. ${itemLabel(item, unit.id)}`} onClick={() => box.edit((field) => field.unequip(uid, item.uid))}>
              <ItemTile parts={item.parts} /><i aria-hidden="true">×</i>
            </button>
          </HeldItem>
        ))}
        <Vacant count={ITEMS_PER_UNIT - fighter.items.length} />
      </ul>
      <button className="plain remove" onClick={() => box.edit((field) => field.remove(uid))}>Remove from {SIDES[side]}<kbd>⌫</kbd></button>
    </aside>
  );
}

// ---- Results -----------------------------------------------------------------

const COUNTS = { damageDealt: "Damage", healed: "Healing", blocked: "Blocked", taken: "Taken" } as const;
type Count = keyof typeof COUNTS;
type Entry = Record<Count, number> & { key: number; uid: number; id: string; npc?: boolean; side: Side; star: number; fallen: boolean; /** Share of fights it lived through. */ survived?: number };

const short = (value: number) => (value < 9999.5 ? String(Math.round(value)) : `${(value / 1000).toFixed(1)}k`);
const percent = (share: number) => `${Math.round(share * 100)}%`;
const entryOf = (one: Fighter): Entry => ({ key: one.id, uid: one.uid, id: one.defId, npc: one.npc, side: one.side, star: one.star, fallen: !one.alive, damageDealt: one.damageDealt, healed: one.healed, blocked: one.blocked, taken: one.taken });

function Results({ box }: { box: Sandbox }) {
  useSyncExternalStore(box.subscribe, box.beat);
  const [count, setCount] = useState<Count>("damageDealt");
  const { fight, score } = box;
  const entries = fight
    ? fight.fighters.filter(({ sacrificed }) => !sacrificed).map(entryOf)
    : (score?.units ?? []).map((one): Entry => ({ ...one, key: one.uid, fallen: false }));
  const most = Math.max(0, ...entries.map((one) => one[count]));
  return (
    <div className="results">
      {fight ? <Verdict fight={fight} paused={box.paused} /> : <Odds box={box} />}
      <section className="tracker" data-count={count} aria-label={fight ? "This fight" : "On average"}>
        <div role="tablist">
          {(Object.keys(COUNTS) as Count[]).map((key) => <button key={key} role="tab" aria-selected={key === count} onClick={() => setCount(key)}>{COUNTS[key]}</button>)}
        </div>
        {([1, 0] as const).map((side) => {
          const team = entries.filter((one) => one.side === side).sort((a, b) => b[count] - a[count] || b.damageDealt - a.damageDealt || a.key - b.key);
          return (
            <section key={side} data-side={side}>
              <h3><span>{SIDES[side]}</span>{fight ? null : <small>Survived</small>}<b>{short(team.reduce((sum, one) => sum + one[count], 0))}</b></h3>
              <ol>{team.map((entry) => <Row key={entry.key} entry={entry} value={entry[count]} most={most} onPick={entry.npc ? undefined : () => box.select(entry.uid)} />)}</ol>
            </section>
          );
        })}
      </section>
    </div>
  );
}

function Row({ entry: { id, npc, star, fallen, survived }, value, most, onPick }: { entry: Entry; value: number; most: number; onPick?: () => void }) {
  const def = npc ? null : unitDef(id);
  return (
    <li style={tint(def ? COST_COLOR[def.cost] : COLOR.enemy)} data-none={value < 0.5 || undefined} data-fallen={fallen || undefined} onClick={onPick}>
      {def ? <Portrait className="likeness" unit={def} /> : <span className="portrait likeness" style={{ backgroundImage: `url("${artUrl("npc", id)}")` }} />}
      <i style={{ transform: `scaleX(${most ? value / most : 0})` }} />
      <span>{def ? labelOf(def) : npcDef(id).name}{star > 1 ? <Rank star={star} /> : null}</span>
      {survived === undefined ? null : <small>{percent(survived)}</small>}
      <b>{short(value)}</b>
    </li>
  );
}

function Verdict({ fight, paused }: { fight: NonNullable<Sandbox["fight"]>; paused: boolean }) {
  const { result, time } = fight;
  const winner = result?.winner ?? null;
  return (
    <header className="verdict" data-side={winner ?? undefined} role="status">
      <strong>{!result ? (paused ? "Paused" : "Fighting") : winner === null ? "Draw" : `${SIDES[winner]} wins`}</strong>
      <span>{time.toFixed(1)} s</span>
      {result && winner !== null ? <span>{result.survivors[winner]} left</span> : null}
    </header>
  );
}

/** Who wins how often, and how sure that is. */
function Odds({ box: { score, before, left } }: { box: Sandbox }) {
  if (!score) return null;
  const { fights, wins, draws, seconds } = score;
  const share = wins[0] / fights;
  return (
    <header className="chances" role="status" aria-busy={left > 0}>
      <div className="rates"><strong data-side={0}>{percent(share)}</strong><strong data-side={1}>{percent(wins[1] / fights)}</strong></div>
      <div className="scale" aria-hidden="true"><i data-side={0} style={{ flexGrow: wins[0] }} /><i style={{ flexGrow: draws }} /><i data-side={1} style={{ flexGrow: wins[1] }} /></div>
      <dl>
        <div><dt>Fights</dt><dd>{fights}</dd></div>
        <div title="Blue’s true rate is within this in 19 of 20 cases"><dt>Margin</dt><dd>±{(marginOf(wins[0], fights) * 100).toFixed(1)}%</dd></div>
        <div><dt>Average length</dt><dd>{seconds.toFixed(1)} s</dd></div>
        {draws ? <div><dt>Draws</dt><dd>{draws}</dd></div> : null}
        {before === null ? null : <div><dt>Blue before the change</dt><dd>{percent(before)}</dd></div>}
      </dl>
    </header>
  );
}
