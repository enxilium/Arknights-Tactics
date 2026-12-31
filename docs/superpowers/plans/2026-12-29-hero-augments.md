# Hero Augments and Wiš'adel Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Three augments that turn a cheap unit into a selfish carry, and a W who becomes Wiš'adel after enough takedowns.

**Architecture:** Heroes and Wiš'adel are forms of their unit, as Amiya's are, with a mark that says they are not chosen by
hand. Fights gain three general things: what a unit always does when it attacks, a magazine in place of SP, and healing
for a share of damage. The match turns copies into heroes at the one place where units arrive, and W where copies combine.

**Tech Stack:** TypeScript run by Node, `node:test`, Next.js (read `node_modules/next/dist/docs/` before touching routes or pages), canvas and Spine.

**Spec:** [2026-12-29-hero-augments-design.md](../specs/2026-12-29-hero-augments-design.md)

## Global Constraints

- **Nothing is committed** unless the user asks. The tree holds a lot of other uncommitted work: change only what a task names.
- No hero ability buffs, heals or shields an ally.
- Heroes of cost 1 are silver, of cost 2 gold. Offered at 2-1 and 3-2. One hero for each player.
- Specialist means a unit without SP.
- Wiš'adel: 2 stars, cost 5, never in a shop, pool, carousel, orb, augment or trait plan, never combines, one for each player.
- Texts take their numbers from the same place as the code. Stats are written `[attack]`, numbers `{damage}`.
- Fights are deterministic: chance only through the fight's own `rng`. An online browser replays them.
- Tests: `npm test` (677 pass today), `npx tsc --noEmit`, `npm run lint`. One file: `node --import ./tests/frozen-set.mjs --test tests/heroes.test.ts`.
- `tests/frozen-set.mjs` gives the files it lists an older set without heroes. New test files here are not added to it, so they read the real set.

## Review Focus

- An augment taken in the middle of a fight: the fight goes on unchanged, and the next one has the hero. (Task 5)
- A full bench when the augment gives its copy: it merges or is sold for its price, and the pool stays whole. (Task 5)
- W reaches 20 takedowns while others still fight, or on the bench: she turns once planning begins, and only once. (Task 6)
- Two W at 2 stars beside Wiš'adel, or a third W bought: Wiš'adel is never used up in a merge, and shop cards promise no stars she would make. (Task 6)
- Exusiai with a Swordmaster Emblem, an Aid Pack or a Sugar Pack, or stunned or silenced: no crash, no cast, and never fewer than 0 or more than 20 rounds. (Task 3)

## Files

| File | Job |
| --- | --- |
| `lib/game/heroes.ts` (new) | Which form a unit arrives as, W's change, and what a unit is worth |
| `lib/game/skills/heroes.ts` (new) | The four abilities |
| `lib/game/set.ts`, `set.json`, `check-set.ts`, `forms.ts` | Forms that are not chosen, the Support role, four new entries |
| `lib/game/combat.ts`, `skills/kit.ts`, `rules.ts`, `trait-code.ts` | Always-on attacks, magazine, drain |
| `lib/game/augments/{list,versions,offers,match}.ts` | The three cards |
| `lib/game/{game,pool,bot}.ts` | Arrivals, merging, selling, bots |
| `effects/recipes.ts`, `splashes.json`, `portraits.json` | Pictures |
| `app/play/{hud,card,augments,scene,palette,haul}.ts(x)`, `play.css`, `app/playground/panel.tsx` | Interface |
| `scripts/duel.ts`, `scripts/balance-heroes.ts` (new) | Measuring |
| `tests/heroes.test.ts`, `tests/hero-skills.test.ts` (new) | Tests |

New unit ids: `exusiai-covenant`, `zima-tide`, `skadi-heart`, `wisadel`.

## Tasks

### Task 1: Specialist means no SP

**Files:** `lib/game/set.ts`, `lib/game/set.json`, `tests/set.json`, `lib/game/relics.ts`, `lib/add-unit.ts`, `app/play/card.tsx`, new `public/icons/job/specialist.svg`. Test: `tests/roster.test.ts`.

