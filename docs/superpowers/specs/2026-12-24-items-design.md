# Items: design

> Replaced by [modules](2026-12-30-modules-design.md) on 2026-12-30. Kept for its history.

Status: approved in conversation. Date: 2026-12-24. "My call" marks a decision made by the builder.

## Intent

Items should decide who your main tank and main carry are, as they do in TFT. Today a finished item is only its two components' stats plus 25%, so nothing makes an item suit a tank, a marksman or a caster.

## Goals

- 8 components and 36 finished items, one for every pair. Three items per unit, as now.
- Each finished item is an Integrated Strategies relic, and its power is recognisably what that relic does in Arknights.
- Every item has an intended holder, and is clearly better on that holder than elsewhere.

## Non-goals

Trait emblems, artifacts, upgraded (radiant) items, item removers and new ways to earn items. Emblems came later, with augments, and removers after the first playtest: see their designs.

## Failure conditions

- One relic is right for every unit, or a relic is right for none.
- A power cannot be understood from one sentence.
- A player cannot tell what two components make before combining them.

## Approaches

| Approach | Trade-off |
|---|---|
| TFT powers with relic names | Proven balance, but only a reskin |
| **Relic powers (chosen by the owner)** | Feels like Arknights; balanced from scratch |
| Twelve items first | Fast, but 24 recipes stay dull |

## Turning a relic into an item (my calls)

Relics buff a whole squad in a tower defence game. These rules turn them into items for one unit:

1. **"All friendly units" means the holder.** Otherwise it would not matter who carries the item.
2. **"All enemies" means enemies the holder hits, or enemies within 2 tiles.** Effects like this do not stack with a second copy.
3. **ATK raises both attack and power**, because Arknights uses ATK for physical and Arts damage alike. DEF is armor, RES is resistance, ASPD is attack speed. SP keeps its name.
4. **"Blocking" means enemies currently attacking the holder.** "Three or more" becomes two or more: in measured fights three enemies stood next to a tank 5% of the time, while two or more attacked it 58% of the time.
5. **Long timers shrink.** A median fight lasts about 25 seconds.
6. **Class limits go**, except where melee or ranged is the point. Costs that have no meaning here, such as DP, go too.
7. **A unit may hold copies of the same relic** (decided by the owner). Powers on the holder add up. Effects on enemies do not.

## Components

Ids and icons are the ones the look revamp already uses (`lib/art.ts`). Names become the real material names.

| Id | Material | Icon | Gives | Was |
|---|---|---|---|---|
| `steel` | Oriron Cluster | `MTL_SL_IRON3` | 12% attack | same |
| `bow` | Grindstone | `MTL_SL_PG2` | 12% attack speed | same |
| `rod` | Originium Shard | `MTL_DIAMOND_SHD` | 15 power | 12 |
| `sugar` | Sugar Pack | `MTL_SL_STRG3` | 1 SP per second | 15 starting SP |
| `rock` | Orirock Cluster | `MTL_SL_G3` | 10 armor | 22 |
| `polymer` | Polyester Pack | `MTL_SL_RUSH3` | 22 resistance | same |
| `kohl` | Loxic Kohl | `MTL_SL_ALCOHOL1` | 90 health | 160 |
| `device` | Integrated Device | `MTL_SL_BOSS3` | 25% crit chance | 20% |

In mirrored fights, one old armor or health component won 66 to 71% while damage components won 58 to 62%. The new values sit closer together, and leave tank relics room for a power that matters. Resistance (about 52%) and crit (about 55 to 58%) stay weaker alone, so their relics carry more of the value.

## Finished items

A finished item gives both components' stats, without the old 25% bonus, plus its power. Numbers are the tuned ones from `lib/game/relics.ts`.

### Tank

