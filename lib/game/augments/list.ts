// Every augment: its card and its numbers. What they do between fights is in match.ts, and
// during fights in fight.ts. Both read their numbers from here, so a card is always right.
import { component, partsOf } from "../items.ts";
import { MARK_TWO, moduleById } from "../modules.ts";
import type { AugmentRound, Rarity } from "../rules.ts";
import { TRAIT_BY_ID, UNIT_BY_ID, unitDef } from "../set.ts";
import { COMPANIONS, companions, HERO_AUGMENTS, kinOf, STARTER_KITS, STOCKPILES } from "./versions.ts";

export type { AugmentRound, Rarity };
export type AugmentKind = "combat" | "item" | "econ";

/** What a card gives at one stage. The text is the usual one unless given. */
export type Terms = { numbers: Readonly<Record<string, number>>; text?: string };

export type AugmentDef = {
  id: string;
  name: string;
  rarity: Rarity;
  kind: AugmentKind;
  /** When it can be offered. */
  rounds: readonly AugmentRound[];
  /** Braces hold numbers, and for versions what they give. */
  text: string;
  numbers: Readonly<Record<string, number>>;
  /** Stages that give something else. Gold earns interest, so what comes later has to be more. */
  stages?: Partial<Record<AugmentRound, Terms>>;
  /** How likely it is beside the others. 1 unless given. */
  weight?: number;
  /** Offered only to players who field this origin. */
  origin?: string;
};

/** An augment as one player has it. */
export type Taken = {
  id: string;
  /** Which of its versions: a trait, a component or a starter kit. */
  version?: string;
  /** The stage it was drawn at, whose numbers it keeps. */
  at?: AugmentRound;
  /** What its effect counts: combats, rounds or gold. */
  count: number;
  /** The unit that keeps coming. */
  unit?: string;
  /** Every item it has handed over, by uid, so that players can be shown where those came from. */
  gave?: number[];
};

const ANY = ["2-1", "3-2", "4-2"] as const;
const EARLY = ["2-1", "3-2"] as const;
const LATE = ["3-2", "4-2"] as const;
const FIRST = ["2-1"] as const;
const THIRD = ["3-2"] as const;
const LAST = ["4-2"] as const;
/** Heroes only come at 2-1, where no card is kept for combat, so they are likelier than the rest. */
const HERO = 2;

const rows = (rarity: Rarity) =>
  (id: string, name: string, kind: AugmentKind, rounds: readonly AugmentRound[], text: string, numbers: Record<string, number> = {}, stages?: AugmentDef["stages"], weight?: number): AugmentDef =>
    ({ id, name, rarity, kind, rounds, text, numbers, stages, weight, origin: Object.hasOwn(COMPANIONS, id) ? COMPANIONS[id].origin : undefined });
const silver = rows("silver");
const gold = rows("gold");
const prismatic = rows("prismatic");