**Produces:** `JOBS` with `"attack-support": "Attack Support"`, `"arts-support": "Arts Support"`, `"attack-specialist": "Attack Specialist"`, and no `"arts-specialist"`.

- [ ] In `roster.test.ts`, let a back role be `caster`, `marksman`, `support` or `specialist`, and add:

```ts
test("whoever uses SP is no specialist", () => {
  const support = ALL_UNITS.filter(({ job }) => job.endsWith("-support")).map(({ id }) => id).sort();
  assert.deepEqual(support, ["closure", "mephisto", "nightingale", "pramanix", "raidian", "suzuran", "warfarin"]);
  assert.deepEqual(ALL_UNITS.filter(({ job }) => job.endsWith("-specialist")), []);
});
```

- [ ] Run it: fails, the seven are specialists.
- [ ] Change the jobs in both set files (`arts-specialist` to `arts-support`; in the real set Warfarin to `attack-support`; leave `attack-specialist` in the frozen set). `add-unit.ts` suggests `arts-support` for healers and supporters.
- [ ] `RECOMMENDED` in `relics.ts`: both support jobs take today's two specialist lists. `attack-specialist` starts as `["torch", "razor", "avenger", "scope", "brooch"]`, and Task 9 measures it.
- [ ] `JOB_CLASS` in `card.tsx`: `support` keeps the medic symbol these units have now. `specialist` gets the new symbol, three upright rounds in the style of the other white icons, since assassins already use the game's Specialist symbol.
- [ ] `npm test`, `npx tsc --noEmit`: pass.

### Task 2: Forms that are not chosen

**Files:** `lib/game/set.ts`, `forms.ts`, `check-set.ts`, `pool.ts`, `lib/playground.ts`, `scripts/balance-{units,items,traits,augments}.ts`, `app/debug/set/unit.tsx`. Test: `tests/heroes.test.ts` (new).

**Produces:**
```ts
// set.ts, on UnitDef. Only on forms. Without it, the owner chooses the form.
takenBy?: "augment" | "takedowns";
export const formsOf: (id: string) => UnitDef[];                  // only forms that are chosen
export const heroOf: (id: string) => UnitDef | undefined;         // the form an augment gives, from the unit or any form of it
export const evolutionOf: (id: string) => UnitDef | undefined;    // the form takedowns give
```

- [ ] Write tests on a set made with `replaceSet`: the real one plus a cost-1 `w` form `{ takenBy: "takedowns", cost: 5 }` and a `skadi` form `{ takenBy: "augment", traits: ["abyssal", "caster"] }`. Restore the real set afterwards.
  - `formsOf("skadi")` and `formsOf("w")` are empty, `heroOf("skadi")` and `evolutionOf("w")` find them, `baseOf` gives the unit, and `UNITS` has neither.
  - `checkSet` accepts both and keeps `takenBy`. It refuses `takenBy` on a unit without `formOf`, an unknown `takenBy`, a hero whose cost differs from its unit, two heroes of one unit, and still refuses a chosen form of another cost, without the unit's traits, or alone.
  - `carryToForms`: giving Skadi another class changes nothing in her hero, another cost reaches the hero but not Wiš'adel, and removing the unit removes both.
  - `new Pool()`: after taking 9 `w`, giving 9 back under the id of its cost-5 form works, and `left("w")` is 30.
- [ ] Run: fails.
- [ ] Implement. `Pool.give` takes its limit from `unitDef(baseOf(id)).cost`. The balance scripts and their teams leave out units with `takenBy`, so every measurement so far stays comparable. The playground keeps them in `FIGHTERS`. The editor shows `takenBy` as a line of text and saves it untouched.
- [ ] Run `npm run balance:units -- zima skadi` before and after: the rates are the same. `npm test` passes.

### Task 3: What a fight must allow

**Files:** `lib/game/combat.ts`, `skills/kit.ts`, `rules.ts`, `trait-code.ts`, `skills.ts`. Test: `tests/hero-skills.test.ts` (new).

