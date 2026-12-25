# Core game loop: plan

Status: built. Date: 2026-12-24. Source: the "Arknights Tactics | Set 1" design document and the owner's request.

## Goal

A complete, playable single-player match at `/`: eight players (you and seven bots), TFT-style stages, shared unit pool, shop, levelling, items, NPC rounds, carousel, combat, elimination and a final placing. Projectiles and skill effects stay out until the art dump arrives.

## Rules

Numbers follow recent TFT values and live in one file, `lib/game/rules.ts`.

| Area | Rule |
|---|---|
| Stage 1 | Three NPC rounds |
| Stage 2 onward | Rounds 1 to 3 against players, 4 carousel, 5 and 6 against players, 7 NPC |
| Shop | Five slots, 2 gold to refresh, lockable, odds by level |
| Pool | Shared by all eight players: 30, 25, 18, 10 and 9 copies per unit by cost. Units shown in a shop are out of the pool. Selling or being eliminated returns them. |
| Levels | 1 to 10. Unit limit equals level. 4 gold buys 4 XP, plus 2 XP each round. |
| Gold | Round income, 1 interest per 10 gold (up to 5), win or loss streaks, 1 for beating a player |
| Stars | Three copies combine; nine make a three-star |
| Health | 100. Losing costs a stage amount plus one per surviving enemy. |
| Pairing | Random, avoiding recent opponents. With an odd count, one player faces a copy of another's board. |
| Items | Eight components from orbs and the carousel. Two combine into one item. Three per unit. |
| Loot | NPCs drop drawn orbs holding gold, a unit or a component |
| Carousel | Lowest health picks first |

## How it is built

```text
lib/game/   plain TypeScript, no browser code, seeded randomness
  set       units, traits            rules    numbers and round schedule
  pool      shared copies, shop      items    components and combining
  combat    fixed-step hex fights    bot      random but legal choices
  game      players, phases, pairing, debug skips
  rounds    NPC line-ups and loot
app/play/   the interface
  scene     board, units, bars and orbs on canvas
  spine     loads every sprite on one Spine 3.8 runtime
  hud       shop, traits, players, items, debug
```

- The engine runs an entire match without a screen, so tests can play hundreds of rounds in seconds.
- Combat decides everything and emits cues such as `attack`, `hit`, `cast` and `death`. These match the skill effects design, so effects can be added later without touching combat.
- Players only change the game through the same checked actions the bots use.

## Steps

1. Set data and sprite download. Done when all 52 units (two are stand-ins) and all 14 enemies load.
2. Engine. Done when bot-only matches finish with one winner and the pool balances exactly after every round.
3. Board and interface. Done when every action works by mouse and the common ones by keyboard.
4. Play through in the browser, including every debug skip.

## Decisions the document leaves open

These are placeholders, each a one-line change in `lib/game/set.ts`.

- **Missing costs.** All Sui units, Lin, Swire, Waai Fu ("Huahu") and Jaye (孑) had none. Assigned so each tier has 12, 12, 12, 10 and 6 units.
- **Jie and Jun** have no combat sprites, so Zuo Le and Leizi stand in, at the owner's request.
- **The first trait block** (Dethroning to Shattering) has no name in the document. It is attached to Ursus. Kazdel has no effect text.
- **Trait effects.** Marksman and Vanguard are fully specified, so they work in combat. Every other trait counts and lights up, but does nothing until it has numbers.
- **Abilities** are not in the document. Each role has one simple stand-in ability so mana and casting can be tested.
- **Kazimierz and Siracusa** have no units and are left out.

## Not included

Projectiles, skill effects, sound, augments, unique item powers, online play and smart bots.
