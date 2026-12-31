// Every skill in the game, one entry each, by faction in skills/. A skill says what the
// panel shows, which numbers can be tuned, and what happens when. How long its parts take
// comes from the animation (timing.ts), and the fight itself is in combat.ts.
import { lookOf } from "./choices.ts";
import { starGrowth, SURGE } from "./rules.ts";
import type { UnitDef } from "./set.ts";
import { ABYSSAL } from "./skills/abyssal.ts";
import { AMIYA } from "./skills/amiya.ts";
import { BLACKSTEEL } from "./skills/blacksteel.ts";
import { COMMAND } from "./skills/command.ts";
import { EBENHOLZ } from "./skills/ebenholz.ts";
import { FINALES } from "./skills/finales.ts";
import { HEROES } from "./skills/heroes.ts";
import { KARLAN } from "./skills/karlan.ts";
import { KAZDEL } from "./skills/kazdel.ts";
import { KAZIMIERZ } from "./skills/kazimierz.ts";
import type { Finale, Measure, NumberDef, Numbers, Skill } from "./skills/kit.ts";
import { LATERANO } from "./skills/laterano.ts";
import { PLAIN } from "./skills/plain.ts";
import { REED } from "./skills/reed.ts";
import { SIRACUSA } from "./skills/siracusa.ts";
import { SUI } from "./skills/sui.ts";
import { URSUS } from "./skills/ursus.ts";
import { YAN } from "./skills/yan.ts";

export type { Blow, Field, Finale, Measure, Mods, NumberDef, Numbers, Skill, Spot, Sweep } from "./skills/kit.ts";

export const SKILLS: Record<string, Skill> = {
  ...PLAIN, ...URSUS, ...KAZDEL, ...SUI, ...LATERANO, ...YAN, ...KAZIMIERZ, ...SIRACUSA, ...ABYSSAL, ...KARLAN, ...REED, ...AMIYA, ...HEROES, ...BLACKSTEEL, ...EBENHOLZ, ...COMMAND,
};

/** The dearest units have a finale at three stars, which takes the place of the skill that is their own. */
export const finaleOf = ({ cost, skill }: UnitDef, star: number): Finale | undefined =>
  cost === 5 && star >= 3 ? FINALES[skill.code] : undefined;
export const skillName = (def: UnitDef, star: number): string => finaleOf(def, star)?.name ?? def.skill.name;

export function skillOf(def: UnitDef, star = 1): Skill {
  const skill = finaleOf(def, star) ?? SKILLS[def.skill.code];
  if (!skill) throw new Error(`${def.id} uses a skill that is not written: ${def.skill.code}`);
  return skill;
}

/** What this much Glory adds to a number: whole things, whole percentages or tenths of a second. */
export function gloryAdds({ as, glory }: NumberDef, held: number): number {
  if (!glory) return 0;
  const more = Math.min(glory.most, (glory.each * held) / 100);
  if (as === "count") return Math.floor(more);
  return as === "seconds" ? Math.round(more * 10) / 10 : Math.round(more);
}

/**
 * The skill's numbers for one unit: its own, over the ones the code suggests, with what Glory adds to them. The dearest
 * units have far higher ones at three stars, or a finale with numbers of its own.
 */
export function skillNumbers(def: UnitDef, star = 1, glory = 0): Numbers {
  const { skill, cost } = def;
  const finale = finaleOf(def, star);
  const { numbers } = finale ?? SKILLS[skill.code] ?? { numbers: {} };
  const surge = star >= 3 && !finale ? SURGE[cost] : undefined;
  return Object.fromEntries(Object.entries(numbers).map(([key, def]) => {
    const { as, value, grand } = def;
    // Sums of tenths leave a tail.
    const own = Math.round(((finale ? value : skill.numbers[key] ?? value) + gloryAdds(def, glory)) * 100) / 100;
    if (!surge) return [key, own];
    return [key, grand ?? (as === "attack" || as === "power" ? own * surge : own)];
  }));
}

/** A number's place in a description. */
const SLOT = /\{([^{}]*)\}/g;
/** The places in a description that name no number of the skill. */
export const unknownNumbers = (skill: Skill, text: string): string[] =>
  [...text.matchAll(SLOT)].map(([, key]) => key).filter((key) => !Object.hasOwn(skill.numbers, key));

/** A description with its numbers called what the editor calls them, and back again. */
export const toNames = (skill: Skill, text: string): string =>
  text.replace(SLOT, (all, key: string) => (Object.hasOwn(skill.numbers, key) ? `{${skill.numbers[key].label}}` : all));
export function fromNames(skill: Skill, text: string): string {
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.toLowerCase();
  return text.replace(SLOT, (all, name: string) => {
    const key = Object.keys(skill.numbers).find((one) => same(name, skill.numbers[one].label)) ?? Object.keys(skill.numbers).find((one) => same(name, one));
    return key ? `{${key}}` : all;
  });
}

/** What a unit has, by the name it goes by in square brackets in a description, and in words. */
export const STATS = {
  health: "health", attack: "attack", power: "arts", speed: "attack speed", armor: "armor", resist: "resistance",
  range: "range", sp: "SP", crit: "critical chance", glory: "Glory",
} as const;
export type Stat = keyof typeof STATS;

