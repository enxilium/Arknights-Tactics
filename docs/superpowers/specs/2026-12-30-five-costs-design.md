# Unique traits for the 5-costs: design

Status: **approved by the designer** on 30 December 2026, with stones treated as units that can also stand on the enemy's half.
"My call" marks a decision the designer has not made. Numbers from the designer are the starting point for balancing.

## Why

Most 5-costs today add one more unit to a shared class. In TFT a 5-cost changes how the whole board plays. Each of these six gets a
trait that only it has, so that finding one is worth changing a plan for.

## Goals

- Fielding one of the six changes something the player can see in the fight or on the board.
- Each trait can be understood from one short text.
- The six stay about as strong as the other 5-costs.

## Not part of this

- Ch'en, Lappland and Amiya. Ch'en and Lappland stay without a unique trait for now.
- Kal'tsit and Mon3tr, who have [a design of their own](2026-12-30-kaltsit-mon3tr-design.md).
- New abilities for anyone but Andoain.

## It has failed if

- One of the six is right for every board, whatever else is on it.
- A player with Wang does not notice that there are stones to place, or loses a fight because a stone was in the way of a unit.
- Andoain is as strong without attack speed as with it.

## Traits of each unit

The designer chose to keep origin, class and unique trait together. Only Andoain gives up his class.

| Unit | Origin | Class | Unique trait |
|---|---|---|---|
| Reed | none | none | Medic (changed) |
| Gladiia | Abyssal Hunters | Protector | **Seaborn** |
| Andoain | Laterano | ~~Ritualist~~ | **Pathfinder** |
| Talulah | Ursus | Caster | **Reunion** |
| Wang | Sui | Tactician | **Boardmaster** |
| Młynar | Kazimierz | Vanguard | **Tenebrous Knight** |

- So four 5-costs have three traits. This sets aside the older rule that such units are rare at cost 5.
- Ritualist keeps 4 units: Suzuran, Nightingale, Pramanix and Raidian. Its last level, at 5, now needs an emblem.
- Like Medic and Farmer, each unique trait starts at 1 unit and has no emblem, Crest or Crown.

## Rules for all six

- **Damage Amp** is how much more damage a unit deals. **Durability** is how much less it takes, from every kind of damage.
- Where a number has three values, they are for 1, 2 and 3 stars. With several copies on the board, the one with the most stars counts,
  and the trait works once (my call).
- A trait that helps the whole team lasts for the whole fight, also after its unit falls, as Protector's does (my call). This is so for
  Pathfinder, Reunion and Boardmaster.
- "Allies" and "enemies" include summoned units and creeps (my call).

## Reed: Medic

> Whenever Reed attacks, the 3 most injured allies heal for 2% of their missing health. Allies healed this way burn and wound whoever they damage.

- It replaces today's Medic, which heals one ally for 50% of the damage Reed deals.
- Most injured means the lowest share of health. Reed can be one of the three (my call).
- Every attack counts once, also those made during her ability. Other damage from her ability does not heal (my call).
- An ally at full health is not healed, so it gains nothing.
- **Burn and Wound** are the effect that modules already have: 1% of max health a second as true damage, and 33% less healing, for 5
  seconds. Several do not add up, and the strongest counts.
- Once healed, an ally keeps this for the rest of the fight. Both its attacks and its ability apply it (my call).

**Known risk.** She would heal far less than now: about 440 instead of 1,270 in a fight. That comes from 1,500 fights between random
teams of seven 2-star units without modules, with today's Reed attacking about 13 times. Burn makes up for some of it. If she then
falls below the other 5-costs, the healing goes up first (my call).

## Gladiia: Seaborn

> When Gladiia uses her ability, she has a 7/20/100% chance to dredge up 1 gold and a 2/5/100% chance to dredge up a module.

- The two chances are rolled apart, so one use can give both (my call).
- The module is a random Mark I, any of the eight (my call).
- Both are paid when the fight ends, win or lose, as other gold from fights is. They show above her at the moment she finds them.
- A copy of a player's team that fights someone else earns nothing for its owner, as with other rewards.
- At 3 stars her ability is used once and never ends, so she brings exactly 1 gold and 1 module a fight, if she gets to use it.

## Andoain: Pathfinder, and a new ability

> **Pathfinder.** Your team takes 7/15/100% less physical and arts damage.

