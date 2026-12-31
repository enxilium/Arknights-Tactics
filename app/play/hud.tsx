import { useEffect, useLayoutEffect, useRef, useState, type FocusEvent, type PointerEvent, type ReactNode, type CSSProperties } from "react";
import { ARENAS } from "@/lib/arenas";
import { artUrl, itemUrl, traitIcon } from "@/lib/art";
import { augment, AUGMENTS } from "@/lib/game/augments/list";
import { unitStats } from "@/lib/game/combat";
import type { Game, Player } from "@/lib/game/game";
import { traitsOf, type Item } from "@/lib/game/items";
import { describeBoss } from "@/lib/game/mob-boss";
import { npcRound } from "@/lib/game/rounds";
import { forecast, type Range } from "@/lib/game/income";
import * as R from "@/lib/game/rules";
import { noteRoom } from "@/lib/game/echoes";
import { isKnight } from "@/lib/game/glory";
import { arrivesAs, takedownText, worthOf } from "@/lib/game/heroes";
import { recommended } from "@/lib/game/modules";
import { JOBS, LINES, lineOf, TRAIT_BY_ID, formsOf, npcDef, unitDef, type Cost, type UnitDef } from "@/lib/game/set";
import { describeSkill, scaling, skillName, STATS, type Measure, type Might, type Stat } from "@/lib/game/skills";
import { tallyOf, type Tally } from "@/lib/game/tally";
import { activeTrait, countTraits, describeTrait, membersOf, type ActiveTrait, type Fielded } from "@/lib/game/traits";
import { AugmentOffers, BoardSwitch, Holder } from "./augments";
import { Banner, CardFace, JobName, Mark, Money, Nameplate, Pieces, Portrait, Rank, Reach, StatMark, StatText, tint, TraitName } from "./card";
import { FormSwitch } from "./forms";
import { Arrivals } from "./arrivals";
import { Hint, useBeat } from "./hint";
import { HeldItem, ItemCard, ItemTile, itemLabel, Recommended, REMOVER_TEXT, RemoverCard, RemoverTile } from "./items";
import { Lmd, LungmenSwitch, Wares } from "./lungmen";
import { STATUS_NAME, type Status } from "@/lib/game/status";
import { COLOR, COST_COLOR, STATUS_COLOR } from "./palette";
import type { Notices } from "./notices";
import { Planner } from "./planner";
import { PropCard } from "./prop-card";
import { Answers, Asked, Fusing } from "./question";
import type { Session } from "./session";
import { Tracker } from "./tracker";
import { Chests } from "./ursus";

/** A picture that leaves its frame empty when it was never downloaded. */
function Picture({ url, className }: { url: string; className: string }) {
  return <span className={className} aria-hidden="true" style={{ backgroundImage: `url("${url}")` }} />;
}

/** The rail always shows full columns of this height, so held items stand out from empty places. */
const ITEM_ROWS = 10;

export function Vacant({ count }: { count: number }) {
  return Array.from({ length: count }, (_, index) => <li key={index} className="vacant" aria-hidden="true" />);
}

/** What the pointer carries over the interface. A unit from the shop turns into its sprite once it is over the board. */
function Carried({ session }: { session: Session }) {
  const { drag, me } = session;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const follow = () => {
      if (session.drag && box.current) box.current.style.translate = `${session.drag.x}px ${session.drag.y}px`;
    };
    follow();
    window.addEventListener("pointermove", follow);
    return () => window.removeEventListener("pointermove", follow);
  }, [session]);
  const item = drag?.kind === "item" ? me.items.find(({ uid }) => uid === drag.itemUid) : null;
  const unit = drag?.kind === "card" && !drag.out ? unitDef(arrivesAs(session.me, drag.id)) : null;
  return (
    <div ref={box} className="carried" aria-hidden="true">
      {item ? <ItemTile parts={item.parts} /> : null}
      {drag?.kind === "remover" ? <RemoverTile /> : null}
      {unit ? <span style={tint(COST_COLOR[unit.cost])}><Portrait className="likeness" unit={unit} /></span> : null}
    </div>
  );
}

type SlotHandler = (event: PointerEvent<HTMLButtonElement>, id: number) => void;
/** What was taken from the item rail. */
type Held = { kind: "item"; itemUid: number } | { kind: "remover" };

