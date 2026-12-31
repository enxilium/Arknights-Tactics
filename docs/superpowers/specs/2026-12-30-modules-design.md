# Modules: design

Status: **approved by the designer** on 30 December 2026. Replaces the [items design](2026-12-24-items-design.md).
"My call" marks a decision the designer has not made. Every number is a starting point for balancing.

Icons, colours and a recipe picker: [module preview](https://claude.ai/artifact/XCUpvzdNkK6BbtqEMPiKFn), also kept as
[a file](2026-12-30-modules-preview.html).

## Why

Players cannot tell what today's items do from their pictures, not even players who know Arknights. In TFT a sword plainly
means attack. Modules should be readable at a glance, and recipes should feel familiar to TFT players.

## Goals

- A new player can say what each component gives after seeing it once.
- Each Mark II icon shows both of its components.
- A Mark III is rare, exciting, and learnable from one rule.

## Not part of this

- What traits lend (Hunter's Tools, Mark of Empathy and so on), emblems and the item remover keep their rules and pictures.
- New augments, and Mark IIIs from augments, shops or the carousel.

## It has failed if

- A player must look up which Mark III three components make, after learning its four.
- Every carry in every match ends with a Mark III.
- Two modules of different tiers can be mistaken for each other at the size worn on the board.

## Decided by the designer

- Three tiers: Mark I (blue), Mark II (purple), Mark III (gold), as holographic tiles with static. The look is approved.
- Two Mark I make a Mark II. A Mark II, a Mark I and a Fusion Core make a Mark III.
- 14 Mark III, each with four recipes. At most one on a unit.
- The base icons, from Endfield: Physical (attack), Heat (arts), Cooldown (SP), Gatherables (armor), Progression Materials
  (resistance), Valuables Stash (crit), Electric (attack speed).

## Approaches for grouping 56 recipes into 14 Mark III

| Approach | Trade-off |
|---|---|
| Pick four recipes for each by hand | Any theme is possible, but players must memorise 56 recipes |
| **Any three of four components (chosen)** | One rule to learn, but the groups cannot be chosen freely |

There are 56 sets of three different components. They split into 14 groups of four components so that every set of three lies
in exactly one group. This was checked by program. Its consequences:

- Each group has four recipes, and each can start from any of three Mark II. That makes 12 routes to each Mark III.
- A Mark II of two different components can become three different Mark III. Every other component leads to one of them.
- Each component is in 7 of the 14.
- 30 such groupings exist. This one keeps Final Aria (attack, arts, SP, crit), which grew from the designer's own example, and
  puts health with the classic marksman and caster sets.

**Repeats never fuse (decided by the designer).** Attack + Attack + Arts is not one of the 56, so the eight Mark II made of a
pair of the same component are final.

## Mark I

Health is added to the designer's list (my call): the game has it today, and with it the eight components match TFT's eight.
Stats stay as they are now. The stat shown as Power is shown as Arts.

| Module | Gives | Endfield icon | Replaces |
|---|---|---|---|
| Attack | 12% attack | Physical | Oriron Cluster |
| Arts | 20 arts (15 until the [balance across costs](2026-12-30-cost-balance-design.md)) | Heat | Originium Shard |
| SP | 1 SP a second | Cooldown | Sugar Pack |
| Armor | 10 armor | Gatherables | Orirock Cluster |
| Resistance | 22 resistance | Progression Materials | Polyester Pack |
| Crit | 25% crit chance | Valuables Stash | Integrated Device |
| Attack speed | 12% attack speed | Electric | Grindstone |
| Health | 90 health | MaxHP | Loxic Kohl |

## Mark II

Each gives the stats of both components and one ability. The TFT names are a guide to the idea, from my own knowledge of that
game; they never appear in ours. "In combat" says whether the fight already has the effect.

| Recipe | Name | For | Ability | Like | In combat |
|---|---|---|---|---|---|
| Attack + Attack | Twin Blades | Any carry | Gain 25% attack. | Deathblade | yes |
| Attack + Arts | Blood Circuit | Any carry | Heals for 16% of damage dealt. Healing past full health hits the nearest enemy. | Hextech Gunblade | yes |
| Attack + SP | Tempo Drive | Marksman | Each attack restores 5 extra SP. | Spear of Shojin | yes |
| Attack + Crit | Killing Edge | Any carry | Abilities can crit. Crits deal 10% more damage. | Infinity Edge | yes |
| Attack + Attack speed | Siege Breaker | Marksman | Deals 20% more damage to tanks. | Giant Slayer | new |
| Attack + Armor | Phase Plate | Fighter, assassin | The first time it falls below 60% health, nothing can hurt it for 1 second. | Edge of Night | new |
| Attack + Resistance | Siphon Guard | Fighter, assassin | Heals for 10% of damage dealt. Once, below 40% health, gains a shield of 25% max health. | Bloodthirster | new |
| Attack + Health | Last Stand Rig | Fighter, assassin | Once, below 60% health, gains 25% max health and 30% attack for the fight. | Sterak's Gage | new |
| Arts + Arts | Crown Furnace | Caster | Gain 25% arts. | Rabadon's Deathcap | new |
| Arts + SP | Slow Burner | Caster | Gain 15% arts every 5 seconds of the fight. | Archangel's Staff | new |
| Arts + Crit | Precision Lens | Caster | Abilities can crit. Crits deal 10% more damage. | Jeweled Gauntlet | yes |
| Arts + Attack speed | Runaway Coil | Marksman | Each attack gives 4% attack speed for the fight, without limit. | Guinsoo's Rageblade | new |
| Arts + Armor | Ablative Shell | Caster | Starts combat with a shield of 20% max health. When it breaks, gain 20% arts. | Crownguard | new |
| Arts + Resistance | Ion Emitter | Tank | Enemies within 2 tiles lose 25% resistance and take Arts damage when they use an ability. | Ionic Spark | new |
| Arts + Health | Blight Injector | Caster | Damage burns enemies for 1% max health a second and cuts their healing by 33% for 5 seconds. | Morellonomicon | new |
| SP + SP | Loop Capacitor | Caster | Each ability refunds 15% of its SP. | Blue Buff | new |
| SP + Crit | Coin Toss | Fighter, assassin | Gain 12% attack and arts, and heal for 10% of damage dealt. One of the two is doubled each fight. | Hand of Justice | new |
| SP + Attack speed | Rupture Relay | Marksman | Damage lowers resistance by 25% for 5 seconds. | Void Staff | new |
| SP + Armor | Opening Guard | Tank | Starts combat with 20 more SP. Once, below 40% health, gains a shield of 20% max health. | Protector's Vow | new |
| SP + Resistance | Tide Relay | Healer, support | The holder and allies next to it gain 2 SP a second. | Adaptive Helm | new |
| SP + Health | Lifeline Pump | Healer, support | Healing the holder gives or receives is 60% stronger. | Spirit Visage | yes |
| Crit + Crit | Skimmer | Any carry | Each enemy the holder defeats gives 1 gold, up to 3 a round. | Thief's Gloves | yes |
| Crit + Attack speed | Armor Piercer | Marksman | Damage lowers armor by 25% for 5 seconds. | Last Whisper | new |
| Crit + Armor | Impact Damper | Tank | Takes 8% less damage, or 15% while above half health. | Steadfast Heart | new |
| Crit + Resistance | Clear Signal | Fighter, assassin | Cannot be stunned for 15 seconds, and gains 3% attack speed every 2 of them. | Quicksilver | new |
| Crit + Health | Breaker Arm | Fighter, assassin | Each crit gives 5% more damage for 5 seconds, up to 4 times. | Striker's Flail | new |
| Attack speed + Attack speed | Cinder Rounds | Marksman | Attacks burn enemies for 1% max health a second and cut their healing by 33% for 5 seconds. | Red Buff | new |
| Attack speed + Armor | Momentum Rig | Fighter, assassin | Attacking or being hit gives 2% attack and arts, up to 25 times. At 25, gains 20 armor and resistance. | Titan's Resolve | new |
| Attack speed + Resistance | Split Barrel | Marksman | Each attack also hits a second enemy for 40% damage. | Runaan's Hurricane | new |
| Attack speed + Health | Afterburner | Fighter, assassin | After each ability, gains 40% attack speed for 5 seconds. | Nashor's Tooth | new |
| Armor + Armor | Spine Plating | Tank | Attackers take Arts damage equal to 15% of the holder's armor. | Bramble Vest | yes |
| Armor + Resistance | Bastion Frame | Tank | Gain 10 armor and resistance for each enemy attacking the holder. | Gargoyle Stoneplate | new |
| Armor + Health | Slag Heart | Tank | Every 2 seconds, an enemy within 2 tiles burns for 1% max health a second and heals 33% less for 5 seconds. | Sunfire Cape | new |
| Resistance + Resistance | Null Mantle | Tank | Heals 1.5% of max health every second. | Dragon's Claw | yes |
| Resistance + Health | Dampening Field | Tank | Enemies within 2 tiles lose 25% armor. Gains 20 armor and resistance for the first 10 seconds. | Evenshroud | new |
| Health + Health | Heavy Chassis | Tank | Gain 12% max health. | Warmog's Armor | yes |

- Three modules cut healing: Cinder Rounds for marksmen, Blight Injector for casters, Slag Heart for tanks.
- Burns, healing cuts and lowered armor or resistance from several modules do not add up. The strongest counts.
- Skimmer pays gold instead of copying Thief's Gloves, as the relic with its recipe does today.

## Mark III

Any three of its four components make it. It is the same module whichever three were used, so it cannot keep the ability of the
Mark II it came from. Instead it has two fixed abilities in the style of its Mark II, and one powerful one. It gives three
quarters of the stats of each of its four components, which is worth three components (my call).

| Name | Any three of | For | Abilities | Powerful ability |
|---|---|---|---|---|
| Final Aria | Attack, Arts, SP, Crit | Any carry | Each attack restores 5 extra SP. Abilities can crit. | An ability that defeats an enemy refunds its full SP. |
| Deadeye Array | Attack, Crit, Attack speed, Health | Marksman | Damage lowers armor by 25%. Crits deal 15% more damage. | Each crit fires a second shot at another enemy for half damage. |
| Binary Engine | Attack, Arts, Attack speed, Resistance | Marksman | Heals for 12% of damage dealt. Damage lowers resistance by 25%. | Every attack strikes twice, the second time for 40%. |
| Meltdown Reactor | Arts, SP, Attack speed, Health | Caster | Each attack gives 4% attack speed, without limit. Each ability refunds 15% of its SP. | Each attack adds 6% damage to its next ability, without limit. Using the ability starts it over. |
| Prism Cannon | Arts, Crit, Attack speed, Armor | Caster | Abilities can crit. Starts combat with a shield of 20% max health. | Ability crits jump to 2 more enemies for 35% damage. |
| Plague Vector | Arts, Crit, Resistance, Health | Caster | Abilities can crit. Damage burns enemies and cuts their healing by 33%. | When a burning enemy falls, it bursts and burns every enemy within 2 tiles. |
| Blitz Harness | Attack, SP, Attack speed, Armor | Fighter, assassin | Each attack restores 5 extra SP. Attacking or being hit gives 2% attack and arts, up to 25 times. | After each ability, attacks at double speed for 3 seconds. |
| Undying Oath | Attack, SP, Resistance, Health | Fighter, assassin | Heals for 12% of damage dealt. Starts combat with 20 more SP. | The first time it would fall, it returns to 40% health with full SP. |
| Guillotine Frame | Attack, Crit, Armor, Resistance | Fighter, assassin | Abilities can crit. Takes 10% less damage. | Finishes off any enemy it leaves below 15% health. |
| Hunger Engine | Attack, Arts, Armor, Health | Fighter, assassin | Heals for 16% of damage dealt. Healing past full health becomes a shield, up to 30% max health. | Each enemy it defeats adds 10% of that enemy's max health to its own for the fight. |
| Ghost Signal | SP, Crit, Attack speed, Resistance | Assassin | Cannot be stunned for 15 seconds. Crits restore 5 SP. | After each ability, dodges every attack for 1.5 seconds. |
| Citadel Protocol | Attack speed, Armor, Resistance, Health | Tank | Attackers take Arts damage equal to 15% of its armor. Heals 1.5% of max health every second. | The first time it falls below half health, nothing can hurt it for 2 seconds. |
| Command Relay | SP, Crit, Armor, Health | Tank | Starts combat with 20 more SP. Takes 10% less damage. | Each of its abilities gives the whole team 8% attack and arts for the fight, up to 4 times. |
| Aegis Broadcast | Arts, SP, Armor, Resistance | Healer, support | The holder and allies next to it gain 2 SP a second. Healing the holder gives is 40% stronger. | Each of its abilities shields the whole team for 8% of their max health. |

Meltdown Reactor first repeated the holder's ability with every fifth attack. The designer replaced that on 2026-12-30, since many
abilities change how a unit attacks for a few seconds and have nothing to repeat. An ability keeps its charge until the next one,
also while it changes the holder's attacks. Those attacks charge the next ability.

## Fusing (my calls)

- A Fusion Core lies on the item bench like any item. It cannot be worn.
- Dragging a core onto a Mark I on the item bench **charges** that module. It keeps its blue tile and gains a gold frame.
- Dragging a charged module onto a unit fuses it with a Mark II the unit wears. This also works when all three slots are full,
  because the Mark III takes the place of the Mark II. It works on a Mark II on the item bench too.
- If two of the unit's Mark II fit, the game asks which.
- The result is shown before release, as for Mark II today.
- A charged module can only be given where it fuses, so a core is never wasted by a slip.
- Without a core, a Mark I and a Mark II sit side by side as they do today.
- Fusing during a fight works at once, like equipping. What happens as combat starts is missed.

## Where cores come from (my call)

Everyone gets one core from the enemies of 4-7 and one from 6-7. By the end of stage 4 the enemies and carousels have given
about 12 components, so components would not keep Mark III rare. The core does.

## One Mark III to a unit

- A unit with one cannot be given or fuse a second.
- When copies merge into a higher star, at most one Mark III stays on the unit. The rest go to the item bench.
- The item remover gives a Mark III back whole. Salvage Yard still breaks only Mark II.

## What else changes

- **Augments, Karlan and the Lungmen shop** say "Mark I module" and "Mark II module" instead of component and relic. Random
  rewards never give a Mark III.
- **Starter kits:** Marksman gives Attack and Attack speed (Siege Breaker), Caster gives Arts and SP (Slow Burner), Guard gives
  Attack and Armor (Phase Plate), Defender gives Resistance and Health (Dampening Field). The recipes do not change.
- **Crowns** give a Mark II meant for their unit's role, chosen from the balance results.
- **Recommended items** are measured again for every job. The panel shows five Mark II and one Mark III.
- **Bots** charge and fuse when a fielded unit of the right role wears a Mark II that fits.
- **The playground** offers all three tiers.
- **Old art:** the relic pictures and the eight materials are no longer downloaded. The remover's stays.
- **Online matches:** the server and the site must be deployed together, since items are sent differently.

## The tiles

- Dark at the top and bright at the bottom in the tier's colour, with scanlines, faint grid lines and static. The symbol is
  white, with a red edge on its left and a blue one on its right. Mark III also has a slow sheen.
- Symbols are drawn as shapes, not pictures, so they stay sharp at every size.
- One, two or three small marks at the bottom show the tier without colour. They are left out below 40 pixels.
- On the board, tiles are still pictures (my call): static that moves over every unit would distract from the fight and cost
  frames. They move on the item bench, in cards and in the unit panel, and stand still for those who ask for less motion.

## Balance

- **Mark II:** as before, a team with one should win 70 to 80% against the same team without it. Skimmer is exempt.
- **Mark III:** a team with one should win 65 to 70% against the same team with the Mark II and the loose Mark I it was made of.
- All four recipes give the same module, so each is measured once. Each is measured on every role.
- No Mark III is best on more than four of the jobs.
- Miss a target: change the number, not the idea.

## Order of work

1. Modules, recipes, fusing and their tests, with the abilities the fight already has.
2. The new abilities, then balancing.
3. Tiles, cards, the item bench, fusing by hand and the recommended items.
4. Augments, shops, bots and the playground.

## Left to the builder

How abilities are written in code, exact numbers within the targets, card layout, and the structure of the tests.
