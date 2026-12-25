import type { CSSProperties, PointerEvent } from "react";
import { unitStats } from "@/lib/game/combat";
import type { Game, Player } from "@/lib/game/game";
import { component, isFinished, itemName, itemStats, type Item, type Stats } from "@/lib/game/items";
import { npcRound } from "@/lib/game/rounds";
import * as R from "@/lib/game/rules";
import { npcDef, TRAIT_BY_ID, unitDef, type Cost, type Role } from "@/lib/game/set";
import { countTraits } from "@/lib/game/traits";
import { COST_COLOR } from "./palette";
import type { Session } from "./session";

const tint = (color: string) => ({ "--tint": color }) as CSSProperties;

const ABILITY: Record<Role, string> = {
  tank: "Gains a shield.",
  fighter: "Strikes hard and heals.",
  assassin: "Strikes the weakest enemy in reach for a sure critical hit.",
  marksman: "Fires one heavy shot.",
  caster: "Deals arts damage to the target and everyone beside it.",
  healer: "Heals the most injured ally.",
  support: "Speeds up nearby allies and stuns the target.",
};

type ItemHandler = (event: PointerEvent<HTMLButtonElement>, itemUid: number) => void;

export function Hud({
  session,
  onRestart,
  onItemDown,
  onItemMove,
  onItemUp,
}: {
  session: Session;
  onRestart: () => void;
  onItemDown: ItemHandler;
  onItemMove: (event: PointerEvent<HTMLButtonElement>) => void;
  onItemUp: (event: PointerEvent<HTMLButtonElement>) => void;
}) {
  return (
    <>
      <StageBar session={session} />
      <Debug session={session} />
      <Traits player={session.viewed} />
      <div className="items" aria-label="Items">
        {session.me.items.map((item) => (
          <button
            key={item.uid}
            className="item"
            title={`${itemName(item)}\n${describe(item)}`}
            aria-label={`${itemName(item)}, ${describe(item)}`}
            onPointerDown={(event) => onItemDown(event, item.uid)}
            onPointerMove={onItemMove}
            onPointerUp={onItemUp}
          >
            <Gem item={item} />
          </button>
        ))}
      </div>
      <Players session={session} />
      <Inspector session={session} />
      <Outcome session={session} />
      {session.me.alive ? <Shop session={session} /> : null}
      <Ending session={session} onRestart={onRestart} />
      {session.problem ? <p className="notice" role="alert">{session.problem}</p> : null}
      {session.spritesMissing ? (
        <p className="notice" role="alert">
          Unit sprites are not downloaded. Run <code>npm run assets</code>, then reload.
        </p>
      ) : null}
    </>
  );
}

// ---- Top -------------------------------------------------------------------

const ROUND_ICON: Record<R.RoundKind, string> = {
  pvp: "M3 3l10 10M13 3L3 13M2 10l4 4M14 10l-4 4",
  npc: "M3 7a5 5 0 0110 0v3l-2 1v2H5v-2l-2-1zM6 8h.01M10 8h.01",
  carousel: "M13 8a5 5 0 11-1.5-3.5M13 2v3h-3",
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
  const { game, me } = session;
  const { label, left, total } = clock(game);
  const entry = game.carousel?.queue.find((item) => item.player === 0);
  const wait = entry ? entry.release - game.elapsed : 0;
  const detail =
    game.phase === "carousel" && entry
      ? game.hasPicked(0) ? "Picked" : wait > 0 ? `Your turn in ${Math.ceil(wait)}` : "Choose a unit"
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
  return (
    <section className="debug" aria-label="Debug">
      <button disabled={over} onClick={() => session.debug((match) => match.skipStage())}>Next stage</button>
      <button disabled={over} onClick={() => session.debug((match) => match.skipRound())}>Next round</button>
      <button disabled={over} onClick={() => session.debug((match) => match.skipPhase())}>Next phase</button>
      <button onClick={() => session.debug((match, me) => match.grantGold(me, 50))}>+50 gold</button>
      <button
        aria-pressed={game.protectHuman}
        onClick={() => session.debug((match) => match.setProtection(!match.protectHuman))}
      >
        No damage
      </button>
    </section>
  );
}

