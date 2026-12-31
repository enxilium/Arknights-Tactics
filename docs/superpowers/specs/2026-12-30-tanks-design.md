# Tanks: design

Status: **built**. The designer approved it on 30 December 2026, with more damage for the dearer tanks than first proposed.
The numbers below are those after balancing. "My call" marks what the designer has not decided.

## Why

Our tanks work like fighters. Measured at two stars, an ability deals up to 65% of its user's own max health to one enemy beyond
the plain attacks it replaces, and 8 of 16 give no health or shield. Ashlock's cannon reaches the back row: with three damage
modules, 94% of 3-cost carries fall during her first ability.

TFT's tanks (sets 18 and 19, two stars) heal or shield for 20 to 40% of their max health, over 2 to 4 seconds. Their damage to one
enemy is 0 to 25% of it. The dear ones set the range used here: Garen heals 31% and deals 5% along a line, Leona shields 33% and
spreads 22%, Zac deals 16% to everyone beside him, and Rell, a 5-cost, 25%.

## Goals

- Every tank's ability first keeps it standing: about a quarter of max health in healing, shield or damage not taken.
- That protection follows max health, so damage modules do nothing for it.
- One 4-cost is the control tank (Nearl), and one helps the team (Shu).
- Damage of an ability to one enemy, beyond plain attacks, as a share of its user's max health: up to 10% at 1 to 3 cost, 10 to 20%
  at 4-cost, about 20% at 5-cost.
- Damage in whole fights, against fighters of the same cost: about half. Gladiia, at 5-cost, may deal more.

## Not part of this

- Which units are tanks, their classes and costs. Ashlock stays a tank. Her cannon may go to someone else later.
- Finales, and what 4-costs do at three stars: they still end a fight, as in TFT.
- The rules of the tank role (SP, being attacked first).

## It has failed if

- A tank with damage modules is a better home for them than a fighter of its cost.
- Teams of tanks stall fights: they last about 20 seconds today and should stay within the 21 that `npm run balance:roles` allows.

## Approaches

| Approach | Trade-off |
|---|---|
| Lower the damage numbers only | Quick, but leaves 8 tanks with nothing in its place |
| Make the role deal less with abilities and modules | One rule, but hidden, and the abilities still read as fighters' |
| **Change each ability (chosen)** | More work, but each says what its tank is for |

## Abilities

Damage is a share of attack, shields and healing of max health.

| Cost | Tank | Ability |
|---|---|---|
| 1 | Damazti | Shield of 25%. Copies 40% of the target's armor and resistance for 6 s. |
| 1 | Ashlock | Shield of 25%. For 4 s, shells hit her target for 110%, with splash, and slow whom they hit by 30%. |
| 1 | Liskarm | Shield of 16%. For 5 s, 60% armor, and attackers take 20% arts. Then stuns within 1 tile for 1.25 s. |
| 2 | Nian | Shield of 20%. Does not attack for 3 s: 60% armor, and attackers take 20 arts and gain no SP for 1 s. |
| 2 | Penance | Shield of 30%. For 7 s, attackers take 32% arts. |
| 2 | Vanilla | Sweeps within 1 tile for 90%. Shield of 14%, and 6% more for each enemy hit. |
| 3 | Mudrock | In stone for 1 s: immune, heals 16%, slows within 1 tile. Then stuns them for 0.5 s and deals 50%. Her SP bar is 100, not 80. |
| 3 | Hoederer | For 6 s, takes 15% less damage, and attacks deal 110%, heal 8% and have a 25% chance to stun for 1.5 s. |
| 3 | Yu | Pulls enemies within 2 tiles and deals 80% arts. 30% max health for 6 s. |
| 3 | Blemishine | For 7 s, 100% armor. Attacks deal 110%, heal her for 5%, and the most injured other ally within 2 tiles. |
| 4 | Patriot | Shield of 36%. For 5 s, 70% armor and resistance, and attacks strike four times for 44%. |
| 4 | Miksaparato | For 7 s, takes 20% less damage, attacks deal 160% and heal 5%. A killing blow leaves him at 40%, once. |
| 4 | Hoshiguma | Enemies within 2 tiles who can reach her attack her. For 4 s, 90% armor, saws for 75% each half second, heals 30% in all. |
| 4 | Nearl | The control tank. 105% true damage and a 1.5 s stun within 2 tiles, a shield of 24%, and 60% armor for 7 s. |
| 4 | Shu | The team's tank. Shield of 14%. The rest as before. |
| 5 | Gladiia | Shield of 16%. The whirlpool as before, for 76% each half second. |

- "Takes less damage" is new in combat (my call): a lasting change that lowers all damage, true damage too, as modules' does.
- Glory of Kazimierz grows Ashlock's shield, Blemishine's healing, and Nearl's shield and burst.
- Hoshiguma's pull on attention is only a change of target. Enemies who cannot reach her keep theirs (my call).
- Miksaparato, Hoshiguma, Nearl and Shu get their own damage at three stars, so that they still end the fight.

## Where Ashlock's cannon went

Aosta (2-cost, Siracusa, Marksman) has it, as Shadow Nails: for 6 s he attacks 60% faster, and shots deal 180% to the furthest enemy within his range and 50% of that beside it.

- **Why him:** he and Skadi had the same ability, and he is no tank.
- **No extra range.** From the back row he hits the front, and only from the front row does he reach an enemy's back row. That risk is the price of reaching a carry.
- **Mob Boss:** enemies he fells burst for 20% of max health, not 30%. Splash marks more of them, and at 30% he passed Vigil, who costs more.
