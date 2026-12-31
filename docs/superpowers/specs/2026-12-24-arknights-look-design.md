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
- Every player walks a Doctor around the board, with their name and health over it. A right click on the floor sends it
  there, and holding the right button keeps it following. A right click on a unit opens its panel instead. The left button
  never does either: it picks up a unit, which then follows the pointer until the next click, or until the button is
  released if it was dragged. Escape puts it back. Loot opens when the Doctor reaches it, for bots
  too; whatever is left lying opens as the next fight begins. In a fight the opponent's Doctor stands across the board.
- When a fight ends, the winner's Doctor shoots the loser's, who is lit up and knocked back as their health drops. The shot
  leaves after 0.2 seconds and lands at 0.75, and the result band follows it. NPCs shoot from the middle of whoever is left,
  and after a draw both Doctors shoot (my calls).
- On the carousel the Doctors wait around the ring until their turn, then take the first unit they touch.
- The Doctor is one picture, `public/doctor.png`, cut into a body and two shoes by `app/play/doctor.ts`. It has no back view.
- No back view has a walking or death clip. Units die using the front clip.
- Units cross tiles in fights with the walking clip of their base sprite, seen from the front, and turn back round to
  attack. Stormeye and Guard Amiya have none, so `app/play/run.ts` moves the feet of their battle sprite in a low run.
  The Sui beast has no legs and glides. Nothing leaps.
- A back view without a skill clip uses its attack clip.
- Patriot, FrostNova, Faust, Mephisto, Theresa, Theresis, Damazti Cluster and Andoain have no back view. They stay side-on and turn towards their target.

## The board

- Tiles are faint lines in the floor. They light up in blue only while a unit is in hand, and only where it can go.
  They fade out for a fight and come back with the next planning phase.
- While there is room for more units, the count lies large and blue on the empty far half, such as "4/6". It fades once the
  team is full, and shows only on the player's own board while planning.
- Beside the platform, a stand for each ten gold that would earn interest holds a coin if its player has them. Those of the
  player being watched are along the left edge and the opponent's along the right one, on the same rows and in the same size
  (`app/play/savings.ts`). Everything is measured in the size of a stand, so the proportions never change. An augment that
  changes the limit changes the number of stands, and more than five are drawn smaller, so that none covers another. In a
  narrow window they move inward, clear of the traits. A Doctor's name moves aside for them.
- Three of the origins that gather something have an object on the platform (`app/play/landmarks.ts`), posed from the game's
  own sprites (`lib/prop-art.ts`). Ursus has a chest that opens for each reward and leaves its gold behind, Karlan a Tear whose
  ice grows with each double down, and Kazimierz a stone in which arms are planted until the great sword at 1000. Two prefer
  the left corner and one the right one, the opponent's stand half a circle round, and the Doctor makes room
  (`lib/game/corners.ts`). A right click opens a card beside one, with its name, what brings more, and
  what the next breakpoint gives (`app/play/rewards.ts`). The count above it already says how far off that is.
- Yan has nothing on the platform. While it is active, a sign with Lungmen's lights and the player's LMD stands above the shop.
  It opens the Lungmen shop in the place of the ordinary one, and LMD takes the place of gold until the way back is taken.
- They change as heavy things do (`app/play/props.ts`, `app/play/poses.ts`). What is gained flies in from whoever fell. A change
  is at full strength in its first frame, white for 45 ms, and then breaks up unevenly with sparks, shards and a hard jolt.
  Pieces fall, are knocked up or are driven in, and nothing fades or eases into place. With reduced motion the new form is simply there.
- Augments are shown on the board, as TFT does with its swords. Ours is a projector (`app/play/projector.ts`): a lamp on the
  floor whose light spreads up to a row of the augments taken, in the order they were chosen from left to right. There are no
  empty places, and no projector before the first augment. Its light is blue for the watched player and orange-red for the
  opponent. The player's stands on the left edge of the near half and the opponent's on the right edge of the far one, during
  a fight only. An augment there is a see-through pane with nothing but its symbol in the metal of its rarity, and pointing at
  it opens its card below the row.
