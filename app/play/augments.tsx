// Augments: the three on offer, the items some of them let their player choose from, and the ones a player has.
import { useState, type CSSProperties } from "react";
import { artUrl, augmentIcon } from "@/lib/art";
import { augment, nameOf, progressOf, textOf, type Taken } from "@/lib/game/augments/list";
import { reunitedOf } from "@/lib/game/augments/match";
import { HERO_AUGMENTS } from "@/lib/game/augments/versions";
import { unitStats } from "@/lib/game/combat";
import type { Offer, Player } from "@/lib/game/game";
import { emblemParts, itemName, partsOf, type Item } from "@/lib/game/items";
import { moduleById } from "@/lib/game/modules";
import { heroOf, unitDef, type UnitDef } from "@/lib/game/set";
import { skillName } from "@/lib/game/skills";
import { JobName, Mark, Portrait, StatText, tint, TraitName } from "./card";
import { SkillText } from "./hud";
import { ItemTile, itemText } from "./items";
import { COST_COLOR } from "./palette";
import type { Session } from "./session";

type AugmentOffer = Extract<Offer, { kind: "augment" }>;
type PickOffer = Extract<Offer, { kind: "pick" }>;

/** A text whose numbers stand out, with a symbol beside each stat it names. */
function Words({ text }: { text: string }) {
  return text.split(/(\d+-\d+|\d+(?:,\d{3})*(?:\.\d+)?%?)/).map((part, index) => (index % 2 ? <b key={index}>{part}</b> : <StatText key={index} text={part} />));
}

const Again = () => (
  <svg viewBox="0 0 16 16" aria-hidden="true">
    <path d="M13.2 6.2A5.6 5.6 0 0 0 3 5.4M2.8 9.8A5.6 5.6 0 0 0 13 10.6M3 1.8v3.8h3.8M13 14.2v-3.8H9.2" />
  </svg>
);

/** Whom a hero augment brings. */
const heroIn = ({ id }: Taken): UnitDef | undefined => (Object.hasOwn(HERO_AUGMENTS, id) ? heroOf(HERO_AUGMENTS[id]) : undefined);

/** What the hero of an augment does, at one star. */
function Dossier({ hero }: { hero: UnitDef }) {
  const { attack, power } = unitStats(hero.id, 1, []);
  return (
    <div className="paper dossier">
      <ul className="tags"><li><JobName job={hero.job} /></li>{hero.traits.map((id) => <li key={id}><TraitName id={id} /></li>)}</ul>
      <div className="ability"><h3>{skillName(hero, 1)}</h3><SkillText def={hero} might={{ attack, power, star: 1 }} /></div>
    </div>
  );
}

function AugmentCard({ take, chosen, rerolled, onTake, onReroll }: { take: Taken; chosen: boolean; rerolled: boolean; onTake: (card: Element) => void; onReroll: () => void }) {
  const [asked, setAsked] = useState(false);
  const hero = heroIn(take);
  return (
    <div className="augment" data-chosen={chosen || undefined} data-rarity={augment(take.id).rarity}>
      <button
        className="paper take" onClick={({ currentTarget }) => onTake(currentTarget)}
        onPointerEnter={() => setAsked(true)} onPointerLeave={() => setAsked(false)}
        onFocus={({ target }) => setAsked(target.matches(":focus-visible"))} onBlur={() => setAsked(false)}
      >
        <span className="well" style={hero && tint(COST_COLOR[hero.cost])}>{hero ? <Portrait className="hero" unit={hero} /> : <Mark url={augmentIcon(take)} />}</span>
        <strong className="plate">{nameOf(take)}</strong>
        <span className="words"><Words text={textOf(take)} /></span>
      </button>
      {hero && asked ? <Dossier hero={hero} /> : null}
      <button className="again" disabled={rerolled} onClick={onReroll}>
        {rerolled ? "Rerolled" : <><Again />Reroll</>}
      </button>
    </div>
  );
}

export function AugmentOffers({ session, offer, answer }: { session: Session; offer: AugmentOffer; answer: (option: string, card: Element) => void }) {
  const taken = session.taken?.offer === offer ? session.taken.index : null;
  return (
    <section className="offer augments" data-taken={taken !== null || undefined} inert={taken !== null} style={{ "--home": `url("${artUrl("arena", session.arenaOf(session.me.id))}")` } as CSSProperties}>
      <h2>Choose a {augment(offer.cards[0].take.id).rarity} augment</h2>
      <div className="cards">
        {offer.cards.map(({ take, rerolled }, index) => (
          <AugmentCard
            key={index} take={take} chosen={taken === index} rerolled={rerolled}
            onTake={(card) => answer(String(index), card)}
            onReroll={() => session.act((match, player) => match.rerollCard(player, offer.uid, index))}
          />
        ))}
      </div>
    </section>
  );
}

const pickParts = (from: PickOffer["from"], id: string): Item["parts"] =>
  from === "emblem" ? emblemParts(id) : from === "module" ? partsOf(moduleById(id)) : [id];

export function Picks({ offer, answer }: { offer: PickOffer; answer: (option: string, card: Element) => void }) {
  return offer.options.map((id) => {
    const item: Item = { uid: 0, parts: pickParts(offer.from, id) };
    return (
      <button key={id} className="paper choice" onClick={({ currentTarget }) => answer(id, currentTarget)}>
        <ItemTile parts={item.parts} />
        <strong>{itemName(item)}</strong>
        <span><Words text={itemText(item)} /></span>
      </button>
    );
  });
}

/** An augment's card, for whoever has it. */
function About({ player, take }: { player: Player; take: Taken }) {
  const marked = reunitedOf(player, take);
  const progress = marked ? `${unitDef(marked.id).name} counts for ${marked.star + marked.reunion!} star levels` : progressOf(take);
  return (
    <div className="paper about">
      <strong className="plate"><Mark url={augmentIcon(take)} />{nameOf(take)}</strong>
      <p><Words text={textOf(take)} /></p>
      {progress ? <small>{progress}</small> : null}
    </div>
  );
}

/** The augments in the light of a projector, in the order they were chosen, each with its card while it is pointed at. */
export function Holder({ player, side }: { player: Player; side: "own" | "rival" }) {
  if (!player.augments.length) return null;
  return (
    <ol className="holder" data-side={side} aria-label={`Augments of ${player.name}`}>
      {player.augments.map((take, index) => (
        <li key={index} data-rarity={augment(take.id).rarity} tabIndex={0} aria-label={nameOf(take)}>
          <Mark url={augmentIcon(take)} />
          <About player={player} take={take} />
        </li>
      ))}
    </ol>
  );
}

/** The board in perspective, and three cards. */
const BOARD = "M7 5h18l5 20H2zM5.75 10h20.5M4.5 15h23M3.25 20h25.5M13 5l-2.6 20M19 5l2.6 20";
const CARDS = "M11.5 5h9v21h-9zM11.5 8.2l-8.3 2.2 4 15.3 4.3-1.1M20.5 8.2l8.3 2.2-4 15.3-4.3-1.1";

/** Where the shop was while there is an augment to choose: goes from the cards to the board and back. */
export function BoardSwitch({ session, offer }: { session: Session; offer: AugmentOffer }) {
  const { choosing } = session;
  const name = choosing ? "View board" : "Choose an augment";
  return (
    <button className="switch" aria-label={name} title={name} onClick={() => (choosing ? session.putAway(offer.uid) : session.ask(offer.uid))}>
      <svg viewBox="0 0 32 30" aria-hidden="true"><path d={choosing ? BOARD : CARDS} /></svg>
    </button>
  );
}