**Produces:**
```ts
// kit.ts, on Skill
/** In place of the damage of a plain attack, whenever it is not in a stance. These blows are attacks. */
always?(f: Field, n: Numbers, target: Fighter): void;
/** Fires rounds instead of using SP. It never casts. */
magazine?(n: Numbers): { size: number; start: number; load: number; kin: number; cost: number };
// kit.ts, on Mods
/** Heals its user for this share of the damage its attacks and abilities deal. */
drain?: number;
// kit.ts, on Field
/** Spends an attack's rounds if there are enough. The second strike of the same attack gets the same answer for free. */
fire(): boolean;
// combat.ts, on Fighter: rounds: number; magazine: number (0 without one). unitStats also returns both.
// rules.ts
export const SP_PER_ROUND = 5;
```

Decided here, since the spec leaves it open:
- SP that every unit gains by itself, 10 for each attack and some for being hit, gives no rounds. Everything from items, traits, augments and allies does: `attackSp`, `hurtSp`, `spRegen`, `startSp`, `charge`, Ritualist, the Aid Pack. `refill`, which follows a first cast, is added to the first rounds.
- Rounds are kept as fractions and shown rounded down. They never pass the magazine's size.
- Silence stops rounds that come from SP, not those that allies load.
- An ally's attack loads as it strikes (`strike` with `first`), in a stance too. `kin` is for allies with Laterano, emblems included. Her own attacks load nothing.

- [ ] Write tests with a skill put into `SKILLS` by the test, on the `stage` pattern of `tests/abilities.test.ts`:
  - `always` replaces the plain attack's damage, its blows have `via` and `by` `"attack"`, and an attack in a stance still uses `attack`.
  - A unit with a magazine of `{ size: 20, start: 10, load: 1, kin: 2, cost: 5 }` has `maxSp` 0, starts with 10 rounds, never makes a `cast` cue in 20 seconds, and `fire()` is true twice, then false.
  - An ally's attack adds 1, a Laterano ally's 2, its second strike 0, the unit's own 0. At 20 it stays 20.
  - 10 SP from `charge` add 2 rounds. One Sugar Pack adds what its SP a second divided by 5 gives. An Aid Pack with 30 starting SP adds 6 to the start.
  - Review Focus: with a Swordmaster Emblem the second strike spends nothing and both strikes burst. Stunned and silenced for 5 seconds, rounds stay between 0 and 20.
  - `drain: 0.15` heals 15% of the damage dealt, for blasts too, and not for damage from items.
- [ ] Run: fails. Implement.
- [ ] `npm test`: all old tests pass unchanged.

### Task 4: The four units and their abilities

**Files:** `lib/game/skills/heroes.ts` (new), `lib/game/skills.ts`, `set.json`, `lib/splashes.json`, `lib/portraits.json`, `public/set` through `scripts/fetch-set.ts`, `tests/finales.test.ts`, `tests/surge.test.ts`. Test: `tests/hero-skills.test.ts`.

**Consumes:** Tasks 2 and 3. **Produces:** the four ids above and `HEROES: Record<string, Skill>` with these codes.

| Id, name | Of, taken by | Sprite (fexli) | Traits | Role, job, range |
| --- | --- | --- | --- | --- |
| `exusiai-covenant`, Exusiai the New Covenant | `exusiai`, augment | `char_1041_angel2` | laterano, marksman | marksman, attack-specialist, 4 |
| `zima-tide`, Zima the Raging Tide | `zima`, augment | `char_1051_headb2` | ursus, vanguard, tactician | fighter, attack-fighter, 1 |
| `skadi-heart`, Skadi the Corrupting Heart | `skadi`, augment | `char_1012_skadi2` | abyssal, caster | caster, arts-caster, 4 |
| `wisadel`, Wiš'adel | `w`, takedowns, cost 5 | `char_1035_wisdel` | kazdel, bombardier | marksman, attack-caster, 4 |

| Code, name | Numbers | Clips |
| --- | --- | --- |
| `guaranteed`, Guaranteed Success! | size 20, start 10, load 1, kin 2, cost 5, damage 45 (attack) | none; the sprite's `attack` clip is `Attack_Loop` |
| `neverbow`, Never Bow | splash 40%, time 6, atk 60%, speed 50%, full 100%, drain 15% | attack `Skill_2_Loop`, open `Skill_2_Begin`, idle `Skill_2_Idle` |
| `tides`, 'The Tide Surges, The Tide Recedes' | time 8, cost 4%, reach 4, damage 60 (power), more 12%, back 20% | open `Skill_3_Begin`, hold `Skill_3_Loop` |
| `explosivedawn`, Explosive Dawn | shells 6, damage 300 (attack), edge 60%, reach 2, slow 40%, stun 1 | open `Skill_3_Begin`, attack `Skill_3_Loop`, idle `Skill_3_Idle` |