- An augment's symbol is one flat shape, drawn for this project in `public/icons/augment/`, or its trait's. Silver and gold are
  solid, prismatic is iridescent (`--metal` in `play.css`).
- A held item goes to the unit whose body is nearest the pointer (`app/play/aim.ts`), not to whoever is drawn in front. That
  unit's place lights up and a small arrow points at it from above, blue if it can take the item and red if not.

## Interface

- A unit's panel names it on a bar in the colour of its cost, below its traits, with the price on the right as in the shop.
  Its items are at the foot, and pointing at one opens its card.
- A bar in the colour of the cost runs along the top of the panel. In its middle, a dark trapezoid edged in the metal of the
  star level juts up from the panel like a tab and holds that many stars. The traits stand one above the other at the bottom left of
  the art, as on a shop card, in columns of three once emblems make more than three.
- Pointing at the role also says where the unit stands best, Frontline or Backline, with those rows of the board lit. Units
  that reach more than 2 tiles belong at the back (`lineOf` in `set.ts`).
- Glory has a symbol of its own, a laurel wreath. In a knight's panel, every number that grows with Glory carries it, and the
  table says how much Glory adds now. The player's Glory stands beside the skill's name, dim while too few knights are fielded.
- A unit's role stands above its items in the panel: Attack or Arts with Tank, Fighter, Assassin, Caster, Marksman or
  Specialist. The first three fight at the front, and the others from the back. Pointing at it lists the five items that suit it best, as `npm run balance -- jobs` measures them. The first word is what its skill grows with, and `tests/skill-text.test.ts` checks it.
  It changes no rule. `/debug/set` edits it.
- Whatever must be chosen takes the place of the shop: components, relics, emblems, Hunter's Tools, Silver Shards and forms.
  Until it is answered there are no cards, no experience and no rerolls, also not by key, but units can still be sold there.
  A new question takes no clicks for 0.4 seconds, since the pointer may be about to buy something. The Lungmen shop has the
  same place, behind a button in the strip above, and gives it back when the round ends. Augments are chosen over
  the board, which is dimmed. Until one is taken the shop is gone, with its keys and selling, also while the player looks
  at the board. In its place is one button with a symbol, of the board or of the cards, that goes to the other.
