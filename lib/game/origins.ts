// What each origin does in a fight. Karlan and Yan work between fights: see game.ts.
import { BLACKSTEEL } from "./blacksteel.ts";
import type { Fighter } from "./combat.ts";
import { BOARD_SIZE, COLS } from "./hex.ts";
import { traitsOf } from "./items.ts";
import { KAZDEL } from "./kazdel.ts";
import { beginBoss } from "./mob-boss.ts";
import { SUI, TRAIT_BY_ID } from "./set.ts";
import { count, percent, seconds } from "./skills/kit.ts";
import { health, holds, type TraitCode, type TraitField } from "./trait-kit.ts";

const FOREVER = Infinity;
/** How long a burn lasts, in seconds. It hurts once each second. */
const BURN = 3;
/** How long Sui's first rush fades for, in seconds. */
const RUSH = 8;
/** What Sui's Garden heals of missing health, and how often in seconds. */
const GARDEN = { heal: 0.05, every: 4 };

function burn(f: TraitField, source: Fighter, target: Fighter, total: number): void {
  target.scorched = BURN;
  for (let second = 1; second <= BURN; second++) f.after(second, () => f.hurt(source, target, total / BURN, "arts"));
}

/** The tile that Shu plants: the one behind it, or beside it in the last row. */
export const plot = (tile: number) => (tile + COLS < BOARD_SIZE ? tile + COLS : tile % COLS ? tile - 1 : tile + 1);