// ---- Left ------------------------------------------------------------------

function Traits({ player }: { player: Player }) {
  const traits = countTraits(player.board.flatMap((unit) => (unit ? [unit.id] : [])));
  return (
    <ul className="traits" aria-label="Traits">
      {traits.map(({ def, count, tier }) => (
        <li key={def.id} data-tier={Math.min(tier, 4)} tabIndex={0}>
          <b>{count}</b>
          <span>
            {def.name}
            {def.tiers.length ? (
              <small>
                {def.tiers.map((need, index) => (
                  <i key={need} data-on={index < tier || undefined}>{need}</i>
                ))}
              </small>
            ) : null}
          </span>
          <div className="tip">
            <strong>{def.name}</strong>
            {def.effects.map((effect, index) => (
              <p key={index} data-on={index === tier - 1 || undefined}><b>{def.tiers[index]}</b>{effect}</p>
            ))}
            {def.live ? null : <p className="pending">Counts units only. It does not change combat yet.</p>}
          </div>
        </li>
      ))}
    </ul>
  );
}

// ---- Right -----------------------------------------------------------------

function Players({ session }: { session: Session }) {
  const { game } = session;
  const rivals = new Set(
    game.matches.flatMap((match) =>
      match.away === null ? [] : match.home === 0 ? [match.away] : match.away === 0 && !match.ghost ? [match.home] : [],
    ),
  );
  const order = [...game.players].sort(
    (a, b) => Number(b.alive) - Number(a.alive) || b.health - a.health || (a.place ?? 0) - (b.place ?? 0) || a.id - b.id,
  );
  return (
    <ol className="players" aria-label="Players">
      {order.map((player) => (
        <li key={player.id}>
          <button
            data-me={player.id === 0 || undefined}
            data-rival={rivals.has(player.id) || undefined}
            data-out={!player.alive || undefined}
            aria-pressed={session.viewing === player.id}
            aria-label={`View ${player.name}, ${player.health} health`}
            onClick={() => session.view(player.id)}
          >
            <span className="who">{player.name}</span>
            <span className="level">{player.alive ? player.level : ordinal(player.place ?? 8)}</span>
            <b>{player.health}</b>
            <i style={{ transform: `scaleX(${player.health / R.START_HEALTH})` }} />
          </button>
        </li>
      ))}
    </ol>
  );
}

// ---- Selected unit -----------------------------------------------------------

function Inspector({ session }: { session: Session }) {
  const { selection, game, viewed } = session;
  if (!selection) return null;
  if (selection.kind === "fighter") {
    const fighter = game.matchOf(viewed.id)?.match.fight.fighters[selection.fighterId];
    if (!fighter) return null;
    return (
      <Details
        session={session}
        id={fighter.defId}
        npc={fighter.npc}
        star={fighter.star}
        items={fighter.items}
        stats={fighter}
      />
    );
  }
  const unit = [...viewed.board, ...viewed.bench].find((item) => item?.uid === selection.uid);
  if (!unit) return null;
  const stats = unitStats(unit.id, unit.star, unit.items);
  return (
    <Details
      session={session}
      id={unit.id}
      star={unit.star}
      items={unit.items}
      stats={{ ...stats, maxHp: stats.hp }}
    />
  );
}

