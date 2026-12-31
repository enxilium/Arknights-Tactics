// Units with several forms, like Amiya. Each form is a unit of its own in the set.
import { traitsOf, type Item } from "./items.ts";
import { baseOf, formsOf, TRAIT_BY_ID, UNIT_BY_ID, unitDef, type SetData, type UnitDef } from "./set.ts";
import { countTraits, type Fielded } from "./traits.ts";

/** What a form adds to the traits of its unit. */
export const ownTraits = ({ formOf, traits }: UnitDef): string[] =>
  formOf ? traits.filter((trait) => !UNIT_BY_ID.get(formOf)?.traits.includes(trait)) : [];
export const formName = (form: UnitDef): string => ownTraits(form).map((trait) => TRAIT_BY_ID.get(trait)?.name ?? trait).join(", ");
/** Tells the forms of a unit apart where they are listed together. */
export const labelOf = (unit: UnitDef): string => (unit.formOf && formName(unit) ? `${unit.name} (${formName(unit)})` : unit.name);

/**
 * Gives forms whatever an edit changed in their unit: its cost, its traits, or that it is gone.
 * Those that nobody chooses have classes of their own, and what takedowns give also has its own cost.
 */
export function carryToForms(before: SetData, after: SetData): SetData {
  const find = (set: SetData, id: string) => set.units.find((unit) => unit.id === id);
  const units = after.units.flatMap((form) => {
    const was = form.formOf ? find(before, form.formOf) : undefined;
    if (!was) return [form];
    const base = find(after, was.id);
    if (!base) return [];
    const shared = (trait: string) => !form.takenBy || [...before.traits, ...after.traits].some(({ id, kind }) => id === trait && kind === "origin");
    const gone = was.traits.filter((trait) => !base.traits.includes(trait) && shared(trait));
    const come = base.traits.filter((trait) => !was.traits.includes(trait) && shared(trait));
    const cost = form.takenBy === "takedowns" ? form.cost : base.cost;
    if (form.cost === cost && !gone.length && !come.length) return [form];
    const own = new Set([...form.traits.filter((trait) => !gone.includes(trait)), ...come]);
    return [{ ...form, cost, traits: after.traits.filter(({ id }) => own.has(id)).map(({ id }) => id) }];
  });
  return { ...after, units };
}

/** The form whose own traits do the most for a team. `id` may be a form already, or not. What its emblems give counts for no form. */
export function bestForm(others: Fielded[], id: string, items: readonly Item[] = []): string {
  const base = baseOf(id);
  const before = new Map(countTraits(others).map(({ def, tier }) => [def.id, tier]));
  const worth = (form: string) => {
    const given = traitsOf(base, items);
    const own = ownTraits(unitDef(form)).filter((trait) => !given.includes(trait));
    return countTraits([...others, form]).reduce((sum, { def, tier, count }) => {
      if (!own.includes(def.id)) return sum;
      const next = def.tiers.find((need) => need > count) ?? count;
      // A breakpoint reached counts most, then a trait that is active anyway, then one that is close.
      return sum + 4 * (tier - (before.get(def.id) ?? 0)) + (tier ? 2 : 0) + count / next;
    }, 0);
  };
  const [first, ...rest] = formsOf(base).map((form) => form.id);
  return rest.reduce((best, form) => (worth(form) > worth(best) ? form : best), first);
}
