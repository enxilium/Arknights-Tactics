// Teams saved in the playground, by name, in the player's browser.
import { labelOf } from "./game/forms.ts";
import { unitDef } from "./game/set.ts";
import { countTraits } from "./game/traits.ts";
import { Field, type Placed } from "./playground.ts";

/** `team` is what `Field.pack` made of it. */
export type Comp = { name: string; team: string };
/** Where the list is kept. `write` tells whether it was. */
export type Store = { read(): string | null; write(text: string): boolean };

export const COMPS_KEY = "tactics-comps";
export const LONGEST_NAME = 40;

export const browserStore: Store = {
  read() {
    try {
      return window.localStorage.getItem(COMPS_KEY);
    } catch {
      return null;
    }
  },
  write(text) {
    try {
      window.localStorage.setItem(COMPS_KEY, text);
      return true;
    } catch {
      return false;
    }
  },
};

const isComp = (one: unknown): one is Comp => {
  const { name, team } = (one ?? {}) as Partial<Comp>;
  return typeof name === "string" && !!name && typeof team === "string" && !!Field.decode(team);
};

/** Reads a list that was kept. Whatever is no team is left out. */
export function readComps(kept: string | null): Comp[] {
  try {
    const list: unknown = JSON.parse(kept ?? "[]");
    return Array.isArray(list) ? list.filter(isComp).map(({ name, team }) => ({ name, team })) : [];
  } catch {
    return [];
  }
}

export const cleanName = (name: string): string => name.trim().replace(/\s+/g, " ").slice(0, LONGEST_NAME).trim();
export const sameName = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

/** Adds a team at the top, or puts it in place of the one with its name. */
export function withComp(comps: readonly Comp[], comp: Comp): Comp[] {
  const known = comps.some(({ name }) => sameName(name, comp.name));
  return known ? comps.map((one) => (sameName(one.name, comp.name) ? comp : one)) : [comp, ...comps];
}

/** What a team could be called: its two strongest traits, or else its dearest unit. */
export function suggestName(team: readonly Placed[]): string {
  const reached = countTraits(team).filter(({ def, tier }) => tier && def.tiers.length > 1).slice(0, 2);
  if (reached.length) return reached.map(({ def, count }) => `${def.name} ${count}`).join(", ");
  const [dearest] = team.map(({ id }) => unitDef(id)).sort((a, b) => b.cost - a.cost);
  return dearest ? labelOf(dearest) : "";
}