export const AUGMENTS: AugmentDef[] = [
  silver("emergency-funds", "Emergency Funds", "econ", ANY, "Gain {gold} gold.", { gold: 14 }, { "2-1": { numbers: { gold: 8 } }, "4-2": { numbers: { gold: 20 } } }),
  silver("open-recruitment", "Open Recruitment", "econ", LATE, "Gain {rerolls} free rerolls.", { rerolls: 10 }),
  silver("trust-fund", "Trust Fund", "econ", FIRST, "Interest you earn is also set aside. On 3-3, gain all of it. Gain {gold} gold now.", { gold: 1 }),
  silver("hot-streak", "Hot Streak", "econ", FIRST, "Your win streak becomes {streak}. Gain {gold} gold.", { streak: 4, gold: 4 }),
  silver("giant-killer", "Giant Killer", "econ", EARLY, "Beating a player pays {gold} gold, or {more} if they had more health than you.", { gold: 1, more: 4 }),
  silver("field-training", "Field Training", "econ", ["2-1", "4-2"], "Gain {xp} EXP.", { xp: 10 }, { "4-2": { numbers: { xp: 20 } } }),
  silver("long-contract", "Long Contract", "econ", THIRD, "On reaching level {level}, gain {gold} gold.", { level: 9, gold: 27 }),
  silver("new-arrivals", "New Arrivals", "econ", FIRST, "Gain two 1-cost units, two 2-cost units, a 3-cost unit and {gold} gold.", { gold: 5 }),
  silver("familiar-face", "Familiar Face", "econ", FIRST, "Gain a random 2-cost unit now, and the same one each time you level up."),
  silver("supply-drop", "Supply Drop", "item", LATE, "Gain {components} random Mark I modules.", { components: 2 }),
  silver("finished-goods", "Finished Goods", "item", ANY, "Gain a random Mark II module."),
  silver("quartermaster", "Quartermaster", "item", ANY, "Choose 1 of {options} Mark I modules. Gain {gold} gold.", { options: 4, gold: 7 }, { "2-1": { numbers: { options: 4, gold: 3 } }, "4-2": { numbers: { options: 4, gold: 10 } } }),
  silver("transfer-papers", "Transfer Papers", "item", EARLY, "Gain a random emblem.", {}, { "3-2": { text: "Gain a random emblem and {gold} gold.", numbers: { gold: 4 } } }),
  silver("starter-kit", "Starter Kit", "item", THIRD, "Gain {first} now and {second} after {combats} player combats. Together they make {made}.", { combats: 3 }),
  silver("workshop-habit", "Workshop Habit", "item", FIRST, "Making a Mark II module gives {rerolls} free rerolls.", { rerolls: 2 }),
  silver("stockpile", "Stockpile", "item", FIRST, "Gain {component}. After your units {deed}, gain {more} more.", { more: 2 }),
  silver("hold-the-gate", "Hold the Gate", "combat", LATE, "Your team gains {health}% max [health] for each unit in your front row.", { health: 2 }),
  silver("suppressing-fire", "Suppressing Fire", "combat", LATE, "Your team gains {atk}% [attack] and [power], and {more}% more every {every} seconds.", { atk: 6, more: 3, every: 5 }),
  silver("second-phase", "Second Phase", "combat", LATE, "After {after} seconds, your team deals {more}% more damage.", { after: 12, more: 30 }),
  silver("originium-dust", "Originium Dust", "combat", LATE, "Every {every} seconds, enemies in their front two rows lose {points} [armor] and [resist].", { every: 2, points: 8 }),
  silver("field-dressing", "Field Dressing", "combat", LATE, "Your team heals for {heal}% of the damage it deals.", { heal: 12 }),
  silver("close-ranks", "Close Ranks", "combat", LATE, "Each unit gives those next to it {points} [armor] and [resist].", { points: 10 }),
  silver("twin-gatekeepers", "Twin Gatekeepers", "combat", LATE, "With exactly {units} units in your front row, both gain {health}% max [health] and {points} [armor] and [resist].", { units: 2, health: 15, points: 25 }),
  silver("new-covenant", "The New Covenant", "combat", FIRST, "Your Exusiai become the New Covenant, an Attack Specialist who fires rounds instead of using [sp]. Gain {units}.", {}, undefined, HERO),
  silver("raging-tide", "The Raging Tide", "combat", FIRST, "Your Zima become the Raging Tide, an Attack Fighter whose attacks splash. Gain {units}.", {}, undefined, HERO),
  silver("travelling-light", "Travelling Light", "combat", THIRD, "Units without items gain {points} [armor] and [resist].", { points: 22 }),

  gold("emergency-funds-2", "Emergency Funds II", "econ", LATE, "Gain {gold} gold.", { gold: 21 }, { "4-2": { numbers: { gold: 28 } } }),
  gold("loss-leader", "Loss Leader", "econ", FIRST, "Losing to a player pays {gold} gold and a free reroll.", { gold: 2 }),
  gold("savings-account", "Savings Account", "econ", FIRST, "Your interest limit rises to {limit}. After {need} gold of interest, gain {gold} gold.", { limit: 7, need: 50, gold: 25 }),
  gold("cash-in-hand", "Cash in Hand", "econ", FIRST, "You earn no more interest. Gain {gold} gold now and before every player combat.", { gold: 3 }),
  gold("daily-recruitment", "Daily Recruitment", "econ", EARLY, "Gain a free reroll every round. Gain {gold} gold.", { gold: 2 }, { "3-2": { numbers: { gold: 8 } } }),
  gold("combat-records", "Combat Records", "econ", FIRST, "A player combat gives {won} EXP if you win and {lost} if you lose.", { won: 2, lost: 3 }),
  gold("headhunting-spree", "Headhunting Spree", "econ", THIRD, "On reaching level {level}, gain {rerolls} free rerolls.", { level: 8, rerolls: 20 }),
  gold("star-hires", "Star Hires", "econ", LAST, "Gain {units} random 5-cost units and {components} of the same Mark I module.", { units: 2, components: 2 }),
  gold("borrowed-time", "Borrowed Time", "econ", EARLY, "Gain {gold} gold. Your next augment is one rarity lower.", { gold: 33 }, { "2-1": { numbers: { gold: 24 } } }),
  gold("closed-for-training", "Closed for Training", "econ", FIRST, "Your shop closes, Buy EXP included, for the rest of this round and the next {rounds}. Then gain {xp} EXP.", { rounds: 3, xp: 32 }),
  gold("elite-induction", "Elite Induction", "econ", LAST, "The next 4-cost unit you buy becomes 2-star. Gain {gold} gold.", { gold: 15 }),
  gold("blood-debt", "Blood Debt", "econ", EARLY, "Each fallen Despot gives {infamy} more Infamy. Gain {units}.", { infamy: 1 }),
  gold("regular-customer", "Regular Customer", "econ", EARLY, "Everything in the Lungmen shop costs {off}% less. Gain {lmd} LMD and {units}.", { off: 20, lmd: 35 }),
  gold("title-sponsor", "Title Sponsor", "econ", EARLY, "Every {need} [glory] you collect pays {gold} gold. Gain {units}.", { need: 20, gold: 1 }),
  gold("patient-investor", "Patient Investor", "econ", EARLY, "Losing to a player costs {health} less health and gives {shards} more Silver Shards. Gain {units}.", { health: 2, shards: 6 }),
  gold("supply-drop-2", "Supply Drop II", "item", LATE, "Gain {components} random Mark I modules and {gold} gold.", { components: 3, gold: 2 }),
  gold("crest", "Crest", "item", EARLY, "Gain {emblem} and {unit}.", {}, undefined, 3),
  gold("open-dossier", "Open Dossier", "item", LATE, "Choose 1 of {options} emblems, all of traits you field.", { options: 4 }),
  gold("foreign-postings", "Foreign Postings", "item", EARLY, "Gain a random emblem now and another after {combats} player combats.", { combats: 3 }, { "3-2": { text: "Gain {emblems} random emblems and {gold} gold.", numbers: { emblems: 2, gold: 2 } } }),
  gold("made-to-order", "Made to Order", "item", ANY, "Choose 1 of {options} Mark II modules. Gain {gold} gold.", { options: 4, gold: 7 }),
  gold("specialist-workshop", "Specialist Workshop", "item", LATE, "Gain {component}, and a random Mark II module made with one."),
  gold("production-line", "Production Line", "item", EARLY, "The next Mark II module you make is made twice. Gain {gold} gold.", { gold: 7 }),
  gold("salvage-yard", "Salvage Yard", "item", ANY, "Gain a random Mark II module now and a random Mark I module after {combats} player combats. Selling a unit breaks its Mark II modules in two.", { combats: 4 }, { "2-1": { numbers: { combats: 8 } } }),
  gold("glass-cannon", "Glass Cannon", "combat", LATE, "Units in your back row start at {health}% [health] and deal {more}% more damage.", { health: 80, more: 40 }),
  gold("second-phase-2", "Second Phase II", "combat", LATE, "After {after} seconds, your team deals {more}% more damage.", { after: 12, more: 50 }),
  gold("field-dressing-2", "Field Dressing II", "combat", LATE, "Your team heals for {heal}% of the damage it deals.", { heal: 18 }),
  gold("common-cause", "Common Cause", "combat", LATE, "Each unit gains {atk}% [attack] and [power], and {points} [armor] and [resist] for each ally that shares a trait with it.", { atk: 2, points: 2 }),
  gold("joint-operation", "Joint Operation", "combat", LATE, "Your team deals {more}% more damage for each trait at its first breakpoint.", { more: 2.5 }),
  gold("new-colours", "New Colours", "combat", EARLY, "Gain a random emblem. Emblem holders gain {health}% max [health] and {speed}% [speed].", { health: 25, speed: 20 }),
  gold("fatal-precision", "Fatal Precision", "combat", LATE, "Your team gains {crit}% [crit], and its abilities can crit.", { crit: 15 }),
  gold("emergency-rescue", "Emergency Rescue", "combat", LATE, "The first time each unit falls below {below}% [health], it heals {heal}% of its max [health].", { below: 35, heal: 15 }),
  gold("for-the-fallen", "For the Fallen", "combat", LATE, "After {fallen} of your units fall, the rest gain {atk}% [attack] and [power], and {points} [armor] and [resist].", { fallen: 3, atk: 22, points: 22 }),
  gold("field-generator", "Field Generator", "combat", LATE, "Units with an item gain {health}% max [health] and {sp} [sp] a second. Gain an SP module.", { health: 10, sp: 1.5 }),
  gold("field-armament", "Field Armament", "combat", LATE, "Units with an item gain {health}% max [health] and {attack}% [attack]. Gain an Attack module.", { health: 10, attack: 12 }),
  gold("mentors", "Mentors", "combat", LATE, "Your 4- and 5-cost units gain {health}% max [health] and {speed}% [speed] for each 1- and 2-cost unit you field.", { health: 3, speed: 3.5 }),
  gold("corrupting-heart", "The Corrupting Heart", "combat", FIRST, "Your Skadi become the Corrupting Heart, an Arts Caster who sings at the cost of her own [health]. Gain {units}.", {}, undefined, HERO),
  gold("eternal-flame", "Eternal Flame", "combat", EARLY, "Each fight with a sacrifice gives Kazdel units {each}% [attack], [power] and max [health] for the rest of the match. Gain {units}.", { each: 1.5 }),
  gold("landship-crew", "Landship Crew", "combat", ANY, "Under One Roof also counts different classes, at {share}% strength. Gain {units}.", { share: 50 }),
  gold("family-reunion", "Family Reunion", "combat", ANY, "The first Sui unit you raise to 3 stars counts for {stars} more star levels. Sui units gain {more}% [attack], [power] and max [health]. Gain {units}.", { stars: 2, more: 8 }),
  gold("third-halo", "Third Halo", "combat", ANY, "Gain {marks} more Mark of Empathy. Laterano units gain {more}% [attack], [power] and max [health]. Gain {units}.", { marks: 1, more: 8 }),
  gold("made-man", "Made Man", "combat", ANY, "You may have {bosses} more Mob Boss. Siracusa units gain {more}% [attack], [power] and max [health]. Gain {units}.", { bosses: 1, more: 8 }),
  gold("deeper-waters", "Deeper Waters", "combat", ANY, "Choose {tools} more Hunter's Tool. Abyssal Hunters gain {more}% [attack], [power] and max [health]. Gain {units}.", { tools: 1, more: 8 }),
  gold("field-trial", "Field Trial", "combat", ANY, "Your Power Armor starts each fight with a shield of {shield}% of its max [health]. Blacksteel units gain {more}% [attack], [power] and max [health]. Gain {units}.", { shield: 30, more: 8 }),

  prismatic("lungmen-investor", "Lungmen Investor", "econ", FIRST, "Gain {gold} gold. Your interest limit rises to {limit}.", { gold: 22, limit: 10 }),
  prismatic("monthly-card", "Monthly Card", "econ", LAST, "Gain {gold} gold now and every round.", { gold: 7 }),
  prismatic("fast-track", "Fast Track", "econ", FIRST, "Buying EXP gives {more} more. Gain {xp} EXP.", { more: 2, xp: 8 }),
  prismatic("endless-headhunting", "Endless Headhunting", "econ", LAST, "Gain {rerolls} free rerolls now and {each} every round.", { rerolls: 16, each: 3 }),
  prismatic("welcome-party", "Welcome Party", "econ", FIRST, "Each level gained gives {gold} gold and a 2-star unit. Its cost is your level minus {minus}, from 1 to 5.", { gold: 1, minus: 4 }),
  prismatic("full-potential", "Full Potential", "econ", FIRST, "Gain a random 3-star 1-cost unit and {gold} gold.", { gold: 9 }),
  prismatic("premium-contract", "Premium Contract", "econ", THIRD, "Now and at the start of the next {stages} stages, gain a 5-cost unit, a 2-star 1-cost unit and {gold} gold.", { stages: 2, gold: 5 }),
  prismatic("supply-line", "Supply Line", "item", FIRST, "Gain a random Mark I module now and at the start of the next {rounds} rounds.", { rounds: 6 }),
  prismatic("full-warehouse", "Full Warehouse", "item", LATE, "Gain {components} random Mark I modules and {gold} gold.", { components: 5, gold: 5 }),
  prismatic("masterwork-order", "Masterwork Order", "item", ANY, "Choose 1 of {options} Mark II modules, twice. Gain {gold} gold.", { options: 5, gold: 10 }),
  prismatic("crown", "Crown", "item", ANY, "Gain {emblem}, {module} and {unit}.", {}, undefined, 3),
  prismatic("sworn-kin", "Sworn Kin", "item", LATE, "Gain {emblems} {trait} Emblems.", { emblems: 2 }),
  prismatic("citizen-of-terra", "Citizen of Terra", "item", FIRST, "Gain a random emblem now and at the start of every stage."),
  prismatic("extra-dormitory", "Extra Dormitory", "combat", LATE, "You may field {units} more unit. Gain a random 4-cost unit.", { units: 1 }),
  prismatic("all-hands", "All Hands on Deck", "combat", EARLY, "You may field {units} more units. Your team loses {health}% max [health], and losing to a player costs twice the health.", { units: 2, health: 14 }),
  prismatic("colossus", "Colossus", "combat", LATE, "Your team grows, and gains {health}% max [health].", { health: 25 }),
  prismatic("second-phase-3", "Second Phase III", "combat", LATE, "Your team deals {more}% more damage, rising to {most}% after {after} seconds.", { more: 20, most: 50, after: 15 }),
  prismatic("field-dressing-3", "Field Dressing III", "combat", LATE, "Your team heals for {heal}% of the damage it deals. Healing past full health becomes a shield of up to {shield}% max [health].", { heal: 25, shield: 30 }),
  prismatic("common-cause-2", "Common Cause II", "combat", LATE, "Each unit gains {atk}% [attack] and [power], and {points} [armor] and [resist] for each ally that shares a trait with it.", { atk: 4, points: 3.5 }),
  prismatic("behind-the-shieldwall", "Behind the Shieldwall", "combat", LATE, "Units in your back two rows gain {atk}% [attack] and [power] for each unit in your front row.", { atk: 10 }),
  prismatic("fatal-precision-2", "Fatal Precision II", "combat", LATE, "Your team gains {crit}% [crit] and {damage}% critical damage, and its abilities can crit.", { crit: 30, damage: 15 }),
  prismatic("backs-to-the-wall", "Backs to the Wall", "combat", FIRST, "Your team gains {health}% max [health] and {speed}% [speed] for each health you have lost.", { health: 0.2, speed: 0.35 }),
  prismatic("rising-tempo", "Rising Tempo", "combat", FIRST, "Your team gains {speed}% [speed], and {each}% more each round.", { speed: 14, each: 2 }),
];

