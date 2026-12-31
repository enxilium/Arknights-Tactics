# Three-star 5-costs: finales

Status: design approved in conversation, all eleven to be built. Date: 2026-12-29. "My call" marks a decision made by the builder.

## Intent

A three-star 5-cost should not only hit harder. Its skill becomes something else: a cool, instant win condition, and a surprise.

## Goals

- Each of the nine 5-costs, and each form of Amiya, has a second version of its skill, used only at three stars.
- The spectacle is seen: the win comes about 2 to 4 seconds after the cast, not within one second.
- It stays a sure win: at least 90% of fights for each, as `tests/surge.test.ts` checks.

## Non-goals

Three-star 4-costs, and other skills the set editor could give a 5-cost. Both keep the higher numbers they have.

## The eleven

| Unit | At three stars |
|---|---|
| Talulah | Huge dragons, each three rows wide, cross the stage back and forth until the fight ends. Everything they touch keeps burning. |
| Ch'en | Time stops for every enemy. She cuts through all of them, and every wound lands at once when time resumes. |
| Młynar | Walks forward, untouchable, gathering light. Then a single swing crosses the whole battlefield. |
| Wang | Go stones fill the enemy's side one by one. When the last is placed, the whole board detonates. |
| Gladiia | One giant whirlpool opens mid-board, drags every enemy in and never closes. |
| Andoain | The bullet never stops. It splits in two with every hit and gets stronger instead of weaker. |
| Lappland | A drone for every enemy. Each kill releases two more, and they hunt until no one is left. |
| Reed | Every enemy catches fire for good. Each one that falls explodes, and the blasts chain across the board. |
| Amiya (Caster) | Closes herself in a shell. Every row shatters in turn and never mends, and erases the enemies on it. It took the place of a giant form with her new sprite: see [Amiya of the Furnace's Finale](2026-12-29-furnace-amiya-design.md). |
| Amiya (Guard) | Vanishes and executes enemies one after another, weakest first. She only reappears when it is over. |
| Amiya (Medic) | Every fallen ally stands up again at full health, and enemies near her cannot attack. |

## Rules for all of them

- Once it begins, stuns and pushes cannot interrupt it. Only defeating the unit ends it.
- Nothing hints at it at one or two stars. At three, the skill has a new name and description.
- The arena darkens and shakes as it starts.

## Approaches

| Approach | Trade-off |
|---|---|
| **A second version of each skill (chosen)** | Most work, but the ability itself changes |
| An effect on top of today's skill | The fight is over before it shows |
| Bigger visuals only | Cheap, but the ability stays the same |

## As built

- The skills are in `lib/game/skills/finales.ts`, under the code of the skill they replace, with their own numbers.
- `app/play/finale.ts` draws the dark floor, the shake, Młynar's blade, the medic's field and Wang's stones. The rest are the
  game's own effects, under `finale` in `lib/effects/recipes.ts`. `npm run effects` packs them.
- With the system's reduced motion, the arena darkens but does not shake.
- `tests/finales.test.ts` checks each one, and that the win comes 1.5 to 5 seconds after the cast.

Measured with the unit and seven two-star units of cost 3 to 5 against eight such units, 200 fights each. All win 100%.

| Unit | First cast | Seconds from the cast to the win (middle fight) |
|---|---|---|
| Talulah | 5.0 | 3.5 |
| Ch'en | 3.7 | 3.2 |
| Młynar | 3.7 | 3.7 |
| Wang | 3.0 | 2.8 |
| Gladiia | 3.0 | 3.0 |
| Andoain | 8.6 | 2.3 |
| Lappland | 5.0 | 3.3 |
| Reed | 5.0 | 2.7 |
| Amiya (Caster) | 5.0 | 3.5 |
| Amiya (Guard) | 3.5 | 2.6 |
| Amiya (Medic) | 5.0 | 3.7 |
