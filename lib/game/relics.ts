// The 36 finished items. Each is an Integrated Strategies relic whose power
// follows what it does in Arknights. All numbers are tuned with
// `npm run balance`.
import type { Role } from "./set.ts";

/**
 * Every effect an item can have. Fractions unless noted. ATK means attack and
 * power together, as in Arknights.
 */
export type Power = {
  /** ATK, always on. */
  atk: number;
  meleeAtk: number;
  rangedAtk: number;
  /** Max health and armor, always on. */
  hp: number;
  armor: number;
  /** ATK while exactly one enemy attacks the holder. */
  duelAtk: number;
  /** While two or more enemies attack the holder. */
  crowdAtk: number;
  crowdGuard: number;
  crowdSpeed: number;
  crowdDodge: number;
  /** Attack speed for a while after taking damage. */
  hurtSpeed: number;
  /** Mana each time damage is taken. */
  hurtMana: number;
  /** Attack speed, growing as health falls. */
  lowSpeed: number;
  /** ATK, shrinking as health falls. */
  highAtk: number;
  dodge: number;
  /** ATK for a while after a dodge. */
  dodgeAtk: number;
  /** ATK and attack speed for each enemy this item has defeated. */
  growth: number;
  physical: number;
  arts: number;
  /** Damage for each tile to the target past the first. */
  reach: number;
  attackMana: number;
  startMana: number;
  manaRegen: number;
  /** Fraction of max mana returned after the first ability. */
  refill: number;
  /** ATK gained each second since the last ability. */
  buildAtk: number;
  /** Attack speed for each ally next to the holder. */
  kinSpeed: number;
  /** Attack speed for every 10 gold held. */
  goldSpeed: number;
  /** Arts damage with every attack or heal, before power. */
  bolt: number;
  /** Healing from damage dealt. Healing past full health becomes damage. */
  leech: number;
  abilityDodges: number;
  /** ATK and attack speed, paid for with health every second. */
  fever: number;
  feverCost: number;
  /** Gold for each enemy defeated. */
  bounty: number;
  /** Healing given or received. */
  mending: number;
  /** Share of armor returned to attackers as Arts damage. */
  thorns: number;
  lateArmor: number;
  lateResist: number;
  blocks: number;
  /** Max health healed every second. */
  regen: number;
  /** Shield at the start, as a fraction of max health. */
  shield: number;
  /** Attack speed for the holder and allies next to it. */
  tideSpeed: number;
  // Effects on enemies.
  tideSlow: number;
  soften: number;
  artsTaken: number;
  physicalTaken: number;
};

/** These never add up. The strongest one counts. */
const SHARED = new Set<keyof Power>(["tideSpeed", "tideSlow", "soften", "artsTaken", "physicalTaken"]);

export type Holder = "tank" | "fighter" | "marksman" | "caster" | "carry" | "healer";

export const HOLDER_ROLES: Record<Holder, Role[]> = {
  tank: ["tank"],
  fighter: ["fighter", "assassin"],
  marksman: ["marksman"],
  caster: ["caster"],
  carry: ["fighter", "assassin", "marksman", "caster"],
  healer: ["healer", "support"],
};

export type Relic = {
  id: string;
  name: string;
  /** File name in the `rogueitem` folder of ArknightsResource. */
  icon: string;
  parts: [string, string];
  holder: Holder;
  power: Partial<Power>;
  text: string;
};

const percent = (value: number) => `${Math.round(value * 1000) / 10}%`;