function Details({
  session, id, npc, star, items, stats,
}: {
  session: Session;
  id: string;
  npc?: boolean;
  star: number;
  items: Item[];
  stats: Record<"hp" | "maxHp" | "attack" | "power" | "speed" | "armor" | "resist" | "range" | "mana" | "maxMana", number>;
}) {
  const def = npc ? null : unitDef(id);
  const rows: [string, string][] = [
    ["Attack", String(Math.round(stats.attack))],
    ["Attack speed", stats.speed.toFixed(2)],
    ["Armor", String(Math.round(stats.armor))],
    ["Resistance", String(Math.round(stats.resist))],
    ["Range", String(stats.range)],
  ];
  if (def) rows.splice(2, 0, ["Power", String(Math.round(stats.power * 100))]);
  return (
    <aside className="details" style={tint(def ? COST_COLOR[def.cost] : "#f0604d")} aria-label="Selected unit">
      <header>
        <h2>{def?.name ?? npcDef(id).name}</h2>
        {def ? <span className="stars" aria-label={`${star} star`}>{"★".repeat(star)}</span> : null}
        <button aria-label="Close" onClick={() => session.select(null)}>×</button>
      </header>
      {def ? <p className="tags">{def.traits.map((trait) => TRAIT_BY_ID.get(trait)!.name).join(" · ")}</p> : null}
      <Meter kind="health" value={stats.hp} max={stats.maxHp} label="Health" />
      {stats.maxMana ? <Meter kind="mana" value={stats.mana} max={stats.maxMana} label="Mana" /> : null}
      {def ? <p className="ability">{ABILITY[def.role]}</p> : null}
      <dl>
        {rows.map(([name, value]) => (
          <div key={name}><dt>{name}</dt><dd>{value}</dd></div>
        ))}
      </dl>
      {items.length ? (
        <ul className="held">
          {items.map((item) => (
            <li key={item.uid}><Gem item={item} /><span>{describe(item)}</span></li>
          ))}
        </ul>
      ) : null}
      {def?.standInFor ? <p className="pending">Stands in for {def.standInFor}, who has no combat sprite.</p> : null}
    </aside>
  );
}

function Meter({ kind, value, max, label }: { kind: string; value: number; max: number; label: string }) {
  return (
    <div className="meter" data-kind={kind}>
      <i style={{ transform: `scaleX(${max ? value / max : 0})` }} />
      <span>{label}</span>
      <b>{Math.round(value)} / {Math.round(max)}</b>
    </div>
  );
}

function Gem({ item }: { item: Item }) {
  const [a, b = a] = item.parts.map((id) => component(id).hue);
  return <span className="gem" data-full={isFinished(item) || undefined} style={{ "--a": a, "--b": b } as CSSProperties} />;
}

const STAT_TEXT: Record<keyof Stats, (value: number) => string> = {
  hp: (value) => `+${Math.round(value)} health`,
  attack: (value) => `+${Math.round(value * 100)}% attack`,
  power: (value) => `+${Math.round(value)} power`,
  speed: (value) => `+${Math.round(value * 100)}% attack speed`,
  armor: (value) => `+${Math.round(value)} armor`,
  resist: (value) => `+${Math.round(value)} resistance`,
  crit: (value) => `+${Math.round(value * 100)}% critical chance`,
  mana: (value) => `+${Math.round(value)} starting mana`,
};

function describe(item: Item): string {
  return (Object.entries(itemStats(item)) as [keyof Stats, number][])
    .map(([key, value]) => STAT_TEXT[key](value))
    .join(", ");
}

// ---- Results -----------------------------------------------------------------

function Outcome({ session }: { session: Session }) {
  const { game, viewed } = session;
  const last = viewed.record.at(-1);
  if (game.phase !== "aftermath" || !last || last.stage !== game.stage || last.round !== game.round) return null;
  return (
    <div className="outcome" data-result={last.outcome} role="status">
      <strong>{{ win: "Victory", loss: "Defeat", draw: "Draw" }[last.outcome]}</strong>
      <span>{last.opponent}{last.damage ? <b>−{last.damage}</b> : null}</span>
    </div>
  );
}

const ordinal = (place: number) => `${place}${["th", "st", "nd", "rd"][place] ?? "th"}`;

function Ending({ session, onRestart }: { session: Session; onRestart: () => void }) {
  const { game, me } = session;
  if (game.phase !== "over") {
    if (me.alive) return null;
    return (
      <section className="out" role="status">
        <strong>You finished {ordinal(me.place ?? 8)}</strong>
        <button onClick={onRestart}>New game</button>
      </section>
    );
  }
  const standings = [...game.players].sort((a, b) => (a.place ?? 9) - (b.place ?? 9));
  return (
    <section className="ending" role="dialog" aria-label="Final standings">
      <h1>{me.place === 1 ? "You won" : `You finished ${ordinal(me.place ?? 8)}`}</h1>
      <ol>
        {standings.map((player) => (
          <li key={player.id} data-me={player.id === 0 || undefined}>
            <b>{player.place}</b>
            <span>{player.name}</span>
            <small>Level {player.level}</small>
          </li>
        ))}
      </ol>
      <button onClick={onRestart}>New game</button>
    </section>
  );
}