export function Hud({
  session,
  leave,
  onLeave,
  onItemDown,
  onItemMove,
  onItemUp,
  onItemCancel,
  onCardOut,
}: {
  session: Session;
  leave: string;
  onLeave: () => void;
  onItemDown: (event: PointerEvent<HTMLButtonElement>, held: Held) => void;
  onItemMove: (event: PointerEvent<HTMLButtonElement>) => void;
  onItemUp: (event: PointerEvent<HTMLButtonElement>) => void;
  onItemCancel: () => void;
  /** A shop card was pressed, and the pointer has left it. */
  onCardOut: SlotHandler;
}) {
  const { drag, preview } = session;
  // Held over another component on the item bench.
  const joined = preview && !preview.at ? preview.items[0] : null;
  const { items, removers } = session.me;
  const kept = items.length + (removers ? 1 : 0);
  const moving = { onPointerMove: onItemMove, onPointerUp: onItemUp, onPointerCancel: onItemCancel };
  return (
    <>
      <Augments session={session} />
      <StageBar session={session} />
      {session.online ? null : <Debug session={session} />}
      <div className="left">
        <ul className="items" aria-label="Items" data-dragging={session.drag !== null || undefined}>
          {removers ? (
            <Hint className="slot" data-lifted={drag?.kind === "remover" || undefined} card={() => <RemoverCard />}>
              <button className="item" aria-label={`${removers} Semi-Synthetic Solvent, item remover. ${REMOVER_TEXT}`} onPointerDown={(event) => onItemDown(event, { kind: "remover" })} {...moving}>
                <RemoverTile />
                {removers > 1 ? <b className="many">{removers}</b> : null}
              </button>
            </Hint>
          ) : null}
          {items.map((item) => (
            <Hint
              key={item.uid} className="slot" data-item={item.uid}
              data-lifted={(drag?.kind === "item" && drag.itemUid === item.uid) || undefined}
              data-joined={joined?.uid === item.uid || undefined}
              data-coming={session.parcels.some((parcel) => parcel.item.uid === item.uid) || undefined}
              open={joined?.uid === item.uid}
              card={() => <ItemCard className="float" item={joined?.uid === item.uid ? joined : item} />}
            >
              <button
                className="item"
                aria-label={itemLabel(item)}
                onPointerDown={(event) => onItemDown(event, { kind: "item", itemUid: item.uid })}
                {...moving}
              >
                <ItemTile parts={item.parts} />
              </button>
            </Hint>
          ))}
          <Vacant count={Math.max(1, Math.ceil(kept / ITEM_ROWS)) * ITEM_ROWS - kept} />
        </ul>
        <Traits player={session.viewed} flares={session.flares} />
      </div>
      {preview?.at ? (
        <div
          className="previews"
          style={{
            // The cards stand on this line, or hang from the top of the screen if they are taller.
            minHeight: preview.at.y - 8,
            // Two stand on either side of the unit, and three side by side.
            ...(preview.items.length > 2
              ? { left: `clamp(436px, ${preview.at.x}px, 100% - 436px)`, gap: 8, transform: "translateX(-50%)" }
              : preview.items.length > 1
                ? { left: `clamp(344px, ${preview.at.x}px, 100% - 344px)`, gap: 112, transform: "translateX(-50%)" }
                : { left: preview.at.x, transform: `translateX(${preview.at.right ? "calc(-100% - 56px)" : "56px"})` }),
          }}
        >
          {preview.items.map((item) => <ItemCard key={item.uid} className="preview" item={item} />)}
        </div>
      ) : null}
      <div className="right">
        <Players session={session} />
        <Tracker session={session} />
      </div>
      <Inspector session={session} />
      <Opening session={session} />
      {session.game.stage === 1 && session.game.round === 1 && session.game.phase === "planning" ? <FanNotice /> : null}
      <Outcome session={session} />
      {!session.me.alive || session.taken ? null : session.choice && !session.fusing ? <BoardSwitch session={session} offer={session.choice} /> : session.shopping ? <Shop session={session} onCardOut={onCardOut} /> : null}
      <Planner session={session} />
      <Arrivals session={session} />
      <Carried session={session} />
      <Ending session={session} leave={leave} onLeave={onLeave} />
      {session.problem ? <p className="notice" role="alert">{session.problem}</p> : null}
      {session.artMissing ? (
        <p className="notice" role="alert">
          Some artwork is not downloaded. Run <code>npm run assets</code>, then reload.
        </p>
      ) : null}
    </>
  );
}

// ---- Top -------------------------------------------------------------------

const ROUND_ICON: Record<R.RoundKind, string> = {
  pvp: "M3 2l8 9 2-2M13 2L5 11 3 9M10 12l2 2M6 12l-2 2",
  npc: "M8 1l5 5-2 8H5L3 6zM6 7l1.5 1.5M10 7L8.5 8.5",
  carousel: "M8 2l5.5 3v6L8 14l-5.5-3V5zM8 2v12M2.5 5L8 8l5.5-3",
};

function clock(game: Game): { label: string; left: number; total: number } {
  const { phase, timeLeft, timeTotal } = game;
  if (phase === "combat")
    return timeLeft > R.TIME.overtime
      ? { label: "Combat", left: timeLeft - R.TIME.overtime, total: R.TIME.combat }
      : { label: "Overtime", left: timeLeft, total: R.TIME.overtime };
  const label = { planning: "Planning", aftermath: "Round over", carousel: "Carousel", over: "Match over" }[phase];
  return { label, left: timeLeft, total: timeTotal };
}

function StageBar({ session }: { session: Session }) {
  useBeat(session);
  const { game, me } = session;
  const { label, left, total } = clock(game);
  const entry = game.carousel?.queue.find((item) => item.player === me.id);
  const wait = entry ? entry.release - game.elapsed : 0;
  const detail =
    game.phase === "carousel" && entry
      ? game.hasPicked(me.id) ? "Picked" : wait > 0 ? `Your turn in ${Math.ceil(wait)}` : "Choose a unit"
      : game.kind === "npc" ? npcRound(game.stage, game.round).title : null;
  return (
    <header className="stage-bar">
      <strong className="stage">{game.stage}-{game.round}</strong>
      <ol className="rounds">
        {Array.from({ length: R.roundsInStage(game.stage) }, (_, index) => {
          const kind = R.roundKind(game.stage, index + 1);
          const past = me.record.find((item) => item.stage === game.stage && item.round === index + 1);
          return (
            <li
              key={index}
              data-now={index + 1 === game.round || undefined}
              data-result={past?.outcome}
              aria-label={`Round ${index + 1}, ${kind}${past ? `, ${past.outcome}` : ""}`}
            >
              <svg viewBox="0 0 16 16" aria-hidden="true"><path d={ROUND_ICON[kind]} /></svg>
            </li>
          );
        })}
      </ol>
      <div className="phase" data-urgent={(game.phase === "planning" && left <= 5) || label === "Overtime" || undefined}>
        <span>{label}{detail ? <em>{detail}</em> : null}</span>
        <b>{Math.ceil(left)}</b>
        <i style={{ transform: `scaleX(${total ? left / total : 0})` }} />
      </div>
    </header>
  );
}

