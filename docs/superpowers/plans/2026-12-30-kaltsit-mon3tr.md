# Kal'tsit, Mon3tr and more tanks: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add Kal'tsit and Mon3tr with a trait only they share, turn seven units into tanks, and move five classes around.

**Architecture:** The web is data in `set.json`, held to its rules by `tests/roster.test.ts`. Command Link is an entry of `TRAIT_CODE` that uses the hooks
traits already have. A broken Mon3tr has really fallen, and `Fight.raise`, which a finale already uses, brings her back. Two small things are new in
the fight: a change that turns someone's damage into true damage, and shields in layers that answer when they break.

**Tech Stack:** TypeScript run by Node, `node:test`, canvas and Spine for the board.

**Spec:** [`docs/superpowers/specs/2026-12-30-kaltsit-mon3tr-design.md`](../specs/2026-12-30-kaltsit-mon3tr-design.md)

## Global Constraints

- **Do not start before the 5-costs are finished** ([plan](2026-12-30-five-costs.md)) and `npm test` passes. Then read again every file a task names. Whatever that work changed there stays.
- **Do not commit.** The working tree holds uncommitted work of several sessions. A task ends with passing tests, not with a commit.
- `lib/game/set.json` is changed only by a script in the scratchpad that calls `readSet()` and `saveSet(version, set)` from `lib/set-file.ts`. If the file changed in between, `saveSet` refuses: read again and repeat.
- `tests/set.json` is the frozen copy that the files in `RULES` (`tests/frozen-set.mjs`) read. Skill code is live for both. When a skill loses or gains a number, change that unit's skill there too, but not its traits or role.
- New tests go in `tests/command.test.ts` and `tests/tanks.test.ts`, which read the real set. Do not add them to `RULES`.
- Tests take expected values from `skillNumbers` and `traitNumbers`, so that balancing breaks none.
- One file: `node --import ./tests/frozen-set.mjs --test tests/command.test.ts`. Everything: `npm test && npm run typecheck && npm run lint`.
- Fights are deterministic: chance only through the fight's own `rng`, and every sort needs a tie-break that is the same for both players.
- Shields and healing of tanks are shares of max health. At 1 to 3 cost, an ability deals at most 10% of its user's max health to one enemy beyond plain attacks, at 5-cost about 20%.
- Ids: units `kaltsit`, `mon3tr`. Trait `command`, shown as "Command Link". Skills `tacticalcoordination`, `stratagemmeltdown`. "Meltdown" alone is taken by a Mark III.

## Review Focus

1. The fight ends while Mon3tr lies broken, because her side has no one else left or the enemy has none. It ends at once, and nobody rises afterwards. (Task 6)
2. Someone steps onto Mon3tr's tile while she lies broken. She rises on the nearest free one. (Task 6)
3. Both teams have the pair, and one Mon3tr's burst breaks the other. Both burst once, and the fight goes on. (Task 6)
4. Kal'tsit is the last one standing, or only tanks are left beside her. She still uses her ability, and nothing breaks. (Task 4)
5. One huge hit breaks all three of Vigil's shadows, or fells him. Each broken shadow bites once if he still stands, and none if he fell. (Task 3)

## Files

| File | Change |
| --- | --- |
| `lib/game/skills/command.ts` (new) | Abilities of Kal'tsit and Mon3tr |
| `lib/game/command.ts` (new) | Code of Command Link |
| `lib/game/skills/{yan,abyssal,karlan,ursus,laterano,siracusa,finales}.ts` | Tank abilities, Mon3tr's finale |
| `lib/game/skills/kit.ts`, `lib/game/combat.ts`, `lib/game/trait-kit.ts` | `pure`, layered shields, `raise` for traits |
| `lib/game/trait-code.ts`, `lib/game/mob-boss.ts`, `lib/game/augments/versions.ts` | Ambusher's tie, Vigil as Mob Boss, Crests and Crowns |
| `lib/game/skills.ts`, `lib/game/choices.ts`, `lib/effects/recipes.ts` | The new skills, their clips and effects |
| `lib/game/set.json`, `lib/looks.json`, `lib/splashes.json`, `lib/portraits.json`, `public/icons/command.svg`, `app/play/signs.ts` | The units, the trait and how it looks |

