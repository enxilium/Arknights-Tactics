import { useEffect, useRef, useState, type ComponentPropsWithoutRef, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { artUrl, itemUrl } from "@/lib/art";
import { LINES, lineOf, TRAIT_BY_ID, type UnitDef } from "@/lib/game/set";
import { inWords } from "@/lib/game/skills";
import { chargedWith, COMPONENTS, component, CORE, emblemOf, isCore, isLoose, itemEffect, itemGains, itemName, lentOf, moduleOf, partsOf, type Item } from "@/lib/game/items";
import { MARK_THREE, markTwoFor, recommended, wholeText, type Holder, type MarkOne, type Module } from "@/lib/game/modules";
import { describeRole } from "@/lib/game/roles";
import { describeLent } from "@/lib/game/traits";
import { Mark, StatMark, StatText } from "./card";
import { Hint } from "./hint";
import { besideRow, crossing } from "./hover";
import { HOLDER_COLOR } from "./palette";
import { faceOf, showFace, type Face } from "./tiles";

const HOLDER: Record<Holder, string> = {
  tank: "Tanks",
  fighter: "Fighters and assassins",
  assassin: "Assassins",
  marksman: "Marksmen",
  caster: "Casters",
  carry: "Any damage dealer",
  healer: "Healers and supports",
};

const statText = (item: Item) => itemGains(item).map(({ amount, stat, per = "" }) => `${amount} [${stat}]${per}`).join(", ");

/** What an emblem does. Null for other items. */
function emblemText(item: Item): string | null {
  const trait = emblemOf(item);
  return trait ? `Gives its holder the ${TRAIT_BY_ID.get(trait)?.name ?? trait} trait.` : null;
}

/** What to do with a core or a charged module, which do nothing by themselves. Null for other items. */
function howTo(item: Item): string | null {
  if (isCore(item)) return "Drag onto a Mark I module on your item bench to charge it.";
  return chargedWith(item) ? "Drag onto a Mark II module that is made of two others to fuse them." : null;
}

/** All an item does. Its stats are in square brackets. */
export const itemText = (item: Item, holder?: string): string =>
  [statText(item), itemEffect(item) ?? describeLent(item, holder) ?? emblemText(item) ?? howTo(item)].filter(Boolean).join(". ");

/** The whole item in words, for screen readers. */
export const itemLabel = (item: Item, holder?: string): string => `${itemName(item)}. ${inWords(itemText(item, holder))}`;

/** A cut-out picture, or something else when it was never downloaded. */
function CutOut({ url, instead }: { url: string; instead: ReactNode }) {
  const [missing, setMissing] = useState(false);
  if (missing) return instead;
  // eslint-disable-next-line @next/next/no-img-element -- a small local file that may be missing
  return <img className="cutout" src={url} alt="" draggable={false} onError={() => setMissing(true)} />;
}

/** A module or core, painted and in motion. */
export function Painted({ symbol, tier, charged }: Face) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => showFace(canvas.current!, { symbol, tier, charged }), [symbol, tier, charged]);
  return <canvas ref={canvas} className="tile" aria-hidden="true" />;
}

/** An item as it looks everywhere. What a trait lends is lit from below, and an emblem is a dark symbol on a pale plate. */
export function ItemTile({ parts }: Pick<Item, "parts">) {
  const face = faceOf(parts);
  if (face) return <Painted {...face} />;
  const [id] = parts;
  const { hue } = component(id);
  const emblem = emblemOf({ parts });
  return (
    <span className="tile" data-lent={!emblem || undefined} data-emblem={emblem ? true : undefined} style={{ "--first": hue } as CSSProperties} aria-hidden="true">
      {emblem ? <Mark url={itemUrl(id)} /> : <CutOut key={id} url={itemUrl(id)} instead={<i className="swatch" style={{ background: hue }} />} />}
    </span>
  );
}

/** A bottle that is used up, so it has a frame, which nothing that is worn has. */
export const RemoverTile = () => (
  <span className="tile" data-remover aria-hidden="true"><CutOut url={artUrl("material", "solvent")} instead={<i className="swatch" />} /></span>
);

export const REMOVER_TEXT = "Drag onto a unit to take back all of its items. During a fight, only units on the bench.";

export function RemoverCard() {
  return (
    <div className="paper itemcard float">
      <header><RemoverTile /><div><strong>Semi-Synthetic Solvent</strong><em className="use">Item remover</em></div></header>
      <p>{REMOVER_TEXT}</p>
    </div>
  );
}

/** One side of the board, its front row on top, with the rows of a line lit. */
const Rows = ({ line }: { line: keyof typeof LINES }) => (
  <svg className="rows" viewBox="0 0 62 34" aria-hidden="true">
    {Array.from({ length: 28 }, (_, index) => {
      const row = Math.floor(index / 7);
      const [x, y] = [(index % 7) * 8 + (row % 2 ? 9 : 5), row * 8 + 5];
      return <path key={index} data-on={row < 2 === (line === "front") || undefined} d={`M${x} ${y - 4.2}l3.6 2.1v4.2l-3.6 2.1-3.6-2.1v-4.2z`} />;
    })}
  </svg>
);

/** Where a unit stands best and the items that suit its job, with what each does and is made of. */
export function Recommended({ unit }: { unit: UnitDef }) {
  const { job } = unit;
  const line = lineOf(unit);
  return (
    <div className="paper recommended">
      <div className="line"><Rows line={line} /><strong>{LINES[line]}</strong></div>
      <p><StatText text={describeRole(job)} /></p>
      <strong>Recommended items</strong>
      <ul>
        {recommended(job).map((one) => (
          <li key={one.id}>
            <ItemTile parts={partsOf(one)} />
            <b>{one.name}</b>
            <span className="recipe">{one.parts.map((id, index) => <ItemTile key={index} parts={[id]} />)}</span>
            <p><StatText text={wholeText(one)} /></p>
          </li>
        ))}
      </ul>
    </div>
  );
}