| Recipe | Relic (icon) | In Arknights | Here |
|---|---|---|---|
| Armor + Armor | Hand of Spikes (`rogue_1_relic_p41`) | Deals Arts damage equal to DEF to blocked enemies | Each attack on the holder deals Arts damage back equal to 15% of its armor. |
| Armor + Resistance | Frost Buck's Pauldron (`rogue_3_relic_fight_16`) | +40% ATK and DEF when blocking 2 or more | While 2 or more enemies attack the holder, it has 18% more ATK, armor and resistance. |
| Armor + Health | Castle's Offspring (`rogue_1_relic_sp04`) | +300 DEF and +30 RES after 100 seconds | After 8 seconds, gain 20 armor and 15 resistance. |
| Armor + Crit | Finshell Shield (`rogue_3_relic_fight_13`) | 3 layers of Shield on deployment | Completely blocks the first 4 attacks or abilities that hit. |
| Resistance + Resistance | Abyssal Wyrdmask (`rogue_1_relic_a03`) | Enemies have -12% ATK | Enemies within 2 tiles deal 15% less damage. |
| Resistance + Health | Intoxicated Hymnoi (`rogue_1_relic_n04`) | Recover 2% max HP per second | Heals 1% of max health every second. |
| Health + Health | Bedrock (`rogue_2_relic_fight_40`) | +15% ATK, DEF and HP | Gain 5% ATK, armor and max health. |
| Power + Armor | Living Woodplate (`rogue_3_relic_fight_12`) | Barrier of 50% max HP on deployment | Starts combat with a shield of 15% max health. |
| Power + Resistance | Standard Anti-Riot Instrument (`rogue_1_relic_a26`) | Enemies take +20% Arts damage | Enemies within 2 tiles take 40% more Arts damage. |
| SP + Armor | Unleashings (`rogue_1_relic_q22`) | 1 SP whenever damage is taken | Gains 1 SP each time it takes damage. |
| Attack speed + Resistance | Snow Doe's Glove (`rogue_3_relic_fight_17`) | +80 ASPD and 50% dodge when blocking 3 or more | While 2 or more enemies attack the holder, it has 30% more attack speed and dodges 6% of attacks. |

### Fighter and assassin

| Recipe | Relic (icon) | In Arknights | Here |
|---|---|---|---|
| Attack + Attack | Vieux Vanguard's Blade (`rogue_1_relic_a16`) | Melee units have +35% ATK | Gain 30% ATK, or 5% if the holder's range is above 2. |
| Attack + Armor | Ribbon of Honor (`rogue_1_relic_q33`) | +100% ATK when blocking only one enemy | While exactly one enemy attacks the holder, it has 110% more ATK. |
| Attack speed + Armor | Frozen Husk (`rogue_3_relic_fight_4`) | +40 ASPD for 5 seconds after taking damage | Gain 30% attack speed for 5 seconds after taking damage. |
| Attack speed + Health | Emergency Active Agent (`rogue_2_relic_fight_141`) | Up to +60 ASPD as HP falls to 30% | Gain up to 50% attack speed as health falls to 30%. |
| Resistance + Crit | Glorious Kazimierz (`rogue_2_relic_fight_136`) | +70% ATK for 6 seconds after dodging | Dodges 12% of attacks. Each dodge gives 30% ATK for 6 seconds. |

### Marksman

| Recipe | Relic (icon) | In Arknights | Here |
|---|---|---|---|
| Attack + Attack speed | Avenger (`rogue_1_relic_a25`) | Enemies take +35% Physical damage | Deals 10% more physical damage. |
| Attack + SP | Bloodbath (`rogue_1_relic_p08`) | 2 SP after each attack | Each attack restores 5 extra SP. |
| Attack + Crit | Scout's Scope (`rogue_1_relic_n14`) | More damage as range increases | Deals 5% more damage for each tile to the target past the first. |
| Attack speed + Attack speed | Inextinguishable Torch (`rogue_3_relic_fight_20`) | +30 ASPD per adjacent Operator | Gain 10% attack speed for each ally next to the holder, up to 4. |
| Attack speed + Crit | Rusted Razor (`rogue_1_relic_a23`) | Enemies take +15% Physical damage | Enemies the holder hits take 7% more physical damage from everyone for 4 seconds. |