Texts:
- `guaranteed`: "Has no [sp]. Every attack of an ally loads {load} round, or {kin} if the ally is Laterano, up to {size}. Each of her attacks spends {cost} rounds to fire {cost} shots for {damage} each. [sp] from items and traits becomes rounds."
- `neverbow`: "Her attacks also deal {splash} of their damage to enemies beside the target. For {time}, she gains {atk} [attack] and {speed} [speed], the splash deals {full}, and she heals for {drain} of the damage she deals."
- `tides`: "Stops attacking and sings for {time}, losing {cost} of max [health] each second. Each second, every enemy within {reach} tiles takes {damage} arts damage, {more} more with each wave. At the end, she heals for {back} of the damage the song dealt."
- `explosivedawn`: "Loads {shells} shells. Until they are spent, she attacks {slow} slower, enemies pass her over while they have anyone else to fight, and each shell deals {damage}, and {edge} of it within {reach} tiles. Enemies hit by more than one shell are stunned for {stun} each time."

Builder's rules:
- `neverbow` gives its 60% to attack and power together, as every `atk` mod does.
- `tides` multiplies by 1.12 for each wave before. The heal follows the damage she dealt since the song began. A stun ends the song without it. Her health never falls below 1 by her own song.
- `explosivedawn` keeps whom a shell has hit in `self.marks`, cleared as it begins and ends. `hidden` and `speed` are mods of the stance.

- [ ] Write a test for each ability at one star against foes with no armor, with the numbers read through `skillNumbers`:
  - Covenant: 5 shots of 45% attack while there are 5 rounds, else one of 100%.
  - Tide: a plain attack gives a foe beside the target 40% and one 2 tiles away nothing. In the stance it gives 100%, attack is 1.6 times and attack speed 1.5 times as high, and she heals.
  - Heart: eight waves, the last 1.12^7 times the first. She loses 32% of her max health, never falls below 1, and heals 20% of the sum. Foes 5 tiles away take nothing.
  - Dawn: six blasts. Foes within 2 tiles take 60%. The first blast stuns no one, and each later one stuns whoever was hit before. An enemy with another target passes her over until the sixth.
  - **Selfish:** for each of the four, with three allies around, no `mend`, `shield`, or `hit` of type `heal` lands on an ally, and no ally has a buff that came from her or him.
  - User falls in the middle of the ability: no more damage from it after shots in flight have landed.
- [ ] Run: fails. Add the entries and code. Run `node scripts/fetch-set.ts` for the sprites, and take clip timings from them as the editor does (`withTimings`), so `set.json` holds real durations and hits.
- [ ] Portraits: Elite 2 of each alter. Crop each face as `/debug/splashes` does, and look at each card magnified.
- [ ] `tests/finales.test.ts` and `tests/surge.test.ts`: units taken by takedowns are not among the dearest that need a finale, since Wiš'adel never has 3 stars.
- [ ] `npm test`, `npx tsc --noEmit`: pass.

### Task 5: The three augments

**Files:** `lib/game/heroes.ts` (new), `augments/{versions,list,offers,match}.ts`, `game.ts`, `bot.ts`, three new `public/icons/augment/*.svg`, `tests/augment-list.test.ts`. Test: `tests/heroes.test.ts`.

**Produces:**
```ts
// versions.ts
export const HERO_AUGMENTS: Record<string, string>;  // augment id to unit id
// heroes.ts
export function arrivesAs(player: Pick<Player, "augments">, id: string): string;  // the hero if the player has it, else id
// match.ts, on Giver
hero(id: string): void;   // turns every copy the player owns into its hero
```

