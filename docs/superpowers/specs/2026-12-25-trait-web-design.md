# The full trait web

> **The web in this document was replaced on 30 December 2026** by [the trait web rework](2026-12-29-trait-web-rework-design.md): the members,
> the pairs and the table of units with two classes. What the traits do still holds, unless the new document says otherwise.

Status: approved by the designer on 25 December 2026 and built in full. The tables below hold the
starting numbers. `lib/game/set.json` holds the balanced ones. The web was revised the same day:
**where "Revision" below differs from the rest, it wins.**

## Revision

The designer has since reworked the web in the set editor, so `lib/game/set.json` is the record of
its members, breakpoints and texts. Every trait's text now has its code. Where a text left the
details open, the code decides them. These are the builder's calls:

| Trait | What was decided | Where |
| --- | --- | --- |
| Ursus | Chests at 10, 25, 50, 80 and 120 Infamy, then every 40. At 10, each Ursus unit gets up once (`survive`). Raised on 27 December 2026: 45, 60, 75 and 90% more damage to the Despot, and a burn of 120 to 150%. | `ursus.ts` |
| Kazdel | The hex is the middle of the third row. The sacrifice's health, attack and power are split between the Kazdel units (`sacrifice`), who still count it for traits. An only unit is never taken. Theresa rises only if someone was given. | `kazdel.ts` |
| Sui | Breakpoints count star levels, each different unit once at its best. The first level is meant to be easy: a 2-star and a 1-star are enough. Its bonuses are worth 1, 2, 7, 12 and 16% at 3, 6, 9, 13 and 16 star levels, so that one easy step does not decide a fight. It gives one free reroll a turn for every 8 star levels, and they last until used. Both were cut on 27 December 2026, when a player committed to Sui won 9 of 10 simulated matches. The Garden is the heart of the Sui Mausoleum. | `traits.ts`, `origins.ts` |
| Laterano | At 10, every unit holds a Mark. | `origins.ts` |
| Yan | Wares, prices and what improves at 6 and 9. At 11 each player combat also pays 50 Originite Prime and 2 relics. It gives no strength in fights. | `lungmen.ts` |
| Kazimierz | Glory feeds each knight's own skill in a way of its own, up to a limit, as Souls do in TFT's Shadow Isles. Nothing grows below two knights. Deaths on both sides count, but not a sacrifice. Only a win with six knights can decide the match, and the others place by health. | `glory.ts`, `skills/kazimierz.ts` |
| Siracusa | One change to the ability for each unit, which works with every skill it can be given. | `mob-boss.ts` |
| Swiftstriker | Its members alone gain 15, 35 and 50% attack speed at 2, 4 and 6. Its id in the set is `marksmen`. | `trait-code.ts` |

**Self-supporting origins.** Ursus, Sui, Laterano and Yan are the origins a player commits to, so each
must fill a frontline class and a backline class from its own units, and their backline classes differ.
Every other origin is meant to be flexed in and out and has no such rule. Keep this when moving units:

| Origin | Frontline pair | Backline pair |
| --- | --- | --- |
| Ursus | Vanguard: Zima 1, Patriot 4 | Ritualist: Raidian 3, FrostNova 3 (and, like Sui, Caster: FrostNova 3, Talulah 5) |
| Sui | Protector: Nian 2, Yu 3 | Caster: Leizi 1, Ling 4 |
| Laterano | Vanguard: Executor the Ex Foedere 1, Miksaparato 4 | Marksman: Exusiai 1, Lemuen 4 |
| Yan | Brawler: Waai Fu 1, Hoshiguma 4 | Bombardier: Jieyun 2, Lin 3 |

A unit's skill must also suit its class. Talulah's skills therefore grow with power, as Casters do. So
Swiftstrikers are those who attack fast (Lee and Skadi joined), Enforcer's blast made him a Bombardier,
Cliffheart became an Ambusher, Closure shields allies as a Supporter, Gravel's shield made her a Vanguard,
and Nearl's true damage made her a Swordmaster.

