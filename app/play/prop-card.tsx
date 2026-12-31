// What a chest, a Tear or a stone on the platform is for, in a card beside it.
import { useEffect, useLayoutEffect, useRef } from "react";
import { Mark, StatText } from "./card";
import { Painted } from "./items";
import { ABOUT, type Landmark } from "./landmarks";
import { nextReward, type Reward } from "./rewards";
import type { Selection } from "./session";

const Sign = ({ sign }: Pick<Reward, "sign">) =>
  sign === "one" || sign === "two"
    ? <Painted symbol="any" tier={sign === "one" ? 1 : 2} charged={false} />
    : sign === "gold" ? <i className="coin" aria-hidden="true" /> : <Mark url={sign === "unit" ? "/icons/unit.svg" : "/icons/stat/glory.svg"} />;

/** What is to be had is for the count that is written on the platform, so the card leaves that out. */
export function PropCard({ selection, landmarks, onGone }: { selection: Selection | null; landmarks: readonly Landmark[]; onGone: () => void }) {
  const box = useRef<HTMLElement>(null);
  const asked = selection?.kind === "prop" ? selection : null;
  const landmark = asked && landmarks.find(({ kind, by, corner }) => kind === asked.of.kind && by === asked.of.by && corner === asked.of.corner);
  const gone = asked !== null && !landmark;
  useEffect(() => {
    if (gone) onGone();
  }, [gone, onGone]);
  // It stays inside what it lies on.
  useLayoutEffect(() => {
    const card = box.current;
    if (!card || !asked) return;
    const most = (card.offsetParent?.clientHeight ?? window.innerHeight) - card.offsetHeight - 8;
    card.style.top = `${Math.max(8, Math.min(asked.at.y, most))}px`;
  });
  if (!asked || !landmark) return null;
  const { name, text } = ABOUT[landmark.kind];
  const rewards = nextReward(landmark);
  return (
    <aside ref={box} className="paper prop-card" role="status" style={{ left: asked.at.x, transform: `translateX(${asked.at.right ? "calc(-100% - 16px)" : "16px"})` }}>
      <strong>{name}</strong>
      <p><StatText text={text(landmark)} /></p>
      {rewards.length ? (
        <section>
          <h2>Next reward</h2>
          <ul>{rewards.map(({ sign, text }) => <li key={sign}><Sign sign={sign} />{text}</li>)}</ul>
        </section>
      ) : null}
    </aside>
  );
}