---

### Task 1: The classes that move

**Files:** `lib/game/set.json`, `lib/game/trait-code.ts`, `lib/game/augments/versions.ts`. Tests: `tests/command.test.ts` (new), `tests/roster.test.ts`, `tests/hero-skills.test.ts`, `tests/augment-list.test.ts`.

**Produces:** the traits below. The Karlan units share no class.

| Unit | Traits |
| --- | --- |
| `silverash` | karlan, ambusher, tactician |
| `cliffheart` | karlan, swordmaster |
| `franka` | blacksteel, ambusher |
| `degenbrecher` | karlan, protector |
| `zima` and `zima-tide` | ursus, vanguard, swordmaster |

- [ ] **Step 0: Measure first.** Save what `npm run balance:traits` and `npm run balance:units` print to the scratchpad. Task 8 compares with it.
- [ ] **Step 1: Change the tests.** In `roster.test.ts`, the repeats become `["laterano/marksman", "sui/caster", "ursus/vanguard", "yan/brawler"]`. In `hero-skills.test.ts`, `degenbrecher` as the second Swordmaster becomes `zima`. Start `tests/command.test.ts` with this one. `traits.test.ts` reads the frozen set, where SilverAsh is no Ambusher.

```ts
test("between equal Ambushers, the one with more modules is passed over", …)
  // silverash and ulpianus, 2 other allies, both orders on the board
  // ulpianus holds a Mark II and silverash a Mark I: only ulpianus has the buff "ambush". Swapped: only silverash.
  // a Mark III beats two Mark I. A star beats any module. A Kingpin or an emblem counts for nothing.
```

- [ ] **Step 2: Run** `npm test`. Expected: those fail.
- [ ] **Step 3: Implement.** Write the traits. In `ambusher.begin`, sort by stars, then cost, then the sum of the Marks of its items (`tierOf` in `items.ts`, 0 where it is null). The sort is stable, so the board decides the rest, as today. In `KIN`: `swordmaster: kin("zuole", "theresis", "phase-plate")` and `ambusher: kin("ines", "franka", "phase-plate")`.
- [ ] **Step 4: Run** `npm test`. Expected: PASS, with the class rules of `roster.test.ts` unchanged.

### Task 2: Six tanks

**Files:** `lib/game/set.json`, `tests/set.json`, `lib/game/skills/{yan,abyssal,karlan,ursus,laterano}.ts`. Tests: `tests/tanks.test.ts`, `tests/abilities.test.ts`, `tests/roster.test.ts`.

**Produces:** `role: "tank"`, `range: 1` and the job below. `zima-tide` keeps role, job and ability.

| Unit | Job | Code | Text | Numbers |
| --- | --- | --- | --- | --- |
| `waaifu` | attack-tank | `sevenkick` | "Gains a shield of {shield} of her max [health] and kicks everyone within 1 tile for {damage}. They gain no [sp] for {seal}." | 22, attack 80, 2 s |
| `specter` | attack-tank | `bonefracture` | "For {time}, she cannot fall below 1 health. Then she heals for {heal} of her max [health]." | 3 s, 20 |
| `degenbrecher` | attack-tank | `pureforce` | "Gains a shield of {shield} of her max [health], and gives one of {guard} to the nearest ally who is no tank. Then slashes twice at everyone within 1 tile, for {damage} each time." | 18, 8, attack 40 |
| `zima` | attack-tank | `ursusroar` | "Gains a shield of {shield} of her max [health] and roars. For {time}, allies within 1 tile gain {guard} [armor] and [resist], and she gains twice as much." | 16, 6 s, 20 |
| `swire` | attack-tank | `cooperative` | "Gains a shield of {shield} of her max [health]. For {time}, other allies within 1 tile gain {share} [attack] and [power]." | 20, 5 s, 18 |
| `enforcer` | arts-tank | `staggering` | "Gains a shield of {shield} of his max [health] and blasts every enemy within 1 tile for {damage} arts damage. It pushes them back {tiles} and stuns them for {stun}." | 20, power 60, count 1 of `TILES`, 0.75 s |

