// Blacksteel's power armor: one suit fights beside its units, with a share of their strength.
import type { Fighter } from "./combat.ts";
import { SUITS } from "./set.ts";
import { count, percent, seconds } from "./skills/kit.ts";
import type { TraitCode } from "./trait-kit.ts";

export const isSuit = ({ npc, defId }: Pick<Fighter, "npc" | "defId">): boolean => npc && SUITS.some(({ id }) => id === defId);

export const BLACKSTEEL: TraitCode = {
  name: "Blacksteel",
  text: "A Power Armor fights beside you. It has {share} of the [health] and [attack] of your Blacksteel units together.",
  numbers: {
    share: percent("Share of the units' health and attack", 20),
    targets: count("Enemies hit at once", 1),
    every: count("Attacks until it stuns", 0),
    stun: { ...seconds("Stun", 0), noun: ["second", "seconds"] },
  },
  // The suit has a share of what every other trait has given the units by then.
  turn: "last",
  begin(f, n) {
    // Whoever the Soul Furnace took lends it nothing.
    const crew = f.members.filter(({ alive }) => alive);
    if (!crew.length) return {};
    const together = (of: (one: Fighter) => number) => crew.reduce((sum, one) => sum + of(one), 0);
    const [part, each] = [n.share / 100, 1 / crew.length];
    const suit = f.join(SUITS[Math.min(f.level, SUITS.length) - 1].id, {
      hp: together(({ maxHp }) => maxHp) * part,
      attack: together(({ attack }) => attack) * part,
      armor: together(({ armor }) => armor) * each,
      resist: together(({ resist }) => resist) * each,
    });
    if (!suit) return {};
    const trial = f.augment("field-trial");
    if (trial) f.shield(suit, (suit.maxHp * trial.shield) / 100);
    return {
      hit(source, target, _, via) {
        if (source !== suit || via !== "attack") return;
        const others = f.foes().filter((foe) => foe !== target && f.far(suit, foe) <= suit.range).slice(0, n.targets - 1);
        const caught = [target, ...others];
        for (const foe of others) f.hurt(suit, foe, suit.attack, "physical");
        if (n.every && suit.attacks % n.every === 0) for (const foe of caught) f.stun(foe, n.stun);
      },
    };
  },
};