**Two classes on one unit.** Vanguard, Protector and Brawler are frontline classes. Marksman, Swiftstriker,
Caster, Bombardier, Swordmaster and Ambusher are damage classes. Tactician, Supporter and Ritualist are flex.

- No unit has two frontline or two damage classes. A flex class may go with anything.
- No two units have the same pair of classes, or players would lean on them in every team.
- Ideally one unit of each cost from 1 to 4 has two classes: Zima 1, Nightingale 2, FrostNova 3 and
  SilverAsh 4. More only if the other rules cannot be met otherwise.

Arene took Insider's place and Executor the Ex Foedere the first Executor's. The skills of those who
left stay on file.

Ursus 10, Laterano 10, Yan 11 and Siracusa 7 need more units than the set has of each. They work in
tests, and are reached in a match with emblems, which augments give (see the augments design).
Sui 25 is reached at level 9 with an emblem, or with the augment Family Reunion.

Reed has a trait of her own, **Medic**, and no origin or shared class. The class once called Medic
is Supporter. Logos has left the set, but the skills written for Logos stay on file.
The game has no logo for Kazdel, so it uses Babel's.

## Why

The set has nine origins on paper but almost no class traits, so most units connect to nothing
outside their own origin. The designer wants a full web: **origins** (where a unit is from, like
Beach Pop or Heartsteel) and **classes** (what it does in a fight whatever its origin, like
Hitmaker or Swiftstriker), over a set of about 60 to 70 units.

"Trait" in the code still means both. A `kind` of `origin` or `class` tells them apart.

## What TFT does

