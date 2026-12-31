// What each class does in a fight. A trait in the set names one of these and gives its
// numbers for each level. Origins are in origins.ts.
import type { Fighter } from "./combat.ts";
import { COMMAND_LINK } from "./command.ts";
import { ECHOES } from "./echoes.ts";
import { FIVE_COSTS } from "./five-costs.ts";
import { tierOf } from "./items.ts";
import { ORIGIN_CODE } from "./origins.ts";
import { AID_PRICE, SP_PER_ROUND } from "./rules.ts";
import { unitDef } from "./set.ts";
import { count as points, percent, seconds } from "./skills/kit.ts";
import { BOARDMASTER } from "./stones.ts";
import { health, holds, type TraitCode } from "./trait-kit.ts";

/** Below this share of health, five Supporters finish an enemy off. */
const EXECUTE = 0.1;
/** Seconds into a fight at which what a team begins with is shown, once everyone is on the move. */
const MUSTER = 0.3;

export const TRAIT_CODE: Record<string, TraitCode> = {
  bonus: {
    name: "Stat bonus",
    text: "Members gain {attack} [attack] and [power].",
    numbers: {
      attack: percent("Attack and power", 10),
      speed: percent("Attack speed", 0),
      health: percent("Max health", 0),
      armor: points("Armor", 0),
      resist: points("Resistance", 0),
      team: percent("Share for the rest of the team", 0),
    },
    apply(unit, member, n) {
      const part = member ? 1 : n.team / 100;
      if (!part) return;
      const { base } = unit;
      base.attackBonus += (n.attack / 100) * part;
      base.powerBonus += (n.attack / 100) * part;
      base.speedBonus += (n.speed / 100) * part;
      base.armor += n.armor * part;
      base.resist += n.resist * part;
      health(unit, n.health * part);
    },
  },
  marksman: {
    name: "Marksman",
    text: "Marksmen gain {attack} [attack] and deal {tanks} more damage to tanks.",
    numbers: { attack: percent("Attack damage", 10), tanks: percent("Damage to tanks", 20) },
    apply(unit, member, n) {
      if (!member) return;
      unit.base.attack *= 1 + n.attack / 100;
      unit.tankBonus += n.tanks / 100;
    },
  },
  swiftstriker: {
    name: "Swiftstriker",
    text: "Swiftstrikers gain {speed} [speed].",
    numbers: { speed: percent("Attack speed", 15) },
    apply(unit, member, n) {
      if (member) unit.base.speedBonus += n.speed / 100;
    },
  },
  vanguard: {
    name: "Vanguard",
    text: "Your units gain a {shield} max [health] shield below half health. Vanguards gain double.",
    numbers: { shield: percent("Shield from max health", 5) },
    apply(unit, member, n) {
      unit.rescue += (n.shield / 100) * (member ? 2 : 1);
    },
  },
  protector: {
    name: "Protector",
    text: "Your units gain {team} [armor] and [resist]. Protectors gain {guard} instead.",
    numbers: { team: points("For the team", 8), guard: points("For Protectors", 20) },
    apply(unit, member, n) {
      unit.base.armor += member ? n.guard : n.team;
      unit.base.resist += member ? n.guard : n.team;
    },
  },
  brawler: {
    name: "Brawler",
    text: "Your units gain {team} max [health]. Brawlers gain {health} instead.",
    numbers: { team: percent("For the team", 5), health: percent("For Brawlers", 15) },
    apply(unit, member, n) {
      health(unit, member ? n.health : n.team);
    },
  },
  swordmaster: {
    name: "Swordmaster",
    text: "Swordmasters' attacks strike twice at {efficiency} effectiveness.",
    numbers: { efficiency: percent("Strength of each strike", 60), dmg: percent("Extra true damage", 0) },
    apply(unit, member, n) {
      if (member) unit.twin = n.efficiency / 100;
    },
    begin: (f, n) => ({
      hit(source, target, dealt, via) {
        if (n.dmg && via === "attack" && target.alive && f.members.includes(source)) f.hurt(source, target, (dealt * n.dmg) / 100, "true");
      },
    }),
  },
  ambusher: {
    name: "Ambusher",
    text: "Your strongest {count} Ambushers cannot be targeted while at least {allies} other allies stand. Ambushers deal {damage} more damage for the first {seconds} seconds.",
    numbers: { count: points("Who cannot be targeted", 1), allies: points("Other allies needed", 2), damage: percent("Damage as the fight begins", 20), seconds: seconds("Seconds it lasts", 6) },
    begin(f, n) {
      const modules = ({ items }: Fighter) => items.reduce((sum, item) => sum + (tierOf(item) ?? 0), 0);
      const unseen = [...f.members].sort((a, b) => b.star - a.star || unitDef(b.defId).cost - unitDef(a.defId).cost || modules(b) - modules(a)).slice(0, n.count);
      const guarded = () => f.allies().filter((one) => !f.members.includes(one)).length >= n.allies;
      if (guarded()) for (const one of unseen) f.buff(one, "ambush", { hidden: true }, Infinity);
      let sudden = true;
      f.after(n.seconds, () => (sudden = false));
      return {
        more: (source) => (sudden && f.members.includes(source) ? n.damage / 100 : 0),
        fell() {
          if (!guarded()) for (const one of unseen) f.buff(one, "ambush", {}, 0);
        },
      };
    },
  },
  bombardier: {
    name: "Bombardier",
    text: "Bombardiers' skills deal additional damage in a 1-tile radius at {effectiveness} effectiveness.",
    numbers: { effectiveness: percent("Strength of the splash", 20) },
    apply(unit, member, n) {
      if (member) unit.splash += n.effectiveness / 100;
    },
  },
  caster: {
    name: "Caster",
    text: "Your units gain {team} [power]. Casters gain {power} instead.",
    numbers: { team: percent("For the team", 10), power: percent("For Casters", 25) },
    apply(unit, member, n) {
      const gain = (member ? n.power : n.team) / 100;
      unit.base.powerBonus += gain;
      if (unit.artful) unit.base.attackBonus += gain;
    },
  },
  ritualist: {
    name: "Ritualist",
    text: "Your units gain {sp} [sp] each second. Ritualists gain double.",
    numbers: { sp: points("SP each second", 1) },
    apply(unit, member, n) {
      unit.spRegen += n.sp * (member ? 2 : 1);
    },
  },
  supporter: {
    name: "Supporter",
    text: "Supporters grant an equippable buff. The unit holding the buff gains {percent} [attack] and [power].",
    numbers: { percent: percent("Attack and power", 25), sp: points("Starting SP", 0) },
    apply(unit, _, n) {
      if (!holds(unit, "aid")) return;
      unit.base.attackBonus += n.percent / 100;
      unit.base.powerBonus += n.percent / 100;
      // As with modules, a skill is never ready from the start.
      if (unit.magazine) unit.rounds = Math.min(unit.magazine, unit.rounds + n.sp / SP_PER_ROUND);
      else unit.sp = Math.max(unit.sp, Math.min(unit.maxSp - 10, unit.sp + n.sp));
    },
    begin(f) {
      const felled = new Map<Fighter, number>();
      f.after(MUSTER, () => f.allies().forEach((one) => holds(one, "aid") && f.stir(one, "aided")));
      return {
        hit(source, target) {
          if (f.level < 4 || !holds(source, "aid") || !target.alive || target.hp >= target.maxHp * EXECUTE) return;
          f.stir(target, "finished", source);
          f.end(target, source);
        },
        fell(_, by) {
          const buff = f.level >= 3 && f.allies().includes(by) && by.items.find(({ parts }) => parts[0] === "aid");
          if (!buff) return;
          felled.set(by, (felled.get(by) ?? 0) + 1);
          // It remembers what was left over from earlier fights.
          if (((buff.defeats ?? 0) + felled.get(by)!) % AID_PRICE === 0) f.gold(1, by);
        },
      };
    },
  },
  forms: {
    name: "Forms",
    // The match asks for the form and gives it. In a fight it is a unit like any other.
    text: "When Amiya is fielded, choose her form: Caster, Swiftstriker or Supporter. Each has its own trait and skill.",
    numbers: {},
  },
  ...FIVE_COSTS,
  command: COMMAND_LINK,
  boardmaster: BOARDMASTER,
  echoes: ECHOES,
  tactician: {
    name: "Tactician",
    text: "Your units in the front two rows start with a {shield} shield. The others deal {damage} more damage. Tacticians gain double.",
    numbers: { shield: points("Shield", 100), damage: percent("More damage", 5) },
    apply(unit, member, n) {
      const part = member ? 2 : 1;
      if (unit.front) unit.shield += n.shield * part;
      else unit.amp += (n.damage / 100) * part;
    },
    begin(f) {
      f.after(MUSTER, () => f.allies().forEach((one) => !one.npc && f.stir(one, one.front ? "shielded" : "armed")));
      return {};
    },
  },
  ...ORIGIN_CODE,
};