- True damage is not reduced. At 3 stars only true damage, which includes burning, can hurt the team.
- At 100% a hit does nothing at all. Today every hit costs at least 1 health, so this needs an exception.

> **From Dust Unto Dust.** Passive: Andoain has 5 rounds and a fixed attack speed. Attack speed he gains becomes attack instead. Each
> attack uses a round. Active: once he is out of rounds, he scans the field and fires at the 5 enemies with the lowest health, for
> {damage} each. Then he reloads.

- He becomes an **Attack Specialist**, the role of units without SP. The bar under his health shows his rounds, as for Exusiai the New
  Covenant.
- He starts each fight with 5 rounds.
- His attack speed is that of his base stats. Each 1% of attack speed he gains becomes 1% attack (my call). A slow takes away from that
  attack, down to none of it, and never makes him attack more slowly (my call). Overtime still doubles his rate, as everyone's.
- SP does nothing for him, whatever it comes from (my call). For Exusiai, SP loads rounds, but more rounds would only delay his ability.
- A second strike, from a Swordmaster emblem or a module, uses no round (my call).
- Lowest health is counted in points, not as a share, and is looked at when the scan begins. If one of the five falls before the shot, the
  shot is wasted, as others are. With fewer than 5 enemies, each is hit once (my call).
- A stun during the scan stops it. He begins it again as soon as he can act, and does not get his rounds back first.
- It replaces Ricochet. It grows out of "Ashes to Ashes, Dust to Dust", which he already has in the set editor, and uses its scan, clips
  and effects. That one marks the 5 nearest enemies.

**At 3 stars** (my call, name and all): **Dust Without End.** "Scans the whole battlefield and fires at every enemy for {damage}, again and
again, until no one is left." It takes the place of the endless Ricochet and should win 1.5 to 5 seconds after it begins, as the other
finales do. It still comes after his first 5 rounds.

## Talulah: Reunion

> While Talulah's ability is active, your team gains 7% Damage Amp. While it is not, your team gains 7% Durability.

- Active is from the moment she begins it until the last dragon is called, about 4 seconds. Being stunned out of it ends it.
- The team includes Talulah.
- If she falls, the ability is not active, so the team keeps the Durability (my call).
- At 3 stars her ability never ends, so from then on it is Damage Amp for as long as she stands.
- The team shows which of the two it has, by a mark whose color changes (my call).

## Wang: Boardmaster

> Gain a white and a black stone to place anywhere on the battlefield. Allies within 1 tile of the white stone gain 10% Durability and 10%
> Damage Amp. Enemies within 1 tile of the black stone lose 10% of both.

**In a fight**

- Within 1 tile means the stone's own tile and the six around it.
- It depends on where a unit is at that moment, so walking, being pulled or leaping in or out changes it at once.
- Losing 10% Durability means taking 10% more damage. Losing 10% Damage Amp means dealing 10% less.
- Stones take no room. Units walk over them and stand on them, and nothing can move or remove them.
- If both players have Wang, there are four stones, and a unit can feel one from each side.

**Placing them**

- **A stone is treated as a unit (decided by the designer).** It is picked up, dragged and dropped the same way, on one's own board while
  planning. Unlike a unit, it can also go on the enemy's half.
- It is not a unit in any other way. It cannot hold modules, emblems or anything else (decided by the designer). It has no health or stars,
  takes no place in the team, counts for no trait, and cannot be bought, sold or benched.
- On one's own half, a stone and a unit never share a tile. Dropping one on the other swaps them, as with two units. If the unit
  comes from the bench or the shop, or the stone from the enemy's half, there is nowhere to swap to: a unit coming in moves the stone to the nearest
  free tile of that half, and a stone coming from the enemy's half cannot be dropped on a unit (my call).
- The two stones swap when one is dropped on the other. The Soul Furnace is allowed (my call).
- On the enemy's half nothing is in the way. If an enemy starts on a stone, both simply share the tile.
- They begin where they are of some use to a player who ignores them (my call): white in the middle of the player's second row, black in
  the middle of the enemy's front row.
- They stay where they were put from round to round. If Wang leaves the board, they disappear, and they come back to the same tiles with
  him, or to the nearest free ones.
- While one is dragged, the tiles it would affect light up. At rest each shows a faint ring of the same reach.

**Who sees them**

- Everyone, also when scouting (my call). So an opponent can plan around them, as they can around units.
- Bots place them too: white where most of their units would feel it, black in the middle of the enemy's front row (my call).
- In the playground both sides have them, and they can be dragged there.

