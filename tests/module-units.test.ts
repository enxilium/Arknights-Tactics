// Modules on the units of the real set.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Fight } from "../lib/game/combat.ts";
import { MODULES } from "../lib/game/modules.ts";
import { ALL_UNITS } from "../lib/game/set.ts";
import { unit } from "./stage.ts";

test("a unit without SP takes modules that are about SP", () => {
  for (const id of ["exusiai-covenant", "wisadel"].filter((one) => ALL_UNITS.some((unit) => unit.id === one)))
    for (const worn of ["loop-capacitor", "final-aria", "meltdown-reactor", "undying-oath", "ghost-signal"]) {
      const fight = new Fight([unit(id, 24, [worn])], [unit("damazti", 3), unit("mudrock", 2)], 3);
      fight.finish();
      assert.ok(Number.isFinite(fight.fighters[0].damageDealt), `${worn} on ${id}`);
      if (!fight.fighters[0].maxSp) assert.equal(fight.fighters[0].casts, 0, `${worn} on ${id}`);
    }
});

test("fights full of any module end, repeat exactly, and stay in bounds", () => {
  const units = ALL_UNITS.filter(({ takenBy }) => !takenBy);
  for (const { id: worn } of MODULES)
    for (let seed = 0; seed < 40; seed++) {
      const team = (shift: number) =>
        Array.from({ length: 7 }, (_, index) => {
          const holder = seed % 8 === 7 && index === 0 && !shift ? "exusiai-covenant" : units[(seed * 5 + index * 9 + shift) % units.length].id;
          return unit(holder, index < 3 ? index : 21 + index, index % 3 === 0 ? [worn] : [], { star: 1 + (seed % 3) });
        });
      const [fight, again] = [new Fight(team(0), team(4), seed), new Fight(team(0), team(4), seed)];
      for (let step = 0; !fight.result; step++) {
        fight.step();
        if (step % 10) continue;
        for (const f of fight.fighters)
          assert.ok([f.hp, f.maxHp, f.shield, f.sp, f.attack, f.power, f.speed, f.armor, f.resist, f.damageDealt].every(Number.isFinite) && f.hp <= f.maxHp + 1e-6 && f.sp <= f.maxSp + 1e-6, `${worn} ${seed} ${f.defId}`);
      }
      again.finish();
      assert.deepEqual([again.result, again.time, again.cues.length], [fight.result, fight.time, fight.cues.length], `${worn} ${seed}`);
    }
});