- Three typefaces, each with one job, matched to screenshots of the game: Oswald for names, Montserrat at light weights for numbers, Roboto Condensed for explanations.
- White paper with a halftone corner marks what matters now: active traits, unit stats, item details. The rest fades into the scene on dark gradients instead of sitting in boxes.
- Colour jobs: blue for actions and selection, orange-red for enemies and losses, pale blue for allied health, lime for SP, yellow for experience and warnings, and bronze, silver and gold for one, two and three stars. Unit costs use the game's rarity colours.
- Money, experience, materials and relics are transparent cut-outs. Items sit on dark tiles lit from behind, as in TFT; see the items design.
- Traits, held items and equipped items follow TFT's structure. An active trait is a tier-coloured badge, its count and a white name plate with breakpoints; an inactive one is a short dark note such as "1/2".
- Pointing at a trait opens its card, with its levels and every unit that has it. The card is the same from the trait list and from the traits in a unit's panel. There, the lit units are those on the board of the unit's own player, which can be the opponent.
- Star level shows without counting stars. Two-star units wear a silver finish and three-star units a gold one: weapons, armour and the uncoloured areas of clothing turn to metal, while faces, hair, hands, black cloth and coloured details stay as drawn. One-star units are untouched.
- Health and SP share one slim, slanted dark plate. On the board and the bench, an operator's plate starts with an emblem of its star level. As in TFT, each level has its own outline instead of a count: a bronze chevron exactly as tall as the bar, a silver diamond inside a larger one, and a gold diamond flanked by a larger one on both sides. The bar tucks in behind the emblem with no gap. In the unit panel the chevron stands upright, because on its side it reads as a back button. Enemy waves have no star level and no emblem.
- Held items sit in a rail on the left edge that always shows ten places. Traits stand beside it in one column, and what does not fit goes on in a second one from the top, where the board is narrowest.
- Spacing 4 8 12 16 24 32 48. Type 12 14 16 20 28 40 72.
- The shop follows TFT. Money, odds, income and the lock sit in one strip above the cards, so the cards can be large, up to 216 by 156 as in TFT. They shrink with the window, and the board takes the room that is left. The board is at least as large as TFT's: at 1920 by 1080, tiles of the near row are 128 pixels apart or more. It is seen from as low as there, which is what makes the room. Level and experience sit above the two buttons that change them, which turn grey when unaffordable. The lock is a padlock icon, blue while locked. Pointing at the money shows what the round will pay by source, with a win and a loss side by side until the fight is decided; `lib/game/income.ts` works it out.
- Shop cards follow TFT: a crest hanging from the top edge, traits at the lower left over a light shade, the face to their right, and a footer with the name and price. The crest is a clear stone in the unit's cost colour, floating in a lit rim of the same colour, with blades of one dark metal on both sides whose lower edges are lit in the cost colour. Every face is one flat tone, like the rest of the interface: no bevels, brushed metal or brown. Each cost has its own stone and more blades as it rises: a square stone, a trilliant, a hexagon and a pear. One-cost cards have none. When buying a card would complete a star level, it is framed in the metal of the new stars, silver for two and gold for three: a light runs round the frame, its glow swells and sinks, a gloss passes over the card, and the new stars show in the top right corner. A planned unit has a steady light-blue frame and a blue bookmark with a white edge. With both, the blue frame lies within the metal one. Blue means chosen and metal means stars, and neither is the frame's cost colour. Both stay lit on a card that cannot be paid for, without motion. A unit its player has without either gets a faint white gloss alone.
- The shop belongs to the player's own board. While they watch someone else it is gone, and its keys do nothing.
- Shop cards and the unit panel show one painting per unit, cut by the download script. The chosen frame is four wide to three tall around the face; the cut reaches further left, which leaves the traits their own room, and a little above and below, which shows more of the figure. `/debug/splashes` chooses the painting and the frame from the unit's elite stages, outfits, other operator forms and story art. The first choice is Elite 2 art. Eight units have no Elite 2 art: Stormeye uses the first splash art, and Patriot, FrostNova, Faust, Mephisto, Theresis, Damazti Cluster and Andoain use their story illustrations. The unit's faction arena, washed in its cost colour, shows wherever the art has gaps. Traits use faction emblems and class icons. Items are material and relic icons. Players show an avatar, health and arena emblem.
- Drawn by us: floors, bench, bars, stars, loot crystals, round markers, the Farmer icon, and the phase, result and standings screens.
- Debug buttons sit behind a small toggle.
- No invented decorative text.

## Arrivals and numbers

What the player gains is shown by where it goes, and never by a line of text.

- **Loot.** Sudden first, untidy after, as in footage of TFT: everything is at full strength in its first frame and then breaks up, instead of easing in and fading out. Shapes and paths differ a little each time. The bits are drawn by `app/play/sparks.ts`, on the board and on a canvas in front of the interface (`app/play/parcels.ts`).
  - A crystal bursts in a jagged flash, with shards of its own color that tumble and fall.
  - A unit is a flickering splinter of light in the color of its cost. Its trail stays where it was laid and breaks into pieces. It takes 0.5 seconds. Until it arrives, the unit is not on the bench, and a unit that it upgrades keeps its old stars.
  - An item is thrown out, hangs for a moment and is then pulled into its slot (`app/play/flight.ts`). It hits: the slot is white for a frame, its frame is knocked outwards, sparks come back off it, and the item bench jolts in hard steps. The slot cools over a second.
  - Gold splashes at the Doctor's feet, shoots up as a blade of light and goes out in threads that whip round, with the amount above. So does the price of a unit that had no room.
  - Several things leave 0.07 seconds apart. `app/play/haul.ts` finds out what a crystal became by comparing the player before and after, so it works the same in a match on the server.