Studied from Set 19, Prismatic Tour, the live set in December 2026
([traits](https://www.hexandroll.com/en/guides/tft-set-19-traits/),
[champions](https://blitz.gg/tft/articles/tft-set-19-champions-traits-unlocks)).

| What Set 19 does | What we take from it |
| --- | --- |
| 59 of the 89 champions counted have exactly one origin and one class. 11 have one origin and two classes. | Every unit gets one origin and one class. 11 get a second class. |
| 13 classes. Twelve reach their top breakpoint with a member or more to spare. | 11 classes for 68 units, each with a member or more to spare. |
| Classes have members at most costs, so they work early and late. | Each class covers at least four of the five costs. |
| Classes are plain: one number that grows, often a little for the team and more for members. | One sentence and one or two numbers each. |
| Classes cover four jobs: survive, hit, cast, shape the team. | 3 survive, 4 hit, 2 cast, 2 support the team. |
| Origins carry the strange rules: loot, quests, summons, losing on purpose. | Origins get the big ideas. Classes never do. |
| Some champions have a trait of their own. | Farmer stays Shu's own trait. |

Set 19 has 94 champions, but 32 must be unlocked. 68 suits a set without unlocks.

## Approaches

1. **Classes made for this game, named after Arknights roles and branches (proposed).** Marksman,
   Vanguard, Brawler and Caster stay as written. The rest use names players know, such as
   Ambusher and Ritualist.
2. The eight Arknights classes as they are. Familiar, but Guard and Specialist cover units that
   fight in completely different ways, and Vanguard's official meaning (deployment points) has
   no use here.
3. Copy Set 19's classes one for one. Proven, but Encore and Choreographer mean nothing here.

## Classes

Members are listed by cost. **New** units are bold. Numbers are starting points to be balanced.

| Class | At | Effect | Members |
| --- | --- | --- | --- |
| Vanguard | 2/4/6 | As written: the team gains a 5/10/15% max health shield below half health, Vanguards double. | Damazti, Zima 1 · **Flametail** 2 · Yu 3 · Hoshiguma, **Penance** 4 · Miksaparato 5 |
| Protector | 2/4/6 | The team gains 8 armor and resistance. Protectors gain 20/45/80 instead. | **Ashlock**, Damazti 1 · Nian 2 · Mudrock, **Blemishine** 3 · Patriot, **Nearl** 4 |
| Brawler | 2/4/6 | The team gains 5% max health. Brawlers gain 15/28/45% instead. | Executor, Specter, Waai Fu 1 · Hoederer 2 · Mudrock 3 · Andoain, Ulpianus 4 · Chongyue 5 |
| Marksman | 2/4/6 | As written: 10/25/50% attack damage, and 20% more damage to tanks. | Exusiai, Stormeye 1 · Faust, **Aosta** 2 · Insider, **Fartooth** 3 · Lemuen 4 |
| Swordmaster | 2/4/6 | Attacks have a 20/35/55% chance to strike a second time. | Degenbrecher, Zuo Le 1 · Skadi 2 · **Qiubai** 3 · SilverAsh, Theresis 4 · Ch'en, **Młynar** 5 |
| Ambusher | 2/4/6 | 15/30/45% critical chance and 10/20/35% critical damage, and skills can crit. | Jaye, **Gravel** 1 · Crownslayer, Ines, **Vulpisfoglia** 2 · Cliffheart 3 · **Lee** 4 · Gladiia 5 |
| Bombardier | 2/3/4/5 | Attacks and skills splash 12/18/25/35% of their damage to enemies beside the target. | W, **Ashlock** 1 · Mostima, **Jieyun**, **Aosta** 2 · Dusk 3 · Andoain 4 |
| Caster | 2/4/6 | The team gains 10% power. Casters gain 25/50/80% instead. | Leizi 1 · Gnosis 2 · Enforcer, Frostnova, Lin 3 · Ling 4 · Talulah, **Lappland** 5 |
| Ritualist | 2/3/4/5 | The team gains 1/1.5/2/3 SP a second. Ritualists gain double. | **Suzuran** 1 · Nightingale 2 · Logos, Pramanix, Raidian 3 · Ling 4 · Theresa 5 |
| Medic | 2/3/4 | Every 4 seconds the most injured ally heals 6/9/14% max health. Medics' own healing is 15/25/40% stronger. | Mephisto, **Suzuran** 1 · Nightingale 2 · Warfarin, **Blemishine** 3 · Shu 4 |
| Tactician | 2/3/4/5 | Allies starting in the front two rows gain a 100/160/230/320 shield. The rest deal 5/8/12/18% more damage. Tacticians gain double. | Zima 1 · Closure, Swire 2 · **Vigil** 3 · SilverAsh, Wang 4 |

**Farmer** (Shu alone): one free tile beside Shu is planted. Whoever starts the fight there heals
2% max health every 2 seconds.

## Origins

Ursus, Laterano, Abyssal Hunters and Karlan keep the document's design. The document leaves
their amounts as XX or X; those are filled in when each is built. Five have no design in it:

| Origin | At | Proposed effect |
| --- | --- | --- |
| Kazdel | 2/4/6/8/10 | **The Soul Furnace.** (2) Each time a unit falls, on either side, Kazdel units gain 2% attack and power for the fight. (4) The first Kazdel unit to fall returns once with 35% health. (6) 4% for each fallen unit. (8) The first three return. (10) Every Kazdel unit returns once, with full health. |
| Sui | 3/6/9 | **One Beast, Many Selves.** (3) Sui units gain 12% attack, power and max health. (6) When one falls, the others share its attack and power. (9) The beast Sui wakes and fights beside them. |
| Yan | 3/6/9 | **Prosperity.** (3) Yan units gain 4% attack, power and max health for each gold of interest you would earn. (6) 7%, and winning a fight pays 1 gold. (9) 12%, the interest cap rises to 8, and the whole team gains half. |
| Kazimierz | 2/4/6 | **The Major.** (2) Each knight challenges the first enemy it fights, dealing 15% more damage to it and taking 15% less from it. (4) 25%. Winning a duel heals the knight 20% and starts another. (6) 40%, and each duel won pays 1 gold, up to 3 a fight. |
| Siracusa | 3/4/5 | **The Pack.** (3) Siracusans deal 15% more damage to an enemy another Siracusan is fighting. (4) 25%, and they heal for 15% of that damage. (5) 40%, and when their prey falls the pack attacks 40% faster for 4 seconds. |

The breakpoints for Kazimierz are proposed too: the document names it without any.

## Units

68: the 52 of today and 16 new ones. By cost: 16, 15, 16, 13 and 8.

| Origin | New units |
| --- | --- |
| Kazimierz (7) | Ashlock 1, Gravel 1, Flametail 2, Fartooth 3, Blemishine 3, Nearl the Radiant Knight 4, Młynar 5 |
| Siracusa (6) | Suzuran 1, Aosta 2, Vulpisfoglia 2, Vigil 3, Penance 4, Lappland the Decadenza 5 |
| Yan (6 to 9) | Jieyun 2, Qiubai 3, Lee 4 |

- Every new unit has front, back and walking views, English skill texts, and battle effects in
  the local install.
- One cost changes: Leizi from 2 to 1. No one-cost unit was a caster, so Caster could not start
  early. Sui's costs were placeholders.
- Yan gains three because its last breakpoint is 9 and the document lists six.
- Jie and Jun still have no combat sprite. Zuo Le and Leizi go on standing in for them.

## Checked

Every breakpoint is reachable with the origin's or class's own members except Ursus 10 and
Laterano 10, which have eight members each. As in TFT, those are for emblems. The items design
left emblems until more traits work, so **the 10s are reached only with the emblems that augments give**.
A search over boards of 8 or 9 found others that go with each trait. Going deep in one origin
costs breadth: 9 Sui switches on one other trait, 5 Karlan switches on six.

## Order of work

1. Data: `kind`, the 11 classes, the new members of the current 52 units, icons, and a trait list
   that separates origins from classes.
2. Class effects in fights, each with a test, then a balance pass.
3. The 16 units, one origin at a time: sprites, effects, one skill of each written in code with
   its test and look, then checked close up.
4. The five new origins, then the four from the document. Karlan's cash-out, Abyssal's choice of
   tools and Yan's gold reach outside fights and need interface.
5. Final balance over all 68. The splash recolouring can follow, since the web is then settled.

Not part of this: emblems, unlockable units.

## As built

- **Laterano** lends its Marks of Empathy as items. They leave when a fight starts without the
  trait, not sooner, so that moving units around does not strip them.
- **Abyssal Hunters** ask for one of the four tools at 2 and another at 3, and all their tools grow
  stronger at 3 and at 4. The choice is kept for
  the match, and the tools come back whenever the trait does.
- **Karlan** pays at 30, 65, 110, 165 and 230 Silver Shards. Doubling down passes a payout up for
  the next. The last can only be cashed out.
- **Sui's beast** is the original one, read from the local game install by `npm run effects`.

## Balance

A trait is measured by how much more health and damage the same team needs without it. Classes are
worth about 2 to 4% at their first breakpoint, 6 to 9% at 4 units and 14 to 19% at 6. Origins
follow the same curve, then climb: 23 to 26% at 8 units, 36 to 44% at 9 and about 50% for 10
Kazdel. Karlan pays outside fights instead. Two are weaker on purpose or by nature: Bombardier
(9% at its last breakpoint) grows with how tightly enemies stand, and Farmer is one unit's extra.
Every unit wins between 42 and 58% of even fights against others of its cost.

## Builder's calls

- Every number that is not in the designer's document.
- Two units the document left out of Marksman and Caster lists: Insider joins Marksman, and
  Talulah counts as a Caster because all three of her skills deal arts damage.
- Swordmaster includes Skadi and Theresis for how they fight, not their Arknights branch.
