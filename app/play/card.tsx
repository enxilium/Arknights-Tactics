// How a unit is pictured: its shop card and the top of its panel.
import { Fragment, type CSSProperties, type ReactNode } from "react";
import { artUrl, homeUrl, traitIcon } from "@/lib/art";
import { splitStats, STATS, type Piece, type Stat } from "@/lib/game/skills";
import { JOBS, TRAIT_BY_ID, type Cost, type Job, type UnitDef } from "@/lib/game/set";
import { Crest } from "./crest";
import { EMBLEM_ALONE, LIGHT } from "./emblem";
import { METAL } from "./palette";

export const tint = (color: string) => ({ "--tint": color }) as CSSProperties;

/** A one-colour symbol that takes the colour of the text around it. */
export function Mark({ url, className = "" }: { url: string; className?: string }) {
  return <span className={`mark ${className}`} aria-hidden="true" style={{ "--icon": `url("${url}")` } as CSSProperties} />;
}

/** A stat's symbol, in its own colour. Alone it stands for the word, which is right beside a list of the unit's stats. */
export function StatMark({ stat, named }: { stat: Stat; /** Whether the word follows. */ named?: boolean }) {
  const look = { className: "mark stat", "data-stat": stat, style: { "--icon": `url("/icons/stat/${stat}.svg")` } as CSSProperties };
  if (named) return <span className="named"><span {...look} aria-hidden="true" />{STATS[stat]}</span>;
  return <span {...look} role="img" aria-label={STATS[stat]} title={STATS[stat]} />;
}

const END = /^[.,;:!?)]+/;
/** Words, numbers and symbols in a row. Punctuation stays on the line of the symbol before it. */
export function Pieces({ pieces, named }: { pieces: Piece[]; named?: boolean }) {
  return pieces.map(({ text, as, stat, glory }, index) => {
    const mark = stat ? <StatMark stat={stat} named={named} /> : null;
    const before = pieces[index - 1];
    const shown = as ? <b data-as={as} data-glory={glory}>{text}{mark}{glory ? <StatMark stat="glory" /> : null}</b> : mark ?? (before?.stat || before?.glory ? text.replace(END, "") : text);
    const end = stat || glory ? END.exec(pieces[index + 1]?.text ?? "")?.[0] : undefined;
    return end ? <span key={index} className="whole">{shown}{end}</span> : <Fragment key={index}>{shown}</Fragment>;
  });
}
/** A text whose stats have their symbols. `brief` leaves out their names, for a unit's own panel. */
export const StatText = ({ text, brief }: { text: string; brief?: boolean }) => <Pieces pieces={splitStats(text)} named={!brief} />;

/** A unit's art over its faction's home, which shows wherever the art has gaps. Its own card art unless given another. */
export function Portrait({ unit, className, face = artUrl("portrait", unit.id) }: { unit: UnitDef; className: string; face?: string }) {
  const layers = { "--face": face ? `url("${face}")` : "none", "--home": `url("${homeUrl(unit.traits)}")` };
  return <span className={`portrait ${className}`} aria-hidden="true" style={layers as CSSProperties} />;
}

export function Money({ amount }: { amount: number }) {
  return <b className="money">{amount}</b>;
}

export function Rank({ star }: { star: number }) {
  const { path, box } = EMBLEM_ALONE[star];
  return (
    <svg className="emblem" viewBox={box} role="img" aria-label={`${star} star`}>
      <linearGradient id={`metal-${star}`} gradientUnits="userSpaceOnUse" x1="0" y1="-9" x2="0" y2="9">
        {LIGHT.map(([at, shade], index) => <stop key={index} offset={at} stopColor={METAL[star][shade]} />)}
      </linearGradient>
      <path d={path} fill={`url(#metal-${star})`} fillRule="evenodd" />
    </svg>
  );
}

/** A flag on units that are part of the plan. */
export const Planned = () => <span className="planned" role="img" aria-label="Planned" />;