They must look different from the stones that Wang's 3-star ability lays, which cover the enemy's half for a moment: larger, plainly black or
white, and with their ring.

**How they are built.** In the code a stone is the same thing as an owned unit, with a tile, and moves through the same action. The player keeps the
two apart from the units on the board, so that team size, traits, modules and selling need no exceptions for them. In a fight they are
only two places that a trait looks at, so they cannot be targeted, block a path or keep a team alive. Their places are part of what a
fight is made from, so that online every player sees the same fight.

## Młynar: Tenebrous Knight

> If Młynar and a single enemy are the only units left, he wins the round.

- The last enemy falls to him at once, whatever would have saved it. It counts as his takedown.
- Summoned units count, on both sides (my call). A suit of power armor beside him, or beside the last enemy, means the rule does not apply yet.
- A Mon3tr who lies broken, waiting for Kal'tsit to rebuild her, does not count as alive (my call).
- If the last enemy is a Młynar too, neither wins this way and they fight it out (my call).
- It works in creep rounds (my call).
- It suits Kazimierz at 4, which pays extra Glory when only its knights are left standing.
- One slash of his sword is seen, without a pause (my call).

## What else changes

- Five new traits, each with a symbol, a color, an entrance and a text. Medic gets a new text.
- The recommended modules for Attack Specialists now serve two units. Attack speed is worth as much as attack to Andoain, so his list may
  need its own look.
- The set editor, the README and the list of units in the trait web design.
- Code already uses the word "reunion" for something else: the extra star levels from Family Reunion. The new trait needs another name there.

## Balance

- Each of the six is measured with `npm run balance:units` against the other 5-costs, with its new trait. The band is the one used today: 42
  to 58% of even fights won.
- When one is out of that band, its ability's damage is changed first, and the designer's trait numbers only with the designer's word.
- Seaborn, and Boardmaster beyond the starting places, do not show in that measure. For Seaborn I will report the gold and modules it earns
  in a usual match.

## Tests

- One for each rule above that a player could notice, first of all: a 3-star Pathfinder against true damage, stones with units moving
  through them, Młynar against Młynar and against summons, and Andoain's rounds with attack speed, slows, stuns and SP.
- Two copies of one online fight with stones end the same way.
- The rule that every Specialist has a magazine still holds.

## Order of work

1. Damage Amp, Durability and numbers that follow stars, then Pathfinder, Reunion and Tenebrous Knight.
2. Medic and Seaborn.
3. Andoain's ability and his 3-star version.
4. Stones in the fight, then placing them, online play, bots and the playground.
5. Symbols, effects and balance.

Another session is working on Kal'tsit and Mon3tr in the same folder and touches the same files, so building starts once that is done.

## As built

Win rates are from 1,600 even fights each, between teams of six that differ in one 5-cost.

| Unit | Before | With the new trait | As built | What changed for balance |
|---|---|---|---|---|
| Wang | 52% | 73% | 55% | Ability damage 198% to 95% |
| Andoain | 42% | 70% | 54% | Ability damage 290% to 190% |
| Talulah | 47% | 62% | 55% | Ability damage 72% to 62% |
| Młynar | 52% | 44% | 49% | none |
| Reed | 49% | 43% | 48% | none |
| Gladiia | 51% | 42% | 46% | none |
| Ch'en | 55% | 47% | 51% | none |
| Lappland | 47% | 41% | 45% | none |

- No trait number was changed. Wang's stones are worth more than any of the others, about 20 points, which is why his ability had to give so much.
- **Decided by the designer:** the stones keep their 10% and Wang's ability stays at 95%. The alternatives, 7% with 130% and 5% with 150%, came out
  equally strong and were turned down.
- `npm run balance:units` lays Wang's stones where a bot would. A player can do better.
- **Seaborn** finds 0.08 gold and 0.01 modules a fight at 1 star, 0.25 and 0.06 at 2 stars, and 1 of each at 3 stars, over 1,500 fights each.
- **Andoain's recommended modules** stay those of Attack Specialists. Of the modules for his kind, three of his best four are among them.
- **Reunion** shows around everyone's feet: orange points outwards for Damage Amp, a pale wall for Durability.
- **A stone's outline** has the color of its player, blue or red, and its area is tinted white or black.
- Building did not wait for Kal'tsit and Mon3tr. That a broken Mon3tr does not count for Młynar belongs to that work now.
