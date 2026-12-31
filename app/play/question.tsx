// What a player must choose, in the place of the shop until it is answered.
import type { CSSProperties, ReactNode } from "react";
import { traitIcon } from "@/lib/art";
import type { Making, Offer } from "@/lib/game/game";
import { component, itemName, moduleOf } from "@/lib/game/items";
import * as R from "@/lib/game/rules";
import { unitDef } from "@/lib/game/set";
import { describeLent } from "@/lib/game/traits";
import { Picks } from "./augments";
import { Mark, Money, StatText, tint } from "./card";
import { FormChoice } from "./forms";
import { ItemTile } from "./items";
import { COST_COLOR } from "./palette";
import { goodsOf } from "./rewards";
import type { Question, Session } from "./session";

type Answer = (option: string) => void;

/** What is asked, over its answers. */
export function Asked({ question, shards }: { question: Question; shards: number }): ReactNode {
  if (!("kind" in question)) return `Choose ${unitDef(question.id).name}'s form`;
  if (question.kind === "pick") return `Choose ${question.from === "emblem" ? "an" : "a"} ${question.from}`;
  if (question.kind === "tool") return <><Mark url={traitIcon("abyssal")} />Choose a Hunter&apos;s Tool</>;
  return <><Mark url={traitIcon("karlan")} />Cash in {shards} Silver Shards</>;
}

export function Answers({ session, question }: { session: Session; question: Question }) {
  const answer: Answer = (option) => session.act((match, player) => match.choose(player, question.uid, option));
  const style: CSSProperties | undefined = "kind" in question ? undefined : tint(COST_COLOR[unitDef(question.id).cost]);
  return (
    // The key makes each question come in anew, and for that moment it takes no clicks meant for what was there before.
    <div key={question.uid} className="answers" style={style}>
      {!("kind" in question) ? <FormChoice session={session} unit={question} />
        : question.kind === "pick" ? <Picks offer={question} answer={(option, card) => session.answer(question.uid, option, card)} />
        : question.kind === "tool" ? <Tools offer={question} level={session.game.trait(session.me, "abyssal")?.level ?? 1} answer={answer} />
        : <Shards offer={question} answer={answer} />}
    </div>
  );
}

/** Which Mark II a charged module uses up, by the Mark III that comes of it. */
export function Fusing({ session, options }: { session: Session; options: Making[] }) {
  const { spot } = session.fusing!;
  const worn = session.game.unitAt(session.me, spot)?.items ?? [];
  return (
    <div className="answers fusing">
      {options.map(({ from, made }) => {
        const used = worn.find(({ uid }) => uid === from)!;
        return (
          <button key={from} className="paper choice" onClick={() => session.fuse(from)}>
            <ItemTile parts={made.parts} />
            <strong>{itemName(made)}</strong>
            <span><StatText text={moduleOf(made)?.feat ?? ""} /></span>
            <span className="used">Uses up <ItemTile parts={used.parts} /> <b>{itemName(used)}</b></span>
          </button>
        );
      })}
    </div>
  );
}

function Tools({ offer, level, answer }: { offer: Extract<Offer, { kind: "tool" }>; level: number; answer: Answer }) {
  return offer.options.map((id) => (
    <button key={id} className="paper choice" onClick={() => answer(id)}>
      <ItemTile parts={[id]} />
      <strong>{component(id).name}</strong>
      <span><StatText text={describeLent({ uid: 0, parts: [id], level }) ?? ""} /></span>
    </button>
  ));
}

const reward = (loot: (typeof R.SHARDS)[number]) => (
  <span className="reward">
    <Money amount={loot.gold} />
    {goodsOf(loot).map(({ sign, text }) => <span key={sign}>{text}</span>)}
  </span>
);

function Shards({ offer, answer }: { offer: Extract<Offer, { kind: "shards" }>; answer: Answer }) {
  const next = R.SHARDS[offer.milestone + 1];
  return (
    <>
      <button className="paper choice" onClick={() => answer("cash")}>
        <strong>Cash out</strong>
        {reward(R.SHARDS[offer.milestone])}
      </button>
      {next ? (
        <button className="choice" data-dare onClick={() => answer("double")}>
          <strong>Double down until {next.need} shards</strong>
          {reward(next)}
        </button>
      ) : null}
    </>
  );
}