function Debug({ session }: { session: Session }) {
  const { game } = session;
  const over = game.phase === "over";
  const { selection } = session;
  const selected = selection?.kind === "unit" ? selection.uid : null;
  return (
    <details className="debug">
      <summary>Debug</summary>
      <button disabled={over} onClick={() => session.debug((match) => match.skipStage())}>Next stage</button>
      <button disabled={over} onClick={() => session.debug((match) => match.skipRound())}>Next round</button>
      <button disabled={over} onClick={() => session.debug((match) => match.skipPhase())}>Next phase</button>
      <button onClick={() => session.debug((match, me) => match.grantGold(me, 50))}>+50 gold</button>
      <button title="Fields Yan units and gives LMD" disabled={over || !game.boardOpen} onClick={() => session.debug((match, me) => match.grantYan(me, 50))}>Lungmen shop</button>
      <select value="" disabled={over} aria-label="Add an augment" onChange={(event) => { const { value } = event.target; session.debug((match, me) => match.grantAugment(me, value)); }}>
        <option value="" disabled>Add an augment</option>
        {AUGMENTS.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select>
      {[2, 3].map((star) => (
        <button
          key={star}
          disabled={selected === null || !game.canSetStar(session.me, selected, star)}
          title="Changes the selected unit"
          onClick={() => session.act((match, me) => match.setStar(me, selected!, star))}
        >
          Make {star}-star
        </button>
      ))}
      <button
        title="They come to the board you watch, and leave it again"
        disabled={over || game.phase === "carousel"}
        onClick={() => session.debug((match, me) => {
          const others = match.living().filter((player) => player !== me && player.id !== session.viewing);
          const away = others.every(({ doctor }) => doctor.host === null);
          for (const player of others.slice(0, 3)) match.visit(player, away ? session.viewing : player.id);
        })}
      >
        Visitors
      </button>
      <button
        title="Others star up a unit and gain a level"
        disabled={over}
        onClick={() => session.debug((match, me) => match.living().filter((player) => player !== me).forEach((player, index) => {
          const unit = [...player.bench, ...player.board].find((one) => one && match.canSetStar(player, one.uid, one.star + 1));
          if (index % 3 < 2 && unit) match.setStar(player, unit.uid, index % 3 ? 3 : 2);
          else if (player.level < R.MAX_LEVEL) player.level++;
        }))}
      >
        News
      </button>
      <button
        aria-pressed={game.protectHuman}
        onClick={() => session.debug((match) => match.setProtection(!match.protectHuman))}
      >
        No damage
      </button>
    </details>
  );
}

// ---- Left ------------------------------------------------------------------

const teamOf = (player: Player) => player.board.flatMap((unit) => unit ?? []);

function Traits({ player, flares }: { player: Player; /** How often each trait has woken. */ flares: ReadonlyMap<string, number> }) {
  const team = teamOf(player);
  const traits = countTraits(team);
  return (
    <ul className="traits" aria-label="Traits">
      {traits.map(({ def, count, tier }) => (
        <Hint key={def.id} data-tier={Math.min(tier, 4)} data-kind={def.kind} tabIndex={0} card={() => <TraitTip team={team} player={player} def={def} tier={tier} />}>
          <span className="badge"><Mark url={traitIcon(def.id)} /></span>
          {tier ? (
            <>
              <b>{count}</b>
              <span className="paper trait">
                <span>{def.name}</span>
                <small>
                  {def.tiers.map((need, index) => (
                    <i key={need} data-on={index === tier - 1 || undefined}>{need}</i>
                  ))}
                </small>
              </span>
              <TallyMark tally={tallyOf(player, def.code)} />
              {flares.has(def.id) ? <i key={flares.get(def.id)} className="flare" /> : null}
            </>
          ) : (
            <span className="trait">
              <span>{def.name}</span>
              <small>{def.tiers.length ? `${count}/${def.tiers[0]}` : count}</small>
            </span>
          )}
        </Hint>
      ))}
    </ul>
  );
}

/** What a trait does, and every unit that has it. Those of the team are lit. `player` is for what a trait gains between fights. */
export function TraitTip({ team, player, def, tier }: { team: readonly Fielded[]; player?: Player } & Pick<ActiveTrait, "def" | "tier">) {
  const box = useRef<HTMLDivElement>(null);
  // It hangs from its trait, and moves up when that would take it past the foot of the window.
  useLayoutEffect(() => {
    const past = box.current!.getBoundingClientRect().bottom + 8 - window.innerHeight;
    if (past > 0) box.current!.style.top = `${-past}px`;
  }, []);
  return (
    <div ref={box} className="paper tip">
      <strong>{def.name}</strong>
      {def.tiers.map((_, index) => (
        <p key={index} data-on={index === tier - 1 || undefined}><b>{def.tiers[index]}</b><span><StatText text={describeTrait(def, index + 1)} /></span></p>
      ))}
      {player && def.code === "ursus" ? <Chests player={player} /> : null}
      {def.code ? null : <p className="pending">Counts units only. It does not change combat yet.</p>}
      <div className="members" role="list" aria-label={`${def.name} units`}>
        {membersOf(def.id, team).map(({ unit, fielded, traits }) => (
          <span key={unit.id} className="member" role="listitem" style={tint(COST_COLOR[unit.cost])} data-fielded={fielded || undefined}>
            <span className="frame"><Portrait className="likeness" unit={unit} /></span>
            <small>{unit.name}</small>
            <span className="its">
              <b>{unit.name}</b>
              {traits.map((trait) => <span key={trait}><TraitName id={trait} /></span>)}
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * Which entry of a list has its card open, for cards that stand apart from the list. Moving on to another entry counts
 * only after a moment, since the way to the card may lead over it.
 */
export function useOpened<T>() {
  const [open, setOpen] = useState<T | null>(null);
  const wait = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(wait.current), []);
  const show = (one: T | null, delay = 0) => {
    clearTimeout(wait.current);
    wait.current = setTimeout(() => setOpen(one), delay);
  };
  return {
    open,
    /** For each entry. `of` makes out of its element what `open` then is. */
    entry: (of: (element: Element) => T) => ({
      onPointerEnter: ({ currentTarget }: PointerEvent) => show(of(currentTarget), open ? 200 : 0),
      onFocus: ({ currentTarget, target }: FocusEvent) => { if (target.matches(":focus-visible")) show(of(currentTarget)); },
      onBlur: () => show(null),
    }),
    /** For what holds both the entries and the card. */
    leave: () => show(null, 200),
    /** For the card. */
    stay: () => clearTimeout(wait.current),
  };
}

/** The traits in a unit's panel. Pointing at one opens its card beside the panel, with the units of its team. */
export function Tags({ team, player, traits }: { team: readonly Fielded[]; player?: Player; traits: string[] }) {
  const { open, entry, leave, stay } = useOpened<string>();
  const def = open && traits.includes(open) ? TRAIT_BY_ID.get(open) : undefined;
  const tier = countTraits(team).find((one) => one.def === def)?.tier ?? 0;
  return (
    <div onPointerLeave={leave}>
      <ul className="tags">
        {traits.map((id) => (
          <li
            key={id}
            tabIndex={0}
            data-open={open === id || undefined}
            {...entry(() => id)}
          >
            <TraitName id={id} />
          </li>
        ))}
      </ul>
      {def ? <div className="beside" onPointerEnter={stay}><TraitTip key={def.id} team={team} player={player} def={def} tier={tier} /></div> : null}
    </div>
  );
}

function TallyMark({ tally }: { tally: Tally | null }) {
  if (!tally) return null;
  const { name, have, need, stat } = tally;
  return (
    <span className="shards" aria-label={`${have}${need === undefined ? "" : ` of ${need}`} ${name}`}>
      {stat ? <StatMark stat={stat} /> : null}<b>{have}</b>{need === undefined ? null : `/${need}`}
    </span>
  );
}

// ---- Augments ------------------------------------------------------------------

/** Those that the projectors show, and the ones on offer. They lie over the board and under the rest of the interface. */
function Augments({ session }: { session: Session }) {
  const { viewed, rival, taken, choosing } = session;
  const offer = taken?.offer ?? (choosing ? session.choice : null);
  return (
    <>
      {session.game.phase === "carousel" ? null : <Holder key={viewed.id} player={viewed} side="own" />}
      {rival ? <Holder key={rival.id} player={rival} side="rival" /> : null}
      {offer && session.atHome ? <AugmentOffers session={session} offer={offer} answer={(option, card) => session.answer(offer.uid, option, card)} /> : null}
    </>
  );
}

// ---- Right -----------------------------------------------------------------

/** Slides out beside a player who has reached a level or starred up a unit. */
function News({ notice }: { notice: ReturnType<Notices["of"]> }) {
  if (!notice) return null;
  if (notice.kind === "level")
    return (
      <span key={notice.key} className="news" role="status">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11l8-8 8 8v5l-8-8-8 8zM4 18l8-8 8 8v5l-8-8-8 8z" /></svg>
        <strong>Level {notice.level}</strong>
      </span>
    );
  const unit = unitDef(notice.id);
  return (
    <span key={notice.key} className="news" role="status" data-star={notice.star} style={tint(COST_COLOR[unit.cost])}>
      <Portrait className="likeness" unit={unit} />
      <strong>{unit.name}</strong>
      <Rank star={notice.star} />
    </span>
  );
}

function Players({ session }: { session: Session }) {
  const { game, seat } = session;
  const rivals = new Set(
    game.matches.flatMap((match) =>
      match.away === null ? [] : match.home === seat ? [match.away] : match.away === seat && !match.ghost ? [match.home] : [],
    ),
  );
  const order = [...game.players].sort(
    (a, b) => Number(b.alive) - Number(a.alive) || session.healthOf(b) - session.healthOf(a) || (a.place ?? 0) - (b.place ?? 0) || a.id - b.id,
  );
  return (
    <ol className="players" aria-label="Players">
      {order.map((player) => ({ player, health: session.healthOf(player) })).map(({ player, health }) => (
        <li key={player.id}>
          <button
            data-me={player.id === seat || undefined}
            data-rival={rivals.has(player.id) || undefined}
            data-out={!player.alive || undefined}
            aria-pressed={session.viewing === player.id}
            aria-label={`View ${player.name}, ${health} health, level ${player.level}, ${ARENAS[session.arenaOf(player.id)].name}`}
            onClick={() => session.view(player.id)}
          >
            <Picture className="face" url={artUrl("player", player.id)} />
            <span className="level">{player.alive ? player.level : ordinal(player.place ?? 8)}</span>
            <span className="who">{player.name}</span>
            <Mark className="ghost" url={artUrl("emblem", session.arenaOf(player.id))} />
            <b>{health}</b>
            <i style={{ transform: `scaleX(${health / R.START_HEALTH})` }} />
          </button>
          <News notice={session.notices.of(player.id)} />
        </li>
      ))}
    </ol>
  );
}

// ---- Selected unit -----------------------------------------------------------

function Inspector({ session }: { session: Session }) {
  useBeat(session);
  const { selection, game, viewed } = session;
  if (!selection) return null;
  if (selection.kind === "prop") return <PropCard selection={selection} landmarks={session.landmarks} onGone={session.ignore} />;
  if (selection.kind === "fighter") {
    const fight = game.matchOf(viewed.id)?.match.fight;
    const fighter = fight?.fighters[selection.fighterId];
    if (!fight || !fighter) return null;
    const { home, away } = game.matchOf(viewed.id)!.match;
    const owner = game.players.find(({ id }) => id === (fighter.side ? away : home)) ?? viewed;
    return (
      <Details
        session={session}
        owner={owner}
        id={fighter.defId}
        npc={fighter.npc}
        star={fighter.star}
        items={fighter.items}
        reunion={fighter.reunion}
        stats={fighter}
        conditions={fight.statusesOf(fighter)}
        takedowns={[...owner.board, ...owner.bench].find((unit) => unit?.uid === fighter.uid)?.takedowns}
        glory={isKnight(fighter.defId, fighter.npc) ? { held: fighter.glory, used: fighter.renown } : undefined}
      />
    );
  }
  const unit = [...viewed.board, ...viewed.bench].find((item) => item?.uid === selection.uid);
  if (!unit) {
    const suit = session.suits.find(({ uid }) => uid === selection.uid);
    return suit ? <Details session={session} owner={viewed} id={suit.defId} npc star={1} items={[]} stats={suit} /> : null;
  }
  const stats = unitStats(unit.id, unit.star, unit.items);
  return (
    <Details
      session={session}
      owner={viewed}
      id={unit.id}
      star={unit.star}
      items={unit.items}
      reunion={unit.reunion}
      stats={{ ...stats, maxHp: stats.hp }}
      takedowns={unit.takedowns}
      glory={isKnight(unit.id) ? { held: viewed.glory, used: activeTrait(viewed.board.flatMap((one) => one ?? []), "kazimierz") ? viewed.glory : 0 } : undefined}
      forms={<FormSwitch session={session} unit={unit} />}
    />
  );
}

/** What is on a unit in a fight, each in the colour it has on the board, with how strong it is and the seconds left. */
export function Conditions({ list }: { list: Status[] }) {
  if (!list.length) return null;
  return (
    <ul className="conditions" aria-label="Active effects">
      {list.map(({ kind, amount, left }) => (
        <li key={kind} style={tint(STATUS_COLOR[kind])}>
          <span>{STATUS_NAME[kind]}</span>
          {amount ? <b>{Math.round(amount * 100)}%</b> : null}
          {left < 60 ? <small>{left.toFixed(1)} s</small> : null}
        </li>
      ))}
    </ul>
  );
}

function Details({
  session, owner, id, npc, star, items, reunion, stats, conditions = [], takedowns, glory, forms,
}: {
  session: Session;
  owner: Player;
  id: string;
  npc?: boolean;
  star: number;
  items: Item[];
  /** Star levels it counts for besides its own. */
  reunion?: number;
  stats: Record<"hp" | "maxHp" | "attack" | "power" | "speed" | "armor" | "resist" | "crit" | "range" | "sp" | "maxSp" | "rounds" | "magazine", number> & { /** What Ebenholz has stored in this fight. */ notes?: number };
  /** What is on it in this fight. */
  conditions?: Status[];
  /** Enemies it has defeated in the match, for a unit that this changes. */
  takedowns?: number;
  /** For a knight of Kazimierz: its player's Glory, and how much of it counts. Too few knights use none. */
  glory?: { held: number; used: number };
  /** For the player's own unit that has several. */
  forms?: ReactNode;
}) {
  const def = npc ? null : unitDef(id);
  const promise = npc ? null : takedownText({ id, star, takedowns }, owner);
  const kingpin = items.find(({ parts }) => parts[0] === "kingpin");
  const boss = kingpin ? describeBoss(id, kingpin.level) : null;
  const might = { attack: stats.attack, power: stats.power, star, glory: glory?.used };
  const rows: [Stat, string][] = [
    ["attack", String(Math.round(stats.attack))],
    ...(def ? [["power", String(Math.round(stats.power * 100))] as [Stat, string]] : []),
    ["speed", stats.speed.toFixed(2)],
    ["armor", String(Math.round(stats.armor))],
    ["resist", String(Math.round(stats.resist))],
    // Enemies never land critical hits, and have no role to show their range beside.
    def ? ["crit", `${Math.round(stats.crit * 100)}%`] : ["range", String(stats.range)],
  ];
  return (
    <aside className="details" style={tint(def ? COST_COLOR[def.cost] : COLOR.enemy)} aria-label="Selected unit">
      {def ? <Banner unit={def} star={star}><Tags team={teamOf(owner)} player={owner} traits={traitsOf(def.id, items)} /></Banner> : (
        <>
          <header><Picture className="figure" url={artUrl("npc", id)} /></header>
          <Nameplate name={npcDef(id).name} />
        </>
      )}
      <button className="close" aria-label="Close" onClick={() => session.select(null)}>×</button>
      {forms}
      <Meter kind="health" value={stats.hp} max={stats.maxHp} label="Health" />
      {stats.maxSp ? <Meter kind="sp" value={stats.sp} max={stats.maxSp} label="SP" /> : null}
      {stats.magazine ? <Meter kind="rounds" value={Math.floor(stats.rounds)} max={stats.magazine} label="Rounds" /> : null}
      <div className="paper record">
        {reunion ? <p className="reunion"><Mark url={traitIcon("sui")} />{augment("family-reunion").name}: {star + reunion} star levels</p> : null}
        <dl>
          {rows.map(([stat, value]) => (
            <div key={stat}><dt><StatMark stat={stat} /><span aria-hidden="true">{STATS[stat]}</span></dt><dd>{value}</dd></div>
          ))}
        </dl>
        <Conditions list={conditions} />
        {promise ? <p className="promise">{promise}</p> : null}
        {/* Until a form is chosen it has no skill. */}
        {def && !formsOf(id).length ? (
          <div className="ability">
            <h3>{skillName(def, star)}{glory ? <span className="glory" data-idle={glory.used < glory.held || undefined}>{glory.held}<StatMark stat="glory" /></span> : null}{stats.notes !== undefined && noteRoom(def.traits) ? <Notes count={stats.notes} /> : null}</h3>
            <SkillText def={def} might={might} />
            <Scaling def={def} might={might} />
          </div>
        ) : null}
        {boss ? (
          <div className="ability">
            <h3><Mark url={itemUrl("kingpin")} />{boss.name}</h3>
            <p><StatText text={boss.text} brief /></p>
          </div>
        ) : null}
        {def?.standInFor ? <p className="pending">Stands in for {def.standInFor}, who has no combat sprite.</p> : null}
      </div>
      {def ? (
        <>
          <ul className="calling">
            <Hint tabIndex={0} aria-label={`${JOBS[def.job]}, ${LINES[lineOf(def)]}. Recommended items: ${recommended(def.job).map(({ name }) => name).join(", ")}`} card={() => <Recommended unit={def} />}>
              <JobName job={def.job} />
            </Hint>
            <li><Reach range={stats.range} /></li>
          </ul>
          <ul className="held" aria-label="Equipped items">
            {items.map((item) => (
              <HeldItem key={item.uid} item={item} holder={id} tabIndex={0} aria-label={itemLabel(item, id)}>
                <ItemTile parts={item.parts} />
              </HeldItem>
            ))}
            <Vacant count={R.ITEMS_PER_UNIT - items.length} />
          </ul>
        </>
      ) : null}
    </aside>
  );
}

/** A skill's text. Its numbers have the colour and the symbol of what they grow with. */
export function SkillText({ def, might }: { def: UnitDef; might: Might }) {
  return <p><Pieces pieces={describeSkill(def, might)} /></p>;
}

const UNIT: Record<Measure, string> = { attack: "%", power: "%", percent: "%", seconds: "s", count: "" };

/** What a skill's numbers are at each star, with those the unit has now lit. */
export function Scaling({ def, might }: { def: UnitDef; might: Might }) {
  const rows = scaling(def, might);
  if (!rows.length) return null;
  return (
    <table className="scaling">
      <thead><tr><td />{[1, 2, 3].map((star) => <th key={star} scope="col" data-now={star === might.star || undefined}><Rank star={star} /></th>)}</tr></thead>
      <tbody>
        {rows.map(({ key, label, as, stat, share, glory, values }) => (
          <tr key={key} data-as={as}>
            <th scope="row">
              {label}
              {stat && share !== undefined ? <small>{share}%<StatMark stat={stat} /></small> : null}
              {glory ? (
                <small className="glory" title={`${glory.each}${UNIT[as]} for every 100 Glory, up to ${glory.most}${UNIT[as]}`}>+{UNIT[as] === "%" ? Math.round(glory.adds) : glory.adds}{UNIT[as]}<StatMark stat="glory" /></small>
              ) : null}
            </th>
            {values.map((value, index) => <td key={index} data-now={index + 1 === might.star || undefined}>{value}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The notes Ebenholz has stored in this fight. */
export function Notes({ count }: { count: number }) {
  return <span className="notes" aria-label={`${count} notes`}>{count}<Mark url={traitIcon("echoes")} /></span>;
}

export function Meter({ kind, value, max, label }: { kind: string; value: number; max: number; label: string }) {
  return (
    <div className="meter" data-kind={kind}>
      <i style={{ transform: `scaleX(${max ? value / max : 0})` }} />
      <span>{label}</span>
      <b>{Math.round(value)}/{Math.round(max)}</b>
    </div>
  );
}

/** Yostar's terms for fan works ask for this wherever the game is shown. */
export function FanNotice() {
  return (
    <p className="fan-notice">
      <b>Unofficial fan work derived from Arknights. Commercial use is prohibited.</b>
      <span>Not affiliated with Hypergryph or Yostar.</span>
    </p>
  );
}

// ---- Results -----------------------------------------------------------------

/** Sweeps across the board as a fight begins. */
function Opening({ session }: { session: Session }) {
  const { game, viewed } = session;
  const seat = game.phase === "combat" && !game.fought(viewed.id) ? game.matchOf(viewed.id) : null;
  if (!seat) return null;
  const { match, side } = seat;
  const rival = side === 1 ? match.home : match.away;
  return (
    <div key={`${game.stage}-${game.round}`} className="band" data-kind="opening" aria-hidden="true">
      <strong>Operation {game.stage}-{game.round}</strong>
      <span>{rival === null ? npcRound(game.stage, game.round).title : game.players[rival].name}</span>
    </div>
  );
}

function Outcome({ session }: { session: Session }) {
  const { game, viewed } = session;
  const last = viewed.record.at(-1);
  if (!game.fought(viewed.id) || !last || last.stage !== game.stage || last.round !== game.round) return null;
  return (
    <div key={`${viewed.id}-${game.stage}-${game.round}`} className="band" data-kind={last.outcome} role="status">
      <strong>{{ win: "Mission accomplished", loss: "Mission failed", draw: "Stalemate" }[last.outcome]}</strong>
      <span>{last.opponent}{last.damage ? <b>−{last.damage}</b> : null}</span>
    </div>
  );
}

const ordinal = (place: number) => `${place}${["th", "st", "nd", "rd"][place] ?? "th"}`;

function Ending({ session, leave, onLeave }: { session: Session; leave: string; onLeave: () => void }) {
  const { game, me } = session;
  if (game.phase !== "over") {
    if (me.alive) return null;
    return (
      <section className="out" role="status">
        <strong>You finished {ordinal(me.place ?? 8)}</strong>
        <button onClick={onLeave}>{leave}</button>
      </section>
    );
  }
  const standings = [...game.players].sort((a, b) => (a.place ?? 9) - (b.place ?? 9));
  const champion = game.champion === null ? null : game.players[game.champion];
  return (
    <section className="ending" role="dialog" aria-label="Final standings">
      <header>
        <h1>{me.place === 1 ? "Victory" : "Mission results"}</h1>
        <p>{ordinal(me.place ?? 8)}</p>
        {champion ? <strong>{champion === me ? "Won" : `${champion.name} won`} with {champion.glory} <StatMark stat="glory" named /></strong> : null}
        <button onClick={onLeave}>{leave}</button>
      </header>
      <ol>
        {standings.map((player) => (
          <li key={player.id} className={player === me ? "paper" : undefined}>
            <b>{player.place}</b>
            <Picture className="face" url={artUrl("player", player.id)} />
            <span>{player.name}</span>
            <small>LV <b>{player.level}</b></small>
          </li>
        ))}
      </ol>
      <FanNotice />
    </section>
  );
}

// ---- Shop ----------------------------------------------------------------------

const amount = ([least, most]: Range) => (most ? `${least ? "+" : ""}${least === most ? most : `${least}–${most}`}` : "–");

/** What the round will pay and why, shown over the money while it is pointed at. */
function Earnings({ session }: { session: Session }) {
  useBeat(session);
  const income = forecast(session.game, session.me);
  if (!income) return null;
  return (
    <div className="paper earnings" id="income" role="tooltip">
      <table>
        <thead>
          <tr><th scope="col">Income</th>{income.outcomes.map((outcome) => <th key={outcome} scope="col" data-outcome={outcome}>{outcome}</th>)}</tr>
        </thead>
        <tbody>
          {income.sources.map(({ name, amounts }) => (
            <tr key={name}><th scope="row">{name}</th>{amounts.map((range, index) => <td key={index}>{amount(range)}</td>)}</tr>
          ))}
        </tbody>
        <tfoot>
          <tr><th scope="row">Total</th>{income.totals.map((range, index) => <td key={index}>{amount(range)}</td>)}</tr>
        </tfoot>
      </table>
    </div>
  );
}

/** The player's money, over what the round will add to it. */
function Purse({ session }: { session: Session }) {
  const { me, game } = session;
  const [asked, setAsked] = useState(false);
  const limit = game.interestLimit(me);
  // The Lungmen shop takes nothing else.
  if (session.market) return <div className="purse" aria-label={`${me.lmd} LMD`}><Lmd amount={me.lmd} /></div>;
  return (
    <div
      className="purse" tabIndex={0} aria-label={`${me.gold} gold`} aria-describedby={asked ? "income" : undefined}
      onPointerEnter={() => setAsked(true)} onPointerLeave={() => setAsked(false)} onFocus={() => setAsked(true)} onBlur={() => setAsked(false)}
    >
      <Money amount={me.gold} />
      <i className="gauge"><b style={{ transform: `scaleX(${game.interest(me) >= limit ? Math.min(1, limit) : (me.gold % 10) / 10})` }} /></i>
      {asked ? <Earnings session={session} /> : null}
    </div>
  );
}

function Shop({ session, onCardOut }: { session: Session; onCardOut: SlotHandler }) {
  const { me, game, drag, question, market, fusing } = session;
  /** The card the button went down on. */
  const pressed = useRef<number | null>(null);
  const need = R.XP_TO_LEVEL[me.level];
  const maxed = me.level >= R.MAX_LEVEL;
  const closed = game.reopens(me);
  const interest = game.interest(me);
  const dragged = drag?.kind === "unit" ? game.unitAt(me, drag.spot) : null;
  return (
    <section className="shop" aria-label={market ? "Lungmen shop" : "Shop"} data-sell data-market={market ? true : undefined} style={{ "--home": `url("${artUrl("arena", "lungmen")}")` } as CSSProperties}>
      <dl className="rank">
        <div><dt>LV</dt><dd>{me.level}</dd></div>
        <div><dt aria-label="Experience"><Picture className="exp" url={artUrl("ui", "experience")} /></dt><dd>{maxed ? "Max" : `${me.xp}/${need}`}</dd></div>
        <i className="gauge"><b style={{ transform: `scaleX(${maxed ? 1 : me.xp / need})` }} /></i>
      </dl>
      <div className="ledger">
        <div>
          {fusing ? <h2>Choose what to fuse</h2> : question ? <h2><Asked question={question} shards={me.shards} /></h2> : (
            <>
              {market ? <h2>Lungmen shop</h2> : (
                <ul className="odds" aria-label="Shop odds">
                  {R.SHOP_ODDS[me.level].map((chance, index) => (
                    <li key={index} style={tint(COST_COLOR[(index + 1) as Cost])}>{chance}<small>%</small></li>
                  ))}
                </ul>
              )}
              <LungmenSwitch session={session} />
            </>
          )}
        </div>
        <Purse session={session} />
        <div>
          {interest && !market ? <span>+{interest} interest</span> : null}
          {Math.abs(me.streak) > 1 ? (
            <b data-streak={me.streak > 0 ? "win" : "loss"}>{Math.abs(me.streak)} {me.streak > 0 ? "wins" : "losses"}</b>
          ) : null}
          <button className="lock wide" aria-pressed={session.planning} onClick={() => session.togglePlanner()}>
            <kbd>T</kbd>Planner
          </button>
          {fusing ? <button className="lock wide" onClick={() => session.fuse(null)}><kbd>Esc</kbd>Cancel</button> : question || market ? null : <button
            className="lock" disabled={!!closed} aria-pressed={me.locked} aria-label="Lock shop" title={me.locked ? "Unlock shop" : "Lock shop"}
            onClick={() => session.act((match, player) => match.toggleLock(player))}
          >
            <Mark url={`/icons/${me.locked ? "locked" : "unlocked"}.svg`} />
          </button>}
        </div>
      </div>
      {fusing ? <Fusing session={session} options={fusing.options} /> : question ? <Answers session={session} question={question} /> : market ? <Wares session={session} wares={market} /> : <>
      <div className="growth">
        <button className="paper buy-xp" disabled={!game.shopOpen || !!closed || maxed || me.gold < R.XP_COST} onClick={() => session.shop("buyXp")}>
          <kbd>F</kbd><span>Buy EXP</span><Money amount={R.XP_COST} />
        </button>
        <button className="reroll" disabled={!game.shopOpen || !!closed || (!me.rerolls && me.gold < R.REROLL_COST)} onClick={() => session.shop("reroll")}>
          <kbd>D</kbd><span>Reroll</span>{me.rerolls ? <b className="free">{me.rerolls} free</b> : <Money amount={R.REROLL_COST} />}
        </button>
      </div>
      <div className="cards">
        {me.shop.map((id, slot) => {
          if (!id) return <div key={slot} className="card" data-empty />;
          const def = unitDef(arrivesAs(me, id));
          const makes = game.makes(me, id);
          const owned = game.owned(me, id) > 0;
          const planned = session.plan.includes(id);
          return (
            <button
              key={slot}
              className="card"
              style={tint(COST_COLOR[def.cost])}
              data-makes={makes ?? undefined}
              data-lifted={(drag?.kind === "card" && drag.slot === slot) || undefined}
              disabled={!game.shopOpen || me.gold < def.cost}
              aria-label={`Buy ${def.name} for ${def.cost} gold${makes ? `, makes ${makes} stars` : ""}${owned ? ", owned" : ""}${planned ? ", planned" : ""}`}
              onClick={() => session.act((match, player) => match.buy(player, slot))}
              onPointerDown={(event) => {
                pressed.current = event.button === 0 ? slot : null;
                // Touch would otherwise keep the pointer on the card.
                if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
              }}
              onPointerUp={() => (pressed.current = null)}
              onPointerLeave={(event) => {
                if (pressed.current === slot && event.buttons & 1) onCardOut(event, slot);
                pressed.current = null;
              }}
            >
              <CardFace unit={def} makes={makes} owned={owned} planned={planned} />
            </button>
          );
        })}
        {closed ? (
          <p className="paper closed">
            <strong>Closed for training</strong>
            <span>Opens on {closed}</span>
          </p>
        ) : null}
      </div>
      </>}
      {dragged ? (
        <div className="sell">
          Sell {unitDef(dragged.id).name}
          <Money amount={worthOf(dragged).gold} />
        </div>
      ) : null}
    </section>
  );
}