Each shield comes with `open`, before anything lands. Zima's shield is 16% and not 15%, because `tanks.test.ts` asks for at least 15% and rounding could fail it.

- [ ] **Step 1: Write the failing tests** in `tanks.test.ts`, with `stage`, `used` and `numbersOf`:

```ts
// "waaifu", "zima", "swire", "enforcer" and "degenbrecher" join the list of those who shield themselves first
test("Specter cannot fall while Bone Fracture lasts, then heals and is not stunned", …)  // from 1 health: hp is n.heal % of max, stunned is 0
test("Specter gains no SP while it lasts", …)
test("Degenbrecher shields the nearest ally who is no tank", …)  // a tank beside her gets none, exusiai two tiles away gets n.guard % of Degenbrecher's max health
test("Degenbrecher without such an ally shields only herself", …)
test("Zima's roar toughens her neighbours, and gives no attack", …)  // armor and resist ×1.2 beside her, ×1.4 for her, unchanged 2 tiles away
test("Swire's neighbours gain attack and power, and she gains neither", …)
test("Enforcer pushes only whoever is beside him, by one tile", …)
```

  In `abilities.test.ts`: `zima` expects armor in place of attack, `swire` 18%, `specter` healing in place of the stun, and `enforcer` a distance of 2.
- [ ] **Step 2: Run both files.** Expected: FAIL.
- [ ] **Step 3: Implement.** `kindOf(unitDef(id).job)` tells who is a tank, and whoever a trait calls (`npc`) is passed over. Waai Fu's kick no longer crits for sure. Only `sevenkick`, `bonefracture`, `pureforce`, `ursusroar`, `cooperative` and `staggering` change, not the units' other skills.
- [ ] **Step 4: Run** `npm test`. Expected: PASS, the general tests of `tanks.test.ts` included. Where a test of the real set used Zima or Swire as a plain fighter, use `zuole` instead.

### Task 3: Vigil

**Files:** `lib/game/set.json`, `lib/game/skills/kit.ts`, `lib/game/combat.ts`, `lib/game/skills/siracusa.ts`, `lib/game/mob-boss.ts`, `lib/game/augments/versions.ts`. Tests: `tests/tanks.test.ts`, `tests/siracusa.test.ts`.

**Produces:** `Fighter.layers: { left: number; broke: (by: Fighter) => void }[]`, empty for everyone else.
`Field.layers(target: Fighter, count: number, each: number, broke: (by: Fighter) => void): void`, which takes what is left of the target's layers out of `shield` and puts new ones in.

- Vigil: job `attack-tank`, role `tank`, range 1, skill `packleaderscall`, "Packleader's Call", with the clip Skill1.
- Text: "Calls wolf shadows until {shadows} stand by him, each a shield of {shield} of his max [health]. When one breaks, it bites whoever broke it for {bite}." Numbers: 3, 8%, attack 60.
- Mob Boss, still "The Whole Pack": "Whenever he uses his ability, each Siracusa unit still standing gains a shield of {shield} of his max [health]." Number: 6%.

- [ ] **Step 1: Look first.** Give him range 1 and `packleaderscall` as it is today, and watch him in `/debug/match`, magnified, on both sides: firing at someone beside him, with the wolf next to him. If the shot is drawn from behind his target or the wolf covers it, fix the effect's start in `recipes.ts`. If it still looks wrong, stop and show the designer before the rest of this task.
- [ ] **Step 2: Write the failing tests.**

```ts
test("Vigil's shadows shield him, and each bites whoever broke it", …)
  // after the ability shield is 3 × n.shield %. A hit of a little more than one layer: one bite, from him, of n.bite % attack
test("one huge hit breaks all three, and three bites follow if he stands", …)   // and none when he falls to it
test("another shield of his is used up after the shadows", …)
test("using it again brings back three shadows, never six", …)
test("the wolf is seen until the last shadow breaks", …)   // a "summon" cue with time Infinity, then one with time 0
// siracusa.test.ts, in place of the bites:
test("the pack shields itself when Vigil uses his ability, whichever it is", …)   // at each breakpoint: every living member gains n.shield % of his max health, a fallen one nothing
```