const BY_ID = new Map(AUGMENTS.map((one) => [one.id, one]));

export function augment(id: string): AugmentDef {
  const found = BY_ID.get(id);
  if (!found) throw new Error(`Unknown augment: ${id}`);
  return found;
}

/** What an augment gives at the stage it was drawn at. */
export function termsOf({ id, at }: Pick<Taken, "id" | "at">): Required<Terms> {
  const { text, numbers, stages } = augment(id);
  return { text, numbers, ...(at && stages?.[at]) };
}

/** The Mark I that a Crown brings in place of its Mark II after 2-1. Null at 2-1. */
export function crownPart({ version, at }: Taken): string | null {
  return at && at !== "2-1" ? partsOf(moduleById(kinOf(version!, true).module!))[0] : null;
}

const an = (name: string) => `${/^([AEIOU]|SP\b)/.test(name) ? "an" : "a"} ${name}`;
const markOne = (id: string) => an(`${component(id).name} module`);
const whole = (amount: number) => amount.toLocaleString("en-US");
const traitName = (id: string) => TRAIT_BY_ID.get(id)?.name ?? id;

/** What a version is called, after the augment's own name. */
function versionName({ id, version }: Taken): string | null {
  if (!version) return null;
  if (id === "starter-kit") return STARTER_KITS[version].name;
  return id === "specialist-workshop" || id === "stockpile" ? component(version).name : traitName(version);
}

