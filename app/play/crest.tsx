import { memo, useId } from "react";
import type { Cost } from "@/lib/game/set";
import { BLADE, COST_COLOR, GEM, SEAM } from "./palette";

type Point = readonly [number, number];
type Shape = readonly Point[];

/** Hangs from the middle of a card's top edge, which is y = 0. One pixel per unit, every outline clockwise. */
interface Design {
  gem: Shape;
  /** The rim the gem floats in. */
  setting: Shape;
  /** How far each pair of blades reaches to the sides and down, from front to back. */
  blades: readonly Point[];
}

/** Richer with cost: a square stone, a trilliant, a hexagon and a pear, each with more blades beside it. */
const DESIGN: Record<Exclude<Cost, 1>, Design> = {
  2: {
    gem: [[0, 2.5], [6.5, 9], [0, 15.5], [-6.5, 9]],
    setting: [[-6, 0], [6, 0], [11, 7], [11, 10], [0, 20.5], [-11, 10], [-11, 7]],
    blades: [[27, 6]],
  },
  3: {
    gem: [[-4.6, 3], [4.6, 3], [8, 7.4], [0, 17.4], [-8, 7.4]],
    setting: [[-8.5, 0], [8.5, 0], [12.5, 5.8], [12.5, 8.4], [0, 22.6], [-12.5, 8.4], [-12.5, 5.8]],
    blades: [[34, 6], [25, 11]],
  },
  4: {
    gem: [[0, 2.6], [7.4, 7], [7.4, 15.4], [0, 19.8], [-7.4, 15.4], [-7.4, 7]],
    setting: [[-9, 0], [9, 0], [12, 4.6], [12, 18], [0, 25], [-12, 18], [-12, 4.6]],
    blades: [[43, 6], [35, 11], [29, 16.5]],
  },
  5: {
    gem: [[-5, 2.8], [5, 2.8], [9.4, 8.4], [6.6, 16.4], [0, 22], [-6.6, 16.4], [-9.4, 8.4]],
    setting: [[-10, 0], [10, 0], [14, 7], [10.6, 18.6], [0, 27.6], [-10.6, 18.6], [-14, 7]],
    blades: [[52, 6.5], [40, 12], [28, 17.5]],
  },
};

const path = (shape: Shape) => `M${shape.map((point) => point.map((value) => +value.toFixed(2)).join(" ")).join("L")}z`;

/** The vertical middle of a stone, and half its height. */
function middle(gem: Shape): Point {
  const heights = gem.map(([, y]) => y);
  const [top, bottom] = [Math.min(...heights), Math.max(...heights)];
  return [(top + bottom) / 2, (bottom - top) / 2];
}

/** The inside of a setting, open at the top where it meets the card's edge. */
const hollow = (setting: Shape, centre: number): Shape => setting.map(([x, y]) => [x * 0.88, Math.max(centre + (y - centre) * 0.9, 0)]);

/** The slopes from a stone's outline up to its flat top, each in one tone by how it faces the light at the upper left. */
function slopes(gem: Shape, table: Shape, tones: readonly string[]) {
  const [centre, half] = middle(gem);
  return gem.map((from, index) => {
    const next = (index + 1) % gem.length;
    const to = gem[next];
    const light = -((from[0] + to[0]) * 0.3 + ((from[1] + to[1]) / 2 - centre) * 0.8) / half;
    const tone = [-0.7, -0.35, 0.15, 0.55].filter((step) => light > step).length;
    return { d: path([from, to, table[next], table[index]]), fill: tones[tone] };
  });
}

/** One blade on both sides of the setting, from its middle out, cut at a slant. */
function blade(reach: number, top: number, bottom: number, slant = 0.8): string {
  const [high, low] = [reach - top * slant, reach - bottom * slant];
  return path([[-high, top], [high, top], [low, bottom], [-low, bottom]]);
}

/** The crest on a shop card's top edge: a clear stone in a lit rim between dark blades, a different design for each cost. */
export const Crest = memo(function Crest({ cost }: { cost: Exclude<Cost, 1> }) {
  const id = useId();
  const [metal, rim, glass] = [`${id}metal`, `${id}rim`, `${id}glass`];
  const { gem, setting, blades } = DESIGN[cost];
  const tones = GEM[cost];
  const [centre, half] = middle(gem);
  const table = gem.map(([x, y]): Point => [x * 0.52, centre + (y - centre) * 0.52]);
  return (
    <span className="crest" data-cost={cost} aria-hidden="true">
      <svg viewBox="-56 0 112 32">
        <linearGradient id={metal} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="26">
          {BLADE.map((color, index) => <stop key={color} offset={[0, 0.45, 1][index]} stopColor={color} />)}
        </linearGradient>
        <linearGradient id={rim} gradientUnits="userSpaceOnUse" x1="-14" y1="0" x2="14" y2="24">
          <stop stopColor="#fff" /><stop offset=".35" stopColor={tones[3]} /><stop offset=".6" stopColor={tones[1]} /><stop offset="1" stopColor={tones[3]} />
        </linearGradient>
        <linearGradient id={glass} gradientUnits="userSpaceOnUse" x1="0" y1={centre - half / 2} x2="0" y2={centre + half / 2}>
          <stop stopColor={tones[3]} /><stop offset="1" stopColor={tones[1]} />
        </linearGradient>
        {blades.toReversed().map(([reach, bottom]) => (
          <g key={reach}>
            <path d={blade(reach + 2.4, 0, bottom + 1.3)} fill={SEAM} />
            <path d={blade(reach, 0, bottom)} fill={`url(#${metal})`} />
            <path d={blade(reach, bottom - 1.3, bottom)} fill={COST_COLOR[cost]} />
          </g>
        ))}
        {/* The card's edge runs over the blades and behind the setting */}
        <path d="M-56 0H56V2H-56z" fill={COST_COLOR[cost]} />
        <path d={path(setting)} fill={`url(#${rim})`} stroke={SEAM} strokeWidth="2.4" strokeLinejoin="round" paintOrder="stroke" />
        <path d={path(hollow(setting, centre))} fill={SEAM} />
        {slopes(gem, table, tones).map(({ d, fill }) => <path key={d} d={d} fill={fill} stroke={fill} strokeWidth=".15" />)}
        <path d={path(table)} fill={`url(#${glass})`} />
      </svg>
    </span>
  );
});
