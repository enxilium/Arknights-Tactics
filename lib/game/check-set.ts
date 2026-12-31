// Finds everything wrong with a set before the game uses it. The set may come from the
// browser and is written to the project, so nothing about it is taken on trust.
import { augment } from "./augments/list.ts";
import { strayCompanions, strayKin } from "./augments/versions.ts";
import type { Moves, Recipe, Start } from "../effects/recipes.ts";
import { ROLE } from "./combat.ts";
import { JOBS, NPC_BY_ID, ROLES, TAKEN_BY, type Cost, type Job, type Role, type RoleStats, type SetData, type SpriteSource, type TraitDef, type UnitDef } from "./set.ts";
import { SKILLS, unknownNumbers } from "./skills.ts";
import type { Clip, SkillClips } from "./timing.ts";
import { TRAIT_CODE } from "./trait-code.ts";

export type Problem = { text: string; unit?: string; trait?: string };

/** The least and most each stat can be. */
export const STAT_LIMITS: Record<keyof RoleStats, readonly [number, number]> = {
  hp: [1, 100000], attack: [0, 10000], speed: [0.05, 5], armor: [0, 1000], resist: [0, 1000], maxSp: [10, 1000], sp: [0, 990],
};
export const MOST_RANGE = 7;
/** Letters in a skill's description. */
export const MOST_TEXT = 600;
const CLIPS = ["open", "hold", "strike", "attack", "idle"] as const satisfies readonly (keyof SkillClips)[];
const SOURCES: readonly SpriteSource[] = ["aceship", "fexli", "arkmodels"];

type Fields = Record<string, unknown>;
const isFields = (value: unknown): value is Fields => !!value && typeof value === "object" && !Array.isArray(value);
const fields = (value: unknown): Fields => (isFields(value) ? value : {});
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const words = (value: unknown, most: number): value is string => typeof value === "string" && !!value.trim() && value.length <= most;
const between = (value: unknown, low: number, high: number): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= low && value <= high;
const whole = (value: unknown, low: number, high: number): value is number => between(value, low, high) && Number.isInteger(value);
/** Ids become file names and object keys. */
export const isId = (value: unknown): value is string =>
  typeof value === "string" && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(value) && value.length <= 40 && !(value in {});