export function nameOf(one: Taken): string {
  const version = versionName(one);
  return version ? `${augment(one.id).name}: ${version}` : augment(one.id).name;
}

/** What a version puts in the gaps of the text. */
function given(one: Taken): Record<string, string> {
  const { id, version } = one;
  if (Object.hasOwn(COMPANIONS, id)) return { units: companions(id).map((unit) => unitDef(unit).name).join(" and ") || "nothing else" };
  if (Object.hasOwn(HERO_AUGMENTS, id)) return { units: UNIT_BY_ID.get(HERO_AUGMENTS[id])?.name ?? "nothing else" };
  if (!version) return {};
  if (id === "starter-kit") {
    const { parts, made } = STARTER_KITS[version];
    return { first: markOne(parts[0]), second: markOne(parts[1]), made };
  }
  if (id === "specialist-workshop") return { component: markOne(version) };
  if (id === "stockpile") {
    const { deed, need } = STOCKPILES[version];
    return { component: markOne(version), deed: deed.replace("#", whole(need)) };
  }
  if (id === "sworn-kin") return { trait: traitName(version) };
  const { unit, module } = kinOf(version, id === "crown");
  const part = id === "crown" ? crownPart(one) : null;
  return {
    emblem: `${an(traitName(version))} Emblem`,
    unit: unit ? unitDef(unit).name : "nothing else",
    module: part ? markOne(part) : (MARK_TWO.find((made) => made.id === module)?.name ?? ""),
  };
}

