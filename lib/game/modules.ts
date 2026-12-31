// The 36 Mark II and 14 Mark III modules. Two Mark I make a Mark II. With a Fusion Core, a Mark II and a Mark I
// make a Mark III: any three different ones of its four. What takes more than a number that is always on is in
// module-code.ts. All numbers are tuned with `npm run balance`.
import type { Job, Role } from "./set.ts";

export type MarkOne = "attack" | "arts" | "sp" | "armor" | "resist" | "crit" | "speed" | "health";

/** What a module can always do without code of its own. Shares unless noted. */
export type Power = {
  attack: number;
  /** Arts, called power in the rules. */
  arts: number;
  /** Max health. */
  hp: number;
  /** Healing from damage dealt. */
  leech: number;
  /** Healing past full health becomes damage to the nearest enemy, or a shield up to this share of max health. */
  spill: number;
  hoard: number;
  /** SP with every attack, and as the fight begins. */
  attackSp: number;
  startSp: number;
  /** Shield at the start, as a share of max health. */
  shield: number;
  /** Whether abilities can crit. */
  sharp: number;
  critDamage: number;
  /** Healing given or received, and only given. */
  mending: number;
  giving: number;
  /** Max health healed every second. */
  regen: number;
  /** Share of armor returned to attackers as Arts damage. */
  thorns: number;
  /** Gold for each enemy defeated. */
  bounty: number;
  /** How much less damage it takes. */
  guard: number;
  /** Every attack strikes again with this strength. */
  echo: number;
  /** SP a second for the holder and allies next to it. */
  tideSp: number;
  /** Armor and resistance that enemies nearby lose. */
  thinArmor: number;
  thinResist: number;
};

/** Effects on other units. Only the strongest counts, so copies do not add up. */
const SHARED = new Set<keyof Power>(["tideSp", "thinArmor", "thinResist", "sharp", "spill"]);

export type Holder = "tank" | "fighter" | "assassin" | "marksman" | "caster" | "carry" | "healer";

/** Whom an item is made for. */
export const HOLDER_ROLES: Record<Holder, Role[]> = {
  tank: ["tank"],
  fighter: ["fighter", "assassin"],
  assassin: ["assassin"],
  marksman: ["marksman"],
  caster: ["caster"],
  carry: ["fighter", "assassin", "marksman", "caster"],
  healer: ["healer", "support"],
};

export type Module = {
  id: string;
  name: string;
  tier: 2 | 3;
  /** The two it is made of, or the four of which any three make it. */
  parts: readonly MarkOne[];
  holder: Holder;
  power: Partial<Power>;
  /** What its code uses. */
  numbers: Record<string, number>;
  text: string;
  /** The powerful ability of a Mark III. */
  feat?: string;
};

const percent = (value: number) => `${Math.round(value * 1000) / 10}%`;
const idOf = (name: string) => name.toLowerCase().replaceAll(" ", "-");