const Tiles = ({ ids, charged = false }: { ids: readonly string[]; charged?: boolean }) => ids.map((id) => <ItemTile key={id} parts={charged ? [CORE, id] : [id]} />);

/** The Mark III made with all of these. */
const madeWith = (ids: readonly string[]) => MARK_THREE.filter(({ parts }) => ids.every((id) => parts.includes(id as MarkOne)));

/** A row of a card was pointed at, or left. */
type Point = (made: Module | null, row: HTMLElement) => void;

/** What goes into a module, and the module. */
const Route = ({ made, onPoint, children }: { made: Module; onPoint: Point; children: ReactNode }) => (
  <li onPointerEnter={({ currentTarget }) => onPoint(made, currentTarget)} onPointerLeave={({ currentTarget }) => onPoint(null, currentTarget)}>
    {children}<ItemTile parts={partsOf(made)} /><b>{made.name}</b>
  </li>
);

/** What a module can become, or what a Mark III was made of. */
function Routes({ item, found, onPoint }: { item: Item; found?: Module; onPoint: Point }) {
  const charge = chargedWith(item);
  if (isLoose(item))
    return (
      <ul>
        {COMPONENTS.map(({ id }) => {
          const made = markTwoFor(item.parts[0], id);
          return <Route key={id} made={made} onPoint={onPoint}><ItemTile parts={[id]} /></Route>;
        })}
      </ul>
    );
  if (charge)
    return (
      <section>
        <h3>Drag onto a Mark II made of two of these</h3>
        <ul>
          {madeWith([charge]).map((made) => (
            <Route key={made.id} made={made} onPoint={onPoint}><Tiles ids={made.parts.filter((id) => id !== charge)} /></Route>
          ))}
        </ul>
      </section>
    );
  if (found?.tier === 3)
    return <section><h3>Made of any three and a Fusion Core</h3><div className="recipe"><Tiles ids={found.parts} /></div></section>;
  // Two of the same never fuse.
  if (!found || found.parts[0] === found.parts[1]) return null;
  return (
    <section>
      <h3>Fuses with either charged module</h3>
      <ul>
        {madeWith(found.parts).map((made) => (
          <Route key={made.id} made={made} onPoint={onPoint}><Tiles charged ids={made.parts.filter((id) => !found.parts.includes(id))} /></Route>
        ))}
      </ul>
    </section>
  );
}

/** What an item does, for whoever holds it. */
function Facts({ item, holder }: { item: Item; holder?: string }) {
  const found = moduleOf(item);
  const lent = lentOf(item);
  const text = emblemText(item) ?? describeLent(item, holder) ?? (isCore(item) ? howTo(item) : found?.text);
  const gains = itemGains(item);
  return (
    <>
      <header>
        <ItemTile parts={item.parts} />
        <div>
          <strong>{itemName(item)}</strong>
          {found ? <em style={{ background: HOLDER_COLOR[found.holder] }}>{HOLDER[found.holder]}</em> : null}
          {lent ? <em className="lent" style={{ background: lent.hue }}>{lent.label}</em> : null}
        </div>
      </header>
      {gains.length ? <p className="gain stats">{gains.map(({ amount, stat, per }) => <span key={stat}>{amount}<StatMark stat={stat} named />{per}</span>)}</p> : null}
      {text ? <p><StatText text={text} /></p> : null}
      {found?.feat ? <p className="feat"><StatText text={found.feat} /></p> : null}
    </>
  );
}

/** What an item does and what it can become. Pointing at something it can become shows what that does. */
export function ItemCard({ item, holder, className, style }: { item: Item; holder?: string; className: string; style?: CSSProperties }) {
  const card = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState<{ made: Module; at: CSSProperties } | null>(null);
  const onPoint: Point = (made, row) => setSeen(made && { made, at: besideRow(row.getBoundingClientRect(), card.current!.getBoundingClientRect(), window.innerHeight) });
  return (
    <div ref={card} className={`paper itemcard ${className}`} style={style}>
      <Facts item={item} holder={holder} />
      <Routes item={item} found={moduleOf(item)} onPoint={onPoint} />
      {seen ? <div className="paper made" style={seen.at}><Facts item={{ uid: item.uid, parts: partsOf(seen.made) }} holder={holder} /></div> : null}
    </div>
  );
}

/** How long the pointer rests before it is no longer on its way, in milliseconds. */
const REST = 100;

/** An item that a unit holds. Its card is on the left, past the items before it, which let the pointer through on its way there. */
export function HeldItem({ item, holder, children, ...rest }: { item: Item; holder: string } & ComponentPropsWithoutRef<"li">) {
  const [passing, setPassing] = useState(false);
  const rested = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(rested.current), []);
  const onPointerMove = ({ movementX, movementY }: PointerEvent) => {
    clearTimeout(rested.current);
    const now = crossing(movementX, movementY);
    setPassing(now);
    if (now) rested.current = setTimeout(() => setPassing(false), REST);
  };
  return (
    <Hint {...rest} className="slot" data-passing={passing || undefined} onPointerMove={onPointerMove} card={() => <ItemCard className="float" item={item} holder={holder} />}>
      {children}
    </Hint>
  );
}
