// The colours the cards of each origin could share, and the ones chosen for the game.
import type { Anatomy, Change, Glow, Look } from "./grade.ts";

/** Which part of its faction's home shows behind a unit that was painted without a backdrop: how far across and down, how close, and whether it is mirrored. */
export type Home = readonly [x: number, y: number, zoom: number, flip: boolean];

export type Direction = {
  id: string;
  name: string;
  /** What ties its cards together, in a few words. */
  about: string;
  /** The colours its cards share: light, dark and accent. */
  colors: string[];
  units: Record<string, Look>;
};

/** The look a unit has in the game, and the direction it began as. */
export type Chosen = { from: string; look: Look };

export type Looks = {
  anatomy: Record<string, Anatomy & { home?: Home }>;
  /** By origin. */
  directions: Record<string, Direction[]>;
  /** By unit. A unit that is not here looks as it was painted. */
  chosen: Record<string, Chosen>;
};

/** The start for a look that follows none of the directions. */
export const PAINTED = "painted";

/** A unit that joined the set later is divided into its figure and what is behind it. */
const PLAIN: Anatomy = { skin: [], parts: [{ name: "Backdrop", in: "backdrop" }, { name: "Figure", in: "figure" }] };
export const anatomyOf = (looks: Looks, id: string): Anatomy & { home?: Home } => (Object.hasOwn(looks.anatomy, id) ? looks.anatomy[id] : PLAIN);

/** How a unit looks in a direction. One that joined later gets its colours behind it. */
export const lookIn = ({ units, colors: [to, shade] }: Direction, id: string): Look =>
  units[id] ?? { parts: { Backdrop: { to, shade, amount: 0.75, calm: 0.4 } } };

const COLOR = /^#[0-9a-f]{6}$/i;
/** How far each setting of a part goes. */
export const RANGE = { amount: [0, 1], calm: [0, 1], light: [-1, 1], contrast: [-1, 1], vivid: [-1, 1] } as const;
const between = (value: unknown, low: number, high: number): value is number => typeof value === "number" && value >= low && value <= high;
const record = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

function isChange(value: unknown): value is Change {
  return record(value) && Object.entries(value).every(([key, one]) => {
    if (key === "to" || key === "shade") return typeof one === "string" && COLOR.test(one);
    if (!Object.hasOwn(RANGE, key)) return false;
    const [low, high] = RANGE[key as keyof typeof RANGE];
    return between(one, low, high);
  });
}
function isGlow(value: unknown): value is Glow {
  if (!record(value) || Object.keys(value).some((key) => !["at", "reach", "color", "strength"].includes(key))) return false;
  const { at, reach, color, strength } = value;
  return Array.isArray(at) && at.length === 2 && at.every((one) => between(one, 0, 1)) && between(reach, 0.05, 1) && between(strength, 0, 1) && typeof color === "string" && COLOR.test(color);
}

/** Whether something sent by the browser, or read from the file, is a look this unit can have. */
export function isLook(value: unknown, { parts }: Anatomy): value is Look {
  if (!record(value) || !record(value.parts) || Object.keys(value).some((key) => key !== "parts" && key !== "glow")) return false;
  const names = new Set([...parts.map(({ name }) => name), "Skin"]);
  return Object.entries(value.parts).every(([name, change]) => names.has(name) && isChange(change)) && (value.glow === undefined || isGlow(value.glow));
}

/** The file's text, with one unit on each line so that changes are easy to read. */
export function printLooks({ anatomy, directions, chosen }: Looks): string {
  const rows = (items: object, indent: string) => Object.entries(items).map(([key, value]) => `${indent}${JSON.stringify(key)}: ${JSON.stringify(value)}`).join(",\n");
  const block = (items: object, indent: string) => (Object.keys(items).length ? `{\n${rows(items, `${indent}  `)}\n${indent}}` : "{}");
  const origins = Object.entries(directions).map(([origin, list]) => {
    const each = list.map(({ units, ...rest }) => `      { ${rows(rest, "").replaceAll("\n", " ")}, "units": ${block(units, "      ")} }`);
    return `    ${JSON.stringify(origin)}: [\n${each.join(",\n")}\n    ]`;
  });
  return `{\n  "anatomy": ${block(anatomy, "  ")},\n  "directions": {\n${origins.join(",\n")}\n  },\n  "chosen": ${block(chosen, "  ")}\n}\n`;
}