- [ ] **Step 3: Run them.** Expected: FAIL.
- [ ] **Step 4: Implement.** In `Fight.damage`, what the shield absorbs comes off the layers first, in order. Their `broke` runs once it is settled who fell, and only if the target still stands. A bite is dealt as the ability's. `raise` empties the layers. In `KIN`: `tactician: kin("swire", "vigil", "impact-damper")`.
- [ ] **Step 5: Run** `npm test`. Expected: PASS. Look at the three shadows once more: the wolf goes as the last one breaks.

### Task 4: Kal'tsit

**Files:** `lib/game/set.json`, `lib/game/skills/{command,kit}.ts`, `lib/game/skills.ts`, `lib/game/choices.ts`, `lib/game/combat.ts`, `lib/effects/recipes.ts`, `lib/looks.json`, `public/icons/command.svg`, `app/play/signs.ts`. Tests: `tests/command.test.ts`, `tests/roster.test.ts`.

**Produces:** `export const COMMAND: Record<string, Skill>`, spread into `SKILLS`. `Mods.pure?: boolean`: its attacks and abilities deal true damage. The trait `command`, which only counts until Task 6.

- The unit: `addUnit("char_003_kalts", taken, traits, "kaltsit")` from `lib/add-unit.ts`, as for the four of Blacksteel. Keep sprite and paintings. Cost 4, traits `command` and `supporter`, role `healer`, job `arts-support`, range 4, skill "Command: Tactical Coordination" with the clip Attack.
- The trait: kind `origin`, tiers `[2]`, name "Command Link", first in the list of a unit's traits.
- Text: "Heals the {hurt} most injured allies for {heal} each. Then commands {allies} who dealt the most damage: for {time}, its attacks and abilities deal true damage, and it gains {speed} [speed]." Numbers: `hurt` 3 (`grand` 10), `heal` power 90, `allies` 1 with the noun `["ally", "allies"]` (`grand` 10), `time` 4 s, `speed` 30% (`grand` 100). At three stars, "its" must read right for many: word it so.
- Effects: `kalts_attack_01_start`, `kalts_attack_01_trail`, `kalts_attack_01_hit`, and `kalts_skill_02_buff` on whom she commands. Their names were read from the designer's install.

- [ ] **Step 1: Write the failing tests** in `tests/command.test.ts`:

```ts
test("Kal'tsit heals the three most injured allies", …)              // four hurt: the least hurt gains nothing
test("she commands whoever dealt the most damage, but no tank and not herself", …)   // the tank's damageDealt is the highest
test("before anyone has dealt damage, the one with the most attack or power is commanded", …)
test("with only tanks beside her she commands the best of them, and alone she commands no one", …)   // no error, casts is 1
test("whoever is commanded deals true damage with attacks, abilities and their splash, for as long as it lasts", …)   // armor 300: hit cues say "true" and take the full amount, then "physical" again
test("what a module or a trait deals keeps its own kind", …)
test("at three stars the whole team is commanded", …)
```

  In `roster.test.ts`: 71 units, 15/17/15/15/9, and `kaltsit` among the supports.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** Candidates: living allies, not herself and not `npc`. Those who are no tank come first, then by `damageDealt`, then by `Math.max(attack / 50, power)`, then by `id`. `pure` is applied in `Fight.land`, where the type is chosen, so that splash and blasts follow it.
- [ ] **Step 4: Dress the trait.** `command.svg` in the style of `public/icons/pathfinder.svg`: 64 by 64, white, one glyph that says "linked" without letters. A sign in `signs.ts` in Mon3tr's green. In `looks.json`, two directions for `command` and none chosen.
- [ ] **Step 5: Run** `npm run assets`, `npm run effects` and `npm test`. Expected: PASS. `tests/surge.test.ts` wants her to win 85% at three stars. If she does not, raise the `grand` values of `speed` and `heal` until she does. Look at her card magnified and fix the crop at `/debug/splashes`.

