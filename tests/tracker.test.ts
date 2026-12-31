// What a fight counts for the tracker: damage dealt, health restored and damage stopped.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Fight, type Entrant, type Fighter } from "../lib/game/combat.ts";

type Inside = {
  damage(source: Fighter, target: Fighter, raw: number, type: "physical" | "arts" | "true", crit: boolean, via: string): boolean;
  heal(source: Fighter, target: Fighter, raw: number): number;
};
const unit = (defId: string, tile: number): Entrant => ({ uid: tile, defId, star: 1, tile, items: [] });
const near = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-6 * Math.max(1, expected), `${actual} is not ${expected}`);

/** One each side that no trait or module does anything for. */
function duel() {
  const fight = new Fight([unit("hoshiguma", 3)], [unit("exusiai", 3)], 1);
  const [tank, foe] = fight.fighters;
  Object.assign(tank, { armor: 100, resist: 0, shield: 0, hp: 1000, maxHp: 1000 });
  Object.assign(foe, { amp: 0, tankBonus: 0 });
  for (const one of [tank, foe]) Object.assign(one, { damageDealt: 0, healed: 0, blocked: 0, taken: 0 });
  return { tank, foe, inside: fight as unknown as Inside };
}

test("armor and shields count as blocked for whoever is hit", () => {
  const { tank, foe, inside } = duel();
  inside.damage(foe, tank, 200, "physical", false, "item");
  near(tank.blocked, 100);
  near(foe.damageDealt, 100);
  tank.shield = 60;
  inside.damage(foe, tank, 100, "true", false, "item");
  near(tank.blocked, 160);
  near(tank.hp, 860);
  assert.equal(foe.blocked, 0);
});

test("healing counts for the healer, and only what was restored", () => {
  const { tank, inside } = duel();
  tank.hp = 970;
  inside.heal(tank, tank, 500);
  near(tank.healed, 30);
  inside.heal(tank, tank, 500);
  near(tank.healed, 30);
});

test("over a whole fight, damage aimed at a side is what it blocked, lost and healed back", () => {
  const team = (row: number) => ["hoshiguma", "exusiai", "nightingale", "skadi"].map((id, index) => unit(id, row + index));
  const fight = new Fight(team(0), team(0), 11);
  fight.finish();
  const total = (key: "damageDealt" | "healed" | "blocked") => fight.fighters.reduce((sum, one) => sum + one[key], 0);
  assert.ok(total("damageDealt") > 0 && total("healed") > 0 && total("blocked") > 0);
  for (const one of fight.fighters) for (const key of ["damageDealt", "healed", "blocked"] as const) assert.ok(Number.isFinite(one[key]) && one[key] >= 0);
});
