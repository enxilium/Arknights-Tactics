// The Lungmen shop, which takes the place of the ordinary one when its player turns to it while Yan is active.
import { artUrl, traitIcon } from "@/lib/art";
import { itemName, type Item } from "@/lib/game/items";
import { arrivesAs } from "@/lib/game/heroes";
import type { Ware } from "@/lib/game/lungmen";
import { MAX_LEVEL } from "@/lib/game/rules";
import { TRAIT_BY_ID, unitDef, type UnitDef } from "@/lib/game/set";
import { Mark, Money, Portrait, tint } from "./card";
import { ItemCard, ItemTile, itemLabel } from "./items";
import { COST_COLOR } from "./palette";
import type { Session } from "./session";

export const Lmd = ({ amount }: { amount: number }) => <b className="money lmd">{amount}</b>;

const itemOf = (ware: Ware): Item | null =>
  ware.kind === "component" ? { uid: ware.uid, parts: [ware.id] } : ware.kind === "module" ? { uid: ware.uid, parts: ware.parts } : null;

function nameOf(ware: Ware): string {
  if (ware.kind === "unit") return unitDef(ware.id).name;
  if (ware.kind === "prime" || ware.kind === "xp") return `${ware.amount} ${ware.kind === "xp" ? "EXP" : "gold"}`;
  return itemName(itemOf(ware)!);
}

function Sample({ ware, unit, item, star }: { ware: Ware; unit: UnitDef | null; item: Item | null; star: number }) {
  if (item) return <ItemTile parts={item.parts} />;
  if (!unit)
    return <span className="supply" style={{ backgroundImage: `url("${ware.kind === "xp" ? artUrl("ui", "experience") : "/icons/prime.svg"}")` }} />;
  return (
    <>
      <Portrait className="likeness" unit={unit} />
      {star > 1 ? <span className="stars">{Array.from({ length: star }, (_, index) => <i key={index} />)}</span> : null}
      <span className="ranks">{unit.traits.map((trait) => <Mark key={trait} url={traitIcon(trait)} />)}</span>
    </>
  );
}

function Stall({ ware, session }: { ware: Ware; session: Session }) {
  const { me, game } = session;
  const item = itemOf(ware);
  /** Its hero, with the augment for it. */
  const unit = ware.kind === "unit" ? unitDef(arrivesAs(me, ware.id)) : null;
  /** Stars it comes with, which an augment may raise. */
  const star = ware.kind !== "unit" ? 0 : ware.sold ? ware.star : game.arrives(me, ware.id, ware.star);
  const dear = !ware.sold && me.lmd < ware.price;
  const name = unit?.name ?? nameOf(ware);
  const about = item ? itemLabel(item) : [name, ...(unit?.traits.map((trait) => TRAIT_BY_ID.get(trait)?.name) ?? [])].join(", ");
  return (
    <li className="slot">
      <button
        className="ware"
        style={unit ? tint(COST_COLOR[unit.cost]) : undefined}
        data-sold={ware.sold || undefined}
        data-dear={dear || undefined}
        disabled={ware.sold || dear || (ware.kind === "xp" && me.level >= MAX_LEVEL)}
        aria-label={`${star > 1 ? `${star}-star ` : ""}${about}. ${ware.sold ? "Sold" : `${ware.price} LMD`}`}
        onClick={() => session.act((match, player) => match.trade(player, ware.uid))}
      >
        <span className="sample" data-makes={star || undefined} aria-hidden="true"><Sample ware={ware} unit={unit} item={item} star={star} /></span>
        <strong>{name}</strong>
        {ware.sold ? <span className="sold">Sold</span> : <Lmd amount={ware.price} />}
      </button>
      {item ? <ItemCard className="float" item={item} /> : null}
    </li>
  );
}

/** Turns the shop over to the Lungmen wares and back. */
export function LungmenSwitch({ session }: { session: Session }) {
  const { me, game, market } = session;
  if (!game.wares(me) || !game.shopOpen) return null;
  return (
    <button className="lungmen" aria-label={market ? "Unit shop" : `Lungmen shop, ${me.lmd} LMD`} onClick={() => session.visitMarket(!market)}>
      <Mark url={market ? "/icons/back.svg" : traitIcon("yan")} />
      <span>{market ? "Unit shop" : "Lungmen shop"}</span>
      {market ? <Money amount={me.gold} /> : <Lmd amount={me.lmd} />}
    </button>
  );
}

export const Wares = ({ session, wares }: { session: Session; wares: Ware[] }) => (
  <ul className="wares" aria-label="Lungmen shop">{wares.map((ware) => <Stall key={ware.uid} ware={ware} session={session} />)}</ul>
);
