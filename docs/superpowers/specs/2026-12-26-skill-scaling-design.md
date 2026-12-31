# Stat icons, skill scaling and three-star carries

Asked for after the playtest: tint the details panel by cost, show what skills scale with at each star as TFT does,
give every stat an icon, and make three-star units of cost 4 and 5 win on the spot.

## Panel

- The panel has the colour of the unit's cost from end to end. Enemies have the enemy red.
- Attack, power, attack speed, armor, resistance and range are icons with a value. Pointing at one names it.
- In a skill's text a number that grows with attack or power is followed by that stat's icon, and other stats are icons
  in place of their names, since the stats themselves are listed right above.
- Trait, item and augment texts have no such list, so they show the icon with its word: `[attack]` and the like. "ATK" became attack and
  power, which is what it raises. Words stay where no stat is changed ("below half health", a player's own health).
  The set editor inserts the icons in trait texts too.
- Below the text, a table has every number that changes with stars at one, two and three stars, worked out with the
  bonuses the unit has now, with its own column lit. Under each label is the percentage of the stat.

Descriptions name numbers in braces and stats in square brackets: `gains {guard} [armor]`.

## Three stars

- `SURGE` in `rules.ts`: at three stars, everything in the skill of a 4-cost that grows with attack or power is 8 times
  as high, and 12 times for a 5-cost. Costs 1 to 3 are as before.
  Since 2026-12-29 each 5-cost has a skill of its own at three stars instead (`2026-12-29-finales-design.md`). The 12 times
  hold only for another skill that the set editor gives one.
- More damage does nothing for a skill that kills one enemy at a time, so a number can have a value of its own at three
  stars (`grand` in `skills/kit.ts`). Lee, Lemuen, Hoshiguma, Shu, Ling, Ulpianus, Miksaparato and Theresis have some.

Measured with the unit and seven two-star units of cost 3 to 5 against eight such units, two random relics each, 300
fights (120 before), where an even team wins half:

| Three-star cost | Before | After | Lowest |
| --- | --- | --- | --- |
| 4 | 70% | 98% | Theresis, 93% |
| 5 | 87% | 99% | Ch'en, 96% |

`tests/surge.test.ts` keeps it so.