/** `as` is set on numbers. `stat` is what a number grows with, or a stat the text speaks of. `glory` is set on numbers that grow with it. */
export type Piece = { text: string; as?: Measure; stat?: Stat; glory?: true };
/** A text split at the stats it names. The words before a stat stay on its line. */
export const splitStats = (text: string): Piece[] =>
  text.split(/(\[[a-z]+\])/).filter(Boolean).map((part, index, all) => {
    const name = part.slice(1, -1);
    if (part.startsWith("[") && Object.hasOwn(STATS, name)) return { text: STATS[name as Stat], stat: name as Stat };
    return { text: index < all.length - 1 ? part.replace(/ $/, "\u00a0") : part };
  });
/** A text with its stats in words, for screen readers. */
export const inWords = (text: string): string => splitStats(text).map((piece) => piece.text).join("").replace(/\u00a0/g, " ");

/** The stats a skill's numbers follow, and the stars they are worked out for. `glory` is what a knight of Kazimierz has to use. */
export type Might = { attack: number; power: number; star: number; glory?: number };

/** The stat a number grows with. */
export const growsWith = (as: Measure): "attack" | "power" | undefined => (as === "attack" || as === "power" ? as : undefined);

/** `brief` leaves out what a table says already. */
function say({ as, noun }: NumberDef, value: number, might: Might, brief = false): string {
  if (as === "attack") return String(Math.round((might.attack * value) / 100));
  if (as === "power") return String(Math.round(might.power * value));
  if (as === "percent") return `${value}%`;
  if (as === "seconds" && brief) return `${value}s`;
  if (as === "seconds") return `${value} ${value === 1 ? "second" : "seconds"}`;
  return noun && !brief ? `${value} ${noun[value === 1 ? 0 : 1]}` : String(value);
}

/** Numbers in braces, stats in square brackets. */
const PART = /(\{[^{}]*\}|\[[a-z]+\])/;

/** The skill's text with its numbers worked out for the given stats. */
export function describeSkill(def: UnitDef, might: Might): Piece[] {
  const finale = finaleOf(def, might.star);
  const skill = finale ?? SKILLS[def.skill.code];
  if (!skill) return [{ text: "This skill is not written." }];
  const values = skillNumbers(def, might.star, might.glory);
  const text = finale?.text ?? def.texts?.[lookOf(def)] ?? skill.text;
  return text.split(PART).flatMap((part): Piece[] => {
    const name = part.slice(1, -1);
    if (part.startsWith("{") && Object.hasOwn(skill.numbers, name)) {
      const number = skill.numbers[name];
      return [{ text: say(number, values[name], might), as: number.as, stat: growsWith(number.as), ...(number.glory && might.glory !== undefined && { glory: true }) }];
    }
    if (part.startsWith("[") && Object.hasOwn(STATS, name)) return [{ text: STATS[name as Stat], stat: name as Stat }];
    // A number and the stat after it stay on one line.
    return part ? [{ text: part === " " ? "\u00a0" : part }] : [];
  });
}

const tidy = (value: number) => Math.round(value * 10) / 10;

/** One number of a skill at each star level. */
export type Scale = {
  key: string;
  label: string;
  as: Measure;
  /** The stat it grows with, and the percentage of it at the stars the unit has, if it has that number there. */
  stat?: Stat;
  share?: number;
  /** What Glory adds now, and how it grows, in the measure of `share` or of the number itself. */
  glory?: { adds: number; each: number; most: number };
  /** For one, two and three stars. A finale and the skill it takes the place of do not have all of each other's numbers. */
  values: string[];
};

const NOT_THERE = "–";

/** Every number of a skill that changes with the unit's stars or with Glory, for the bonuses it has now. Damage and healing come first. */
export function scaling(def: UnitDef, might: Might): Scale[] {
  const has = starGrowth(def, might.star);
  const levels = [1, 2, 3].flatMap((star) => {
    const growth = starGrowth(def, star);
    const skill: Pick<Skill, "numbers"> | undefined = finaleOf(def, star) ?? SKILLS[def.skill.code];
    return skill ? [{
      defs: skill.numbers,
      numbers: skillNumbers(def, star, might.glory),
      // Bonuses are shares of what the stars give, so they carry over.
      might: { star, attack: (might.attack * growth.attack) / has.attack, power: (might.power * growth.power) / has.power },
    }] : [];
  });
  if (!levels.length) return [];
  const now = levels[might.star - 1];
  return [...new Set(levels.flatMap(({ defs }) => Object.keys(defs)))].flatMap((key): Scale[] => {
    const own = levels.filter(({ defs }) => Object.hasOwn(defs, key));
    const here = Object.hasOwn(now.defs, key);
    const number = here ? now.defs[key] : own[0].defs[key];
    const values = levels.map((level) => (own.includes(level) ? say(level.defs[key], level.numbers[key], level.might, true) : NOT_THERE));
    const stat = growsWith(number.as);
    const grows = might.glory === undefined || !here ? undefined : number.glory;
    // Anything but damage and healing is only compared if it is the same thing at every star.
    const same = own.length === levels.length && new Set(own.map(({ defs }) => defs[key].label)).size === 1;
    if (!stat && !grows && (!same || new Set(values).size === 1)) return [];
    const row = { key, label: number.label, as: number.as, stat, values };
    if (!grows) return [{ ...row, share: stat && here ? now.numbers[key] : undefined }];
    // At the stars where a number surges, what Glory adds to it does too.
    const surge = stat && !finaleOf(def, might.star) ? now.numbers[key] / skillNumbers(def, 1, might.glory)[key] : 1;
    const adds = tidy(gloryAdds(number, might.glory!) * surge);
    return [{ ...row, share: stat && tidy(now.numbers[key] - adds), glory: { adds, each: tidy(grows.each * surge), most: tidy(grows.most * surge) } }];
  }).sort((a, b) => Number(!a.stat) - Number(!b.stat));
}