export const ORIGIN_CODE: Record<string, TraitCode> = {
  ursus: {
    name: "Ursus",
    text: "The enemy with the highest max [health] becomes the Despot, and your team deals {more} more damage to it.",
    numbers: {
      more: percent("Damage to the Despot", 20),
      burn: percent("Burn from attack", 0),
      sp: count("SP reave, in percent", 0),
      multiplier: count("Infamy multiplier", 1),
      survive: percent("Health each returns with, once", 0),
    },
    begin(f, n) {
      let despot: Fighter | undefined;
      let blows = 0;
      const risen = new Set<Fighter>();
      const owed = f.augment("blood-debt")?.infamy ?? 0;
      const crown = () => {
        [despot] = f.foes().sort((a, b) => b.maxHp - a.maxHp);
        if (!despot) return;
        f.mark(despot, { level: f.level, more: n.more / 100 });
        despot.maxSp *= 1 + n.sp / 100;
        if (despot.maxSp) despot.reaved = (1 + despot.reaved) * (1 + n.sp / 100) - 1;
      };
      // A moment in, once everyone stands who joins as the fight begins.
      f.after(0.05, crown);
      return {
        more: (_, target) => (target === despot ? n.more / 100 : 0),
        hit(source, target) {
          if (!n.burn || target !== despot || !f.members.includes(source)) return;
          if (++blows % 3 === 0) burn(f, source, target, (source.attack * n.burn) / 100);
        },
        fell(who) {
          if (who !== despot) return;
          f.mark(who, null);
          f.infamy(n.multiplier + owed);
          crown();
        },
        saves(who) {
          if (!n.survive || risen.has(who) || !f.members.includes(who)) return 0;
          risen.add(who);
          return n.survive / 100;
        },
      };
    },
  },
  kazdel: KAZDEL,
  blacksteel: BLACKSTEEL,
  rhodes: {
    name: "Rhodes Island",
    text: "Under One Roof: your team gains {each} max [health] and deals {each} more damage for each different origin on it.",
    numbers: { each: percent("For each origin", 1) },
    begin(f, n) {
      const team = f.allies().filter(({ npc }) => !npc);
      const traits = new Set(f.team.flatMap(({ defId, items }) => traitsOf(defId, items)));
      const different = (kind: "origin" | "class") => [...traits].filter((id) => TRAIT_BY_ID.get(id)?.kind === kind).length;
      const crew = f.augment("landship-crew");
      const under = different("origin") + (crew ? (different("class") * crew.share) / 100 : 0);
      for (const one of team) {
        health(one, n.each * under);
        one.amp += (n.each * under) / 100;
      }
      return {};
    },
  },
  sui: {
    name: "Sui",
    text: "Sui units gain {more} [attack], [power] and max [health].",
    stars: true,
    numbers: {
      more: percent("Attack, power and max health", 12),
      share: percent("Shared by the fallen", 0),
      shield: percent("Shield from max health", 0),
      AS: percent("Attack speed at the start", 0),
      stats: percent("Shared by the fallen, raised", 0),
      percent: percent("Boost to all of the above", 0),
      seconds: seconds("The Garden opens after", 0),
      ratio: percent("Attack and power in the Garden", 0),
      hp: percent("Max health in the Garden", 0),
      body: percent("The beast's health from theirs", 0),
      claws: percent("The beast's attack from theirs", 0),
    },
    apply(unit, member, n) {
      if (!member) return;
      const more = n.more * (1 + n.percent / 100);
      unit.base.attackBonus += more / 100;
      unit.base.powerBonus += more / 100;
      health(unit, more);
    },
    begin(f, n) {
      const boost = 1 + n.percent / 100;
      const standing = () => f.members.filter(({ alive }) => alive);
      const total = (of: (one: Fighter) => number) => f.members.reduce((sum, one) => sum + of(one), 0);
      if (n.body) {
        const beast = f.join(SUI.id, {
          hp: (total((one) => one.maxHp) * n.body) / 100, attack: (total((one) => one.attack) * n.claws) / 100,
          armor: total((one) => one.armor) / f.members.length, resist: total((one) => one.resist) / f.members.length,
        });
        if (beast) beast.splash = 0.5;
      }
      if (n.shield) for (const one of f.members) f.shield(one, (one.maxHp * n.shield * boost) / 100);
      const rush = (left: number) => {
        for (const one of standing()) f.buff(one, "rush", { speed: ((n.AS * boost) / 100) * (left / RUSH) }, 1.05);
        if (left > 1) f.after(1, () => rush(left - 1));
      };
      if (n.AS) rush(RUSH);
      const tend = () => {
        for (const one of standing()) f.heal(one, one, (one.maxHp - one.hp) * GARDEN.heal);
        f.after(GARDEN.every, tend);
      };
      if (n.seconds)
        f.after(n.seconds, () => {
          f.garden();
          for (const one of standing()) f.buff(one, "garden", { atk: n.ratio / 100, hp: n.hp / 100 }, FOREVER);
          f.after(GARDEN.every, tend);
        });
      const left = ((n.stats || n.share) * boost) / 100;
      return {
        cover(target, dealt, source) {
          if (!n.shield || !f.members.includes(target)) return 0;
          let rest = dealt;
          for (const one of standing().sort((a, b) => b.shield - a.shield)) {
            if (one === target) continue;
            const taken = f.absorb(one, rest, source);
            one.blocked += taken;
            rest -= taken;
          }
          return dealt - rest;
        },
        fell(who) {
          const heirs = standing();
          if (!left || !heirs.length || !f.members.includes(who)) return;
          for (const { base } of heirs) {
            // What it leaves is not raised again by what its heirs have.
            base.attack += (who.attack * left) / heirs.length / (1 + base.attackBonus);
            base.power += (who.power * left) / heirs.length / (1 + base.powerBonus);
          }
          for (const heir of heirs) f.stir(heir, "inherits", who);
        },
      };
    },
  },
  laterano: {
    name: "Laterano",
    text: "Gain {marks} Marks of Empathy. Tanks who hold one gain {guard} [armor] and [resist], everyone else {might} [attack] and [power]. These double as tanks take damage and the others deal it.",
    numbers: {
      marks: count("Marks of Empathy", 2),
      guard: count("Armor and resistance for tanks", 15),
      might: percent("Attack and power for others", 12),
    },
    begin(f, n) {
      const holders = f.allies().filter((one) => f.level >= 5 || holds(one, "empathy"));
      const tank = (one: Fighter) => one.role === "tank";
      let [deeds, given, heroic] = [0, 0, false];
      /** Hands out whatever the holders' deeds have added. */
      const raise = () => {
        const grown = Math.min(1, deeds / Math.max(1, holders.length));
        const now = (1 + grown) * (heroic ? 2 : 1);
        for (const one of holders) {
          if (one.alive && grown === 1 && one.empathy && one.empathy.grown < 1) f.stir(one, "kindled");
          one.empathy = { grown, heroic };
          const { base } = one;
          if (tank(one)) {
            base.armor += n.guard * (now - given);
            base.resist += n.guard * (now - given);
          } else {
            base.attackBonus += (n.might / 100) * (now - given);
            base.powerBonus += (n.might / 100) * (now - given);
          }
        }
        given = now;
      };
      raise();
      return {
        every: 0.5,
        tick: raise,
        struck(target, _, dealt) {
          if (tank(target) && holders.includes(target)) deeds += dealt / target.maxHp;
        },
        hit(source, target, dealt) {
          if (!tank(source) && holders.includes(source)) deeds += dealt / target.maxHp;
        },
        fell(who) {
          if (heroic || f.level < 4 || !holders.includes(who)) return;
          heroic = true;
          raise();
          for (const one of holders) if (one.alive) f.stir(one, "heroic", who);
        },
      };
    },
  },
  yan: {
    name: "Yan",
    text: "Gain {lmd} LMD after every player combat. Yan takedowns grant {kill} LMD, which can be spent in the Lungmen shop.",
    numbers: { lmd: count("LMD for a combat", 3), kill: count("LMD for a takedown", 1) },
  },
  kazimierz: {
    name: "Kazimierz",
    text: "Gain {glory} [glory] for every death in player combats. The abilities of Kazimierz units grow with [glory], each in its own way.",
    numbers: { glory: count("Glory for a death", 1), additional: count("Glory for a win with only knights left", 0) },
    apply(unit, member) {
      if (member) unit.renown = unit.glory;
    },
  },
  siracusa: {
    name: "Siracusa",
    text: "Gain a Kingpin that makes the Siracusa unit holding it the Mob Boss. Siracusa units gain {hp} max [health] and deal {dmg} more damage.",
    numbers: {
      hp: percent("Max health", 10),
      dmg: percent("Damage", 10),
      kingpins: count("Kingpins", 1),
      focus: percent("Mob Boss: damage for each ally on its target", 0),
      percent: percent("Stronger Kingpin", 0),
    },
    apply(unit, member, n) {
      if (!member) return;
      health(unit, n.hp);
      unit.amp += n.dmg / 100;
    },
    begin(f, n) {
      const bosses = f.members.filter((one) => holds(one, "kingpin"));
      const each = (n.focus / 100) * (1 + n.percent / 100);
      return [
        {
          more: (source, target) =>
            each && bosses.includes(source) ? each * f.allies().filter((one) => one !== source && one.target === target.id).length : 0,
        },
        ...bosses.flatMap((one) => beginBoss(f, one, n.percent)),
      ];
    },
  },
  abyssal: {
    name: "Abyssal Hunters",
    text: "Choose a Hunter's Tool. Anyone can hold it.",
    numbers: {
      tools: count("Tools", 1),
      harpoon: percent("Scourge of the Deep: more damage", 20),
      anchor: percent("Abyssal Anchor: healing, attack and power", 20),
      saw: seconds("Infected Saw: alive for", 5),
      staff: percent("Staff of the Corrupting Heart: more damage", 20),
    },
    begin(f, n) {
      const with_ = (item: string) => f.allies().filter((one) => holds(one, item));
      const [scourge, anchor, saw, staff] = ["scourge", "anchor", "saw", "staff"].map(with_);
      const prizes = new Map<Fighter, number>();
      const sawn = new Set<Fighter>();
      for (const one of scourge) f.buff(one, "scourge", { range: 1 }, FOREVER);
      return {
        more: (source) => (scourge.includes(source) ? n.harpoon / 100 : 0),
        hit(source, target, dealt, _, type) {
          if (type === "arts" && staff.includes(source)) burn(f, source, target, (dealt * n.staff) / 100);
        },
        fell(_, by) {
          if (!by.alive || !anchor.includes(by)) return;
          const won = (prizes.get(by) ?? 0) + 1;
          prizes.set(by, won);
          f.buff(by, "anchor", { atk: (n.anchor / 100) * won }, FOREVER);
          f.heal(by, by, (by.maxHp * n.anchor) / 100);
        },
        saves(who, by) {
          if (!saw.includes(who) || sawn.has(who)) return 0;
          sawn.add(who);
          f.buff(who, "saw", { undying: true }, n.saw + 1);
          f.after(n.saw, () => f.end(who, by));
          return 1 / who.maxHp;
        },
      };
    },
  },
  karlan: {
    name: "Karlan",
    text: "Collect {loss} Silver Shards when you lose to a player and {takedown} for each enemy your Karlan units defeat. At each milestone, cash out or double down.",
    numbers: { loss: count("Shards for a loss", 6), takedown: count("Shards for a takedown", 1) },
  },
  farmer: {
    name: "Farmer",
    text: "Shu plants the tile behind her. Whoever starts the fight there heals {heal} of its max [health] every 2 seconds.",
    numbers: { heal: percent("Healing from max health", 2) },
    begin(f, n) {
      const [farmer] = f.members;
      // She may have been sacrificed.
      if (!farmer) return {};
      const guest = f.allies().find(({ tile, npc }) => !npc && tile === plot(farmer.tile));
      return guest ? { every: 2, tick: () => f.heal(farmer, guest, (guest.maxHp * n.heal) / 100) } : {};
    },
  },
};