### Task 5: Mon3tr

**Files:** `lib/game/set.json`, `lib/game/skills/command.ts`, `lib/game/choices.ts`, `lib/effects/recipes.ts`. Tests: `tests/command.test.ts`, `tests/tanks.test.ts`, `tests/roster.test.ts`.

- The unit: `addUnit("char_4179_monstr", …, "mon3tr")`. Cost 5, trait `command` alone, role `tank`, job `attack-tank`, range 1, `sprite.attack: "Skill_3_Loop"`, skill "Stratagem: Meltdown" with open Skill_3_Begin, attack Skill_3_Loop and idle Skill_3_Idle.
- Text: "Gains a shield of {shield} of her max [health]. For {time}, each attack strikes up to {targets} enemies within 1 tile for {damage} true damage, and heals her for {heal} of her max [health] for each of them." Numbers: 25%, 6 s, 3, attack 60, 2%.
- Effects: `monstr_skill_03_begin_01` as it opens, `monstr_skill_03_start_01` with each attack, `monstr_skill_03_hit`, `monstr_skill_03_heal` on her, `monstr_skill_03_buff_01` as its lasting effect.

- [ ] **Step 1: Write the failing tests:** she joins those who shield themselves first, and

```ts
test("Mon3tr strikes up to three enemies beside her, and heals for each", …)   // four beside her: three hit cues of type "true" per attack, hp + 3 × n.heal %. One enemy: one hit, n.heal %
test("a dodged claw heals nothing", …)
```

  In `roster.test.ts`: "the shop has 72 units: 15, 17, 15, 15 and 10 by cost". Add there: only `kaltsit` and `mon3tr` have `command`, Mon3tr has nothing else, and Kal'tsit has one class beside it. The test of origins and classes in `traits.test.ts` reads the frozen set and stays as it is.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement**, with `beside(f, target, 1).slice(0, n.targets)` and healing in `struck`.
- [ ] **Step 4: Run** `npm run assets`, `npm run effects`, `npm test`. Expected: PASS, but for `finales.test.ts` and `surge.test.ts`, which want a finale of every 5-cost and get hers in Task 7. Look at her card, her ordinary attack and Meltdown, magnified, on both sides.

### Task 6: Command Link

**Files:** `lib/game/command.ts` (new), `lib/game/trait-code.ts`, `lib/game/trait-kit.ts`, `lib/game/combat.ts`, `lib/game/set.json`, `app/play/scene.ts`. Test: `tests/command.test.ts`.

**Interfaces:**
- Consumes: `Fight.raise(ally: Fighter): void`.
- Produces: `Fight.raise(ally: Fighter, share = 1): void`, which returns someone with that share of max health. `TraitField.raise(who: Fighter, share: number): void`. `export const COMMAND_LINK: TraitCode`.

- Text: "Whenever Kal'tsit uses her ability, Mon3tr gains {guard} [armor] and [resist] for {time}. The first time Mon3tr falls, she deals {burst} of her max [health] as true damage within 1 tile and stuns for {stun}. If Kal'tsit stands {wait} later, Mon3tr returns with {health} of her [health]." Numbers: 60%, 4 s, 12%, 1.5 s, 2 s, 40%.

- [ ] **Step 1: Write the failing tests:**

