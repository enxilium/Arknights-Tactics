# First playtest: feedback and what we do about it

Friends played the first online match on 2026-12-25 and 26. This covers all eight things they said.
The aim is a second playtest that runs smoothly, where people can plan and can see why they won or lost.

## What they asked for, and what it becomes

| Feedback | Design |
| --- | --- |
| Item removers | Everyone gets one at the start of each stage from stage 2. Dragged onto a unit, it returns all of the unit's items to the item bench. Benched units any time, fielded ones only while planning. Unused ones are kept. |
| Carousel items go to the bench | The component goes to the item bench and the unit arrives with nothing. |
| Highlight units you own | Now and then a soft white gloss passes over a shop card of a unit you have. On one that completes a star it is brighter, in the star's metal, beside the new stars. (A white frame with the best copy's emblem came first and said too much.) |
| Cost in the details pane | The whole panel wears the colour of the cost, as the shop cards do. (A number beside the name came first.) |
| Trait hover shows its units | All units of the trait by cost. Those on the board being viewed are lit, the rest dimmed. Holders of an emblem count. |
| Team planner | Up to 10 units and the traits they would make. Planned units are marked in the shop. Saved in the browser. |
| Live damage, healing, blocked | A ranking of the viewed player's units with a tab for each. It stays until the next fight. |
| Laggy | See below. |

"Blocked" is what armor, resistance and shields took off the damage aimed at a unit. Dodged and fully blocked
hits are not in it, since they never had an amount. Shields count for whoever held them, not whoever gave them.
Healing counts for whoever healed, and only what was really restored.

Bots get removers too and never use them.

## The lag

Measured on a late fight at 1440x900@2 in a browser slowed to a fifth of an M5 Pro, in the development version:

| | Frames a second | Slowest 1% of frames | Longest task |
| --- | --- | --- | --- |
| Planning | 49 | 83 ms | 80 ms |
| Fight begins | 37 | 100 ms | 86 ms |
| Fight | 43 | 83 ms | 94 ms |

(A first measurement said 13 to 19. That was with a profiler attached, which slowed the game itself.)
The live server answered a click in about 35 ms, so it is the drawing, not the network. Causes and answers:

- Effects build every triangle through several small objects. They write numbers straight into the buffer instead.
- The first time a unit goes from one clip to another, up to 20 ms go into finding out whether they blend. On a slow
  computer it cuts instead, which always looks acceptable.
- Sprites and arenas of an opponent are unpacked as the fight starts. They are fetched while planning, and arenas are
  painted in pieces.
- The whole interface redraws four to eight times a second for the clock. Only the clock, the tracker and an open
  fighter do.
- When frames still take too long, the game lowers its own resolution if the graphics chip is behind, and animates the
  bench less often if the processor is.

Target: 55 frames a second or more in every part of the same test, and no task over 50 ms once a fight is under way.

Reached, on one and the same match before and after (old code once, new code three times):

| Part | Before | After | Longest frame before | after |
|---|---|---|---|---|
| Planning | 47 | 52 to 54 | 167 ms | 67 to 117 ms |
| A fight begins | 29 | 49 to 54 | 133 ms | 67 to 117 ms |
| Fight | 37 | 57 to 58 | 67 ms | 33 to 50 ms |

The fight meets the target, though one task of 52 ms came up in one of the three runs. Planning and the first four
seconds of a fight fall a little short. The test jumps to stage 5, so a whole match's sprites load at once there,
which a real match spreads out.

## Approaches

- **Look of a remover:** a bottle of Semi-Synthetic Solvent (chosen), since the first one, a white arrow on the blue of the
  buttons, looked like a button.
- **Removers:** one each stage (chosen), rare drops, or unlimited. Rare ones leave people stuck through bad luck, and
  unlimited ones take the weight off every item choice.
- **Tracker:** counted by the engine and read from the fight each browser already plays (chosen), or sent by the
  server, which would cost traffic for what everyone can work out.
- **Plan:** kept in the browser (chosen), or on the server, which has no accounts to keep it under.

## Not included

Reforgers and duplicators, sharing plans by code, and a tracker of the enemy's side. Viewing the opponent shows theirs.
