// Amiya's skills, one for each of her forms.
import type { Fighter } from "../combat.ts";
import { ROWS } from "../hex.ts";
import { ARTS, attack, beside, count, percent, power, seconds, share, type Field, type Skill } from "./kit.ts";

/** Seconds from one row that shatters to the next. */
const ROW_PAUSE = 0.5;
/** How often broken ground hurts, in seconds. */
const BEAT = 0.5;

/** How far she reaches while no one can see her. */
const UNSEEN_REACH = 3;
/** Each slash hides her for a moment more, so she is soon seen again if a stun cuts it short. */
const vanish = (f: Field) => f.buff(f.self, "unseen", { hidden: true }, 0.6);
const weakest = (foes: Fighter[]) => [...foes].sort((a, b) => a.hp + a.shield - (b.hp + b.shield))[0];

export const AMIYA: Record<string, Skill> = {
  premonition: {
    text: "Stops attacking, and shatters the battlefield row by row, from the edge on her side to the far one. Each row deals {damage} arts damage to every enemy on it as it breaks. It stays broken for {time}, dealing {burn} arts damage each second to enemies there.",
    numbers: { damage: power("Damage", 126), burn: power("Broken ground each second", 38), time: seconds("Stays broken", 4) },
    hold: () => ROWS * ROW_PAUSE,
    every: () => ROW_PAUSE,
    open(f) {
      f.glow(f.self, 1 + ROWS * ROW_PAUSE);
    },
    tick(f, n, row) {
      f.shatter(row, n.time);
      for (const foe of f.on(row)) f.blow(foe, f.pow(n.damage), { type: "arts" });
      for (let beat = 1; beat <= n.time / BEAT; beat++)
        f.after(beat * BEAT, () => {
          for (const foe of f.on(row)) f.blow(foe, f.pow(n.burn) * BEAT, { type: "arts", quiet: true });
        });
    },
  },
  yingxiao: {
    text: "Vanishes, so enemies turn to someone else, and slashes the weakest enemy within 3 tiles ten times for {damage} arts damage each. The last slash deals double as true damage.",
    numbers: { damage: attack("Damage of each slash", 100) },
    hits: 10,
    open: vanish,
    hit(f, n, _, last) {
      vanish(f);
      const foe = weakest(f.foes(UNSEEN_REACH)) ?? f.target;
      if (foe) f.blow(foe, f.atk(n.damage) * (last ? 2 : 1), last ? { type: "true", burst: true } : { type: "arts" });
    },
  },
  visionofmercy: {
    text: "Deals {damage} arts damage to every enemy in range and slows their attacks by {slow} [speed] for {time}. Meanwhile, attacks strike {targets} enemies at once for {shot} true damage each.",
    numbers: {
      damage: power("Damage", 200), slow: percent("Slow", 40), time: seconds("Lasts", 6), targets: count("Enemies", 2), shot: power("Attack damage", 110),
    },
    hit(f, n) {
      f.glow(f.self, n.time);
      for (const foe of f.foes(f.self.range))
        f.blow(foe, f.pow(n.damage), { type: "arts", burst: true, struck: (hit) => {
          f.buff(hit, "mercy", { speed: -share(n.slow) }, n.time);
          f.glow(hit, n.time);
        } });
    },
    stance: (n) => ({ time: n.time }),
    attack(f, n, target) {
      for (const foe of beside(f, target).slice(0, n.targets)) f.blow(foe, f.pow(n.shot), { ...ARTS, type: "true" });
    },
  },
};
