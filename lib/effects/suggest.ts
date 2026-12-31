// Guesses which of a character's effects belong to an attack and to one skill, from the
// names the game gives them. It is where a new unit starts before anyone writes a recipe.
import type { Role } from "../game/set.ts";
import type { Moves, Recipe } from "./recipes.ts";

type Part = "start" | "trail" | "hit" | "buff" | "range";
type Named = { name: string; skill: number | null; part: Part; order: number };

/** Leaves out skins, and halves of an effect that only work together. */
function read(name: string): Named | null {
  const found = /_(attack|skill)_?(\d+)?(?:_a)?_(start|trail|hit|buff|range)(?:_(\d+))?$/.exec(name);
  if (!found) return null;
  const [, kind, number, part, order] = found;
  return { name, skill: kind === "attack" ? null : Number(number ?? 1), part: part as Part, order: (kind === "attack" ? Number(number ?? 1) * 100 : 0) + Number(order ?? 1) };
}

export const lookNamed = (number: number) => `skill${number}`;

/** Null when none of the names say what they are for. */
export function suggestRecipe(names: readonly string[], numbers: readonly number[], role: Role): Recipe | null {
  const known = names.flatMap((name) => read(name) ?? []).sort((a, b) => a.order - b.order);
  const first = (number: number | null, part: Part) => known.find((one) => one.skill === number && one.part === part)?.name;
  const attack = { start: first(null, "start"), trail: first(null, "trail"), hit: first(null, "hit") };
  if (!known.some(({ skill }) => skill === null || numbers.includes(skill))) return null;

  // What leaves a weapon waits for the shot. A swing keeps time with the body.
  const begin = (effect: string | undefined, trail: string | undefined): Pick<Moves, "start"> =>
    effect ? { start: [{ effect, with: trail ? "hit" : "clip" }] } : {};
  const healer = role === "healer";
  const look = (skill: number): Moves => {
    const own = { start: first(skill, "start"), trail: first(skill, "trail"), hit: first(skill, "hit"), aura: first(skill, "buff") };
    const lands = own.hit ?? attack.hit;
    const flies = own.trail ?? attack.trail;
    return {
      ...begin(own.start ?? attack.start, flies),
      ...(flies ? { trail: flies } : {}),
      ...(lands ? (healer ? { mend: [lands] } : { hit: [lands] }) : {}),
      ...(own.aura ? { aura: [own.aura] } : {}),
    };
  };
  return {
    attack: {
      ...begin(attack.start, attack.trail),
      ...(attack.trail ? { trail: attack.trail } : {}),
      // A healer's own hits are healing effects, so its attacks use our spark.
      ...(attack.hit && !healer ? { hit: [attack.hit] } : {}),
    },
    skills: Object.fromEntries(numbers.map((number) => [lookNamed(number), look(number)])),
  };
}
