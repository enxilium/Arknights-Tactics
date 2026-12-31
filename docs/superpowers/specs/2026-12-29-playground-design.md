# Playground: design

Status: built on request, not yet reviewed by the owner. Date: 2026-12-29. Every choice below is the builder's call.

## Intent

People should be able to put any two teams against each other, change one thing, and see what it does. The balance scripts measure averages over random teams. They do not answer "is this board too strong?".

## Goals

- Any unit on any tile of either side, at 1 to 3 stars, as many copies as wanted.
- Any item that exists: components, relics, emblems and what traits lend.
- One fight to watch, or hundreds to count.
- A setup that can be sent to someone else.

## Non-goals

Shop, gold income, levels, rounds, bots and saved lists of teams. There is no team size limit, but the unit count and the cost of all copies are shown, so that both sides can be made equal.

## Approaches

| Approach | Trade-off |
|---|---|
| Debug buttons in a local match | Little work, but only one team can be edited, between rounds, against whatever a bot has |
| A match with its rules switched off | Reuses the interface, but shop, pool, merging and phases all have to be worked around |
| **Two teams without a match, on the same scene and fights** | A page of its own, but nothing in the way, and simulations are quick |

## How it works

- `lib/playground.ts` holds both teams (`Field`), turns them into the same `Fight` a match makes, counts many fights (`Trial`), and packs both teams into the address.
- `app/playground/sandbox.ts` is the page's logic. It is a `Show`, so the match's scene draws it. `Show.across` is the other side's team, `wears` says who can take the dragged item, and `rate` is the speed.
- Items follow the rules of a match, with `carried` in `items.ts` used by both. What a trait lends can be worn even while the trait is inactive, and then counts as level 1.
- Gold, Glory and player health are asked for only when a unit or augment on that side uses them.
- Any change ends the fight that is shown. A win rate belongs to the teams it was measured with, so a change clears it and keeps it as "before the change".
- The page is part of the deployed site. It has no server side and changes nothing for players.