- **Starring up.** The copies streak into the unit that stays, in the metal of its new stars, within 0.24 seconds. Then it is struck: it is a white shape for a moment and swells, light shoots up round it, rings are knocked across the floor, and its new stars are stamped over its head one by one. Three stars are larger, golden and last 1.5 seconds instead of 1.05. Until the strike it keeps its old stars. A copy from a crystal strikes as it arrives. It shows on any board that is being watched (`raised` in `app/play/haul.ts`, drawn by `app/play/rise.ts`).
- **Items taken off.** What a solvent takes off a unit fans out from it and is pulled into the item bench like loot. On someone else's board it goes to their Doctor.
- **Gifts of augments.** The chosen card is struck: its picture goes white, it jolts, and pieces in the color of its tier fly off. The other cards are cut away at once. Its items and emblems burst out together in a fan and are pulled in one by one, and the card burns away from the bottom. Then the augment lights up in its place on the board. A pick leaves from the option that was chosen. What an augment gives in a later round leaves from its place on the board. Each augment keeps the uids of what it gave (`Taken.gave`), which the server sends along.
- **Deploying.** A unit that is fielded plays the clip it has for that in Arknights (`Start`). Patriot, FrostNova, Faust, Mephisto, Theresis and Andoain have none, since they were enemies. They drop onto their tile.
- **Traits.** When a trait reaches a breakpoint, each fielded unit that has it shows the trait's sign for 1.3 seconds, its tile takes the trait's color, and the trait flashes in the list. Every trait has a sign of its own in `app/play/signs.ts`, drawn from what it is or does: claws for Ursus, coins for Yan, a shield for Protector. Falling back shows nothing.
- **Numbers.** Damage in a fight is between 10 and 15 pixels tall, thin and brief, so that the units stay in front. Larger hits are only slightly larger. Damage to a player keeps its size, since it matters more.

With reduced motion, flights in the interface land at once.

## Matching a trait's splashes

Every origin has three directions to choose from, and `/debug/looks` shows its cards side by side in each. Nothing is recoloured in the game until a direction is picked there. A tint control was tried and rejected: one colour over the whole picture is too strong and looks like a filter.

We compared 32 splashes from TFT Set 18 with the League skins they come from. 13 are unchanged, because the skin already fits the trait. In the rest:

- Only chosen parts change colour: hair, cloth, leaves, magic and the backdrop. Skin, metal, wood and the light on them keep their own colours.
- A trait shares two or three colours, not one. Elderwood is leaf green, brown bark and gold light. Blossom is pink, white and pale teal.
- Backdrops are often darker and plainer than the original, and the frame often moves.

So for each trait: choose its two or three colours from the units that already fit, leave those units alone, and change as little as possible on the others. Judge a trait with all its cards side by side at shop size, and each card enlarged beside its original.

How it works:

- Each card is divided into parts: the backdrop, the skin, and whatever matters on that figure, such as hair, coat or sash. macOS finds the figure, and colours and places find the parts within it. `lib/looks.json` holds the parts of every unit.
- A look says what happens to each part: which colour its midtones and its shadows move towards and how far, how even it becomes, and its brightness, contrast and vividness. It may add one soft light. Skin is left alone unless a look names it.
- Every look was written for its own painting. Two cards in one direction share their colours, not their settings.
- Only the settings are committed. The recoloured cards are painted into `public/set` from the originals when picks are saved, when a unit's painting changes, and by `npm run assets`.

## Missing art

Art is downloaded by `npm run assets` and never committed. Without it the arena is a coloured gradient, cards show names, units without a back view stay in front view, and a notice says what to run.