const relic = (
  id: string,
  name: string,
  icon: string,
  parts: [string, string],
  holder: Holder,
  power: Partial<Power>,
  text: string,
): Relic => ({
  id,
  name,
  icon: `rogue_${icon}`,
  parts,
  holder,
  power,
  // {key} is a percentage and {#key} a plain number, so text and rules agree.
  text: text.replace(/\{(#?)(\w+)\}/g, (_, plain: string, key: string) => {
    const value = power[key as keyof Power]!;
    return plain ? String(value) : percent(value);
  }),
});

export const RELICS: Relic[] = [
  // Tank
  relic("spikes", "Hand of Spikes", "1_relic_p41", ["rock", "rock"], "tank", { thorns: 0.3 },
    "Each attack on the holder deals Arts damage back equal to {thorns} of its armor."),
  relic("pauldron", "Frost Buck's Pauldron", "3_relic_fight_16", ["rock", "polymer"], "tank",
    { crowdAtk: 0.4, crowdGuard: 0.4 },
    "While 2 or more enemies attack the holder, it has {crowdGuard} more ATK, armor and resistance."),
  relic("offspring", "Castle's Offspring", "1_relic_sp04", ["rock", "kohl"], "tank",
    { lateArmor: 35, lateResist: 25 },
    "After 8 seconds, gain {#lateArmor} armor and {#lateResist} resistance."),
  relic("finshell", "Finshell Shield", "3_relic_fight_13", ["rock", "device"], "tank", { blocks: 5 },
    "Completely blocks the first {#blocks} attacks or abilities that hit."),
  relic("wyrdmask", "Abyssal Wyrdmask", "1_relic_a03", ["polymer", "polymer"], "tank", { soften: 0.12 },
    "Enemies within 2 tiles deal {soften} less damage."),
  relic("hymnoi", "Intoxicated Hymnoi", "1_relic_n04", ["polymer", "kohl"], "tank", { regen: 0.02 },
    "Heals {regen} of max health every second."),
  relic("bedrock", "Bedrock", "2_relic_fight_40", ["kohl", "kohl"], "tank",
    { atk: 0.15, armor: 0.15, hp: 0.15 },
    "Gain {hp} ATK, armor and max health."),
  relic("woodplate", "Living Woodplate", "3_relic_fight_12", ["rod", "rock"], "tank", { shield: 0.25 },
    "Starts combat with a shield of {shield} max health."),
  relic("antiriot", "Standard Anti-Riot Instrument", "1_relic_a26", ["rod", "polymer"], "tank",
    { artsTaken: 0.15 },
    "Enemies within 2 tiles take {artsTaken} more Arts damage."),
  relic("unleashings", "Unleashings", "1_relic_q22", ["sugar", "rock"], "tank", { hurtMana: 3 },
    "Gains {#hurtMana} mana each time it takes damage."),
  // Fighter and assassin
  relic("blade", "Vieux Vanguard's Blade", "1_relic_a16", ["steel", "steel"], "fighter",
    { meleeAtk: 0.3, rangedAtk: 0.15 },
    "Gain {meleeAtk} ATK, or {rangedAtk} if the holder's range is above 2."),
  relic("ribbon", "Ribbon of Honor", "1_relic_q33", ["steel", "rock"], "fighter", { duelAtk: 0.6 },
    "While exactly one enemy attacks the holder, it has {duelAtk} more ATK."),
  relic("husk", "Frozen Husk", "3_relic_fight_4", ["bow", "rock"], "fighter", { hurtSpeed: 0.25 },
    "Gain {hurtSpeed} attack speed for 5 seconds after taking damage."),
  relic("glove", "Snow Doe's Glove", "3_relic_fight_17", ["bow", "polymer"], "fighter",
    { crowdSpeed: 0.3, crowdDodge: 0.25 },
    "While 2 or more enemies attack the holder, it has {crowdSpeed} more attack speed and dodges {crowdDodge} of attacks."),
  relic("agent", "Emergency Active Agent", "2_relic_fight_141", ["bow", "kohl"], "fighter", { lowSpeed: 0.5 },
    "Gain up to {lowSpeed} attack speed as health falls to 30%."),
  relic("kazimierz", "Glorious Kazimierz", "2_relic_fight_136", ["polymer", "device"], "fighter",
    { dodge: 0.15, dodgeAtk: 0.3 },
    "Dodges {dodge} of attacks. Each dodge gives {dodgeAtk} ATK for 6 seconds."),
  relic("branding", "Hand of Branding", "2_relic_fight_131", ["kohl", "device"], "fighter", { growth: 0.02 },
    "Each enemy the holder defeats adds {growth} ATK and attack speed for the rest of the match, up to 20 times."),
  // Marksman
  relic("avenger", "Avenger", "1_relic_a25", ["steel", "bow"], "marksman", { physical: 0.2 },
    "Deals {physical} more physical damage."),
  relic("bloodbath", "Bloodbath", "1_relic_p08", ["steel", "sugar"], "marksman", { attackMana: 4 },
    "Each attack restores {#attackMana} extra mana."),
  relic("scope", "Scout's Scope", "1_relic_n14", ["steel", "device"], "marksman", { reach: 0.07 },
    "Deals {reach} more damage for each tile to the target past the first."),
  relic("torch", "Inextinguishable Torch", "3_relic_fight_20", ["bow", "bow"], "marksman", { kinSpeed: 0.1 },
    "Gain {kinSpeed} attack speed for each ally next to the holder, up to 4."),
  relic("razor", "Rusted Razor", "1_relic_a23", ["bow", "device"], "marksman", { physicalTaken: 0.15 },
    "Enemies the holder hits take {physicalTaken} more physical damage from everyone for 4 seconds."),
  // Caster
  relic("lament", "Brilliant Lament", "1_relic_a28", ["rod", "rod"], "caster", { arts: 0.3 },
    "Deals {arts} more Arts damage."),
  relic("check", "Bank of Gaul Check", "1_relic_q12", ["rod", "sugar"], "caster", { startMana: 30 },
    "Starts combat with {#startMana} more mana."),
  relic("tulip", "Black Tulip", "2_relic_fight_107", ["rod", "device"], "caster", { buildAtk: 0.04 },
    "Gain {buildAtk} ATK every second, up to 10 times. Resets after the holder's ability."),
  relic("juice", "Ball Juice", "1_relic_q15", ["sugar", "sugar"], "caster", { manaRegen: 3 },
    "Gain {#manaRegen} more mana every second."),
  relic("devotion", "Devotion", "3_relic_fight_2", ["bow", "rod"], "caster", { bolt: 20 },
    "Every attack or healing ability also deals {#bolt} Arts damage, scaled by power, to a random enemy in range."),
  relic("clotheskaz", "Clotheskaz", "4_relic_fight_24", ["sugar", "device"], "caster", { refill: 0.6 },
    "Refills {refill} of max mana after the holder's first ability."),
  // Any carry
  relic("cane", "Nachzehrer's Cane", "1_relic_n12", ["steel", "rod"], "carry", { leech: 0.15 },
    "Heals for {leech} of damage dealt. Healing past full health hits the nearest enemy as Arts damage."),
  relic("brooch", "Royal Brooch", "1_relic_n09", ["steel", "polymer"], "carry", { abilityDodges: 2 },
    "Dodges the first {#abilityDodges} enemy abilities that would hit."),
  relic("paste", "Old George Nutritional Paste", "2_relic_fight_140", ["steel", "kohl"], "carry", { highAtk: 0.25 },
    "Gain up to {highAtk} ATK. The bonus shrinks as health falls."),
  relic("chalice", "Golden Chalice", "1_relic_q28", ["bow", "sugar"], "carry", { goldSpeed: 0.05 },
    "Gain {goldSpeed} attack speed for every 10 gold held when combat starts, up to 50 gold."),
  relic("night", "Peek into the Eternal Night", "3_relic_fight_6", ["rod", "kohl"], "carry",
    { fever: 0.2, feverCost: 0.015 },
    "Gain {fever} ATK and attack speed, but lose {feverCost} of max health every second. This never defeats the holder."),
  relic("snatcher", "Hand of Snatcher", "1_relic_p47", ["device", "device"], "carry", { bounty: 1 },
    "Each enemy the holder defeats gives {#bounty} gold, up to 3 times a round."),
  // Healer and support
  relic("feast", "Surging Feast", "1_relic_sp05", ["sugar", "kohl"], "healer", { mending: 0.3 },
    "Healing the holder gives or receives is {mending} stronger."),
  relic("pulse", "Pulse of the Ocean", "2_relic_fight_42", ["sugar", "polymer"], "healer",
    { tideSpeed: 0.12, tideSlow: 0.12 },
    "The holder and allies next to it attack {tideSpeed} faster. Enemies within 2 tiles attack {tideSlow} slower."),
];

const recipe = (a: string, b: string) => (a < b ? `${a}+${b}` : `${b}+${a}`);
const BY_RECIPE = new Map(RELICS.map((entry) => [recipe(...entry.parts), entry]));

export function relicFor(a: string, b: string): Relic {
  const found = BY_RECIPE.get(recipe(a, b));
  if (!found) throw new Error(`No relic combines ${a} and ${b}`);
  return found;
}

const NONE: Power = {
  atk: 0, meleeAtk: 0, rangedAtk: 0, hp: 0, armor: 0, duelAtk: 0, crowdAtk: 0, crowdGuard: 0, crowdSpeed: 0,
  crowdDodge: 0, hurtSpeed: 0, hurtMana: 0, lowSpeed: 0, highAtk: 0, dodge: 0, dodgeAtk: 0, growth: 0,
  physical: 0, arts: 0, reach: 0, attackMana: 0, startMana: 0, manaRegen: 0, refill: 0, buildAtk: 0,
  kinSpeed: 0, goldSpeed: 0, bolt: 0, leech: 0, abilityDodges: 0, fever: 0, feverCost: 0, bounty: 0,
  mending: 0, thorns: 0, lateArmor: 0, lateResist: 0, blocks: 0, regen: 0, shield: 0, tideSpeed: 0,
  tideSlow: 0, soften: 0, artsTaken: 0, physicalTaken: 0,
};

/** Copies add up, except effects shared with other units. */
export function sumPowers(powers: Partial<Power>[]): Power {
  const total = { ...NONE };
  for (const power of powers)
    for (const [key, value] of Object.entries(power) as [keyof Power, number][])
      total[key] = SHARED.has(key) ? Math.max(total[key], value) : total[key] + value;
  return total;
}