### Caster

| Recipe | Relic (icon) | In Arknights | Here |
|---|---|---|---|
| Power + Power | Brilliant Lament (`rogue_1_relic_a28`) | Enemies take +40% Arts damage | Deals 20% more Arts damage. |
| Power + SP | Bank of Gaul Check (`rogue_1_relic_q12`) | Start with +12 SP | Starts combat with 25 more SP. |
| Power + Crit | Black Tulip (`rogue_2_relic_fight_107`) | ATK builds while no skill is used, then resets | Gain 4% ATK every second, up to 10 times. Resets after the holder's ability. |
| SP + SP | Ball Juice (`rogue_1_relic_q15`) | Faster SP recovery | Gain 2.5 more SP every second. |
| Attack speed + Power | Devotion (`rogue_3_relic_fight_2`) | 150 Arts damage to a random enemy with every attack or heal | Every attack or healing ability also deals 10 Arts damage, scaled by power, to a random enemy in range. |
| SP + Crit | Clotheskaz (`rogue_4_relic_fight_24`) | 30 SP after the first skill ends | Restores 35 SP after the holder's first ability. |

### Any carry

| Recipe | Relic (icon) | In Arknights | Here |
|---|---|---|---|
| Health + Crit | Hand of Branding (`rogue_2_relic_fight_131`) | Permanent ATK, ASPD and HP per enemy defeated | Each enemy the holder defeats adds 1% ATK and attack speed for the rest of the match, up to 20 times. |
| Attack + Power | Nachzehrer's Cane (`rogue_1_relic_n12`) | Overhealing becomes Arts damage | Heals for 16% of damage dealt. Healing past full health hits the nearest enemy as Arts damage. |
| Attack + Resistance | Royal Brooch (`rogue_1_relic_n09`) | +15 RES and one dodge | Dodges the first 2 enemy abilities that would hit. |
| Attack + Health | Old George Nutritional Paste (`rogue_2_relic_fight_140`) | Up to +30% ATK at full HP | Gain up to 20% ATK. The bonus shrinks as health falls. |
| Attack speed + SP | Golden Chalice (`rogue_1_relic_q28`) | +7 ASPD per 5 Ingots held | Gain 7% attack speed for every 10 Originite Prime held when combat starts, up to 50. |
| Power + Health | Peek into the Eternal Night (`rogue_3_relic_fight_6`) | +25% ATK and ASPD, lose 25 HP per second | Gain 20% ATK and attack speed, but lose 1.5% of max health every second. This never defeats the holder. |
| Crit + Crit | Hand of Snatcher (`rogue_1_relic_p47`) | 6 DP after defeating an enemy | Each enemy the holder defeats gives 1 Originite Prime, up to 3 times a round. |

### Healer and support

| Recipe | Relic (icon) | In Arknights | Here |
|---|---|---|---|
| SP + Health | Surging Feast (`rogue_1_relic_sp05`) | +30% healing | Healing the holder gives or receives is 60% stronger. |
| SP + Resistance | Pulse of the Ocean (`rogue_2_relic_fight_42`) | Allies +10 ASPD, enemies -10 ASPD | The holder and allies next to it attack 15% faster. Enemies within 2 tiles attack 6% slower. |

Added to the relic so the item works alone (my calls): the self-heal on Nachzehrer's Cane and the dodge chance on Glorious Kazimierz.

## Rules that need settling once (my calls)

