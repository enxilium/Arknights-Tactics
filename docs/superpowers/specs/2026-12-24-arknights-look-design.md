# Arknights look: design

Status: approved in conversation. Date: 2026-12-24. "My call" marks a decision made by the builder.

## Intent

The game works but looks like a rules test. It should feel like one cohesive Arknights game: real locations, the game's own interface language, and units that turn to face the enemy when a fight starts.

## Goals

- Every arena is a recognisable Arknights location.
- During combat your units show their backs and the enemy faces you. While planning, units face you.
- Interface, board and numbers share one palette, one type family and one shape language.

## Non-goals

Game rules, sound, projectiles, skill effects and the `/data` workshop do not change.

## Failure conditions

- Scenery makes units, tiles or health bars harder to read.
- The arena flickers while units are being moved around.
- Missing downloads break the game instead of degrading it.

## Approaches

| Arenas | Trade-off |
|---|---|
| One per player | Scouting feels like visiting; no link to your build |
| Change by stage | Sense of journey, but every board looks alike |
| **Match top faction (chosen by the owner)** | Rewards the build; scenery can change mid-match |

## Arenas

| Arena | Shown for | Backdrop | Floor | Air |
|---|---|---|---|---|
| Rhodes Island | no active faction | `49_g14_rhodesdeck_d` | steel deck | dust |
| Chernobog | Ursus | `bg_cher_1` | cracked asphalt | ash |
| Kazdel | Kazdel | `49_g5_furnaceplatform` | scorched slabs | embers |
| Laterano | Laterano | `61_g1_nurserytemplesquare` | marble | light motes |
| Sui palace | Sui | `58_g7_forbiddencity` | dark stone | petals |
| Lungmen | Yan | `bg_lungmen_n` | wet concrete | rain |
| Aegir | Abyssal Hunters | `51_g1_beaconsquare` | drowned stone | bubbles |
| Kjerag | Karlan | `45_g10_iceonlake` | ice | snow |
| Kazimierz | carousel only | `bg_arena_1` | steel deck | confetti |

- Your strongest faction is the active faction trait with the highest tier, then the most units. A tie keeps the current arena.
- A faction must be active. One Ursus unit does not move you to Chernobog (my call).
- The arena changes only while planning, after the board has been still for 0.8 seconds, with a crossfade (my call).
- An away fight happens in the opponent's arena.
- The backdrop is eye level and 1024 by 576, so it is scenery behind a sharp platform drawn by the game. The faction emblem is set into the platform.

## Facing

- Planning: front. Combat: your side shows its back, the enemy its front. Turning is a quick flip.
- After the fight, survivors turn round to face you (my call).
- No back view has a walking or death clip. Units advance with a short dash, and die using the front clip.
- A back view without a skill clip uses its attack clip.
- Patriot, FrostNova, Faust, Mephisto, Theresa, Theresis, Damazti Cluster and Andoain have no back view. They stay side-on and turn towards their target.

## Interface

- Charcoal panels, hard angled edges, no rounded corners. Barlow and Barlow Condensed (my call: free and close to the game's type).
- Colour jobs: cyan for actions and selection, yellow for money and warnings, red-orange for enemies and losses, pale blue for allied health, lime for mana. Unit costs use the game's rarity colours.
- Spacing 4 8 12 16 24 32 48. Type 12 14 16 20 28 56.
- Shop cards use official portraits; units without one use their official icon. Traits use faction emblems and class icons. Items are material icons. Players show an avatar, health and arena emblem.
- Drawn by us: floors, bench, bars, stars, loot crystals, round icons, the Farmer icon, and the phase, result and standings screens.
- Debug buttons sit behind a small toggle.
- No invented decorative text.

## Missing art

Art is downloaded by `npm run assets` and never committed. Without it the arena is a coloured gradient, cards show names, units without a back view stay in front view, and a notice says what to run.