// ---- Shop ----------------------------------------------------------------------

function Shop({ session }: { session: Session }) {
  const { me, game, drag } = session;
  const need = R.XP_TO_LEVEL[me.level];
  const maxed = me.level >= R.MAX_LEVEL;
  const fielded = game.fielded(me).length;
  const owned = [...me.board, ...me.bench];
  const dragged = drag?.kind === "unit" ? game.unitAt(me, drag.spot) : null;
  return (
    <section className="shop" aria-label="Shop" data-sell>
      <div className="economy">
        <div className="growth">
          <strong>Level {me.level}</strong>
          <span data-short={fielded < me.level || undefined}>{fielded}/{me.level} units</span>
          <small>{maxed ? "Max" : `${me.xp}/${need} XP`}</small>
          <i><b style={{ transform: `scaleX(${maxed ? 1 : me.xp / need})` }} /></i>
        </div>
        <button className="buy-xp" disabled={maxed || me.gold < R.XP_COST} onClick={() => session.act((match, player) => match.buyXp(player))}>
          <kbd>F</kbd><span>Buy XP</span><b>{R.XP_COST}</b>
        </button>
        <button className="reroll" disabled={me.gold < R.REROLL_COST} onClick={() => session.act((match, player) => match.reroll(player))}>
          <kbd>D</kbd><span>Reroll</span><b>{R.REROLL_COST}</b>
        </button>
      </div>
      <div className="market">
        <div className="market-top">
          <ul className="odds" aria-label="Shop odds">
            {R.SHOP_ODDS[me.level].map((chance, index) => (
              <li key={index} style={tint(COST_COLOR[(index + 1) as Cost])}>{chance}%</li>
            ))}
          </ul>
          <strong className="gold" aria-label={`${me.gold} gold`}>{me.gold}</strong>
          <span className="income">
            {R.interest(me.gold) ? `+${R.interest(me.gold)} interest` : ""}
            {Math.abs(me.streak) > 1 ? (
              <b data-streak={me.streak > 0 ? "win" : "loss"}>{Math.abs(me.streak)} {me.streak > 0 ? "wins" : "losses"}</b>
            ) : null}
          </span>
          <button className="lock" aria-pressed={me.locked} onClick={() => session.act((match, player) => match.toggleLock(player))}>
            {me.locked ? "Locked" : "Lock"}
          </button>
        </div>
        <div className="cards">
          {me.shop.map((id, slot) => {
            if (!id) return <div key={slot} className="card" data-empty />;
            const def = unitDef(id);
            const copies = owned.reduce(
              (sum, unit) => sum + (unit?.id === id && unit.star < 3 ? R.copiesForStar(unit.star) : 0), 0,
            );
            const portrait = session.portraits.get(id);
            return (
              <button
                key={slot}
                className="card"
                style={tint(COST_COLOR[def.cost])}
                data-completes={copies % 3 === 2 || undefined}
                disabled={me.gold < def.cost}
                aria-label={`Buy ${def.name} for ${def.cost} gold`}
                onClick={() => session.act((match, player) => match.buy(player, slot))}
              >
                <span className="art" style={portrait ? { backgroundImage: `url(${portrait})` } : undefined} />
                <span className="card-traits">
                  {def.traits.map((trait) => <small key={trait}>{TRAIT_BY_ID.get(trait)!.name}</small>)}
                </span>
                {copies ? <span className="copies" aria-label={`${copies} owned`}>{copies % 3 === 2 ? "★" : `×${copies}`}</span> : null}
                <span className="card-name">{def.name}<b>{def.cost}</b></span>
              </button>
            );
          })}
        </div>
      </div>
      {dragged ? (
        <div className="sell">Sell {unitDef(dragged.id).name} for {R.sellValue(unitDef(dragged.id).cost, dragged.star)}</div>
      ) : null}
    </section>
  );
}