| Id | Name | Rarity | Unit | Text |
| --- | --- | --- | --- | --- |
| `new-covenant` | The New Covenant | silver | `exusiai` | Your Exusiai become the New Covenant, an Attack Specialist who fires rounds instead of using [sp]. Gain {units}. |
| `raging-tide` | The Raging Tide | silver | `zima` | Your Zima become the Raging Tide, an Attack Fighter whose attacks splash. Gain {units}. |
| `corrupting-heart` | The Corrupting Heart | gold | `skadi` | Your Skadi become the Corrupting Heart, an Arts Caster who sings at the cost of her own [health]. Gain {units}. |

All are `combat`, offered `EARLY`, and `{units}` is filled as for `COMPANIONS`.

- [ ] Write tests:
  - There are 91 augments. A hero is possible only at 2-1 and 3-2, only if its unit has a hero in the set, and never for a player who has one. Over 2,000 seeds, no offer or reroll shows two heroes.
  - Taking each: owned copies on board and bench turn, and one more arrives. Bought, carousel, orb and augment copies arrive as the hero, and a rival's as the usual unit. Three copies from before and after make a 2-star hero.
  - A Skadi holding a Caster Emblem gives it back to the item bench.
  - Selling a hero pays and returns what the unit would.
  - Review Focus: taken during combat, `defId` in the running fight stays, and the next fight has the hero. With a full bench and no pair, the copy's price is paid. In both, the pool total with all owned copies is unchanged.
  - A bot with a hero buys an affordable copy with its next action, never sells or swaps out the hero, and fields it.
  - 20 matches of eight bots, each given a hero at 2-1, play to the end and leave the pool whole.
- [ ] Run: fails. Implement: `arrivesAs` is called in `placeNewUnit` and nowhere else. `taken` calls `g.hero(id)`, then `g.named(id)`, then the match lends again as `takeForm` does. `drawCard` leaves out other heroes once `shown` holds one.
- [ ] `npm test`: passes, with the offer tests on the frozen set unchanged.

### Task 6: W becomes Wiš'adel

**Files:** `lib/game/heroes.ts`, `game.ts`, `rules.ts`, `app/play/haul.ts`, `app/play/hud.tsx` (selling price). Test: `tests/heroes.test.ts`.

**Produces:**
```ts
// rules.ts
export const TAKEDOWNS = 20;
// game.ts, on OwnedUnit
/** Enemies it has defeated, for a unit that takedowns change. */
takedowns?: number;
// heroes.ts
export function evolve(player: Player, boardOpen: boolean): OwnedUnit[];              // whoever changed
export function worthOf(unit: Pick<OwnedUnit, "id" | "star">): { gold: number; copies: number };  // Wiš'adel: 9 and 9
```

- [ ] Write tests:
  - `reward` adds a fighter's `defeats` to its unit, in fights against the game's enemies too, and nothing for a copied board's owner. Units other than W have no count.
  - Merging copies with 4, 5 and 6 gives 15.
  - At 3 stars and 19 nothing happens. At 20 she is `wisadel` with 2 stars, the same uid, place and items. At 2 stars and 30 nothing happens, and she turns as the third star comes.
  - Review Focus: the count reached in a fight turns her when planning begins, on the board or the bench, and playing on changes nothing more.
  - Review Focus: `wisadel` with two 2-star W does not merge. `owned(player, "w")` and `makes(player, "w")` look only at W.
  - With one Wiš'adel, another ready W waits, and turns once the first is sold.
  - She sells for 9 gold and returns 9 copies. An eliminated owner's pool is whole.
  - Fielded with W, Kazdel and Bombardier count one unit.
  - `drawCost(5)`, `Star Hires` and the Lungmen shop never give her in 5,000 draws.
- [ ] Run: fails. Implement: `evolve` runs at the end of `combineAll` and after a sale, and leaves the board alone while it is closed. `copies`, `owned` and `makes` leave out units with `takenBy: "takedowns"`. `cashIn`, `eliminate`, `haul.ts` and the selling price in the interface use `worthOf`.
- [ ] `npm test`, and `tests/mirror.test.ts` with a W whose count grows: `drifted` stays 0 and the browser's copy has the count.

### Task 7: Interface

**Files:** `app/play/{hud,card,augments,scene,palette}.ts(x)`, `play.css`, `app/playground/panel.tsx`. Test: `tests/heroes.test.ts` for what has logic, the rest by eye.