/** {key} is a percentage and {#key} a plain number, so text and rules agree. */
const filled = (text: string, numbers: Record<string, number>) =>
  text.replace(/\{(#?)(\w+)\}/g, (_, plain: string, key: string) => (plain ? String(numbers[key]) : percent(numbers[key])));

type Effects = { power?: Partial<Power>; numbers?: Record<string, number> };

const two = (a: MarkOne, b: MarkOne, name: string, holder: Holder, { power = {}, numbers = {} }: Effects, text: string): Module =>
  ({ id: idOf(name), name, tier: 2, parts: [a, b], holder, power, numbers, text: filled(text, { ...power, ...numbers }) });

const three = (name: string, parts: MarkOne[], holder: Holder, { power = {}, numbers = {} }: Effects, text: string, feat: string): Module => {
  const all = { ...power, ...numbers };
  return { id: idOf(name), name, tier: 3, parts, holder, power, numbers, text: filled(text, all), feat: filled(feat, all) };
};

/** What fire does to whoever burns: shares of max health a second and of healing lost, and its seconds. */
export const BURN = { burn: 0.01, cut: 0.33, time: 5 };

export const MARK_TWO: Module[] = [
  // Tank
  two("arts", "resist", "Ion Emitter", "tank", { power: { thinResist: 0.4 }, numbers: { shock: 3.5 } },
    "Enemies within 2 tiles lose {thinResist} [resist] and take Arts damage when they use an ability."),
  two("sp", "armor", "Opening Guard", "tank", { power: { startSp: 20 }, numbers: { below: 0.4, ward: 0.2 } },
    "Starts combat with {#startSp} more [sp]. Once, below {below} [health], gains a shield of {ward} max [health]."),
  two("crit", "armor", "Impact Damper", "tank", { numbers: { less: 0.12, high: 0.22 } },
    "Takes {less} less damage, or {high} while above half [health]."),
  two("armor", "armor", "Spine Plating", "tank", { power: { thorns: 0.35 } },
    "Attackers take Arts damage equal to {thorns} of the holder's [armor]."),
  two("armor", "resist", "Bastion Frame", "tank", { numbers: { points: 10 } },
    "Gain {#points} [armor] and [resist] for each enemy attacking the holder."),
  two("armor", "health", "Slag Heart", "tank", { numbers: { every: 2, ...BURN } },
    "Every {#every} seconds, an enemy within 2 tiles burns for {burn} max [health] a second and heals {cut} less for {#time} seconds."),
  two("resist", "resist", "Null Mantle", "tank", { power: { regen: 0.02 } },
    "Heals {regen} of max [health] every second."),
  two("resist", "health", "Dampening Field", "tank", { power: { thinArmor: 0.25 }, numbers: { points: 20, time: 10 } },
    "Enemies within 2 tiles lose {thinArmor} [armor]. Gains {#points} [armor] and [resist] for the first {#time} seconds."),
  two("health", "health", "Heavy Chassis", "tank", { power: { hp: 0.18 } },
    "Gain {hp} max [health]."),
  // Fighter and assassin
  two("attack", "armor", "Phase Plate", "fighter", { numbers: { below: 0.6, time: 1.5 } },
    "The first time it falls below {below} [health], nothing can hurt it for {#time} seconds."),
  two("attack", "resist", "Siphon Guard", "fighter", { power: { leech: 0.1 }, numbers: { below: 0.4, ward: 0.25 } },
    "Heals for {leech} of damage dealt. Once, below {below} [health], gains a shield of {ward} max [health]."),
  two("attack", "health", "Last Stand Rig", "fighter", { numbers: { below: 0.6, health: 0.25, might: 0.3 } },
    "Once, below {below} [health], gains {health} max [health] and {might} [attack] for the fight."),
  two("sp", "crit", "Coin Toss", "fighter", { numbers: { might: 0.12, heal: 0.1 } },
    "Gain {might} [attack] and [power], and heal for {heal} of damage dealt. One of the two is doubled each fight."),
  two("crit", "resist", "Clear Signal", "fighter", { numbers: { time: 15, gain: 0.09, every: 2 } },
    "Cannot be stunned for {#time} seconds, and gains {gain} [speed] every {#every} of them."),
  two("crit", "health", "Breaker Arm", "fighter", { numbers: { gain: 0.15, time: 5, most: 4 } },
    "Each crit gives {gain} more damage for {#time} seconds, up to {#most} times."),
  two("speed", "armor", "Momentum Rig", "fighter", { numbers: { gain: 0.02, most: 25, points: 20 } },
    "Attacking or being hit gives {gain} [attack] and [power], up to {#most} times. At {#most}, gains {#points} [armor] and [resist]."),
  two("speed", "health", "Afterburner", "fighter", { numbers: { gain: 0.6, time: 5 } },
    "After each ability, gains {gain} [speed] for {#time} seconds."),
  // Marksman
  two("attack", "sp", "Tempo Drive", "marksman", { power: { attackSp: 5 } },
    "Each attack restores {#attackSp} extra [sp]."),
  two("attack", "speed", "Siege Breaker", "marksman", { numbers: { more: 0.45 } },
    "Deals {more} more damage to tanks."),
  two("arts", "speed", "Runaway Coil", "marksman", { numbers: { gain: 0.04 } },
    "Each attack gives {gain} [speed] for the fight, without limit."),
  two("sp", "speed", "Rupture Relay", "marksman", { numbers: { thin: 0.4, time: 5 } },
    "Damage lowers [resist] by {thin} for {#time} seconds."),
  two("crit", "speed", "Armor Piercer", "marksman", { numbers: { thin: 0.35, time: 5 } },
    "Damage lowers [armor] by {thin} for {#time} seconds."),
  two("speed", "speed", "Cinder Rounds", "marksman", { numbers: { ...BURN } },
    "Attacks burn enemies for {burn} max [health] a second and cut their healing by {cut} for {#time} seconds."),
  two("speed", "resist", "Split Barrel", "marksman", { numbers: { share: 0.4 } },
    "Each attack also hits a second enemy for {share} damage."),
  // Caster
  two("arts", "arts", "Crown Furnace", "caster", { power: { arts: 0.25 } },
    "Gain {arts} [power]."),
  two("arts", "sp", "Slow Burner", "caster", { numbers: { gain: 0.15, every: 5 } },
    "Gain {gain} [power] every {#every} seconds of the fight."),
  two("arts", "crit", "Precision Lens", "caster", { power: { sharp: 1, critDamage: 0.3 } },
    "Abilities can crit. Crits deal {critDamage} more damage."),
  two("arts", "armor", "Ablative Shell", "caster", { power: { shield: 0.2 }, numbers: { gain: 0.2 } },
    "Starts combat with a shield of {shield} max [health]. When it breaks, gain {gain} [power]."),
  two("arts", "health", "Blight Injector", "caster", { numbers: { ...BURN } },
    "Damage burns enemies for {burn} max [health] a second and cuts their healing by {cut} for {#time} seconds."),
  two("sp", "sp", "Loop Capacitor", "caster", { numbers: { refund: 0.25 } },
    "Each ability refunds {refund} of its [sp]."),
  // Any carry
  two("attack", "attack", "Twin Blades", "carry", { power: { attack: 0.35 } },
    "Gain {attack} [attack]."),
  two("attack", "arts", "Blood Circuit", "carry", { power: { leech: 0.25, spill: 1 } },
    "Heals for {leech} of damage dealt. Healing past full [health] hits the nearest enemy."),
  two("attack", "crit", "Killing Edge", "carry", { power: { sharp: 1, critDamage: 0.3 } },
    "Abilities can crit. Crits deal {critDamage} more damage."),
  two("crit", "crit", "Skimmer", "carry", { power: { bounty: 1 } },
    "Each enemy the holder defeats gives {#bounty} gold, up to 3 a round."),
  // Healer and support
  two("sp", "resist", "Tide Relay", "healer", { power: { tideSp: 2 } },
    "The holder and allies next to it gain {#tideSp} [sp] a second."),
  two("sp", "health", "Lifeline Pump", "healer", { power: { mending: 0.8 } },
    "Healing the holder gives or receives is {mending} stronger."),
];

export const MARK_THREE: Module[] = [
  three("Final Aria", ["attack", "arts", "sp", "crit"], "carry", { power: { attackSp: 8, sharp: 1 }, numbers: { refund: 1 } },
    "Each attack restores {#attackSp} extra [sp]. Abilities can crit.",
    "An ability that defeats an enemy refunds {refund} of its [sp]."),
  three("Deadeye Array", ["attack", "crit", "speed", "health"], "marksman", { power: { critDamage: 0.3 }, numbers: { thin: 0.35, time: 5, share: 0.9 } },
    "Damage lowers [armor] by {thin}. Crits deal {critDamage} more damage.",
    "Each crit fires a second shot at another enemy for {share} damage."),
  three("Binary Engine", ["attack", "arts", "speed", "resist"], "marksman", { power: { leech: 0.12, echo: 0.5 }, numbers: { thin: 0.25, time: 5 } },
    "Heals for {leech} of damage dealt. Damage lowers [resist] by {thin}.",
    "Every attack strikes twice, the second time for {echo}."),
  three("Meltdown Reactor", ["arts", "sp", "speed", "health"], "caster", { numbers: { gain: 0.03, refund: 0.15, charge: 0.06 } },
    "Each attack gives {gain} [speed], without limit. Each ability refunds {refund} of its [sp].",
    "Each attack adds {charge} damage to its next ability, without limit. Using the ability starts it over."),
  three("Prism Cannon", ["arts", "crit", "speed", "armor"], "caster", { power: { sharp: 1, shield: 0.2 }, numbers: { share: 0.2, jumps: 2 } },
    "Abilities can crit. Starts combat with a shield of {shield} max [health].",
    "Ability crits jump to {#jumps} more enemies for {share} damage."),
  three("Plague Vector", ["arts", "crit", "resist", "health"], "caster", { power: { sharp: 1 }, numbers: { ...BURN, burn: 0.013 } },
    "Abilities can crit. Damage burns enemies for {burn} max [health] a second and cuts their healing by {cut}.",
    "When a burning enemy falls, it bursts and burns every enemy within 2 tiles."),
  three("Blitz Harness", ["attack", "sp", "speed", "armor"], "fighter", { power: { attackSp: 5 }, numbers: { gain: 0.02, most: 25, haste: 0.7, time: 3 } },
    "Each attack restores {#attackSp} extra [sp]. Attacking or being hit gives {gain} [attack] and [power], up to {#most} times.",
    "After each ability, attacks {haste} faster for {#time} seconds."),
  three("Undying Oath", ["attack", "sp", "resist", "health"], "fighter", { power: { leech: 0.1, startSp: 20 }, numbers: { back: 0.15 } },
    "Heals for {leech} of damage dealt. Starts combat with {#startSp} more [sp].",
    "The first time it would fall, it returns to {back} [health] with full [sp]."),
  three("Guillotine Frame", ["attack", "crit", "armor", "resist"], "fighter", { power: { sharp: 1, guard: 0.15 }, numbers: { below: 0.22 } },
    "Abilities can crit. Takes {guard} less damage.",
    "Finishes off any enemy it leaves below {below} [health]."),
  three("Hunger Engine", ["attack", "arts", "armor", "health"], "fighter", { power: { leech: 0.4, hoard: 0.6 }, numbers: { share: 0.5 } },
    "Heals for {leech} of damage dealt. Healing past full [health] becomes a shield, up to {hoard} max [health].",
    "Each enemy it defeats adds {share} of that enemy's max [health] to its own for the fight."),
  three("Ghost Signal", ["sp", "crit", "speed", "resist"], "assassin", { numbers: { time: 15, sp: 8, dodge: 2 } },
    "Cannot be stunned for {#time} seconds. Crits restore {#sp} [sp].",
    "After each ability, dodges every attack for {#dodge} seconds."),
  three("Citadel Protocol", ["speed", "armor", "resist", "health"], "tank", { power: { thorns: 0.15, regen: 0.015 }, numbers: { below: 0.5, time: 1 } },
    "Attackers take Arts damage equal to {thorns} of its [armor]. Heals {regen} of max [health] every second.",
    "The first time it falls below {below} [health], nothing can hurt it for {#time} seconds."),
  three("Command Relay", ["sp", "crit", "armor", "health"], "tank", { power: { startSp: 20, guard: 0.1 }, numbers: { might: 0.045, most: 4 } },
    "Starts combat with {#startSp} more [sp]. Takes {guard} less damage.",
    "Each of its abilities gives the whole team {might} [attack] and [power] for the fight, up to {#most} times."),
  three("Aegis Broadcast", ["arts", "sp", "armor", "resist"], "healer", { power: { tideSp: 1, giving: 0.2 }, numbers: { ward: 0.035 } },
    "The holder and allies next to it gain {#tideSp} [sp] a second. Healing the holder gives is {giving} stronger.",
    "Each of its abilities shields the whole team for {ward} of their max [health]."),
];

export const MODULES: Module[] = [...MARK_TWO, ...MARK_THREE];

/** All that a module does, in one text. */
export const wholeText = ({ text, feat }: Module): string => [text, feat].filter(Boolean).join(" ");

const BY_ID = new Map(MODULES.map((entry) => [entry.id, entry]));
export function moduleById(id: string): Module {
  const found = BY_ID.get(id);
  if (!found) throw new Error(`No module is called ${id}`);
  return found;
}

const recipe = (a: string, b: string) => (a < b ? `${a}+${b}` : `${b}+${a}`);
const BY_RECIPE = new Map(MARK_TWO.map((entry) => [recipe(entry.parts[0], entry.parts[1]), entry]));

export function markTwoFor(a: string, b: string): Module {
  const found = BY_RECIPE.get(recipe(a, b));
  if (!found) throw new Error(`No module combines ${a} and ${b}`);
  return found;
}

/** The Mark III that three Mark I make. None when two of them are alike. */
export const markThreeFor = (made: readonly string[]): Module | undefined =>
  new Set(made).size === 3 ? MARK_THREE.find(({ parts }) => made.every((id) => (parts as readonly string[]).includes(id))) : undefined;

/** The modules meant for each job that win most on its units, best first, as `npm run balance -- jobs` measures them: five Mark II, then a Mark III. */
const RECOMMENDED: Record<Job, string[]> = {
  "attack-tank": ["ion-emitter", "heavy-chassis", "opening-guard", "dampening-field", "spine-plating", "command-relay"],
  "arts-tank": ["ion-emitter", "slag-heart", "opening-guard", "impact-damper", "dampening-field", "command-relay"],
  "attack-caster": ["tempo-drive", "twin-blades", "blood-circuit", "killing-edge", "cinder-rounds", "final-aria"],
  "arts-caster": ["precision-lens", "blood-circuit", "slow-burner", "crown-furnace", "blight-injector", "final-aria"],
  "attack-marksman": ["twin-blades", "runaway-coil", "cinder-rounds", "armor-piercer", "split-barrel", "deadeye-array"],
  "arts-marksman": ["crown-furnace", "slow-burner", "precision-lens", "blood-circuit", "blight-injector", "meltdown-reactor"],
  "attack-fighter": ["last-stand-rig", "siphon-guard", "phase-plate", "twin-blades", "momentum-rig", "guillotine-frame"],
  "arts-fighter": ["siphon-guard", "momentum-rig", "coin-toss", "afterburner", "breaker-arm", "blitz-harness"],
  "attack-assassin": ["last-stand-rig", "coin-toss", "siphon-guard", "phase-plate", "twin-blades", "hunger-engine"],
  // No unit has this one yet, so it follows the fighters.
  "arts-assassin": ["siphon-guard", "momentum-rig", "coin-toss", "afterburner", "breaker-arm", "blitz-harness"],
  "attack-support": ["lifeline-pump", "tide-relay", "blight-injector", "loop-capacitor", "blood-circuit", "aegis-broadcast"],
  // Nothing here waits for SP or for an ability.
  "attack-specialist": ["twin-blades", "armor-piercer", "siege-breaker", "killing-edge", "blood-circuit", "deadeye-array"],
  "arts-support": ["tide-relay", "blight-injector", "lifeline-pump", "crown-furnace", "slow-burner", "aegis-broadcast"],
};

export const recommended = (job: Job): Module[] => RECOMMENDED[job].map(moduleById);

const NONE: Power = {
  attack: 0, arts: 0, hp: 0, leech: 0, spill: 0, hoard: 0, attackSp: 0, startSp: 0, shield: 0, sharp: 0, critDamage: 0,
  mending: 0, giving: 0, regen: 0, thorns: 0, bounty: 0, guard: 0, echo: 0, tideSp: 0, thinArmor: 0, thinResist: 0,
};

/** Copies add up, except effects shared with other units. */
export function sumPowers(powers: Partial<Power>[]): Power {
  const total = { ...NONE };
  for (const power of powers)
    for (const [key, value] of Object.entries(power) as [keyof Power, number][])
      total[key] = SHARED.has(key) ? Math.max(total[key], value) : total[key] + value;
  return total;
}