/** What the card says. */
export function textOf(one: Taken): string {
  const { text, numbers } = termsOf(one);
  const words = given(one);
  return text.replace(/\{(\w+)\}/g, (gap, key: string) => words[key] ?? (key in numbers ? String(numbers[key]) : gap));
}

/** What a counter counts, and up to which number. */
const COUNTERS: Record<string, { need?: string; of: string }> = {
  "trust-fund": { of: "gold set aside" },
  "starter-kit": { need: "combats", of: "combats" },
  "savings-account": { need: "need", of: "gold" },
  "foreign-postings": { need: "combats", of: "combats" },
  "salvage-yard": { need: "combats", of: "combats" },
  "title-sponsor": { need: "need", of: "Glory" },
  "premium-contract": { need: "stages", of: "stages" },
  "supply-line": { need: "rounds", of: "rounds" },
};

/** What an augment waits for that happens only once. */
const WAITS: Record<string, string> = { "production-line": "a Mark II module", "elite-induction": "a 4-cost unit", "family-reunion": "a 3-star Sui unit" };

/** How far an augment's counter is. Null without one, or once it is done. */
export function progressOf({ id, version, at, count }: Taken): string | null {
  const { numbers } = termsOf({ id, at });
  if (id === "eternal-flame") return `${numbers.each * count}% now`;
  if (id === "stockpile") {
    const { need, of } = STOCKPILES[version!];
    return count < need ? `${whole(count)} of ${whole(need)} ${of}` : null;
  }
  // The round it was taken in comes before the first of them.
  if (id === "closed-for-training") return count <= numbers.rounds ? `${count} of ${numbers.rounds} rounds` : null;
  if (Object.hasOwn(WAITS, id)) return count ? null : `Waits for ${WAITS[id]}`;
  if (id === "rising-tempo") return `${numbers.speed + numbers.each * count}% now`;
  if (!Object.hasOwn(COUNTERS, id)) return null;
  const { need, of } = COUNTERS[id];
  if (need && !(need in numbers)) return null;
  if (!need) return count > 0 ? `${count} ${of}` : null;
  return count < numbers[need] ? `${count} of ${numbers[need]} ${of}` : null;
}
