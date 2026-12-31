# Augments and emblems: design

Status: **approved by the designer** on 25 December 2026. Both waves are built, 88 augments in all, and three [hero augments](2026-12-29-hero-augments-design.md) since, and [Blacksteel's own](2026-12-29-trait-web-rework-design.md), which makes 92, and the numbers
below are measured. "My call" marks a decision the designer has not made. Every number is a starting point to be balanced.

## Why

Augments are a core part of TFT and of what makes it fun: choosing the right one for a team is a skill of its own. They
also bring emblems, without which the highest breakpoints of Ursus, Laterano, Yan and Siracusa cannot be reached.

## Goals

- Three times a match, a choice between three augments that a good player answers differently with different teams.
- Emblems that work everywhere a trait does.
- The 10-unit traits happen, but rarely.

## Not part of this

- Artifacts, radiant items, reforgers, duplicators, dummies, and emblems from anywhere but augments. (Removers came after the first playtest, but no augment gives one.)
- Bots that choose well. They choose sensibly enough to test the match.

## It has failed if

- One augment is right for every team, or one is never right.
- An effect cannot be understood from its card.
- A unit with an emblem is treated as a member in one place and not in another.

## Decided by the designer

- Three kinds: **combat** (buffs in fights), **item** (components, relics, emblems) and **econ** (gold and what gold buys).
- Three rarities: silver, gold and prismatic.
- Offered at 2-1, 3-2 and 4-2. Three are shown, one is taken, and each of the three can be rerolled once.
- Emblems belong here, as the way to the highest trait breakpoints.
- The 10-unit traits are **rare but real**: Sworn Kin stays, so one prismatic can give both emblems, and level 10 or extra
  team size is still needed.
- Built in **two waves**: offers, emblems and 72 augments first, then the 16 that need rules of their own.
- Player-facing text says "gold", with the Originite Prime icon. The texts that say "Originite Prime" today change too.

## Approaches

| Approach | Trade-off |
| --- | --- |
| **Two waves (chosen by the designer)** | A real choice in every round from the start. The ten origin augments come second |
| A small slice of about 25 first | Quickest to try, but offers repeat too much to judge |
| All 88 at once | Nothing to play until the end, and faults in the basics show late |

For combat effects, there is one sensible way: the system traits already use, which can change stats as a fight begins
and react to hits, falls and time. A second system beside it would do the same job twice.

## A round with augments

1. When the match starts, the rarities of all three rounds are rolled together from TFT's table (below). All eight players
   share them. They are not shown in advance.
2. At 2-1, 3-2 and 4-2, income, the shop and other start-of-round effects come first. Then every player gets an offer of three.
3. One card is always combat and one always econ or item. The third is any kind. Their order is shuffled.
4. Each card has its own reroll. It draws the same rarity and the same kind of card, and works once.
5. Taking a card applies it at once, and closes the offer. Unused rerolls are lost.
6. Planning lasts 50 seconds instead of 30 in these rounds. The offer stays open through the fight and can be put away.
   If the round ends with it still open, the first card is taken.
7. The shop, bench and board stay usable while the offer is open. A button folds it away to show the board.

**What can appear (my calls)**

- Only augments open in that round, by the "Offered" column, whose condition the player meets.
- Nothing a player has been shown comes back for that player, rerolled cards included. If nothing of the right kind is
  left, any kind may come. If nothing at all is left, repeats are allowed.
- Versions of one augment (Crest, Crown, Starter Kit, Stockpile, Specialist Workshop) are drawn as one entry, and never two of an
  entry at once. Another version may come later.
- Crest and Crown are three times as likely as any other entry. Half of the time their trait is one the player fields,
  otherwise it is any trait.
- Savings Account, Lungmen Investor and Trust Fund are never offered to someone with Cash in Hand, nor the other way round.
- Salvage Yard and Workshop Habit never go together: making a relic, selling its holder and making it again would give
  endless free rerolls.
- The augment of an origin needs 2 different units of it on the board, emblem holders included.
- Sworn Kin names its origin on the card: the one with the most different units on the board, at least 4, whose last
  breakpoint is not yet reached. Equal ones are drawn at random. It does not change after that.

Tried on this list over 200,000 matches in which every card is rerolled: the kinds had to give way in 0.01% of matches, a
Crown appeared in 33%, and Sworn Kin in 14%. Fewer players will see Sworn Kin, since they also need the 4 units.

**The screen**, as the designer approved it on 25 December 2026.

```
 Choose a gold augment                                  [ View board ]
 +--------------------+ +--------------------+ +--------------------+
 |      (picture)     | |      (picture)     | |   (trait symbol)   |
 | x | Mentors        | | o | Loss Leader    | | # | Crest: Karlan  |
 | Your 4- and 5-cost | | Losing to a player | | Gain a Karlan      |
 | units gain 3% ...  | | pays 2 gold and .. | | Emblem and Gnosis. |
 +--------------------+ +--------------------+ +--------------------+
       [ Reroll ]            [ Rerolled ]            [ Reroll ]

 bottom left:  [2-1]--[3-2]--[Choose]
```

- Each picture stands in the player's own arena, in the light of its rarity: silver, gold, or the cyan of a prismatic
  trait. A card has no badge for what kind of augment it is, only its symbol and name. All three rarities always match.
- The three augment rounds sit at the bottom left beside the arena, clear of the traits, like stops on a map. Each fills
  with what the watched player took there, so looking at a rival shows theirs. Pointing at one opens its text and its
  counter ("1 of 3 combats") to the right.
- **View board** folds the offer into its stop, which turns blue and says "Choose".
- Pictures are official Integrated Strategies ones that no item uses. Crests, Crowns and Sworn Kin show the trait's symbol.
- While another player is watched, the stops show theirs, with their name above. In a fight, the opponent's augments are
  below the list of players, beside their face.

**Bots** choose at once and never reroll. They pick at random, but an augment tied to a trait they field is three times as
likely, as units they own are in the shop. They give an emblem to a fielded unit without the trait.

**Debug.** A list of all augments that gives one at once, whatever the round.

## Emblems

Player rules (my calls):

- There is one for each trait with more than one breakpoint except Kazimierz, so 21. Farmer, Medic and Civilight Eterna have
  none. A trait added in the set editor gets one by itself.
- **Kazimierz has no emblem** (the designer's decision), because Glory improves each knight's ability in its own way. So it has
  no Crest or Crown either, and Sworn Kin and Open Dossier never name it.
- An emblem is a finished item. It takes one of the holder's three slots, never combines, and gives the trait and nothing else.
- A unit that has the trait cannot hold its emblem, nor two of the same.
- It stays until the unit is sold, like every item. Then it returns to the item bench.
- If merging copies, or a new form of Amiya, leaves an emblem that adds nothing, that one returns to the item bench.
- As now, a unit counts once for a trait however many copies are fielded. For Sui, the holder adds its star level.
- The trait web's rules about pairs of classes are for a unit's own traits. Emblems may break them, as in TFT.

**One question, one answer.** "Which traits does this unit have?" is asked in nine places today, and all look up the kind of
unit. They must all ask the unit itself: its own traits and those of its emblems. The nine are counting traits, who a trait's
bonus reaches in a fight, who may hold the Kingpin (in the match and for bots), Karlan's takedowns, Yan's takedowns, Rhodes
Island's origins, Kazimierz's knights (always their own trait, since it has no emblem), and the bots' use of the Soul Furnace.
The interface must show it too, in the trait list and the unit panel.

**Members by emblem:**

- Siracusa: they may be the Mob Boss. Their ability change is a general one, "Associate": the ability deals 20% more damage,
  raised by the Kingpin's improvement like the others. Attacks made while the ability lasts are part of it. Healing is not raised.
- Every other trait works as it is.

## What the words mean

These settle the texts in the lists below.

- **Fielded units** are those the player put on the board. Augments do nothing for Theresa, the beast Sui or other helpers.
- **ATK** is attack and power together, as everywhere. **Front row** is the row nearest the enemy, **back row** the
  furthest, and **back two rows** those behind the middle, by where a unit begins the fight.
- **A player combat** is a fight against a player or a copy of one. **Losing** is not a draw.
- **Every round** is every round with planning, so not the carousel. **The start of a stage** is its first planning.
- **Shares** of the same kind add up, then multiply the base, as with items. Damage bonuses of traits and augments multiply.
- **Units with an item** hold anything: a component, a relic, an emblem or a trait's own item.
- **Items and units given** arrive at once. Units come from the shared pool and are sold for their price if there is no room,
  as after a carousel. If the pool has too few copies of a unit, another of the same cost is given. If none has enough,
  its price in gold is given.
- **A choice** (Quartermaster, Made to Order, Masterwork Order, Open Dossier) opens as another question after the augment,
  and can wait, like the Hunter's Tools. Masterwork Order asks twice, and the 5 relics
  of the second time are none of the first 5.
- **A random emblem** is any of the 21, all equally likely. **Open Dossier** needs at least 3 traits that have one, and shows
  fewer than 4 if there are no more.
- **On reaching a level** pays at once if the player is there already. Several levels gained together count one by one.
- **Interest limits:** the highest counts, but Cash in Hand always means none.
- **Free rerolls** last until used. EXP beyond level 10 is lost.
- **Healing for damage dealt** counts attacks and abilities, not damage from items and traits, so nothing loops.
- **Field Dressing III**'s shield holds up to 30% of the unit's max health.
- **Emergency Rescue** does not save a unit from a blow that would defeat it.
- **For the Fallen** does not count the sacrifice to the Soul Furnace. **Joint Operation** does not count traits with only
  one breakpoint.
- **Extra team size** adds to the level wherever the game limits units on the board, and the shop panel shows the sum.
- **Rising Tempo** starts at 14%, and adds 2% for each round since it was taken.
- **Colossus** draws the units 15% larger. **Sworn Kin** needs two holders, since no unit can hold both.

The forecast of a round's income must include what augments pay at a known time, since it promises what will be paid.
As today, a copied board counts as its owner's: it fights with its owner's augments, and its owner gains nothing.

### The second wave

The designer approved the four changes marked with a star.

- **Stockpile*** counts every fight, those against the game's enemies too, but not what helpers such as Theresa do. A second
  strike of the same attack is not an attack. 1000 attacks took about 20 fights in bot matches, so it is 600, which takes 11
  to 13. The other three are what teams do in the same time.
- **Production Line** counts relics made on a unit or in the item list, not relics given. The second one goes to the item list.
- **Salvage Yard*** breaks relics only. Components, emblems and what traits lend come back whole. It works for a unit sold
  because there is no room, too.
- **Borrowed Time:** a silver offer stays silver. The lower rarity holds for that offer's rerolls. Other players are not affected.
- **Closed for Training** closes the shop for the rest of the round and the 3 rounds with planning after it, then gives the EXP
  and a fresh shop. Closed means no units, rerolls or EXP to buy. Selling and the Lungmen shop stay open.
- **Elite Induction*** also works in the Lungmen shop, unless the unit has 2 stars already. If the pool lacks 2 more copies,
  the unit comes as usual and the augment waits for the next. Until it is used, both shops show 2 stars on such a unit. The copies are worth 8, and 15 gold makes 23.
- **Eternal Flame** counts every fight in which its owner sacrificed someone.
- **Family Reunion** marks the first unit with Sui at 3 stars, by its own trait or an emblem's, and the dearest if there are
  several when it is taken. The mark is gone if the unit is sold, so the unit's panel and the augment's card both show it.
- **Third Halo, Made Man, Deeper Waters** add to what the origin lends, only while it is active. At Laterano (10) everyone has
  the bonus already, so a third Mark adds nothing there.
- **Regular Customer:** prices are rounded to the nearest LMD, and are at least 1. Wares already laid out get cheaper at once.
- **Title Sponsor*** pays 1 gold for 20 Glory, not 50 (first 25, then raised with the others), and is not in the income forecast, since nobody knows how many will fall.
- **Patient Investor** takes its 2 off after All Hands on Deck has doubled the loss, never below 0. The Shards come only while
  Karlan is active.

## Waves

**First:** offers, emblems, team size and the 72 augments below that are not in the second wave.

**Second:** the ten origin augments, and Stockpile, Borrowed Time, Closed for Training, Elite Induction, Production Line and
Salvage Yard.

Both are built.

Order inside the first wave: emblems; the offer and its rules; econ and item augments; combat augments; the screen,
after the mock-up; balance.

## Checks

- **Emblems:** for every one of the 22, a holder counts, gets the bonus in a fight, and shows in the interface. Ursus 10,
  Laterano 10, Yan 11, Siracusa 7 and Sui 25 are each reached in a match, by the rules above.
- **Offers:** the same seed gives the same offers. Every rule under "What can appear" has a test. The rolled rarities
  match the table.
- **Augments:** each has a test that it does what its card says, with the numbers taken from the same place as the text.
- **Whole matches** of eight bots play to the end with augments, and the pool holds every unit again afterwards.
- **By eye:** cards, icons and tooltips checked close up in every rarity and state.

### Balance

- Combat augments are measured as traits are, by how much more health and damage the same team needs without one:
  4% for silver, 7% for gold and 12% for prismatic, give or take 1.5 points. Those that depend on the team are measured on a team that
  suits them, and must be worth less on one that does not.
- Since 2026-12-30 some cards give other numbers at other stages, and 14, 23 and 40 hold for 3-2: see
  [Augments by stage](2026-12-30-augment-stages-design.md). The tables below give the stages as they are now, and the first numbers.
- Econ and item augments are added up in gold: 14, 23 and 40, at the Lungmen shop's prices, where a component is 7 and a
  relic is 15. Set 19 sits close: 14 gold in silver, 21 in Set 18's gold, 40 for a prismatic orb. Rewards that come late or
  need work may be worth more.
- If one misses, change the number, not the idea.
- **Measured in the second wave.** On the team that suits it, and on one that suits it less: Eternal Flame 7.7% and 2.2%,
  after 8 fights with a sacrifice. Landship Crew 8.2% and 1.7%. Four can only move in whole steps and were worth 2.7 to
  3.7%, so the designer had a small bonus added for units of their origin: 8% ATK and max health. With it, Family Reunion is
  worth 7.2% where it reaches a breakpoint and 5.2% where it does not, Third Halo 7.2% and 4.3%, Made Man 7.2% and 4.3%,
  Deeper Waters 6.2% and 5.8%.
- **In gold, against 23,** over 16 fights with the origin active, from 28 bot matches: Blood Debt about 26 (from only 2
  long Ursus runs), Title Sponsor about 21, Regular Customer about 22, Patient Investor about 18 and 16 health. The last three
  were worth 18, 12 and 10 before the designer had them raised. Bots rarely hold Yan, Ursus or Karlan for long, so those are
  estimates.
- For scale, a class is worth 2 to 4% at its first breakpoint and 14 to 19% at 6. Health is a share, not TFT's flat amount, because
  our units have other totals. Units count as econ, since they are gold already spent. Extra team size counts as combat.

## Left to the builder

File layout, names in code, how counters are stored, and which picture each augment gets.

## What TFT does

Read from all 297 entries of Set 19, the live set ([METAsrc](https://www.metasrc.com/tft/augments)), and from the
game's own data for Set 18 and earlier ([Community Dragon](https://raw.communitydragon.org/latest/cdragon/tft/)).

| Pattern | What we take from it |
| --- | --- |
| Many are one idea in two or three rarities: Ascension, Celestial Blessing, Verticality. | The same, so a player learns one idea and recognises it later. |
| Emblems come in every rarity. Silver: one at random. Gold: two at random, over time. Prismatic: a Circlet or Crown, which is a named emblem with an item and units. Sets 13 and 14 also had a gold Crest, a named emblem alone or with a unit. | Random in silver, Crest in gold, Crown in prismatic. |
| In Sets 18 and 19, extra team size is prismatic: New Recruit gives 1, Cursed Crown gives 2 at a price. | Both. Yan needs them (see below). |
| Some change one trait, and bring units that have it. | One for each of the ten origins. |
| The best econ ones change how you play: lose on purpose, give up interest, close the shop. | Loss Leader, Cash in Hand, Closed for Training, Borrowed Time and others do the same. |
| Many need things we lack: artifacts, radiant items, training dummies, duplicators, removers. | Left out. |

**Rarity odds.** All three rarities are rolled together at the start. On the 19.2 test server
([SeeMeta](https://seemeta.com/en/tft/set-19/rewards)):

| Round | Silver | Gold | Prismatic |
| --- | --- | --- | --- |
| 2-1 | 25.7% | 65.1% | 9.2% |
| 3-2 | 32.1% | 49.5% | 18.4% |
| 4-2 | 5.5% | 67.9% | 26.6% |

About 48% of matches contain a prismatic round. Three gold rounds is the most common match, at 20%. The roll uses
SeeMeta's table of combinations:

| 2-1 | 3-2 | 4-2 | Chance |
| --- | --- | --- | --- |
| Gold | Gold | Gold | 20.2% |
| Gold | Silver | Gold | 16.5% |
| Silver | Gold | Gold | 11% |
| Gold | Gold | Prismatic | 11% |
| Gold | Prismatic | Gold | 9.2% |
| Gold | Prismatic | Silver | 5.5% |
| Silver | Silver | Gold | 4.6% |
| Silver | Silver | Prismatic | 4.6% |
| Silver | Gold | Prismatic | 4.6% |
| Prismatic | Silver | Gold | 3.7% |
| Gold | Silver | Prismatic | 1.8% |
| Prismatic | Gold | Gold | 1.8% |
| Prismatic | Prismatic | Prismatic | 0.9% |
| Prismatic | Silver | Prismatic | 0.9% |
| Silver | Prismatic | Prismatic | 0.9% |
| Gold | Prismatic | Prismatic | 0.9% |
| Prismatic | Gold | Prismatic | 0.9% |
| Prismatic | Prismatic | Gold | 0.9% |

They add up to 99.9%, so they are used as weights.

## Reaching the last breakpoints

| Trait | Last | Units in the set | What it takes |
| --- | --- | --- | --- |
| Ursus, Laterano | 10 | 8 | 2 emblems and 10 slots: level 10, or level 9 with one extra slot |
| Yan | 11 | 9 | 2 emblems and **11 slots. Level 10 is not enough**: it also needs extra team size |
| Siracusa | 7 | 6 | 1 emblem and level 7 |
| Sui | 25 star levels | 9 | Without an emblem, 24 is the most while every 4- and 5-cost is at 2 stars. A 3-star emblem holder reaches 25 at level 9. So does Family Reunion without an emblem, with five units at 3 stars and four at 2: 23 star levels are enough |
| Rhodes Island, Abyssal Hunters, Karlan | 4, 4, 5 | 4, 4, 5 | Every unit. An emblem replaces any one of them |
| Vanguard, Protector, Brawler, Marksman, Bombardier, Swiftstriker | 6 | 6 | The same |
| Ambusher, Ritualist, Tactician | 5 | 5 | The same |
| Kazdel, Caster, Swordmaster, Supporter | 6, 6, 6, 5 | 7, 7, 9, 6 | Reachable already. An emblem gets there sooner |
| Kazimierz | 6 | 7 | Reachable already, and it has no emblem |

The trait web's note that the 10s and 11 wait for emblems is right for all but Yan, which waits for team size too.

## Silver

| Augment | Kind | Effect | Offered | From TFT |
| --- | --- | --- | --- | --- |
| Emergency Funds | econ | Gain 14 gold. | any | Crit Rune |
| Open Recruitment | econ | Gain 10 free rerolls. | 3-2, 4-2 | Rolling For Days |
| Trust Fund | econ | Interest you earn is also set aside. On 3-3, gain all of it. Gain 1 gold now. | 2-1 | Capital Gains |
| Hot Streak | econ | Your win streak becomes 4. Gain 4 gold. | 2-1 | Called Shot |
| Giant Killer | econ | Beating a player pays 1 gold, or 4 if they had more health than you. | 2-1, 3-2 | Kingslayer |
| Field Training | econ | Gain 10 EXP. | 2-1, 4-2 | Silver Spoon |
| Long Contract | econ | On reaching level 9, gain 27 gold. | 3-2 | Late Game Specialist |
| New Arrivals | econ | Gain two 1-cost units, two 2-cost units, a 3-cost unit and 5 gold. | 2-1 | One Twos Three |
| Familiar Face | econ | Gain a random 2-cost unit now, and the same one each time you level up. | 2-1 | Caretaker's Ally |
| Supply Drop | item | Gain 2 random components. | 3-2, 4-2 | Small Grab Bag |
| Finished Goods | item | Gain a random relic. | any | Item Grab Bag |
| Quartermaster | item | Choose 1 of 4 components. Gain 7 gold. | any | Iron Assets |
| Transfer Papers | item | Gain a random emblem. | 2-1, 3-2 | Branching Out |
| Starter Kit | item | Gain a component now and its partner after 3 player combats. Four versions: Marksman makes Avenger, Caster makes Bank of Gaul Check, Guard makes Ribbon of Honor, Defender makes Intoxicated Hymnoi. | 3-2 | the four Apprentices |
| Stockpile | item | Gain a Grindstone. After your units attack 600 times, gain 2 more. Versions for Oriron Cluster (55,000 damage dealt), Sugar Pack (5,500 SP spent) and Loxic Kohl (50,000 damage taken). | 2-1 | Backup Bows and its kin |
| Workshop Habit | item | Making a relic gives 2 free rerolls. | 2-1 | Crafted Crafting |
| Hold the Gate | combat | Your team gains 2% max health for each unit in your front row. | 3-2, 4-2 | Boxing Lessons |
| Suppressing Fire | combat | Your team gains 6% ATK, and 3% more every 5 seconds. | 3-2, 4-2 | Focused Fire |
| Second Phase | combat | After 12 seconds, your team deals 30% more damage. | 3-2, 4-2 | Partial Ascension |
| Originium Dust | combat | Every 2 seconds, enemies in their front two rows lose 8 armor and resistance. | 3-2, 4-2 | Corrosion |
| Field Dressing | combat | Your team heals for 12% of the damage it deals. | 3-2, 4-2 | Celestial Blessing |
| Close Ranks | combat | Each unit gives those next to it 10 armor and resistance. | 3-2, 4-2 | Group Hug |
| Twin Gatekeepers | combat | With exactly 2 units in your front row, both gain 15% max health and 25 armor and resistance. | 3-2, 4-2 | Twin Guardians |
| Travelling Light | combat | Units without items gain 22 armor and resistance. | 3-2 | Makeshift Armor |

## Gold

| Augment | Kind | Effect | Offered | From TFT |
| --- | --- | --- | --- | --- |
| Emergency Funds II | econ | Gain 23 gold. | 3-2, 4-2 | Gain 21 Gold |
| Loss Leader | econ | Losing to a player pays 2 gold and a free reroll. | 2-1 | Calculated Loss |
| Savings Account | econ | Your interest limit rises to 7. After 50 gold of interest, gain 25 gold. | 2-1 | Savings Account |
| Cash in Hand | econ | You earn no more interest. Gain 3 gold now and before every player combat. | 2-1 | Hustler |
| Daily Recruitment | econ | Gain a free reroll every round. Gain 5 gold. | 2-1, 3-2 | Trade Sector |
| Combat Records | econ | A player combat gives 2 EXP if you win and 3 if you lose. | 2-1 | Patient Study |
| Headhunting Spree | econ | On reaching level 8, gain 20 free rerolls. | 3-2 | Epic Rolldown |
| Borrowed Time | econ | Gain 33 gold. Your next augment is one rarity lower. | 2-1, 3-2 | Advanced Loan |
| Closed for Training | econ | Your shop closes, Buy EXP included, for the rest of this round and the next 3. Then gain 32 EXP. | 2-1 | Time Skip |
| Elite Induction | econ | The next 4-cost unit you buy becomes 2-star. Gain 15 gold. | 4-2 | ReinFOURcement |
| Star Hires | econ | Gain 2 random 5-cost units and 2 of the same component. | 4-2 | Duo Queue |
| Supply Drop II | item | Gain 3 random components and 2 gold. | 3-2, 4-2 | Big Grab Bag |
| Crest | item | Gain a named emblem and one unit of that trait. One version for each trait that has an emblem. | 2-1, 3-2 | the Crests of Sets 13 and 14 |
| Open Dossier | item | Choose 1 of 4 emblems, all of traits you field. | 3-2, 4-2 | ours |
| Foreign Postings | item | Gain a random emblem now and another after 3 player combats. | 2-1, 3-2 | Spreading Roots |
| Made to Order | item | Choose 1 of 4 relics. Gain 7 gold. | any | ours, after Portable Forge |
| Specialist Workshop | item | Gain a random relic made with a named component, and that component. | 3-2, 4-2 | Swordsmith and its kin |
| Production Line | item | The next relic you make is made twice. Gain 7 gold. | 2-1, 3-2 | Another One! |
| Salvage Yard | item | Gain a random relic now and a component after 4 player combats. Selling a unit breaks its relics into components. | any | Salvage Bin |
| Glass Cannon | combat | Units in your back row start at 80% health and deal 40% more damage. | 3-2, 4-2 | Glass Cannon II |
| Second Phase II | combat | After 12 seconds, your team deals 50% more damage. | 3-2, 4-2 | Ascension |
| Field Dressing II | combat | Your team heals for 18% of the damage it deals. | 3-2, 4-2 | Celestial Blessing II |
| Common Cause | combat | Each unit gains 2% ATK and 2 armor and resistance for each ally that shares a trait with it. | 3-2, 4-2 | Verticality II |
| Joint Operation | combat | Your team deals 2.5% more damage for each trait at its first breakpoint. | 3-2, 4-2 | Bronze For Life |
| New Colours | combat | Gain a random emblem. Emblem holders gain 25% max health and 20% attack speed. | 2-1, 3-2 | Legion Of Threes |
| Fatal Precision | combat | Your team gains 15% critical chance, and its abilities can crit. | 3-2, 4-2 | Jeweled Lotus |
| Emergency Rescue | combat | The first time each unit falls below 35% health, it heals 15% of its max health. | 3-2, 4-2 | Last Second Save |
| For the Fallen | combat | After 3 of your units fall, the rest gain 22% ATK and 22 armor and resistance. | 3-2, 4-2 | Avenge The Fallen |
| Field Generator | combat | Units with an item gain 10% max health and 1.5 SP a second. Gain a Sugar Pack. | 3-2, 4-2 | Cybernetic Uplink |
| Field Armament | combat | Units with an item gain 10% max health and 12% attack. Gain an Oriron Cluster. | 3-2, 4-2 | Cybernetic Implants |
| Mentors | combat | Your 4- and 5-cost units gain 3% max health and 3.5% attack speed for each 1- and 2-cost unit you field. | 3-2, 4-2 | Little Buddies |

### One for each origin

All gold. Each is offered only to players who field at least 2 different units of the origin (my call). Those that build up are
offered early. All are ours.

| Augment | Kind | Origin | Effect | Offered |
| --- | --- | --- | --- | --- |
| Blood Debt | econ | Ursus | Each fallen Despot gives 1 more Infamy. Gain Zima and Crownslayer. | 2-1, 3-2 |
| Eternal Flame | combat | Kazdel | Each fight with a sacrifice gives Kazdel units 1.5% ATK and max health for the rest of the match. Gain W and Ines. | 2-1, 3-2 |
| Landship Crew | combat | Rhodes Island | Under One Roof also counts different classes, at 50% strength. Gain Closure. | any |
| Family Reunion | combat | Sui | The first Sui unit you raise to 3 stars counts for 2 more star levels. Sui units gain 8% ATK and max health. Gain Zuo Le and Leizi. | any |
| Third Halo | combat | Laterano | Gain 1 more Mark of Empathy. Laterano units gain 8% ATK and max health. Gain Exusiai. | any |
| Regular Customer | econ | Yan | Everything in the Lungmen shop costs 20% less. Gain 35 LMD and Swire. | 2-1, 3-2 |
| Title Sponsor | econ | Kazimierz | Every 20 Glory you collect pays 1 gold. Gain Gravel and Flametail. | 2-1, 3-2 |
| Made Man | combat | Siracusa | You may have 1 more Mob Boss. Siracusa units gain 8% ATK and max health. Gain Suzuran. | any |
| Deeper Waters | combat | Abyssal Hunters | Choose 1 more Hunter's Tool. Abyssal Hunters gain 8% ATK and max health. Gain Specter. | any |
| Patient Investor | econ | Karlan | Losing to a player costs 2 less health and gives 6 more Silver Shards. Gain Gnosis. | 2-1, 3-2 |

## Prismatic

| Augment | Kind | Effect | Offered | From TFT |
| --- | --- | --- | --- | --- |
| Lungmen Investor | econ | Gain 22 gold. Your interest limit rises to 10. | 2-1 | Hedge Fund |
| Monthly Card | econ | Gain 7 gold now and every round. | 4-2 | Money Monsoon |
| Fast Track | econ | Buying EXP gives 2 more. Gain 8 EXP. | 2-1 | Level Up! |
| Endless Headhunting | econ | Gain 16 free rerolls now and 3 every round. | 4-2 | Commerce Core |
| Welcome Party | econ | Each level gained gives 1 gold and a 2-star unit. Its cost is your level minus 4, from 1 to 5. | 2-1 | Birthday Present |
| Full Potential | econ | Gain a random 3-star 1-cost unit and 31 gold. | 2-1 | Build A Bud |
| Premium Contract | econ | Now and at the start of the next 2 stages, gain a 5-cost unit, a 2-star 1-cost unit and 5 gold. | 3-2 | Luxury Subscription |
| Supply Line | item | Gain a random component now and at the start of the next 6 rounds. | 2-1 | Buried Treasures |
| Full Warehouse | item | Gain 5 random components and 5 gold. | 3-2, 4-2 | Min-Max |
| Masterwork Order | item | Choose 1 of 5 relics, twice. Gain 10 gold. | any | ours, after Radiant Relics |
| Crown | item | Gain a named emblem, a relic and a unit of that trait. One version for each trait that has an emblem. | any | the Crowns |
| Sworn Kin | item | Gain 2 emblems of the origin you field most, among those that have one. Needs 4 units of it. | 3-2, 4-2 | ours |
| Citizen of Terra | item | Gain a random emblem now and at the start of every stage. | 2-1 | Flexible |
| Extra Dormitory | combat | You may field 1 more unit. Gain a random 4-cost unit. | 3-2, 4-2 | New Recruit |
| All Hands on Deck | combat | You may field 2 more units. Your team loses 14% max health, and losing to a player costs twice the health. | 2-1, 3-2 | Cursed Crown |
| Colossus | combat | Your team grows, and gains 25% max health. | 3-2, 4-2 | Giant and Mighty |
| Second Phase III | combat | Your team deals 20% more damage, rising to 50% after 15 seconds. | 3-2, 4-2 | Final Ascension |
| Field Dressing III | combat | Your team heals for 25% of the damage it deals. Healing past full health becomes a shield of up to 30% max health. | 3-2, 4-2 | Celestial Blessing III |
| Common Cause II | combat | Each unit gains 4% ATK and 3.5 armor and resistance for each ally that shares a trait with it. | 3-2, 4-2 | Verticality III |
| Behind the Shieldwall | combat | Units in your back two rows gain 10% ATK for each unit in your front row. | 3-2, 4-2 | Hold the Line |
| Fatal Precision II | combat | Your team gains 30% critical chance and 15% critical damage, and its abilities can crit. | 3-2, 4-2 | Jeweled Lotus II |
| Backs to the Wall | combat | Your team gains 0.2% max health and 0.35% attack speed for each health you have lost. | 2-1 | Comeback Story |
| Rising Tempo | combat | Your team gains 14% attack speed, and 2% more each round. | 2-1 | Pumping Up III |

## Crests and Crowns

A Crest gives the emblem and its unit. A Crown gives the emblem, its unit and a relic made for that unit's role.

| Trait | Crest unit | Crown unit | Crown relic |
| --- | --- | --- | --- |
| Ursus | Crownslayer | FrostNova | Ball Juice |
| Kazdel | Hoederer | Mudrock | Bedrock |
| Rhodes Island | Closure | Warfarin | Surging Feast |
| Sui | Nian | Dusk | Brilliant Lament |
| Laterano | Mostima | Lemuen | Scout's Scope |
| Yan | Jieyun | Hoshiguma | Hand of Spikes |
| Siracusa | Aosta | Penance | Living Woodplate |
| Abyssal Hunters | Skadi | Ulpianus | Castle's Offspring |
| Karlan | Gnosis | SilverAsh | Vieux Vanguard's Blade |
| Vanguard | Gravel | Patriot | Finshell Shield |
| Protector | Nian | Yu | Frost Buck's Pauldron |
| Brawler | Chongyue | Hoshiguma | Intoxicated Hymnoi |
| Marksman | Faust | Fartooth | Rusted Razor |
| Swiftstriker | Vulpisfoglia | Lee | Emergency Active Agent |
| Swordmaster | Degenbrecher | Qiubai | Ribbon of Honor |
| Ambusher | Ines | Cliffheart | Hand of Branding |
| Bombardier | Mostima | Lin | Black Tulip |
| Caster | Gnosis | Ling | Clotheskaz |
| Ritualist | Nightingale | Pramanix | Pulse of the Ocean |
| Supporter | Closure | Warfarin | Surging Feast |
| Tactician | Swire | Vigil | Bloodbath |

If the set editor later takes a unit out of its trait, the check of the set says so, and any other unit of that trait at 3
cost or less is given instead.

## Left out

- Artifacts, radiant items, removers, reforgers, duplicators and dummies: we have none of them.
- Augments that change a single unit's skill (Set 19's Punch Line, Bite Marks). They need a skill and a look each. Worth a second wave.
- Prismatic trait quests (Set 19's Heartsteel, Ionic Spark, K/DA and Pentakill). Our last breakpoints already do that job.
- Pure gambles such as Call To Chaos and Pandora's Items. They reward luck, and the designer wants skill.
