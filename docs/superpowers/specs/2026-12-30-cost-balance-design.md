# Balance across costs and stars

Status: **approved by the designer and built** on 30 December 2026. Everything was measured again with all of it in place.

## Why

A friend of the designer noticed that Jaye (cost 1) gains 120% attack from his ability while Crownslayer (cost 2) gains 90%. The balance tools
only compare units of one cost, at two stars and without modules, so nothing checked one cost against another.

## Goals

These are a direction for starting numbers, not limits. Nothing in the game caps a fight or a board, and a cheap board that wins because of its
augments, modules or traits is the meta at work.

- At the same star, dearer units are stronger on average: cost 1 below 2 below 3, and so on.
- Boards lean the way they do in TFT. A 3-cost reroll tends to beat a fast 8 board of 2-star 4-costs, and a level 9 board with 2-star 5-costs
  tends to beat both. A 1- or 2-cost reroll may well beat fast 8 with the right augment, modules or traits.
- A hero at three stars is about even with a 2-star 4-cost carry, and is worth more than the same unit without the augment.
- A caster's damage comes from the ability. Basic attacks grow with an arts bonus only for arts marksmen.
- Two units with the same kind of ability show higher numbers on the dearer one.

Not a goal: making every unit even. Single units and rerolls may stand out, and patches will move them. Teams built around a trait, and other
augments, are not measured here.

## Approaches

| Way to keep cheap 3-stars below 2-star 4-costs | Result |
|---|---|
| **Weaken normal 1- and 2-costs at three stars (chosen by the designer)** | Few units change, and heroes stay where they are |
| Raise 4- and 5-costs by 10% | All three heroes fall below their target, and 5-costs pull further ahead |
| Only change single units | The next cheap carry has the same problem |

## Rules

1. Normal units of cost 1 and 2 have 12% less health, attack and power at three stars. Heroes and 3-costs do not.
2. An Arts component gives 20 instead of 15.
3. The basic attacks of arts marksmen grow with their arts bonus: Leizi, Mostima, Dusk, Lin, Raidian and Reed. Their role text says so.

Why 2 and 3: modules raise the damage of attack carries 2.2 to 2.6 times, and that of most arts carries only 1.9 to 2.1 times, since attack
also raises basic attacks.

## Units

Win rates at two stars against all 2-star units, without modules / with three. Before is with the rules above in place
and the better of two module sets, after is as built with the three recommended modules, so the second numbers of Shuo, Skadi, Jaye and
Fartooth look about 5 to 10 lower than on equal terms.

| Unit | Cost | Change | Before | After |
|---|---|---|---|---|
| Jaye | 1 | Attack 120% to 100% | 33 / 37 | 29 / 30 |
| W | 1 | Damage 220% to 280% | 26 / 27 | 29 / 27 |
| Zima | 1 | Shield 16% to 24%, armor and resistance 20% to 35% | 25 / 16 | 28 / 21 |
| Specter | 1 | Healing 20% to 32% | 29 / 16 | 31 / 22 |
| Crownslayer | 2 | Attack 90% to 130% | 34 / 35 | 33 / 39 |
| Gnosis | 2 | Damage 75 to 100 | 39 / 31 | 46 / 35 |
| Shuo | 2 | Awakens on use 3, not 2 | 42 / 58 | 38 / 37 |
| Skadi | 2 | Attack 90% to 70%, speed 90% to 75% | 37 / 46 | 32 / 36 |
| Frostnova | 3 | Damage 225 to 260 | 42 / 47 | 46 / 52 |
| Ebenholz | 3 | Damage 210 to 245, notes 66 to 76 | 43 / 46 | 47 / 53 |
| Fartooth | 3 | Damage 222% to 190%, from afar 40% to 20% | 50 / 77 | 41 / 63 |
| Ling | 4 | Damage 126 to 150 | 59 / 57 | 64 / 62 |

Lin, at 65 / 88, is left alone: she stands out no more than Lemuen does, and finding such carries is part of the game.

Skadi is cut although she is even at two stars, because her normal form beat her hero form at three.

## Heroes

At three stars against 2-star 4-cost carries, without modules / with three:

| | Hero | Normal, before | Normal, in the trial |
|---|---|---|---|
| Exusiai | 51 / 55 | 47 / 66 | 33 / 51 |
| Skadi | 53 / 58 | 78 / 72 | 54 / 55 |
| Zima | 51 / 48 | 42 / 23 | 42 / 21 |

## Boards

Random teams of the right costs with nine modules each. How often the row beats fast 8 (four 2-star 4-costs and a 5-cost), before the changes
to single units:

| | Today | With the rules |
|---|---|---|
| 1-cost reroll | 60 | 38 |
| 2-cost reroll | 71 | 44 |
| 3-cost reroll | 91 | 90 |
| Level 9 with two 2-star 5-costs | 97 | 96 |

Level 9 beats the 3-cost reroll 70% of the time (73% today). Three-star 3-costs stay as they are: 8% less would only bring them from 91% to 83%.

## As built

- Three-star units with modules against all 2-star units: Exusiai 69 and her hero 77, Skadi 67 and her hero 79, Zima 45 and her hero 63.
- Boards against fast 8: 1-cost reroll 34, 2-cost reroll 42, 3-cost reroll 88, level 9 95. Level 9 beats the 3-cost reroll 69% of the time.
- Gnosis got 100 damage and not 115, which made her the best 2-cost without modules by far.
- What raises only arts, in modules, the Caster trait or a fight, raises an arts marksman's attack as well. What raises both counts once.
- No module left its range because of this. The recommended modules changed: Crown Furnace is the best for arts marksmen, and is listed for
  arts casters in place of Killing Edge.
- `npm run balance:costs` compares all costs and stars, and `npm run balance:costs -- --boards` whole boards. Both only report.
- `tests/cost-balance.test.ts` holds the three rules, and nothing about who should win.
- Kal'tsit and Mon3tr were measured and not changed.
