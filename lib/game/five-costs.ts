// The traits that only one of the dearest units has. Each is active as soon as its unit is fielded. What
// helps the whole team lasts for the whole fight, also once that unit has fallen. Wang's is in stones.ts.
import { STEP, type Fighter } from "./combat.ts";
import { count, percent } from "./skills/kit.ts";
import type { TraitCode } from "./trait-kit.ts";

/** Whether someone uses an ability. One that never ends goes on until its user falls. */
const performs = (one: Fighter) => one.alive && (one.using !== null || one.buffs.has("endless"));

export const FIVE_COSTS: Record<string, TraitCode> = {
  medic: {
    name: "Medic",
    text: "Whenever Reed attacks, the {allies} most injured allies heal {heal} of their missing [health]. Whoever she has healed burns and wounds enemies with attacks and abilities: 1% max [health] a second and 33% less healing for 5 seconds.",
    numbers: { allies: count("Allies healed", 3), heal: percent("Healing of missing health", 2) },
    begin(f, n) {
      const lit = new Set<Fighter>();
      const share = (one: Fighter) => one.hp / one.maxHp;
      return {
        attacked(source) {
          if (!f.members.includes(source)) return;
          const injured = f.allies().filter((one) => one.hp < one.maxHp).sort((a, b) => share(a) - share(b));
          for (const ally of injured.slice(0, n.allies)) {
            lit.add(ally);
            f.heal(source, ally, ((ally.maxHp - ally.hp) * n.heal) / 100);
          }
        },
        hit: (source, target) => void (lit.has(source) && f.burn(source, target)),
      };
    },
  },
  seaborn: {
    name: "Seaborn",
    text: "When Gladiia uses her ability, she has a {gold} chance to find 1 gold and a {module} chance to find a random Mark I module.",
    numbers: { gold: percent("Chance of gold", 7), module: percent("Chance of a module", 2) },
    byStar: true,
    begin(f, n) {
      const [best] = [...f.members].sort((a, b) => b.star - a.star);
      return {
        used(who) {
          if (who !== best) return;
          if (f.chance(n.gold / 100)) f.find(who, "gold");
          if (f.chance(n.module / 100)) f.find(who, "module");
        },
      };
    },
  },
  pathfinder: {
    name: "Pathfinder",
    text: "Your team takes {cut} less physical and arts damage.",
    numbers: { cut: percent("Less physical and arts damage", 7) },
    byStar: true,
    begin(f, n) {
      f.boon("pathfinder", "guard");
      return { less: (_target, _source, type) => (type === "true" ? 0 : n.cut / 100) };
    },
  },
  movement: {
    name: "Reunion",
    text: "While Talulah's ability is active, your team deals {amp} more damage. While it is not, your team takes {guard} less.",
    numbers: { amp: percent("Damage Amp", 7), guard: percent("Durability", 7) },
    begin(f, n) {
      const active = () => f.members.some(performs);
      const tell = () => f.boon("movement", active() ? "amp" : "guard");
      tell();
      return { every: STEP, tick: tell, more: () => (active() ? n.amp / 100 : 0), less: () => (active() ? 0 : n.guard / 100) };
    },
  },
  tenebrous: {
    name: "Tenebrous Knight",
    text: "If Młynar and a single enemy are the only units left, he wins the round.",
    numbers: {},
    begin: (f) => ({
      every: STEP,
      tick() {
        const [[knight, ...friends], [last, ...others]] = [f.allies(), f.foes()];
        if (!knight || !last || friends.length || others.length || !f.members.includes(knight)) return;
        // Against another of him there is no such end.
        if (last.traits.includes("tenebrous")) return;
        f.show(knight, last);
        // Whatever its fall sets off cannot take the round from him.
        f.buff(knight, "victor", { immune: true }, STEP);
        f.end(last, knight);
      },
    }),
  },
};
