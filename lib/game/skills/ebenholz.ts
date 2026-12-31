// The skill of Ebenholz, who belongs to no origin.
import { ARTS, power, type Skill } from "./kit.ts";

/** Seconds between two notes. */
const BETWEEN = 0.12;

export const EBENHOLZ: Record<string, Skill> = {
  desolateechoes: {
    text: "Hurls a bolt at the target for {damage} arts damage, then one for each stored note at a random enemy in range, for {note} arts damage each.",
    numbers: { damage: power("Damage", 210), note: power("Damage of each note", 66) },
    // Notes that come while he winds up wait for his next ability.
    open: ({ self }) => void (self.scored = self.notes),
    hit(f, n, _, last) {
      const { self, target } = f;
      if (target) f.blow(target, f.pow(n.damage), ARTS);
      if (!last) return;
      const { scored } = self;
      self.notes -= scored;
      for (let note = 1; note <= scored; note++)
        f.after(note * BETWEEN, () => {
          const foe = self.alive ? f.pick(f.foes(self.range)) : undefined;
          if (foe) f.blow(foe, f.pow(n.note), { ...ARTS, burst: true });
        });
    },
  },
};
