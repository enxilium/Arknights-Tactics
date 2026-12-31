// Echoes: Ebenholz keeps a note of every ability his allies use. What he makes of them is in skills/ebenholz.ts.
import { TRAIT_BY_ID } from "./set.ts";
import { count } from "./skills/kit.ts";
import type { TraitCode } from "./trait-kit.ts";

export const ECHOES: TraitCode = {
  name: "Echoes",
  text: "Whenever an ally uses an ability, Ebenholz stores a note, up to {most}. His next ability fires one more bolt for each.",
  numbers: { most: count("Notes", 8) },
  begin: (f, n) => ({
    used(who) {
      for (const one of f.members) if (one !== who && one.alive) one.notes = Math.min(n.most, one.notes + 1);
    },
  }),
};

/** How many notes someone with these traits can store. Zero for everyone else. */
export const noteRoom = (traits: readonly string[]): number => (traits.includes("echoes") ? (TRAIT_BY_ID.get("echoes")?.numbers?.most?.[0] ?? 0) : 0);
