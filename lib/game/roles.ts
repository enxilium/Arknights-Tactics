// What a unit gains SP from, and what it is good at, by the role its panel shows. Its base stats come from elsewhere.
import type { Job } from "./set.ts";

export type Kind = "tank" | "fighter" | "assassin" | "marksman" | "caster" | "support" | "specialist";

export type RoleRule = {
  /** SP for each attack, and each second. */
  attackSp: number;
  passiveSp: number;
  /** Whether taking damage gives SP. */
  hurtSp: boolean;
  /** Added to the SP that its base stats ask for. */
  bar: number;
  /** Share of its damage it heals for. */
  drain: number;
  /** Share it takes less from everyone but its current target. */
  guard: number;
  /** Attacked first among those equally near. */
  first: boolean;
};

/** For whoever has no role, such as creeps and what traits call. */
export const NO_ROLE: RoleRule = { attackSp: 0, passiveSp: 0, hurtSp: false, bar: 0, drain: 0, guard: 0, first: false };

export const ROLE_RULES: Record<Kind, RoleRule> = {
  tank: { ...NO_ROLE, attackSp: 5, passiveSp: 1, hurtSp: true, bar: -10, first: true },
  fighter: { ...NO_ROLE, attackSp: 10, passiveSp: 1, bar: -20, drain: 0.1 },
  assassin: { ...NO_ROLE, attackSp: 10, passiveSp: 1, bar: -15, guard: 0.15 },
  marksman: { ...NO_ROLE, attackSp: 10, passiveSp: 1 },
  caster: { ...NO_ROLE, attackSp: 7, passiveSp: 3, bar: -5 },
  support: { ...NO_ROLE, passiveSp: 8 },
  specialist: NO_ROLE,
};

/** The second word of a job. The first is the stat its kit grows with. */
export const kindOf = (job: Job): Kind => job.slice(job.indexOf("-") + 1) as Kind;

/** Whether what raises only its arts raises its attack too. A caster's damage comes from its ability alone. */
export const attacksWithArts = (job: Job): boolean => job === "arts-marksman";

/** What a role gives, for the panel. */
export function describeRole(job: Job): string {
  const kind = kindOf(job);
  const { attackSp, passiveSp, hurtSp, drain, guard, first } = ROLE_RULES[kind];
  if (!attackSp && !passiveSp) return "Uses no [sp].";
  const gains = !attackSp ? `Gains ${passiveSp} [sp] a second, and none from attacks.`
    : hurtSp ? `Gains ${attackSp} [sp] with each attack, ${passiveSp} a second and more from taking damage.`
    : `Gains ${attackSp} [sp] with each attack and ${passiveSp} a second.`;
  return [
    gains,
    first && "Enemies at equal distance attack it first.",
    drain && `Heals for ${drain * 100}% of the damage it deals.`,
    guard && `Takes ${guard * 100}% less damage from everyone but its target.`,
    attacksWithArts(job) && "Bonuses to its [power] raise its [attack] as well.",
  ].filter(Boolean).join(" ");
}
