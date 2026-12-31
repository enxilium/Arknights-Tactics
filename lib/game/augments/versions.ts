// Augments that come in several versions, and what each version gives.
import { COMPONENTS, EMBLEM_TRAITS } from "../items.ts";
import { HOLDER_ROLES, MARK_TWO } from "../modules.ts";
import { UNIT_BY_ID, UNITS, type UnitDef } from "../set.ts";

/** What a trait's Crest and Crown bring besides its emblem. The module is made for the Crown's unit. */
export type Kin = { crest: string; crown: string; module: string };
const kin = (crest: string, crown: string, module: string): Kin => ({ crest, crown, module });

export const KIN: Record<string, Kin> = {
  ursus: kin("crownslayer", "frostnova", "blight-injector"),
  kazdel: kin("ines", "mudrock", "heavy-chassis"),
  rhodes: kin("closure", "warfarin", "lifeline-pump"),
  sui: kin("nian", "dusk", "crown-furnace"),
  laterano: kin("mostima", "lemuen", "tempo-drive"),
  yan: kin("swire", "hoshiguma", "spine-plating"),
  siracusa: kin("aosta", "vulpisfoglia", "coin-toss"),
  abyssal: kin("skadi", "ulpianus", "twin-blades"),
  karlan: kin("gnosis", "silverash", "last-stand-rig"),
  blacksteel: kin("vanilla", "franka", "siphon-guard"),
  vanguard: kin("zima", "patriot", "opening-guard"),
  protector: kin("nian", "nearl", "bastion-frame"),
  brawler: kin("shuo", "hoshiguma", "null-mantle"),
  marksman: kin("jessica", "fartooth", "split-barrel"),
  marksmen: kin("flametail", "qiubai", "momentum-rig"),
  swordmaster: kin("zuole", "theresis", "phase-plate"),
  ambusher: kin("ines", "franka", "phase-plate"),
  bombardier: kin("enforcer", "lin", "precision-lens"),
  caster: kin("gnosis", "ling", "slow-burner"),
  ritualist: kin("nightingale", "pramanix", "tide-relay"),
  supporter: kin("mephisto", "warfarin", "lifeline-pump"),
  tactician: kin("swire", "vigil", "impact-damper"),
};

/** A Mark I now and its partner later, which together make a Mark II. */
export const STARTER_KITS: Record<string, { name: string; parts: [string, string]; made: string }> = {
  marksman: { name: "Marksman", parts: ["attack", "speed"], made: "Siege Breaker" },
  caster: { name: "Caster", parts: ["arts", "sp"], made: "Slow Burner" },
  guard: { name: "Guard", parts: ["attack", "armor"], made: "Phase Plate" },
  defender: { name: "Defender", parts: ["resist", "health"], made: "Dampening Field" },
};

/** What the units of a Stockpile's owner must do for more of its component. `#` stands for how much. */
export const STOCKPILES: Record<string, { stat: "attacks" | "damageDealt" | "spent" | "taken"; need: number; deed: string; of: string }> = {
  speed: { stat: "attacks", need: 600, deed: "attack # times", of: "attacks" },
  attack: { stat: "damageDealt", need: 55000, deed: "deal # damage", of: "damage dealt" },
  sp: { stat: "spent", need: 5500, deed: "spend # [sp]", of: "SP spent" },
  health: { stat: "taken", need: 50000, deed: "take # damage", of: "damage taken" },
};

/** Whose hero an augment brings. Every copy its owner has or gets is the hero instead. */
export const HERO_AUGMENTS: Record<string, string> = {
  "new-covenant": "exusiai",
  "raging-tide": "zima",
  "corrupting-heart": "skadi",
};

/** What the augment of an origin gives. It is only offered to those who field the origin. */
export const COMPANIONS: Record<string, { origin: string; units: string[] }> = {
  "blood-debt": { origin: "ursus", units: ["zima", "crownslayer"] },
  "regular-customer": { origin: "yan", units: ["swire"] },
  "title-sponsor": { origin: "kazimierz", units: ["gravel", "flametail"] },
  "patient-investor": { origin: "karlan", units: ["gnosis"] },
  "eternal-flame": { origin: "kazdel", units: ["w", "ines"] },
  "landship-crew": { origin: "rhodes", units: ["closure"] },
  "family-reunion": { origin: "sui", units: ["zuole", "leizi"] },
  "third-halo": { origin: "laterano", units: ["exusiai"] },
  "made-man": { origin: "siracusa", units: ["suzuran"] },
  "deeper-waters": { origin: "abyssal", units: ["specter"] },
  "field-trial": { origin: "blacksteel", units: ["vanilla", "jessica"] },
};

/** The units an origin's augment gives. One that has left the origin gives way to another of it, if there is one. */
export function companions(id: string): string[] {
  const { origin, units } = COMPANIONS[id];
  const members = UNITS.filter(({ traits }) => traits.includes(origin));
  const given = units.filter((unit) => members.some((one) => one.id === unit));
  return units.flatMap((unit) => {
    if (given.includes(unit)) return [unit];
    const others = members.filter((one) => !given.includes(one.id));
    const other = others.find(({ cost }) => cost <= 3) ?? others[0];
    if (other) given.push(other.id);
    return other ? [other.id] : [];
  });
}

/** Trait ids, starter kits or component ids. Empty for augments of a single version, and for Sworn Kin, whose origin follows the board. */
export function versionsOf(id: string): string[] {
  if (id === "crest" || id === "crown") return EMBLEM_TRAITS().map((trait) => trait.id);
  if (id === "starter-kit") return Object.keys(STARTER_KITS);
  if (id === "stockpile") return Object.keys(STOCKPILES);
  return id === "specialist-workshop" ? COMPONENTS.map((component) => component.id) : [];
}

/** The unit and module a Crest or Crown gives. A unit that has left the trait gives way to another of it, and a trait without units gives none. */
export function kinOf(trait: string, crown: boolean): { unit?: string; module?: string } {
  const row = Object.hasOwn(KIN, trait) ? KIN[trait] : undefined;
  const wanted = row && UNIT_BY_ID.get(crown ? row.crown : row.crest);
  if (row && wanted?.traits.includes(trait)) return crown ? { unit: wanted.id, module: row.module } : { unit: wanted.id };
  const members = UNITS.filter(({ traits }) => traits.includes(trait));
  const unit = members.find(({ cost }) => cost <= 3) ?? members[0];
  if (!crown) return { unit: unit?.id };
  return { unit: unit?.id, module: MARK_TWO.find(({ holder }) => !unit || HOLDER_ROLES[holder].includes(unit.role))!.id };
}

type Members = Pick<UnitDef, "id" | "traits">[];
const left = (units: Members, trait: string) => (id: string) => !units.find((unit) => unit.id === id)?.traits.includes(trait);

/** Crest and Crown units that are no longer of their trait. */
export const strayKin = (units: Members): { trait: string; unit: string }[] =>
  Object.entries(KIN).flatMap(([trait, { crest, crown }]) => [...new Set([crest, crown])].filter(left(units, trait)).map((unit) => ({ trait, unit })));

/** Units that the augment of an origin gives and that are no longer of it. */
export const strayCompanions = (units: Members): { augment: string; trait: string; unit: string }[] =>
  Object.entries(COMPANIONS).flatMap(([augment, { origin, units: given }]) => given.filter(left(units, origin)).map((unit) => ({ augment, trait: origin, unit })));
