// Command Link: what Kal'tsit and Mon3tr do for each other. Their abilities are in skills/command.ts.
import type { Fighter } from "./combat.ts";
import { percent, seconds } from "./skills/kit.ts";
import type { TraitCode } from "./trait-kit.ts";

export const COMMAND_LINK: TraitCode = {
  name: "Command Link",
  text: "Whenever Kal'tsit uses her ability, Mon3tr gains {guard} [armor] and [resist] for {time}. The first time Mon3tr falls, she deals {burst} of her max [health] as true damage within 1 tile and stuns for {stun}. If Kal'tsit stands {wait} later, Mon3tr returns with {health} of her [health].",
  numbers: {
    guard: percent("Armor and resistance", 80), time: seconds("Time", 6), burst: percent("Burst from max health", 25),
    stun: seconds("Stun", 2), wait: seconds("Until she returns", 2), health: percent("Health she returns with", 80),
  },
  begin(f, n) {
    const standing = (id: string) => f.members.filter((one) => one.defId === id && one.alive);
    /** Those who have broken, which happens once, and those of them who are seen lying, as they may still return. */
    const [broken, waiting] = [new Set<Fighter>(), new Set<Fighter>()];
    return {
      used(who) {
        if (who.defId !== "kaltsit") return;
        for (const claw of standing("mon3tr")) f.buff(claw, "fortified", { armor: n.guard / 100, resist: n.guard / 100 }, n.time);
      },
      fell(who) {
        if (who.defId === "kaltsit" && !standing("kaltsit").length) {
          for (const claw of waiting) f.lie(claw, 0);
          waiting.clear();
        }
        if (who.defId !== "mon3tr" || !f.members.includes(who) || broken.has(who)) return;
        // Before the burst, which may set off another one beside it.
        broken.add(who);
        for (const foe of f.foes().filter((one) => f.far(one, who) <= 1)) {
          f.show(who, foe);
          f.hurt(who, foe, (who.maxHp * n.burst) / 100, "true");
          f.stun(foe, n.stun);
        }
        if (standing("kaltsit").length) {
          waiting.add(who);
          f.lie(who, n.wait);
        }
        f.after(n.wait, () => {
          waiting.delete(who);
          if (standing("kaltsit").length) f.raise(who, n.health / 100);
        });
      },
    };
  },
};
