// A dear unit at three stars wins the fight, whatever stands against it.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Fight, type Entrant } from "../lib/game/combat.ts";
import { Rng } from "../lib/game/rng.ts";
import { ALL_UNITS, baseOf, formsOf, type UnitDef } from "../lib/game/set.ts";

const FIGHTS = 300;
const FIELDED = ALL_UNITS.filter(({ id, takenBy }) => !takenBy && !formsOf(id).length);
const LATE = FIELDED.filter(({ cost }) => cost >= 3);

/** How often a unit and seven two-star units of cost 3 to 5 beat eight such units. */
function rate(unit: UnitDef): number {
  let wins = 0;
  for (let seed = 1; seed <= FIGHTS; seed++) {
    const rng = new Rng(seed);
    const others = rng.shuffle(LATE.filter(({ id }) => baseOf(id) !== baseOf(unit.id)));
    const team = (units: UnitDef[]): Entrant[] => {
      const front = rng.shuffle([0, 1, 2, 3, 4, 5, 6]);
      const back = rng.shuffle([21, 22, 23, 24, 25, 26, 27]);
      return units.map((one, uid) => ({
        uid, defId: one.id, star: one === unit ? 3 : 2, items: [], gold: 30, tile: ((one.range > 1 && back.length) || !front.length ? back : front).pop()!,
      }));
    };
    const [mine, foes] = [team([unit, ...others.slice(0, 7)]), team(others.slice(7, 15))];
    const side = seed % 2;
    if (new Fight(side ? foes : mine, side ? mine : foes, seed).finish().winner === side) wins++;
  }
  return wins / FIGHTS;
}

for (const [cost, least] of [[4, 0.85], [5, 0.9]] as const)
  test(`a three-star unit of cost ${cost} all but wins by itself`, () => {
    const units = FIELDED.filter((unit) => unit.cost === cost);
    const rates = units.map(rate);
    units.forEach(({ id }, index) => assert.ok(rates[index] >= least, `${id} wins ${Math.round(rates[index] * 100)}%`));
    const mean = rates.reduce((sum, one) => sum + one, 0) / rates.length;
    assert.ok(mean >= 0.95, `they win ${Math.round(mean * 100)}% between them`);
  });
