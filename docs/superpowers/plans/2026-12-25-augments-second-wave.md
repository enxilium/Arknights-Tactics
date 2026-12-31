# Augments, Second Wave: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

Status: checked against the design and the code on 25 December 2026. Approved by the owner with all four changes, and built the same day.

**Goal:** The last 16 augments: six that change how you shop and craft, and one for each of the ten origins. That makes 88.

**Architecture:** The rows join the table in `augments/list.ts`. Effects between fights are new hooks in `MATCH_CODE`, which `Game` calls where it already buys, sells, lends and settles. Effects in fights either use `FIGHT_CODE`, or let an origin's own code ask its side for an augment's numbers.

**Tech Stack:** TypeScript run directly by Node, `node:test`, Next 16, React 19. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-25-augments-design.md`. Where this plan and the spec differ, the two lists below say so, and Task 5 writes them into the spec.

## Changes to the design that need the owner's yes

| Augment | The design says | This plan says | Why |
| --- | --- | --- | --- |
| Stockpile | 1000 attacks, nothing for the other three | 600 attacks, 55,000 damage dealt, 5,500 SP spent, 50,000 damage taken | In 28 bot matches 1000 attacks took about 20 fights, and over half of those who took it at 3-2 never got there. 600 takes 11 to 13, and the other three are what teams do in the same time |
| Title Sponsor | 1 gold for 50 Glory | 1 gold for 25 | Kazimierz (2) collects about 27 Glory a fight, so 50 pays about 9 gold in 16 fights, plus 3 for the units. The target is 23 |
| Elite Induction | 7 gold | 15 gold | The two extra copies are worth 8. With 15 that makes 23 |
| Salvage Yard | Nothing | Never offered with Workshop Habit | Making a relic, selling its holder and making it again would give endless free rerolls |

**Worth knowing:** Family Reunion makes Sui 25 reachable at level 9 without an emblem. All nine Sui units reach 24 star levels today, and 23 are now enough: five of them at 3 stars and four at 2.

## Rules the design leaves open (the builder's calls)

- **Offered:** the origin augments that build up (Blood Debt, Eternal Flame, Regular Customer, Title Sponsor, Patient Investor) at 2-1 and 3-2. The other five in any round. "At least 2 units" means 2 different ones, emblem holders included.
- **Closed for Training:** closes for the rest of the round and the 3 rounds with planning after it, then gives the EXP and a fresh shop as the next planning opens. Counting the current round would reward taking the card at the last moment. Closed means no units, rerolls or EXP. Selling and the Lungmen shop stay open. Its cards go back to the pool.
- **Borrowed Time:** a silver offer stays silver. The lower rarity also holds for that offer's rerolls. Other players are not affected.
- **Elite Induction:** units bought from the Lungmen shop count too, unless they have 2 stars already. If the pool lacks 2 more copies, or there is room only for a merge, the unit comes as usual and the augment waits for the next.
- **Production Line:** counts relics made on a unit or on the item bench, not relics given. The second one goes to the item bench.
- **Salvage Yard:** relics only. Components, emblems and what traits lend are returned as today. Also for a unit sold because there is no room.
- **Stockpile and Eternal Flame** count every fight, those against the game's enemies too. Helpers such as Theresa do not count. A second strike of the same attack is not an attack.
- **Family Reunion:** marks the first unit with Sui at 3 stars, its own trait or an emblem's. If there are several when it is taken, the dearest. The mark is gone if the unit is sold.
- **Patient Investor:** 2 less after All Hands on Deck has doubled it, never below 0. The Shards come only while Karlan is active, as its own do.
- **Third Halo, Made Man, Deeper Waters:** one more of what the origin lends, only while it is active. At Laterano (10) everyone has the bonus already, so a third Mark adds nothing there.
- **Regular Customer:** prices are rounded to the nearest LMD, at least 1. Wares already laid out get cheaper at once.
- **Title Sponsor** is not in the income forecast, since nobody knows how many will fall. Loot is left out for the same reason.

## Global Constraints

- Commit only when the owner asks, under their own git identity, with no Claude attribution.
- Another session may be editing the same files. Reread a file right before changing it, and never restore or overwrite work that is not yours.
- Read the relevant guide in `node_modules/next/dist/docs/` before writing Next.js code.
- The same seed gives the same match. Use `game.rng`, `game.luck` or the fight's `rng`, never `Math.random`.
- Every number of an augment is in its `numbers` and on its card, and the code reads it from there.
- Player-facing text says "gold". No hint lines or filler. One spacing scale, one type scale.
- A copied board fights with its owner's augments, and its owner's counters, gold and items do not move.
- Every task ends with `npm test`, `npm run typecheck` and `npm run lint` passing. Before this work: 448 tests pass.

## Review Focus

- The shop closes while its cards are out of the pool, or locked: every copy goes back, and the lock is lifted (Task 2).
- Elite Induction with a full bench, or with too few copies left: nothing is lost, and the player pays the usual price (Task 2).
- The offer after Borrowed Time is rerolled, or its owner is knocked out first: no card of the wrong rarity (Task 2).
- An origin drops below its breakpoint with a third Mark, Kingpin or tool in use: it is taken back as the next fight begins, like the others (Task 4).
- The set editor takes a unit out of the origin whose augment gives it: another of that origin comes, and the check of the set says so (Task 3).

## Files

| File | Job |
| --- | --- |
| `lib/game/augments/list.ts` | The 16 rows, `AugmentDef.origin`, their texts and counters |
| `lib/game/augments/versions.ts` | `STOCKPILES`, `COMPANIONS` |
| `lib/game/augments/offers.ts` | Origin condition, pairs never offered together, `lowered` |
| `lib/game/augments/match.ts` | New hooks and the effects between fights |
| `lib/game/augments/fight.ts` | Eternal Flame |
| `lib/game/game.ts` | Calls the hooks. Closed shop, raised purchase, salvage, extra lent items |
| `lib/game/combat.ts`, `trait-kit.ts`, `traits.ts`, `origins.ts` | Counters of a fighter, `TraitField.augment`, extra star levels, Ursus and Rhodes Island |
| `lib/game/lungmen.ts`, `income.ts`, `bot.ts`, `check-set.ts` | Discount, forecast, bots, notes |
| `app/play/hud.tsx`, `augments.tsx`, `play.css` | Closed shop, long numbers |
| `lib/art-files.ts` | 16 pictures |

Each task adds its own rows to the list, so nothing is offered before it works. Update the count in `tests/augment-list.test.ts` ("the first wave has 72 augments") each time: silver, gold, prismatic are 24, 28, 23 after Task 1, then 24, 31, 23, then 24, 35, 23, and 24, 41, 23 at the end.

---

### Task 1: Pictures, and the three that work with items

**Files:** Modify `lib/art-files.ts`, `augments/list.ts`, `versions.ts`, `offers.ts`, `match.ts`, `combat.ts`, `game.ts`, `app/play/augments.tsx`. Test `augment-list`, `augment-match`, `augment-fight`, `offers`.

**Produces:**
```ts
// match.ts
type Ending = { fight: Fight; side: Side; /** Glory the player collected. */ glory: number };
MatchCode.crafted?(g: Giver, me: Taken, made: Item): void;
/** After every fight, against the game's enemies too. */
MatchCode.ended?(g: Giver, me: Taken, end: Ending): void;
/** Selling a unit breaks its relics into components. */
MatchCode.salvage?: true;
Giver.relic(which?: { id: string } | { with: string } | { parts: [string, string] }): void;
// versions.ts
STOCKPILES: Record<"bow" | "steel" | "sugar" | "kohl", { need: number; deed: string; of: string }>;
// Fighter in combat.ts, 0 at first, beside damageDealt
attacks: number; spent: number; taken: number;
```

| Row | Kind, rounds | Text | Numbers |
| --- | --- | --- | --- |
| silver `stockpile` Stockpile | item, EARLY | Gain {component}. After your units {deed}, gain {more} more. | more 2 |
| gold `production-line` Production Line | item, ANY | The next relic you make is made twice. Gain {gold} gold. | gold 7 |
| gold `salvage-yard` Salvage Yard | item, EARLY | Gain a random relic now and a component after {combats} player combats. Selling a unit breaks its relics into components. | combats 4 |

`STOCKPILES`, as `need`, `deed`, `of`: bow 600, "attack 600 times", "attacks"; steel 55000, "deal 55,000 damage", "damage dealt"; sugar 5500, "spend 5,500 SP", "SP spent"; kohl 50000, "take 50,000 damage", "damage taken". `versionsOf("stockpile")` is its keys, and the version's name is the component's, as with Specialist Workshop.

- [ ] **Step 1: Pictures.** Choose 16 `rogueitem` pictures that neither `AUGMENT_ICON` nor `RELICS` uses, one for each new id in this plan. Look at the candidates on one sheet, magnified. Add all 16 to `AUGMENT_ICON` now, since "every augment has a picture no other thing has" fails for a row without one. Run `npm run assets`: it downloads them from the repository the other pictures come from. Expected: 353 of 353.
- [ ] **Step 2: Write the failing tests.**
  - Stockpile, for each version: the component comes at once. In a finished fight, `attacks`, `damageDealt`, `spent` and `taken` of the player's own units are added to `count`, and nothing of a helper's. Two more come when `need` is reached, once. `progressOf` gives `"412 of 600 attacks"` and `"31,200 of 55,000 damage dealt"`, and null once done.
  - `Fighter.attacks` goes up once for an attack that strikes twice. `spent` goes up by the SP a skill used.
  - Production Line: a relic made with `join`, and in a second match with `equip`, comes twice with two `uid`s. The next does not. A relic that is given does not count. `progressOf` gives `"Waits for a relic"` at first and null after.
  - Salvage Yard: selling a unit that holds a relic, a component, an emblem and a Kingpin returns the relic's two components and the others whole. Without the augment the relic comes back whole. The component comes after the 4th player combat.
  - Offers: Workshop Habit is never offered with Salvage Yard, nor the other way round, in 1500 draws.
  - An owner whose copied board fought: `count` has not moved.
- [ ] **Step 3: Run** `node --import ./tests/frozen-set.mjs --test tests/augment-match.test.ts tests/augment-fight.test.ts tests/augment-list.test.ts tests/offers.test.ts`. Expected: FAIL, `Unknown augment: stockpile`.
- [ ] **Step 4: Implement.** `strike` counts an attack where `first` is true, `release` counts SP before it is emptied, and `damage` adds `dealt` to the target's `taken`. `Game.reward` calls `ended` last, for every fight. `Game.sell` and `gainUnit` return items through one private function that looks for `salvage`. `drawCard`'s rule for Cash in Hand becomes a list of pairs that exclude each other. `Words` in `augments.tsx` keeps `55,000` whole and bold.
- [ ] **Step 5: Run all checks.** Expected: PASS. In `offers.test.ts`, "nothing shown before comes back" must list the versions of Stockpile as it does those of Starter Kit.

### Task 2: The three that change the shop and the offer

**Files:** Modify `augments/list.ts`, `match.ts`, `offers.ts`, `game.ts`, `income.ts`, `bot.ts`, `app/play/hud.tsx`, `play.css`. Test `augment-match`, `offers`, `augment-list`.

**Produces:**
```ts
// match.ts. The first two only work out amounts, so the forecast uses them too.
/** Plannings until the shop opens again. 0 while it is open. */
MatchCode.shut?(me: Taken): number;
/** EXP that the start of a round brings besides the usual. Asked before `paid`. */
MatchCode.lesson?(me: Taken): number;
Giver.closeShop(): void;
// offers.ts
lowered(rarity: Rarity, by: number): Rarity;
// Game
closedFor(player: Player): number;
```

| Row | Kind, rounds | Text | Numbers |
| --- | --- | --- | --- |
| gold `borrowed-time` Borrowed Time | econ, EARLY | Gain {gold} gold. Your next augment is one rarity lower. | gold 33 |
| gold `closed-for-training` Closed for Training | econ, LATE | Your shop closes for {rounds} rounds. Then gain {xp} EXP. | rounds 3, xp 32 |
| gold `elite-induction` Elite Induction | econ, LATE | The next 4-cost unit you buy becomes 2-star. Gain {gold} gold. | gold 15 |

- [ ] **Step 1: Write the failing tests.**
  - Borrowed Time taken at 2-1, for each rarity at 3-2: this player's three cards are one rarity lower, silver stays silver, all other players' cards are not. A rerolled card is lower too. The offer at 4-2 has the usual rarity.
  - Closed for Training taken at 3-2 with a locked shop: `shop` is empty, `locked` is false, and pool, shops and units add up as before. `buy`, `reroll`, `buyXp` and `toggleLock` return false. `sell` and `trade` work. `closedFor` is 4, then 3, 2 and 1 in the plannings of 3-3, 3-5 and 3-6, and 0 in 3-7, where 32 EXP have come and the shop is drawn for the level they bring.
  - `forecast` in 3-6 with Long Contract, at a level the 32 EXP lift to 9: it includes the 27 gold, and `next(game)` pays exactly the total.
  - Elite Induction: a 4-cost bought for 4 gold has 2 stars, 3 copies have left the pool, and selling returns 3. The second one has 1 star. A 3-cost does not use it up. With 1 copy left in the pool the unit has 1 star and the augment still waits. A 1-star 4-cost from the Lungmen shop is raised.
  - Elite Induction with a full bench: with two 1-star copies there, buying the third merges them and the augment still waits. Without them `buy` returns false, and gold, shop and pool are as before.
  - `progressOf`: Closed for Training `"1 of 3 rounds"`, Elite Induction `"Waits for a 4-cost unit"`, and null once done.
- [ ] **Step 2: Run them.** Expected: FAIL, `Unknown augment: borrowed-time`.
- [ ] **Step 3: Implement.** `offerAugments` lowers the rarity once for each Borrowed Time whose `count` is 0 and sets it to 1. `rerollCard` takes the rarity of the cards on the table, not of the round. Closed for Training raises `count` in `paid`; `nextRound` adds `lesson` to `XP_PER_ROUND` and fills the shop only if it is open. `forecast` adds `lesson` in the same place. One private function places a bought unit for `buy` and `trade`: it takes two more copies, tries a 2-star, and gives them back and places a 1-star if that finds no room. Bots do not try to buy, level or reroll while closed.
- [ ] **Step 4: The closed shop.** Over the five empty places of the shop lies one plate in the style of the round's paper plates: **Closed for training**, and under it **Opens in 2 rounds** ("Opens next round" at 1). Buy EXP, Reroll and the lock are disabled. Gold, interest, streak and the sell area stay as they are.
- [ ] **Step 5: Run all checks.** Expected: PASS.

### Task 3: Origin augments, and the four that pay

**Files:** Modify `augments/list.ts`, `versions.ts`, `offers.ts`, `match.ts`, `combat.ts`, `trait-kit.ts`, `origins.ts`, `lungmen.ts`, `game.ts`, `bot.ts`, `check-set.ts`. Test `augment-list`, `augment-match`, `augment-fight`, `offers`, `yan`, `ursus`, `check-set`.

**Consumes:** `ended` from Task 1. **Produces:**
```ts
// list.ts. Offered only to players who field 2 different units of it.
AugmentDef.origin?: string;
// versions.ts
COMPANIONS: Record<string, { origin: string; units: string[] }>;
/** The units an augment gives. One that has left the origin gives way to another of it, as with Crests. */
companions(id: string): string[];
// trait-kit.ts
/** The numbers of an augment this side has, or null. */
TraitField.augment(id: string): Numbers | null;
// match.ts
MatchCode.discount?: number;   // percent, at the Lungmen shop
MatchCode.mercy?: number;      // less health lost to a player
MatchCode.shards?: number;     // more Silver Shards for a loss
Giver.lmd(amount: number): void;
```

| Row (all gold, econ, EARLY) | Text | Numbers | Origin and units |
| --- | --- | --- | --- |
| `blood-debt` Blood Debt | Each fallen Despot gives {infamy} more Infamy. Gain {units}. | infamy 1 | ursus: zima, crownslayer |
| `regular-customer` Regular Customer | Everything in the Lungmen shop costs {off}% less. Gain {lmd} LMD and {units}. | off 20, lmd 15 | yan: swire |
| `title-sponsor` Title Sponsor | Every {need} Glory you collect pays {gold} gold. Gain {units}. | need 25, gold 1 | kazimierz: gravel, flametail |
| `patient-investor` Patient Investor | Losing to a player costs {health} less health and gives {shards} more Silver Shards. Gain {units}. | health 2, shards 3 | karlan: gnosis |

- [ ] **Step 1: Write the failing tests.**
  - Every `COMPANIONS` unit is of its origin in the real set, and every `origin` is an origin. With a unit taken out of its origin, `companions` gives another of it and `checkSet` returns one note naming the augment.
  - Offers: with 1 unit of an origin its augment never comes, with 2 it does. Two copies of one unit are 1. An emblem holder counts. For each round, exactly the rows open in it come.
  - A bot takes an origin augment of a trait it fields three times as often as another card.
  - Blood Debt: a side with it gets `multiplier + 1` Infamy for each fallen Despot, at every level of Ursus. A side without it, and its rival, get what they do now.
  - Regular Customer: a ware of 21 LMD costs 17, one of 3 costs 2. Wares already laid out change when it is taken. 15 LMD come even without Yan.
  - Title Sponsor: collecting 60, then 40 Glory pays 2 gold, then 2. The 5% that Kazimierz (6) adds counts as collected. `progressOf` shows the Glory toward the next gold: `"10 of 25 Glory"`.
  - Patient Investor: a loss costs 2 less than without it, with All Hands on Deck twice the loss minus 2, and never less than 0. A draw costs the same as before. `match.damage` shows the lower number. With Karlan active a loss gives 3 more Shards, without it none.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** Move the count of different units out of `swornKin` so that both rules use it. `TraitField.augment` reads the fight's `backing`, so a copied board has its owner's. `layOut` takes the discount, and `receive` prices the open market again. `pickAugment` compares `augment(id).origin` as it does `version`.
- [ ] **Step 4: Run all checks.** Expected: PASS. "Augments keep to their rounds and kinds" in `offers.test.ts` fields only Ursus, so it must leave out other origins.

### Task 4: The six that fight

**Files:** Modify `augments/list.ts`, `versions.ts`, `match.ts`, `fight.ts`, `combat.ts`, `traits.ts`, `origins.ts`, `game.ts`. Test `augment-fight`, `augment-match`, `sui`, `emblems`.

**Consumes:** `origin`, `COMPANIONS`, `TraitField.augment`, `ended`. **Produces:**
```ts
/** More of what an origin lends, by item id, and "tool" for Hunter's Tools. Only while the origin is active. */
MatchCode.lends?: Readonly<Record<string, number>>;
/** Star levels a unit counts for besides its own, for a trait that counts those. */
OwnedUnit.reunion?: number; Entrant.reunion?: number; Fighter.reunion: number;
Fielded = string | { id: string; star: number; items?: readonly Item[]; reunion?: number };
```

| Row (all gold, combat) | Rounds | Text | Numbers | Origin and units |
| --- | --- | --- | --- | --- |
| `eternal-flame` Eternal Flame | EARLY | Each fight with a sacrifice gives Kazdel units {each}% ATK and max health for the rest of the match. Gain {units}. | each 1 | kazdel: w, ines |
| `landship-crew` Landship Crew | ANY | Under One Roof also counts different classes, at {share}% strength. Gain {units}. | share 50 | rhodes: closure |
| `family-reunion` Family Reunion | ANY | The first Sui unit you raise to 3 stars counts for {stars} more star levels. Gain {units}. | stars 2 | sui: zuole, leizi |
| `third-halo` Third Halo | ANY | Gain {marks} more Mark of Empathy. Gain {units}. | marks 1 | laterano: exusiai |
| `made-man` Made Man | ANY | You may have {bosses} more Mob Boss. Gain {units}. | bosses 1 | siracusa: suzuran |
| `deeper-waters` Deeper Waters | ANY | Choose {tools} more Hunter's Tool. Gain {units}. | tools 1 | abyssal: specter |

- [ ] **Step 1: Write the failing tests.**
  - Eternal Flame: a fight in which this player's own side sacrificed someone raises `count` by 1 however many it was, against the game's enemies too, and one without does not. At `count` 8 Kazdel units, emblem holders included, have 8% more ATK and max health, and others nothing. `progressOf` gives `"8% now"`.
  - Landship Crew: with Rhodes Island active, 3 origins and 4 classes give what 5 origins give without it. Not active: nothing. A class that comes from an emblem counts.
  - Family Reunion: a 3-star Sui unit counts for 5, in `game.trait`, in the fight and for Sui's free rerolls. A second one counts for 3. With two when it is taken, the dearer is marked. Sold: the mark is gone and does not move. Nine units with 23 star levels, one of them marked, reach Sui 25, and with 22 they do not. A bench unit is marked but counts only once fielded.
  - Third Halo, Made Man and Deeper Waters: while the origin is active there is one more Mark or Kingpin, or one more tool to choose, at once when the augment is taken. Not active: none. After the origin has gone, `beginCombat` takes all back, from units too. Three tools are three different ones.
  - Two Kingpins on two Siracusans in a fight make both Mob Bosses.
- [ ] **Step 2: Run them.** Expected: FAIL. Add the five without fight code of their own to `outside` in "every combat augment that changes a fight has code".
- [ ] **Step 3: Implement.** `countTraits` adds `reunion` to `star`, so every place that counts traits agrees. In `Fight`, `trait`, `working` and Joint Operation all count from one function that turns a fighter into a `Fielded`. One private `Game` function sets the mark, called after units merge and when an augment or emblem is taken. `Game.lends` and one shared count of tools add `MatchCode.lends`, and both `lend` and `reclaim` use them. `receive` calls `lend` for an augment that has `lends`.
- [ ] **Step 4: Run all checks.** Expected: PASS.

### Task 5: Balance, by eye, and the documents

**Files:** Modify `scripts/balance-augments.ts`, `augments/list.ts`, `README.md`, and the specs for augments and the trait web.

- [ ] **Step 1: Scenes** for the six combat augments, each on a team of its origin and one that suits it less. A scene can now ask for a number of units of a trait, and for lent items of which only the augmented side has one more.

| Augment | Suits it | Suits it less |
| --- | --- | --- |
| Eternal Flame | 6 Kazdel, count 8 | 2 Kazdel, count 8 |
| Landship Crew | 4 Rhodes Island, many classes | 2 Rhodes Island |
| Family Reunion | Sui 2 star levels below 10, one 3-star | Sui at 10, one 3-star |
| Third Halo | 4 Laterano | 2 Laterano |
| Made Man | 4 Siracusa | 3 Siracusa |
| Deeper Waters | 3 Abyssal Hunters | 2 Abyssal Hunters |

- [ ] **Step 2: Tune.** 7%, give or take 1.5, on the first team, and less on the second. Change `each` and `share` if they miss. The other four can only move in whole steps, so list them for the owner instead, as Extra Dormitory was. The units given are not part of the measure.
- [ ] **Step 3: Add up the econ and item ones** against 14 and 23 gold: relic 15, component 7, EXP 1 each. For Blood Debt, Title Sponsor, Regular Customer and Patient Investor, count in 28 bot matches what a player with the origin active would earn from 2-1 on. Extend "augments that give everything at once are worth their rarity in gold" only by those that do. List whatever misses by more than 5.
- [ ] **Step 4: Whole matches.** 40 matches of eight bots, in which each of the 16 is given to a bot at least twice, play to the end. The pool holds every unit again afterwards, and no error is thrown.
- [ ] **Step 5: By eye**, magnified, at 1080, 1440 and 1920 wide: a card of each kind, Stockpile's long numbers, every counter in the row at the bottom left, the closed shop in each of its rounds, a third Hunter's Tool, and a Lungmen shop at the lower prices. **Show the owner the closed shop**, the one new thing on screen.
- [ ] **Step 6: Documents.** Put the two lists at the top of this plan and the final numbers into the augments spec, with 88 built and the two waves done. Correct its row for Sui under "Reaching the last breakpoints". Update the augments line and table in `README.md`. Then run all checks.