```ts
test("each use of Kal'tsit's ability fortifies Mon3tr, wherever she stands", …)
test("Mon3tr bursts as she falls, and returns two seconds later without SP", …)   // enemies beside her: 12 % of her max health as true damage, stunned 1.5 s, one 2 tiles away untouched. Until then alive is false and no foe targets her. Then hp is 40 %, sp is 0, a "rise" cue
test("she does not return if Kal'tsit fell meanwhile, or a second time", …)
test("neither does anything without the other", …)                                // Mon3tr alone falls without a burst
test("a broken Mon3tr keeps no team standing", …)                                 // Kal'tsit falls while she lies there: the result comes in that step, and no "rise" follows. The same when the last enemy falls
test("she rises beside her tile if someone took it", …)
test("two pairs against each other each burst once", …)                           // one burst breaks the other Mon3tr
test("each of two Mon3trs returns once, and one Kal'tsit left of two is enough", …)
test("Młynar alone against Kal'tsit wins while Mon3tr lies broken", …)            // the 5-costs' rule
```

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** The hook `used` fortifies. The hook `fell` keeps a `Set` of who has already broken, adds her before the burst, and waits with `f.after`. She has really fallen, so each fall counts as a takedown for the enemy.
- [ ] **Step 4: Show it.** `scene.ts` lets the fallen fade. While she can still return, she stays visible on her tile, drawn darker, and rises with the effects `rise` already has. Look at it magnified: she must not be taken for someone who can be fought.
- [ ] **Step 5: Run** `npm test`. Expected: PASS, but for the same two files.

### Task 7: Mon3tr's finale

**Files:** `lib/game/skills/finales.ts`, `lib/effects/recipes.ts`, `app/play/scene.ts` if nothing there can draw a unit larger. Tests: `tests/finales.test.ts`, `tests/surge.test.ts`.

- Under the code `stratagemmeltdown`: name "Total Meltdown" (a working title). Text: "Meltdown never ends. She towers over the battlefield, and every {every} her claws tear across half of it, left and right in turn, for {damage} true damage to every enemy there." Numbers: 0.8 s, attack 600, balanced in Step 4.
- She grows to three times her size over the opening. A swipe strikes the living enemies whose `hex.col` is in that half. The middle column (3) belongs to both. When a half is empty, she strikes the other.

- [ ] **Step 1: Write the failing tests:** swipes alternate, the middle column is hit by both, an empty half costs no swipe, she gains no more SP, a stun does not stop her, and it ends when she falls. If Command Link raises her, she may use it again.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement** with `once` and `forever` from that file, the effect `monstr_skill_03_start` for a swipe, and `f.quake()` on each.
- [ ] **Step 4: Run** both files. Expected: PASS once `damage` is balanced. She wins at least 90% of the fights of `surge.test.ts`, and 1.5 to 5 seconds after the cast. The other finales are timed the same way in the finales design.
- [ ] **Step 5: Look at it** at `/debug/match`, magnified, on both sides. Her size must not hide the units she hits for longer than a swipe.

### Task 8: Balance and the whole game

**Files:** numbers in `lib/game/set.json` and the skills, `README.md`, the spec's status.

- [ ] `npm run balance:units`: everyone from 42 to 58%. Two rounds of the whole list are expected. Cliffheart: move damage from Chain Hook to her stats. SilverAsh and Franka: they lost double strikes and gained early damage.
- [ ] `npm run balance:roles`: within the limits it prints, fights of 17 to 21 seconds included, since there are now 24 tanks. If fights last longer, lower the new tanks' protection first.
- [ ] `npm run balance:traits`: `command` is worth 8 to 12%. No other trait moved by more than 2 points at its first breakpoint or 4 at its last, against the list from Task 1. Look at `rhodes`, `ambusher` and `swordmaster` in particular.
- [ ] `npm run balance:heroes`: the Raging Tide within the limits it prints. Double strikes now add to her splash.
- [ ] Mob Bosses: 1,000 fights of a Siracusa team of 7 with each of its six as the boss, by a script in the scratchpad. None wins more than 5 points above the next. If Aosta does, lower his burst.
- [ ] 200 bot matches, by a script in the scratchpad: all end, the pool is whole, and the pair is on some final boards but on fewer than a third.
- [ ] By eye, magnified: the cards and panels of both new units, the trait in the list and in the panel, and each new tank's ability once.
- [ ] `README.md`: the two new files in its table. The spec's status becomes "built", with the numbers that balancing changed.
- [ ] `npm test && npm run typecheck && npm run lint`. Expected: PASS.
- [ ] Tell the designer: the numbers that moved most, whatever looked doubtful, and that `command` has no splash direction chosen yet.