/** Everything on a shop card, with the stars that buying it would make. A gloss passes over units its player has, and a frame lights up for a new star level and for the plan. */
export function CardFace({ unit, makes = null, owned, planned, face }: { unit: UnitDef; makes?: number | null; owned?: boolean; planned?: boolean; face?: string }) {
  return (
    <>
      <Portrait className="art" unit={unit} face={face} />
      {unit.cost > 1 ? <Crest cost={unit.cost as Exclude<Cost, 1>} /> : null}
      {makes ? <span className="stars" aria-hidden="true">{Array.from({ length: makes }, (_, index) => <i key={index} />)}</span> : null}
      {owned || makes ? <span className="gloss" aria-hidden="true" /> : null}
      {makes ? <span className="edge" data-with="star" aria-hidden="true"><i /></span> : null}
      {planned ? <><span className="edge" data-with="plan" aria-hidden="true" /><Planned /></> : null}
      <span className="allegiance">
        {unit.traits.map((trait) => (
          <span key={trait}><i><Mark url={traitIcon(trait)} /></i>{TRAIT_BY_ID.get(trait)?.name ?? trait}</span>
        ))}
      </span>
      <span className="price-tag"><b data-long={unit.name.length > 13 || undefined}>{unit.name}</b><Money amount={unit.cost} /></span>
    </>
  );
}

/** The class whose symbol stands for each kind of role. Specialists have their own: the class of that name stands for assassins. */
const JOB_CLASS: Record<string, string> = {
  tank: "defender", fighter: "guard", assassin: "specialist", caster: "caster", marksman: "sniper", support: "medic",
};

/** What a unit does in a team, in the colour of the stat its kit grows with. */
export function JobName({ job }: { job: Job }) {
  const [stat, kind] = job.split("-");
  return <span className="job" data-with={stat}><Mark url={kind in JOB_CLASS ? artUrl("class", JOB_CLASS[kind]) : `/icons/job/${kind}.svg`} />{JOBS[job]}</span>;
}

/** How many tiles away a unit attacks, beside what it does in a team. */
export const Reach = ({ range }: { range: number }) => <span className="reach"><StatMark stat="range" />{range}</span>;

/** A trait's symbol and name. */
export const TraitName = ({ id }: { id: string }) => <><i><Mark url={traitIcon(id)} /></i>{TRAIT_BY_ID.get(id)?.name ?? id}</>;

/** Who a panel is about, on a bar in the colour of the cost. */
export function Nameplate({ name, cost }: { name: string; cost?: number }) {
  return (
    <div className="nameplate">
      <h2 aria-label={cost ? `${name}, cost ${cost}` : undefined}>{name}</h2>
      {cost ? <Money amount={cost} /> : null}
    </div>
  );
}

const STAR = Array.from({ length: 10 }, (_, index) => {
  const [reach, angle] = [index % 2 ? 2.1 : 5, (index * Math.PI) / 5];
  return `${index ? "L" : "M"}${(reach * Math.sin(angle)).toFixed(2)} ${(-reach * Math.cos(angle)).toFixed(2)}`;
}).join("") + "z";

/** A bar along the top of a unit's panel, with its stars on a tab that juts up from it. */
function StarPlate({ star }: { star: number }) {
  const [light, shade] = METAL[star];
  return (
    <span className="starplate" role="img" aria-label={`${star} star`}>
      <svg viewBox="-44 -12 88 20" aria-hidden="true">
        {/* Slanted sides in the shade, a lit top, and the plate between them. The base is the bar's lower edge. */}
        <path d="M-44 8-30-12H30L44 8z" fill={shade} />
        <path d="M-30-12H30L28.6-10H-28.6z" fill={light} />
        <path d="M-41.2 8-28.6-10H28.6L41.2 8z" fill="#1c1c1c" />
        {Array.from({ length: star }, (_, index) => (
          <path key={index} d={STAR} transform={`translate(${(index - (star - 1) / 2) * 15} -.5) scale(1.2)`} fill={light} />
        ))}
      </svg>
    </span>
  );
}

/** The art at the top of a unit's panel, with its stars and its traits, and its name below. */
export function Banner({ unit, star, face, children }: { unit: UnitDef; star: number; face?: string; children: ReactNode }) {
  return (
    <>
      <header>
        <Portrait className="figure" unit={unit} face={face} />
        <div>{children}</div>
        <StarPlate star={star} />
      </header>
      <Nameplate name={unit.name} cost={unit.cost} />
    </>
  );
}