- Bonuses of the same kind on one unit add together, then multiply the base.
- Dodge chance never exceeds 50%, the value Snow Doe's Glove has in Arknights.
- Dodged and blocked hits deal no damage, trigger no "taking damage" power and apply no debuff. A blocked or dodged ability does not stun.
- Damage from Hand of Spikes, Devotion and Nachzehrer's Cane cannot trigger item powers, so nothing loops.
- An item given to a fighting unit works at once, as in TFT. What a relic does as combat starts, such as a shield, is missed. An emblem's trait counts from the next fight, since traits are counted as a fight begins.
- Enemies defeated in NPC rounds and in fights against a copied board count for Branding and Snatcher. The copied board's owner gains nothing.
- Health lost to Peek into the Eternal Night is not damage: shields, dodges and "taking damage" powers ignore it.
- When copies merge into a higher star, chance picks which of their items the new unit keeps, up to three. The rest go to
  the item bench. A component counts like a relic, except that a unit never holds two. Components join only when their
  player puts one on the other.
- Branding's count belongs to the item. It stays when the unit is sold or upgraded.
- Attack speed keeps its limit of 5 attacks per second.
- Fights stay repeatable: the same teams and seed give the same result.

## Balance

- Test: two identical seven-unit teams of two-star units, one team with a single finished item on an intended holder, at least 3,000 seeded fights.
- Target: that team wins 70 to 80%, give or take 2 points of measuring noise. Plain old pairs scored 64 to 88%, which is the spread this narrows.
- Every relic is measured on every role. Overlap between neighbours is fine: tanks and fighters share defensive items, and marksmen, casters and healers share some SP and attack speed items.
- Two and three copies on one holder are measured too. Three copies should not beat the best mix of three different items for that role.
- Branding and Golden Chalice are measured at 10 defeats and 30 gold.
- Hand of Snatcher pays in gold, so it is exempt from the win target. Aim for 1 to 2 gold a round on a main carry.
- Miss the target: change the number, not the idea. If the idea cannot reach it, bring it back to the owner.
- The balance test is `npm run balance`, separate from `npm test`.

### Results

- 34 of 36 relics land between 70 and 80%.
- Standard Anti-Riot Instrument scores 66% in random teams and 76% in teams heavy with Arts damage. It is meant to depend on the team.
- Hand of Snatcher scores 58% because it pays in gold.
- Three copies of any relic tie with or lose to the best mix for that role. Dodge was trimmed to get there.
- Finshell Shield and Royal Brooch are good on almost anyone, but best on nobody.
- Fighter relics are often as good or better on tanks, because their armor, resistance and health suit both.

Changed while tuning: Snow Doe's Glove became a tank item, Hand of Branding suits any carry, Surging Feast affects healing but not shields, and Clotheskaz restores a fixed amount of SP as it does in Arknights.

## What a player sees

- Components are material icons and finished items are relic icons, both transparent cut-outs on a tile with its own backdrop. A component's tile is dark, with a faint glow in its stat's colour. A finished item's tile has a strong glow that blends the colours of its two components. The same tile is used everywhere, including while dragging. The intended holder is named on the item's card.
- Equipped items are attached under the unit's health bar, three filling its width. On the carousel the item is larger and above the unit.
- Hovering an item shows its name, stats, one-sentence power and intended holder. A component also shows the eight items it can make.
- Dragging a component over a unit that holds one shows the item they would make, before release.
- Dodges and blocked hits show a word instead of a number.
- Hovering an item in the unit panel shows the same card.
- Without downloaded art, a relic shows its two materials, or their colours.

## Bots

A bot gives an item to a fielded unit of the intended role when it has one, otherwise to a random unit as now (my call). Without this, fights against bots say little about items.

## Order of work

The look revamp is being built in the same folder and changes the interface, the board drawing and the asset script.

1. Item list, combat powers, bots, tests and balance. This touches only `lib/game/`, `tests/` and the new balance script.
2. After the look revamp lands: relic downloads, icons, tooltips and the drag preview, using its palette and art list.

Relic icons come from the `rogueitem/` folder and materials from `items/`, both in the ArknightsResource commit already pinned in `scripts/fetch-set.ts`.

## Left to the builder

How powers are represented in code, tooltip layout, exact numbers within the balance target, and test structure.