/** An id made from a name. Empty when the name has no letters it can use. */
export const slug = (name: string): string =>
  name.normalize("NFKD").replace(/[\u0300-\u036f'’]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
/** The file name of a sprite in its repository. */
const isAsset = (value: unknown): value is string => typeof value === "string" && /^\w[\w#.-]*$/.test(value) && !value.includes("..");
const isPath = (value: unknown): value is string => typeof value === "string" && /^\w[\w-]*(\/\w[\w-]*)*$/.test(value);

function readClip(value: unknown): Clip | null {
  const { name, duration, hits } = fields(value);
  if (!words(name, 80) || !between(duration, 0.01, 60) || !Array.isArray(hits)) return null;
  if (!hits.every((hit, index) => between(hit, index ? hits[index - 1] : 0, 60))) return null;
  return { name, duration, hits: [...hits] };
}

/** The name of a battle effect, the game's or ours. */
const isEffect = (value: unknown): value is string => typeof value === "string" && /^[\w#-]{1,100}$/.test(value);

function readMoves(value: unknown): Moves | null {
  const moves: Moves = {};
  for (const [key, part] of Object.entries(isFields(value) ? value : { none: null })) {
    if (key === "trail" || key === "line" || key === "link" || key === "summon") {
      if (!isEffect(part)) return null;
      moves[key] = part;
    } else if (key === "hit" || key === "burst" || key === "cuts" || key === "mend" || key === "aura") {
      if (!Array.isArray(part) || !part.every(isEffect)) return null;
      moves[key] = [...part];
    } else if (key === "open" || key === "start" || key === "strike" || key === "tick") {
      const starts = list(part).map((one): Start | null => {
        const { effect, with: time, muzzle } = fields(one);
        if (!isEffect(effect) || (time !== "clip" && time !== "hit")) return null;
        if (muzzle === undefined) return { effect, with: time };
        return Array.isArray(muzzle) && muzzle.length === 2 && muzzle.every((at) => between(at, -5, 5)) ? { effect, with: time, muzzle: [muzzle[0], muzzle[1]] } : null;
      });
      if (!Array.isArray(part) || starts.includes(null)) return null;
      moves[key] = starts as Start[];
    } else if (key === "scale" && between(part, 0.1, 5)) moves.scale = part;
    else return null;
  }
  return moves;
}

function readRecipe(value: unknown): Recipe | null {
  const { color, attack, skills } = fields(value);
  const first = readMoves(attack);
  const looks = Object.entries(fields(skills)).map(([look, moves]) => [look, isId(look) ? readMoves(moves) : null] as const);
  if (!first || !skills || looks.some(([, moves]) => !moves)) return null;
  const own = Object.fromEntries(looks) as Record<string, Moves>;
  if (color === undefined) return { attack: first, skills: own };
  if (!Array.isArray(color) || color.length !== 3 || !color.every((part) => between(part, 0, 1))) return null;
  return { color: [color[0], color[1], color[2]], attack: first, skills: own };
}

function readClips(value: unknown): SkillClips | null {
  const clips: SkillClips = {};
  for (const [key, clip] of Object.entries(fields(value))) {
    const read = readClip(clip);
    if (!read || !(CLIPS as readonly string[]).includes(key)) return null;
    clips[key as keyof SkillClips] = read;
  }
  return clips;
}

/** `set` holds only what the game knows. It is safe to use when there are no problems. Notes are worth knowing, but do no harm. */
export function checkSet(value: unknown): { set: SetData; problems: Problem[]; notes: Problem[] } {
  const problems: Problem[] = [];
  const input = fields(value);
  if (!Array.isArray(input.units) || !Array.isArray(input.traits)) problems.push({ text: "This is not a set." });

  const traits = list(input.traits).map((entry): TraitDef => {
    const trait = fields(entry);
    const id = String(trait.id);
    const wrong = (text: string) => problems.push({ trait: id, text });
    if (!isId(trait.id)) wrong(`"${id}" cannot be a trait's id.`);
    const name = words(trait.name, 40) ? trait.name : (wrong("The trait needs a name of up to 40 letters."), "");
    const tiers = list(trait.tiers) as number[];
    if (!tiers.every((need, index) => whole(need, index ? tiers[index - 1] + 1 : 1, 99))) wrong(`${name}: each breakpoint must be higher than the last.`);
    const effects = list(trait.effects) as string[];
    if (!effects.every((text) => typeof text === "string" && text.length <= 400)) wrong(`${name}: a text is too long.`);
    if (effects.length && effects.length !== tiers.length) wrong(`${name}: every breakpoint needs a text.`);
    if (trait.kind !== "origin" && trait.kind !== "class") wrong(`${name || id} must be an origin or a class.`);
    const made: TraitDef = { id, name, kind: trait.kind as TraitDef["kind"], tiers, effects };
    if (trait.code !== undefined) {
      if (typeof trait.code !== "string" || !Object.hasOwn(TRAIT_CODE, trait.code)) wrong(`${name}: its effect is not one the game has.`);
      else {
        made.code = trait.code;
        const { numbers: known, byStar } = TRAIT_CODE[trait.code];
        const numbers = Object.entries(fields(trait.numbers));
        for (const [key, values] of numbers)
          if (!Object.hasOwn(known, key) || !Array.isArray(values) || values.length !== (byStar ? 3 : tiers.length) || !values.every((one) => between(one, 0, 10000)))
            wrong(`${name}: its numbers do not fit its breakpoints.`);
        if (numbers.length) made.numbers = Object.fromEntries(numbers) as Record<string, number[]>;
      }
    }
    if (trait.icon !== undefined) {
      const { from, source } = fields(trait.icon);
      if ((from !== "aceship" && from !== "fexli") || !isPath(source)) wrong(`${name}: its icon is not in the art repositories.`);
      else made.icon = { from, source };
    }
    return made;
  });

  const units = list(input.units).map((entry): UnitDef => {
    const unit = fields(entry);
    const id = String(unit.id);
    const wrong = (text: string) => problems.push({ unit: id, text });
    if (!isId(unit.id) || NPC_BY_ID.has(id)) wrong(`"${id}" cannot be a unit's id.`);
    const name = words(unit.name, 40) ? unit.name : (wrong("The unit needs a name of up to 40 letters."), id);
    if (!whole(unit.cost, 1, 5)) wrong(`${name}: the cost must be from 1 to 5.`);
    if (!ROLES.includes(unit.role as Role)) wrong(`${name}: the base stats are of a kind the game does not have.`);
    if (typeof unit.job !== "string" || !Object.hasOwn(JOBS, unit.job)) wrong(`${name}: it needs a role in a team, such as Arts Caster.`);
    if (!whole(unit.range, 1, MOST_RANGE)) wrong(`${name}: the range must be from 1 to ${MOST_RANGE}.`);
    const own = list(unit.traits) as string[];
    if (new Set(own).size !== own.length) wrong(`${name} has the same trait twice.`);
    for (const trait of new Set(own)) if (!traits.some((known) => known.id === trait)) wrong(`${name} has a trait that does not exist: ${trait}.`);

    const sprite = fields(unit.sprite);
    if (!SOURCES.includes(sprite.source as SpriteSource) || !isAsset(sprite.asset) || (sprite.attack !== undefined && !words(sprite.attack, 80)))
      wrong(`${name}: the sprite is not one that can be downloaded.`);
    const made = {
      id, name, cost: unit.cost as Cost, traits: own, role: unit.role as Role, job: unit.job as Job, range: unit.range as number,
      sprite: { source: sprite.source, asset: sprite.asset, ...(sprite.attack === undefined ? {} : { attack: sprite.attack }) } as UnitDef["sprite"],
    } as UnitDef;

    if (unit.standInFor !== undefined) {
      if (words(unit.standInFor, 60)) made.standInFor = unit.standInFor;
      else wrong(`${name}: who it stands in for needs a name.`);
    }
    if (unit.formOf !== undefined) {
      if (isId(unit.formOf)) made.formOf = unit.formOf;
      else wrong(`${name}: the unit it is a form of cannot be read.`);
    }
    if (unit.takenBy !== undefined) {
      const way = TAKEN_BY.find((one) => one === unit.takenBy);
      if (way && made.formOf) made.takenBy = way;
      else wrong(`${name}: how it is taken cannot be read, or it is no form of a unit.`);
    }
    const stats = Object.entries(fields(unit.stats));
    if (stats.length) made.stats = Object.fromEntries(stats) as Partial<RoleStats>;
    const odd = stats.find(([key, stat]) => !Object.hasOwn(STAT_LIMITS, key) || !between(stat, ...STAT_LIMITS[key as keyof RoleStats]));
    if (odd) wrong(`${name}: the stat ${odd[0]} cannot be ${JSON.stringify(odd[1])}.`);
    else if (made.stats && ROLES.includes(made.role)) {
      const { sp, maxSp } = { ...ROLE[made.role], ...made.stats };
      if (sp >= maxSp) wrong(`${name}: its starting SP must be below its full SP.`);
    }

    const skill = fields(unit.skill);
    const code = typeof skill.code === "string" && Object.hasOwn(SKILLS, skill.code) ? skill.code : null;
    if (!code) wrong(`${name} has no skill.`);
    else if (!words(skill.name, 60)) wrong(`${name}: the skill needs a name of up to 60 letters.`);
    const numbers = Object.entries(fields(skill.numbers));
    for (const [key, amount] of numbers)
      if (code && (!Object.hasOwn(SKILLS[code].numbers, key) || !between(amount, 0, 100000))) wrong(`${name}: the skill's number "${key}" cannot be ${JSON.stringify(amount)}.`);
    const clips: SkillClips = {};
    for (const key of CLIPS) {
      const clip = fields(skill.clips)[key];
      if (clip === undefined) continue;
      const read = readClip(clip);
      if (read) clips[key] = read;
      else wrong(`${name}: the skill's ${key} clip cannot be read.`);
    }
    if (unit.effects !== undefined) {
      const effects = readRecipe(unit.effects);
      if (effects) made.effects = effects;
      else wrong(`${name}: its battle effects cannot be read.`);
    }
    if (unit.choices !== undefined) {
      const choices = list(unit.choices).map((one) => {
        const { look, name: title, clips: own } = fields(one);
        const read = readClips(own);
        return isId(look) && words(title, 60) && read ? { look, name: title, clips: read } : null;
      });
      if (!Array.isArray(unit.choices) || choices.includes(null)) wrong(`${name}: the skills it can pick from cannot be read.`);
      else made.choices = choices as UnitDef["choices"];
    }
    if (skill.look !== undefined && !isId(skill.look)) wrong(`${name}: the look of its skill cannot be read.`);
    if (unit.texts !== undefined) {
      const texts = Object.entries(fields(unit.texts));
      if (!texts.length || texts.some(([look, text]) => !isId(look) || !words(text, MOST_TEXT))) wrong(`${name}: a skill's description must be 1 to ${MOST_TEXT} letters long.`);
      else {
        made.texts = Object.fromEntries(texts) as Record<string, string>;
        for (const [look, text] of texts) {
          const about = SKILLS[Object.hasOwn(SKILLS, look) ? look : (code ?? "")];
          const [unknown] = about ? unknownNumbers(about, text as string) : [];
          if (unknown !== undefined) wrong(`${name}: its skill has no number called "${unknown}".`);
        }
      }
    }
    made.skill = { code: code ?? "", name: String(skill.name ?? ""), numbers: Object.fromEntries(numbers) as Record<string, number>, clips, ...(isId(skill.look) ? { look: skill.look } : {}) };
    return made;
  });

  for (const form of units) {
    if (!form.formOf) continue;
    const wrong = (text: string) => problems.push({ unit: form.id, text });
    const base = units.find(({ id }) => id === form.formOf);
    if (!base || base.formOf) wrong(`${form.name} is a form of a unit that is not in the set.`);
    else if (form.takenBy && units.some((other) => other !== form && other.formOf === form.formOf && other.takenBy === form.takenBy))
      wrong(`${form.name}: a unit has only one form that is taken this way.`);
    else if (form.cost !== base.cost && form.takenBy !== "takedowns") wrong(`${form.name}: every form costs the same.`);
    else if (!form.takenBy && base.traits.some((trait) => !form.traits.includes(trait))) wrong(`${form.name}: every form keeps the traits of the unit itself.`);
  }
  for (const { id, name } of units)
    if (units.filter(({ formOf, takenBy }) => formOf === id && !takenBy).length === 1) problems.push({ unit: id, text: `${name} needs a second form to choose from.` });

  for (const [kind, ids] of [["unit", units.map(({ id }) => id)], ["trait", traits.map(({ id }) => id)]] as const)
    for (const id of new Set(ids.filter((one, index) => ids.indexOf(one) !== index))) problems.push({ [kind]: id, text: `The id ${id} is used twice.` });
  if (units.length && !units.some(({ cost, formOf }) => cost === 1 && !formOf)) problems.push({ text: "Every player starts with a unit of cost 1, and there are none." });
  const strays = [
    ...strayKin(units).map((stray) => ({ ...stray, from: "its Crest or Crown" })),
    ...strayCompanions(units).map((stray) => ({ ...stray, from: augment(stray.augment).name })),
  ];
  const notes = strays.flatMap(({ trait, unit, from }): Problem[] => {
    const name = traits.find(({ id }) => id === trait)?.name;
    // A trait that is gone has no emblem either, and its augment is never offered.
    return name ? [{ trait, text: `${units.find(({ id }) => id === unit)?.name ?? unit} is no longer ${name}, so ${from} gives another unit.` }] : [];
  });
  return { set: { units, traits }, problems, notes };
}
