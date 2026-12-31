// What each of a player's units has done in the last fight, or is doing in this one.
import { useState } from "react";
import { artUrl } from "@/lib/art";
import type { Fighter } from "@/lib/game/combat";
import { npcDef, unitDef } from "@/lib/game/set";
import { Portrait, tint } from "./card";
import { useBeat } from "./hint";
import { COLOR, COST_COLOR } from "./palette";
import type { Session } from "./session";

const COUNTS = [
  { key: "damageDealt", name: "Damage" },
  { key: "healed", name: "Healing" },
  { key: "blocked", name: "Blocked" },
] as const;
type Count = (typeof COUNTS)[number]["key"];

const short = (value: number) => (value < 9999.5 ? String(Math.round(value)) : `${(value / 1000).toFixed(1)}k`);

function Row({ fighter, value, most }: { fighter: Fighter; value: number; most: number }) {
  const { npc, defId } = fighter;
  const def = npc ? null : unitDef(defId);
  return (
    <li style={tint(def ? COST_COLOR[def.cost] : COLOR.enemy)} data-none={value < 0.5 || undefined} data-fallen={!fighter.alive || undefined}>
      {def ? <Portrait className="likeness" unit={def} /> : <span className="portrait likeness" style={{ backgroundImage: `url("${artUrl("npc", defId)}")` }} />}
      <i style={{ transform: `scaleX(${most ? value / most : 0})` }} />
      <span>{def?.name ?? npcDef(defId).name}</span>
      <b>{short(value)}</b>
    </li>
  );
}

export function Tracker({ session }: { session: Session }) {
  useBeat(session);
  const [count, setCount] = useState<Count>("damageDealt");
  const last = session.lastFight;
  if (!last) return null;
  const { fight, side } = last;
  const team = fight.fighters
    .filter((fighter) => fighter.side === side && !fighter.sacrificed)
    .sort((a, b) => b[count] - a[count] || b.damageDealt - a.damageDealt || a.id - b.id);
  const most = team[0]?.[count] ?? 0;
  return (
    <section className="tracker" data-count={count} aria-label="Last fight">
      <div role="tablist">
        {COUNTS.map(({ key, name }) => (
          <button key={key} role="tab" aria-selected={key === count} onClick={() => setCount(key)}>{name}</button>
        ))}
      </div>
      <ol role="tabpanel">{team.map((fighter) => <Row key={fighter.id} fighter={fighter} value={fighter[count]} most={most} />)}</ol>
    </section>
  );
}
