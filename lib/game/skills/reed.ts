// The skills of Reed, who belongs to no origin.
import type { Fighter } from "../combat.ts";
import { ARTS, beside, count, power, seconds, type Field, type Skill } from "./kit.ts";

/** Whom each Reed has set alight. */
const alight = new WeakMap<Fighter, Set<Fighter>>();
const BEAT = 0.5;

function ignite(f: Field, foe: Fighter): void {
  const left = f.left(f.self, "ember");
  const burning = alight.get(f.self);
  if (!burning || left <= 0 || burning.has(foe)) return;
  burning.add(foe);
  f.glow(foe, left);
}

export const REED: Record<string, Skill> = {
  witherandthrive: {
    text: "Gives {balls} fireballs to each of the {targets} allies with the most [attack]. Every {every}, each ally sends one at the nearest enemy for {damage} arts damage.",
    numbers: { balls: count("Fireballs each", 3), targets: count("Allies", 2), every: seconds("Between fireballs", 1), damage: power("Damage", 70) },
    hit(f, n) {
      const allies = f.allies().sort((a, b) => b.attack - a.attack).slice(0, n.targets);
      for (const ally of allies) {
        f.glow(ally, n.balls * n.every);
        for (let ball = 1; ball <= n.balls; ball++)
          f.after(ball * n.every, () => {
            const [foe] = ally.alive ? f.foes(undefined, ally) : [];
            if (foe) f.blow(foe, f.pow(n.damage), { ...ARTS, from: ally });
          });
      }
    },
  },
  emberoflife: {
    text: "For {time}, attacks strike {targets} enemies for {damage} arts damage each and set them alight for as long. Burning enemies take {burn} arts damage each second. One who falls explodes for {blast} arts damage and sets everyone within 1 tile alight.",
    numbers: { time: seconds("Lasts", 6), targets: count("Enemies", 2), damage: power("Damage", 70), burn: power("Burn each second", 25), blast: power("Explosion", 60) },
    open(f, n) {
      const burning = new Set<Fighter>();
      alight.set(f.self, burning);
      f.buff(f.self, "ember", {}, n.time + BEAT);
      for (let beat = 1; beat * BEAT <= n.time; beat++)
        f.after(beat * BEAT, () => {
          if (!f.self.alive) return;
          for (const foe of [...burning]) {
            if (foe.alive) f.blow(foe, f.pow(n.burn) * BEAT, { type: "arts", quiet: true });
            if (foe.alive) continue;
            burning.delete(foe);
            for (const near of f.foes(1, foe)) {
              f.blow(near, f.pow(n.blast), { type: "arts", burst: true });
              ignite(f, near);
            }
          }
        });
    },
    stance: (n) => ({ time: n.time }),
    attack(f, n, target) {
      for (const foe of beside(f, target).slice(0, n.targets)) f.blow(foe, f.pow(n.damage), { ...ARTS, struck: (hit) => ignite(f, hit) });
    },
  },
};
