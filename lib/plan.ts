// The team a player is planning to field: up to ten units, kept in their browser.
import { MAX_LEVEL } from "./game/rules.ts";
import { baseOf, UNITS } from "./game/set.ts";

/** As many as the highest level fields. */
export const PLAN_SIZE = MAX_LEVEL;
const KEY = "tactics-plan";

/** Reads a plan that was kept. Whatever is no longer in the set is left out. */
export function readPlan(kept: string | null): string[] {
  let list: unknown;
  try {
    list = JSON.parse(kept ?? "[]");
  } catch {
    return [];
  }
  if (!Array.isArray(list)) return [];
  return [...new Set(list)].filter((id): id is string => UNITS.some((unit) => unit.id === id)).slice(0, PLAN_SIZE);
}

/** Adds a unit, or takes it out again. A full plan takes no more. */
export function togglePlanned(plan: readonly string[], id: string): string[] {
  const unit = baseOf(id);
  if (plan.includes(unit)) return plan.filter((one) => one !== unit);
  return plan.length < PLAN_SIZE ? [...plan, unit] : [...plan];
}

/** Browsers may refuse to keep anything, and then a plan lasts as long as its tab. */
export function loadPlan(): string[] {
  try {
    return readPlan(window.localStorage.getItem(KEY));
  } catch {
    return [];
  }
}

export function savePlan(plan: readonly string[]): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(plan));
  } catch {
    // It stays in this tab.
  }
}