- [ ] **Shop cards** (and Lungmen wares) show `unitDef(arrivesAs(me, id))` for art, name, traits and tooltip. Plan, price and stars go by the unit.
- [ ] **Augment card:** a hero's card has its portrait in place of the symbol. Pointing at it, or focusing it, opens a card with name, role, traits and `SkillText` at one star, through the existing `Hint`. The projector and small places use the new white symbol.
- [ ] **Magazine:** `bars` and the panel's `stats` get `rounds` and `magazine`. In the scene, 20 small segments where SP would be, in a new `BAR.rounds` brass that differs clearly from the SP color, with whole rounds filled. In both panels a meter "Rounds 12/20". No SP meter.
- [ ] **W's count** under her stats, in her panel for whoever looks: `12 of 20 takedowns. At 3 stars she becomes Wiš'adel.` At 3 stars: `12 of 20 takedowns until she becomes Wiš'adel.` With 20 or more below 3 stars: `20 of 20 takedowns. At 3 stars she becomes Wiš'adel.` Make it `takedownText(unit)` in `heroes.ts` and test the three.
- [ ] **Her change:** when a unit's sprite turns into one taken by takedowns, she lands with her `Start` clip, as a unit does that is fielded, with the burst that a new star level has.
- [ ] Look at all of it magnified, on a phone-sized window too, in the running app. No text cut off, no new filler lines.

### Task 8: Battle effects

**Files:** `lib/effects/recipes.ts`, `app/play/scene.ts` if two summons need it. Test: `tests/effects.test.ts`.

- [ ] Add a row for each of the four ids. Effects are in the game install under `angel2_`, `headb2_`, `skadi2_` and `wisdel_`.
- [ ] Wiš'adel's Shadows: look for her token in the install's summons. If it is there, two of them stand beside her, one on each side, until the last shell. If it is not, say so in the spec's "As built" and use only the effects.
- [ ] `npm run effects`, then `npm test`: every named effect exists.
- [ ] Watch each in `/playground` on both sides, slowed down: the magazine burst, splash, rounds, song and shells land when the damage does.

### Task 9: Balance

**Files:** `scripts/duel.ts` (new), `scripts/balance-heroes.ts` (new), `scripts/balance-units.ts`, `package.json` (`balance:heroes`), `set.json` or `skills/heroes.ts` for numbers.

**Produces:** `duel(one: Contender, rivals: Contender[], fights: number): { rate: number; damage: number }`, `Contender = { id: string; star: number }`, the teams and seeds of `balance-units.ts` moved out of it.

- [ ] Move the team code. `npm run balance:units -- zima w` prints the same rates as before.
- [ ] `balance:heroes` measures each hero at 3 stars against every 2-star 4-cost that is not a tank, each hero at 1 star against 1-star units of its cost, and Wiš'adel against 2-star 5-costs, with 1,600 fights each and friends of 2 stars.
- [ ] Tune numbers until: heroes at 3 stars win 45 to 55%, Skadi up to 60%; at 1 star at most 58%; Wiš'adel 45 to 55%. Only the hero's own numbers may change.
- [ ] `balance:heroes -- --takedowns`: 200 bot matches in which one bot is given W at 2-1, her second star at 2-5 and the third at 4-1. Print how many fights after the third star she turns. The middle should be 0 to 3, and fewer than half may have 20 before it. Otherwise change `TAKEDOWNS`.
- [ ] `npm run balance -- jobs` for `attack-specialist`: write in the five best relics that do nothing for SP or abilities.
- [ ] Write the measured figures into the spec under "As built".

### Task 10: The whole of it

**Files:** `README.md`, the spec, the augments spec (91, and a line that points to heroes).

- [ ] In the running app, with the debug list of augments: take each hero, build it to 3 stars, fight, and take W to Wiš'adel. Then one online match with `scripts/play-online.ts`.
- [ ] `npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run build`: all pass.
- [ ] Update the docs: what heroes are, how to add one (a form with `takenBy`, a skill, a row in `HERO_AUGMENTS`), and "As built".
- [ ] Show the user the result, with what was measured and what was only looked at.
