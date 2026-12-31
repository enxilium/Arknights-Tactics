# Amiya of the Furnace's Finale

Status: approved by the designer on 29 December 2026.

## Why

The designer finds the Amiya who ends the roguelike event cooler than the operator, and wants the Caster form to look like
her and do what she does there: the battlefield shatters strip by strip, and whatever stands on it goes with it.

## What the player meets

- The Caster form has the event's sprite, attack and effects. Her traits, cost and range stay. The base unit and the other two forms do not change.
- **Premonition of Continuation** takes the place of Chimera. She stops attacking and burns red. All eight rows shatter one
  after another, from the edge on her own side to the far one, in about four seconds. Each hurts every enemy on it.
  It stays broken for a few seconds and goes on hurting enemies there. Anyone can still walk on it, and allies are never hurt.
- **Eternal Existence** is what she does at three stars, in place of Chimera Unbound. She takes the black shell of her second
  form, the rows shatter faster, every enemy on broken ground is erased, and it never mends.
- Broken ground looks broken for exactly as long as it hurts. It mends when she falls.

## Approaches

1. **Rows shatter and stay broken for a while (picked).** Closest to the event, and where enemies stand matters.
2. One larger hit for each row, and nothing after it. Simpler, but the board looks whole again at once.
3. Rows also erase the weak. The most faithful, and the hardest to balance.

## Rules for the builder

- A row is counted from the edge of its user's side, so both sides see the same thing from where they sit.
- A stun stops the rows that are left, as it stops any held skill. Rows that are already broken stay broken.
- Erasing is a great deal of true damage, as with the other finales, so whatever keeps someone alive still does.
- She should be about as strong as with Chimera, which won 54.5% in `npm run balance:units`.
- The event's sprite has no back view, so she faces the viewer on both sides, as Andoain does.
- Its first form has no clip for falling. She slumps as she does before she comes back in the event. At three stars the shell breaks.

## As built

- A row breaks every half second, for 130% of power, and stays broken for 4 seconds, for 40% of power each second. At these
  numbers she wins 53.7% in `npm run balance:units`. With 200% and 60% it was 79.7%.
- At three stars a row breaks every 0.3 seconds. The median win comes 3.1 seconds after the cast, in 200 of 200 fights.
- Her role is now shown as Arts Caster, since the ability does the work and not her attacks.
- The broken tiles are drawn by `app/play/ruin.ts`. The game's own effect for them is only a faint dark square.
- The three-star ground and shell stay for the moment after a win.
- Nothing else grew to giant size, so that part of the finales is gone.
- Her card and panel show the event's ending picture, `avgs/pic_rogue_4_47`. `pic_rogue_4_48` is the same with her eyes
  closed, and both are among her splashes in `/debug/splashes`. The recolouring regions in `lib/looks.json` still fit her
  old painting, so they need marking again before anyone recolours this one.
