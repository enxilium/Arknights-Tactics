# Trait Web Rework Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** SP and a small strength by role, a rebalanced web of 70 units, the origin Blacksteel with its power armor, and Ebenholz with Echoes.

**Architecture:** One new file says what each role does, and the fight reads it. The web itself is data in `set.json`, held to its rules by
tests. Blacksteel's suit joins fights the way Theresa does. Ebenholz's trait stores notes on the fighter, and his ability spends them.

**Tech Stack:** TypeScript run by Node, `node:test`, Next.js (read `node_modules/next/dist/docs/` before touching pages), canvas and Spine.

**Spec:** [2026-12-29-trait-web-rework-design.md](../specs/2026-12-29-trait-web-rework-design.md)

## Global Constraints

- **Do not start before [Hero Augments](2026-12-29-hero-augments.md) is finished** and its tests pass. It changes the same files. Line numbers are left out here for that reason.
- **Nothing is committed** unless the user asks. The tree holds a lot of other uncommitted work: change only what a task names.
- `lib/game/set.json` is changed only by a script that calls `readSet()` and then `saveSet(version, set)` from `lib/set-file.ts`. It refuses if the file changed in between: read again and repeat. Keep such scripts in the scratchpad.
- "Role" means the one the panel shows (`job`), not the row of base stats (`role`).
- Every number is a starting point. Texts take theirs from the same place as the code. Stats are written `[attack]`, numbers `{damage}`.
- Fights are deterministic: chance only through the fight's own `rng`.
- Tests: `npm test`, `npm run typecheck`, `npm run lint`. One file: `node --import ./tests/frozen-set.mjs --test tests/roles.test.ts`.
- The files listed in `tests/frozen-set.mjs` read an old copy of the set, `tests/set.json`, which stays as it is. New test files here are not added to that list, so they read the real set.

## Review Focus

- Exusiai the New Covenant beside the new SP rules: time and her role load no rounds. (Task 1)
- Ulpianus fells the last enemy, or only an unseen Ambusher is left: he does not throw at nobody, and nothing breaks. (Task 4)
- A Blacksteel unit is given to the Soul Furnace: the suit still comes if the breakpoint is met, and that unit's strength is not in it. (Task 6)
- A Blacksteel Emblem on an outsider: it counts for the breakpoint and for the suit's strength. (Task 6)
- Two Ebenholz on one board, or one who falls while his bolts are still leaving: each stores the other's use, never his own, and no bolt leaves a fallen unit. (Task 8)

## Files

| File | Job |
| --- | --- |
| `lib/game/roles.ts` (new) | What each role gains SP from, its bonus, and the line that says so |
| `lib/game/combat.ts`, `trait-kit.ts` | Applying it, notes, and stuns by traits |
| `lib/game/set.json`, `set.ts` | The web, the new units and traits, the three suits |
| `lib/game/skills/{kazimierz,abyssal,finales}.ts` | Abilities that change |
| `lib/game/skills/{blacksteel,ebenholz}.ts` (new), `skills.ts` | Abilities of the new units |
| `lib/game/blacksteel.ts` (new), `origins.ts`, `trait-code.ts` | Power armor, Echoes |
| `lib/game/augments/{versions,list,fight,match}.ts` | Crests, Crowns, Field Trial |
| `lib/catalog.ts`, `lib/effects/recipes.ts` | Liskarm's folder, effects |
| `app/play/{items,hud,scene}.ts(x)` | The role's line, the notes |
| `scripts/balance-roles.ts` (new) | Who never uses an ability, and how long fights last |
| `tests/{roles,blacksteel,ebenholz}.test.ts`, `tests/stage.ts` (new) | Tests |

New unit ids: `liskarm`, `vanilla`, `jessica`, `franka`, `ebenholz`. New trait ids: `blacksteel`, `echoes`.

## Tasks

### Task 1: SP by role

**Files:** create `lib/game/roles.ts`, `scripts/balance-roles.ts`, `tests/stage.ts`, `tests/roles.test.ts`. Modify `lib/game/combat.ts`, `package.json`.

**Produces:**
```ts
// roles.ts
export type Kind = "tank" | "fighter" | "assassin" | "marksman" | "caster" | "support" | "specialist";
export type RoleRule = {
  /** SP for each attack, and each second. */
  attackSp: number; passiveSp: number;
  /** Whether taking damage gives SP. */
  hurtSp: boolean;
  /** Added to the SP its base stats ask for. */
  bar: number;
  /** Share of its damage it heals for. */
  drain: number;
  /** Share it takes less from everyone but its current target. */
  guard: number;
  /** Attacked first among those equally near. */
  first: boolean;
};
export const kindOf = (job: Job): Kind;
export const ROLE_RULES: Record<Kind, RoleRule>;
/** For summoned fighters and creeps. */
export const NO_ROLE: RoleRule;
export const describeRole = (kind: Kind): string; // Task 2
// combat.ts, on Fighter: rule: RoleRule
// tests/stage.ts: stage(id, options), moved out of tests/hero-skills.test.ts and exported, along with near()
```

| Kind | attackSp | passiveSp | hurtSp | bar | drain | guard | first |
| --- | --- | --- | --- | --- | --- | --- | --- |
| tank | 5 | 1 | yes | -10 | 0 | 0 | yes |
| fighter | 10 | 1 | no | -20 | 0.1 | 0 | no |
| assassin | 10 | 1 | no | -15 | 0 | 0.15 | no |
| marksman | 10 | 1 | no | 0 | 0 | 0 | no |
| caster | 7 | 3 | no | -5 | 0 | 0 | no |
| support | 0 | 8 | no | 0 | 0 | 0 | no |
| specialist, and `NO_ROLE` | 0 | 0 | no | 0 | 0 | 0 | no |

Decided here:
- `bar` is not added when the unit has a `maxSp` of its own in `stats`. Starting SP stays capped at 10 below the bar.
- SP a role gives is `usual` for `gainSp`, so magazines take no rounds from it. The amount for taking damage is today's formula.
- `spRegen` keeps meaning what items and traits add. The role's part is added in `pass`.

- [ ] Before anything else, save what `npm run balance:units` and `npm run balance:traits` print today, in the scratchpad. Task 9 compares with it.
- [ ] Move `stage` and `near` into `tests/stage.ts`. `hero-skills.test.ts` imports them. It still passes.
- [ ] Write `tests/roles.test.ts`, one unit for each kind (Patriot, Chongyue, Ines, Stormeye, Talulah, Suzuran), with literal numbers:
  - `one attack gives the SP of the role`: 5, 10, 10, 10, 7, 0.
  - `a second gives the SP of the role`: 1, 1, 1, 1, 3, 8, without attacking or being hit.
  - `only tanks gain SP from damage`: a hit of 500 gives Patriot more than 0 and at most 20, and the others exactly 0.
  - `bars are as long as the role asks`: `unitStats(id, 1, []).maxSp` is 80, 50, 45, 70, 45, 60. Lemuen, an Attack Caster with the stats of a marksman, has 65.
  - `items and allies still add SP`: with `bloodbath` one attack of Suzuran gives 5. `charge` gives Chongyue 15 for 15.
  - `silenced or using its ability, no role gains SP`.
  - Review Focus: `exusiai-covenant` alone, not attacking, has exactly 10 rounds after 5 seconds. A creep and the Furnace's Theresa have no SP.
- [ ] Run it: fails. Implement `roles.ts` without `describeRole`, and its use in `unitStats`, `addTeam`, `pass`, `strike` and `damage`.
- [ ] `npm test`. Update tests that hold today's amounts, and only those. A test that fails for another reason is a bug.
- [ ] Write `scripts/balance-roles.ts` with workers as in `balance-units.ts`: 3,000 fights between random teams of seven 2-star units without items, each unit on its `rowOf` row. Print for each kind the share of units with 0 `casts`, and the mean length of a fight. Units without SP and units taken by augment or takedowns are left out. Add `"balance:roles"` to `package.json`.
- [ ] Run it: every kind under 10%, fights 17 to 21 seconds. If not, change `bar` first, then `passiveSp`.

### Task 2: What each role is good at

**Files:** `lib/game/combat.ts`, `lib/game/roles.ts`, `app/play/items.tsx`. Test: `tests/roles.test.ts`.

- [ ] Add tests:
  - `at equal distance a tank is attacked first`: two foes two tiles away, the tank listed second. `target` is the tank. With the other foe a tile nearer, it is the other. An enemy already fighting someone in reach does not switch.
  - `fighters heal for 10% of what they deal`: 1,000 dealt by an attack or an ability heals 100, and damage from an item heals nothing.
  - `assassins take 15% less from everyone but their target`: 100 true damage deals 85, and 100 from the target.
  - `the panel says what a role does`: `describeRole` returns exactly the lines below.
- [ ] Run: fails. Implement in `nearestEnemy`, `afterHit` and `damage`.
- [ ] `describeRole` builds these from `ROLE_RULES`:

| Kind | Line |
| --- | --- |
| tank | Gains 5 [sp] with each attack, 1 a second and more from taking damage. Enemies at equal distance attack it first. |
| fighter | Gains 10 [sp] with each attack and 1 a second. Heals for 10% of the damage it deals. |
| assassin | Gains 10 [sp] with each attack and 1 a second. Takes 15% less damage from everyone but its target. |
| marksman | Gains 10 [sp] with each attack and 1 a second. |
| caster | Gains 7 [sp] with each attack and 3 a second. |
| support | Gains 8 [sp] a second, and none from attacks. |
| specialist | Uses no [sp]. |

- [ ] Show it in `Recommended` (`items.tsx`), under the unit's line and above "Recommended items", as `<p><StatText text={describeRole(kindOf(job))} /></p>`.
- [ ] `npm test`, `npm run typecheck`: pass. `npm run balance:roles` again: still within Task 1's limits.

### Task 3: The web, for units already in the set

**Files:** `lib/game/set.json`, `lib/game/trait-code.ts` (Civilight's text), `lib/game/augments/versions.ts`, `lib/game/skills/kazimierz.ts`, `lib/game/skills/finales.ts`. Tests: `tests/roster.test.ts`, `tests/abilities.test.ts`, `tests/finales.test.ts`, `tests/kazimierz.test.ts`, `tests/augment-list.test.ts`.

- [ ] In `roster.test.ts`, take Raidian off the list of supports and add the web's rules, on `UNITS`:
```ts
const FRONT = ["vanguard", "protector", "brawler"];
const DAMAGE = ["marksman", "marksmen", "caster", "bombardier", "swordmaster", "ambusher"];
const FLEX = ["tactician", "supporter", "ritualist"];
const ORIGINS = TRAITS.filter(({ kind }) => kind === "origin").map(({ id }) => id);
const of = (...traits: string[]) => UNITS.filter((unit) => traits.every((id) => unit.traits.includes(id)));
```
  - `no class has three units at one cost, or in one origin`.
  - `classes repeat inside an origin only where it was decided`: the pairs are exactly `ursus/vanguard`, `sui/caster`, `laterano/marksman`, `yan/brawler`, `karlan/swordmaster`.
  - `no unit has two frontline or two damage classes`. `no two units share a pair of classes`, flex classes included.
  - `each big origin has a 4-cost tank and a 4-cost backline carry`: for Ursus, Sui, Laterano and Yan, a 4-cost whose kind is `tank`, and one with `lineOf` `back` and kind `marksman` or `caster`.
- [ ] Run: fails. Apply the spec's table "What changes for units already in the set": costs, classes, `job`, and Lee's `range` of 4. Classes replace classes and leave origins, Farmer and Civilight alone. Take out `executor-the-ex-foedere`, `faust` and `jieyun`. The form `amiya-guard` gets `marksmen` in place of `swordmaster`. Base stats (`role`) become:

| Units | `role` |
| --- | --- |
| Hoederer, Nearl, Gladiia | `tank` |
| Ulpianus | `assassin` |
| Lee | `marksman` |
| Raidian | `caster` |

- [ ] Civilight's text, in both places: "When Amiya is fielded, choose her form: Caster, Swiftstriker or Supporter. Each has its own trait and skill."
- [ ] Młynar's `unbrilliantglory`: arts damage from power. `damage: power("Damage", 90)`, `pure: glory(power("True damage", 15), 7, 60)`. His finale: `damage: power("Damage", 1944)`, `pure: glory(power("True damage", 324), 81, 648)`. These equal today's damage. Both texts say "arts damage" for `{damage}`. In the tests of both, the expected amounts come from `me.power * n.damage`.
- [ ] `KIN`: change the rows below. The two frozen tests that read them fall back by themselves.
```ts
kazdel: kin("ines", "mudrock", "bedrock"),
yan: kin("swire", "hoshiguma", "spikes"),
siracusa: kin("aosta", "vulpisfoglia", "branding"),
abyssal: kin("skadi", "ulpianus", "cane"),
vanguard: kin("zima", "patriot", "finshell"),
protector: kin("nian", "nearl", "pauldron"),
marksman: kin("aosta", "fartooth", "razor"), // Jessica in Task 5
marksmen: kin("flametail", "qiubai", "agent"),
swordmaster: kin("degenbrecher", "theresis", "ribbon"),
bombardier: kin("enforcer", "lin", "tulip"),
supporter: kin("mephisto", "warfarin", "feast"),
```
- [ ] `npm test`. `surge.test.ts` now asks Vulpisfoglia, Raidian and Lin to all but win at three stars. Where one falls short, give one or two of its numbers a `grand` value, as Ling's and Lee's have.
- [ ] `npm run balance:units -- --` for the 23 changed ids. This is only a first look: bring whoever is under 35% or over 65% inside, and leave the rest for Task 9.

### Task 4: Ulpianus, Gladiia, Nearl

**Files:** `lib/game/skills/abyssal.ts`, `lib/game/skills/kazimierz.ts`. Tests: `tests/abilities.test.ts`.

- [ ] Rewrite the checks of the three, and run them: they fail.
  - **Ulpianus**, foes at `[3, 3]` and `[0, 0]`: he lands beside the far one, everyone within 1 tile of it is hit and stunned, `maxHp` is unchanged, and he then fights that one. When it falls during the ability, a second throw follows within half a second, at the furthest of those left. With no one left, no throw and no error. With only a hidden foe left, he throws at it.
  - **Gladiia**, foes 1, 3 and 5 tiles away: the first two end within 1 tile of her or as near as there is room, the third is not moved or hit. Her armor and resistance are higher while it turns, and back to normal after.
  - **Nearl**: as today, and she has a shield of `n.shield` percent of max health after the opening.
- [ ] Implement:
  - `paths`, for Ulpianus: "Hurls his anchor at the furthest enemy for {burst} to everyone within 1 tile, stuns them for {stun} and follows it. For {time}, attacks deal {damage}. If his target falls meanwhile, he throws again." Numbers: `burst` attack 150, `stun` 1.5 s, `time` 6 s, `damage` attack 200 with a `grand` value found by `surge.test.ts`. `hp` goes. The throw sets `f.self.target`. A look every quarter second, through `f.after`, throws again while `f.self.using` lasts and he stands.
  - `maelstrom`, for Gladiia: "Opens a whirlpool around herself for {time}. Every half second it drags enemies within 3 tiles towards her and deals {damage} arts damage to those within 2 tiles. Meanwhile she gains {guard} [armor] and [resist]." `time` 3 s, `damage` attack 70, `guard` percent 60. `glow` goes on herself. Her finale is not touched.
  - `blazingsun`, for Nearl: after "stunned for {stun}": "She gains a shield of {shield} of her max [health]." `shield: percent("Shield from max health", 20)`.
- [ ] `npm test`: passes, "moving skills never stack units" included.

### Task 5: The four of Blacksteel

**Files:** `lib/catalog.ts`, `lib/game/set.json`, `lib/game/skills/blacksteel.ts` (new), `lib/game/skills.ts`, `lib/game/choices.ts`, `lib/effects/recipes.ts`, `lib/game/augments/versions.ts`. Tests: `tests/add-unit.test.ts`, `tests/blacksteel.test.ts` (new), `tests/finish.test.ts` and `tests/sprites.test.ts` as they ask.

**Produces:** the four units, and the trait `blacksteel` with tiers `[2, 3, 4]`, its icon `{ from: "fexli", source: "camplogo/logo_blacksteel" }` and no `code` yet.

- [ ] Test `viewsOf`: with `char_107_liskam/char_107_liskarm/Front/char_107_liskarm.skel` and its `Back`, asset `char_107_liskam` finds both. A folder of a real other character is not taken for it. Then fix it with a small table of misspelled stems, `{ char_107_liskam: "char_107_liskarm" }`. The cached list of operators is made anew under the next name (`catalog/entries-3`).
- [ ] Add the four with `addUnit(asset, taken, traits, id)` from `lib/add-unit.ts`, which fetches sprites, paintings and effects. Of what it returns, keep sprite, clips and effects, and set the rest by the table. Remove `choices`: each has one ability.

| id | Asset | Cost | Traits | `role`, `job`, range | Ability (`code`, name) |
| --- | --- | --- | --- | --- | --- |
| `liskarm` | `char_107_liskam` | 1 | blacksteel, protector | tank, attack-tank, 1 | `counterarc`, the game's name for her second skill |
| `vanilla` | `char_240_wyvern` | 2 | blacksteel, vanguard | tank, attack-tank, 1 | `reinforcement`, Command - Reinforcement |
| `jessica` | `char_235_jesica` | 2 | blacksteel, marksman | marksman, attack-marksman, 4 | `smokescreen`, Smokescreen |
| `franka` | `char_106_franka` | 3 | blacksteel, swordmaster | fighter, attack-fighter, 1 | `vorpaledge`, Vorpal Edge |

- Clips: Liskarm has Skill_Down in front and Skill on her back, Franka the same with Skill_Up on her back. Vanilla and Jessica have only Attack, which their abilities play too.
- [ ] Write tests on `stage`, with numbers from `skillNumbers`, then the abilities:

| Code | Text and numbers | The test |
| --- | --- | --- |
| `counterarc` | "For {time}, gains {guard} [armor], and whoever attacks her takes {arc}. When it ends, enemies within 1 tile are stunned for {stun}." 5 s, 60%, attack 45, 1.25 s | An attack on her returns `arc` once. Without an attack, nothing. Stun only at the end, only within 1 tile. |
| `reinforcement` | "Sweeps every enemy within 1 tile for {damage}, and gains a shield of {shield} of her max [health] for each one hit." attack 170, 9% | Two beside her, one far: two hits, and a shield of 18%. |
| `smokescreen` | "Wraps herself and allies within 1 tile in smoke for {time}. They dodge {dodge} of attacks, and she gains {atk} [attack]." 6 s, 35%, 80% | She and the ally beside her dodge, one two tiles away does not. Only her attack rises. |
| `vorpaledge` | "For {time}, attacks deal {damage}, and each has a {chance} chance to ignore the target's [armor]." 6 s, attack 160, 50% | With `chance` 100 an armored foe takes the full amount as physical damage, with 0 the reduced one. |

  Ignoring armor: strike with `type: "true"`, so that the hit is shown as what it is.
- [ ] `KIN`: `blacksteel: kin("vanilla", "franka", "husk")`, and `marksman` gives `jessica`.
- [ ] `npm run assets`, then look at each card magnified and fix its crop at `/debug/splashes`. `npm run effects`: every named effect exists. If the install has none for one of them, use another unit's plain effects of the same role and tell the user.
- [ ] `npm test`: passes, the web's rules from Task 3 included.

### Task 6: Power armor

**Files:** `lib/game/blacksteel.ts` (new), `lib/game/origins.ts`, `lib/game/set.ts`, `lib/game/set.json`, `lib/game/trait-kit.ts`, `lib/game/combat.ts`, `lib/effects/recipes.ts`. Test: `tests/blacksteel.test.ts`.

**Produces:**
```ts
// set.ts, and in NPCS
export const SUITS: readonly NpcDef[]; // suit-lypa 1254_lypa, suit-lyacpa 1256_lyacpa, suit-lybgpa 1255_lybgpa, named as in the game, range 1, speed 0.6
// trait-kit.ts, on TraitField
stun(target: Fighter, seconds: number): void;
// blacksteel.ts
export const BLACKSTEEL: TraitCode; // numbers: share, targets, every, stun
```

`set.json`: `"code":"blacksteel","numbers":{"share":[20,25,35],"targets":[1,4,4],"every":[0,0,4],"stun":[0,0,1]}`. Texts, one for each breakpoint:
1. "An Experimental Power Armor fights beside you. It has {share} of the [health] and [attack] of your Blacksteel units together."
2. "An R-11 Assault Power Armor takes its place, with {share}. It attacks up to {targets} enemies at once."
3. "An R-31 Heavy Power Armor takes its place, with {share}. Every {every}th attack also stuns for {stun}."

- Clips, read from the sprites on 29 December: `1254_lypa` has Idle, Move, Attack_A, Attack_B and Die. `1256_lyacpa` has Idle, Move, Attack, Attack_2, Start and Die_1. `1255_lybgpa` has Idle, Move, Attack, Start and Die_01. So all three can fight.
- [ ] Look at the three sprites on the board: that these clips are found, and which way they face. If one looks wrong, use the suit below it with the higher numbers, and tell the user.
- [ ] Write tests:
  - 2, 3 and 4 units bring exactly one suit, of the right kind. 1 unit brings none. Both sides can have one.
  - Its max health and attack are the share of the units' sums, its armor and resistance their average, each within 1%. With one unit at 2 stars, or wearing an item, it is stronger.
  - It stands on the middle tile of the front, or the nearest free one.
  - It has no SP, and is not counted for Rhodes Island or any other trait.
  - From 3 on, one attack hurts 4 of 5 enemies beside it. At 4, its fourth and eighth attacks stun for 1 second, and no others.
  - Review Focus: a sacrificed unit of three adds nothing to the strength while the R-11 still comes. An outsider with a Blacksteel Emblem and one member bring the first suit, with the strength of both.
- [ ] Run: fails. Implement. `begin` joins the suit with the strength of the members still alive. Its hook `hit` adds the other targets through `f.hurt` and the stun, for its own attacks only.
- [ ] Effects: a row for each suit in `recipes.ts`, named after what the install has for `lypa`, `lyacpa` and `lybgpa`.
- [ ] `npm test`, and `npm run balance:traits -- blacksteel`: about 4 to 6, 8 to 10 and 14 to 18%. Change `share` until it is.

### Task 7: Field Trial

**Files:** `lib/game/augments/{versions,list,fight,match}.ts`, `lib/game/blacksteel.ts`, new `public/icons/augment/field-trial.svg`. Tests: `tests/augment-list.test.ts`, `tests/blacksteel.test.ts`.

- [ ] Tests: the number of augments is one more than before. With the augment, the suit starts with a shield of 30% of its max health, Blacksteel units (emblem holders too) have 8% more attack, power and max health, and others nothing. Two copies of the match give the same fight.
- [ ] Run: fails. Implement:
  - `gold("field-trial", "Field Trial", "combat", ANY, "The power armor starts each fight with a shield of {shield}% of its max [health]. Blacksteel units gain {more}% [attack], [power] and max [health]. Gain {units}.", { shield: 30, more: 8 })`
  - `COMPANIONS`: `"field-trial": { origin: "blacksteel", units: ["vanilla", "jessica"] }`. `match.ts`: `crew("field-trial")`. `fight.ts`: in the list of `forOrigin`.
  - The shield is given in `BLACKSTEEL.begin`, through `f.augment("field-trial")`.
  - The symbol is drawn in the style of the others in that folder: white, one idea, a suit's chest and visor.
- [ ] `npm test`, and `npm run balance:augments -- field-trial`: within the range that script prints for gold.

### Task 8: Ebenholz

**Files:** `lib/game/set.json`, `lib/game/trait-code.ts`, `lib/game/combat.ts`, `lib/game/skills/ebenholz.ts` (new), `lib/game/skills.ts`, `lib/effects/recipes.ts`, `app/play/{scene.ts,hud.tsx}`. Test: `tests/ebenholz.test.ts` (new).

**Produces:** `Fighter.notes: number` (0 for everyone else), the trait `echoes`, the skill `desolateechoes`.

- The unit: asset `char_4046_ebnhlz`, cost 3, traits `caster` and `echoes`, role `caster`, job `arts-caster`, range 4, ability "Desolate Echoes", with the clip Skill_2. Added as in Task 5.
- The trait: kind `class`, tiers `[1]`, code `echoes`, `numbers: { most: [8] }`, icon `{ from: "aceship", source: "ui/subclass/sub_mystic_icon" }`. Text: "Whenever an ally uses an ability, Ebenholz stores a note, up to {most}. His next ability fires one more bolt for each."
- The ability: "Hurls a bolt at the target for {damage} arts damage, then one for each stored note at a random enemy in range, for {note} arts damage each." Power 150 and 45.

- [ ] Write tests:
  - Each ally's ability stores 1 note, his own none, an enemy's none. The tenth ally's use leaves 8.
  - With 3 notes his ability fires 4 bolts, the first at his target, all at enemies in range, and leaves 0 notes. With none it fires 1.
  - Notes stored after the first bolt are kept for the next ability.
  - Review Focus: two Ebenholz each store the other's use. If he falls while bolts are leaving, no more leave. If every enemy in range has fallen, nothing breaks.
- [ ] Run: fails. Implement: the trait's `used` hook adds to `notes` of every other living member. The skill takes `notes` and sets them to 0 on its hit, then fires a bolt every 0.12 seconds while he stands.
- [ ] Show the notes where Exusiai's rounds are shown, in the same way but 8 long and in a color of their own: under his SP on the board (where `scene.ts` draws `actor.bars`), and as a number beside his ability's name in the panel (`hud.tsx`). Only for units with the trait.
- [ ] `npm run assets`, `npm run effects`, card crop, `npm test`: as in Task 5. The set now has 70 units, by cost 15, 17, 15, 14 and 9: add that to `roster.test.ts`.

### Task 9: Balance

**Files:** numbers in `lib/game/set.json`, the skills and `roles.ts`. Nothing else.

- [ ] `npm run balance:roles`: within Task 1's limits.
- [ ] `npm run balance:units`: everyone from 42 to 58%. Change the unit's own numbers, in `set.json`. Two rounds of the whole list are expected, since each change moves the others a little.
- [ ] `npm run balance:traits`: each trait worth what it was in the list saved in Task 1, within 2 points at the first breakpoint and 4 at the last. Blacksteel as in Task 6.
- [ ] `node --test tests/surge.test.ts`: passes.
- [ ] `npm run balance:heroes`: Exusiai, Zima, Skadi and Wiš'adel stay within the hero spec's limits.
- [ ] 200 bot matches, by a script in the scratchpad: Blacksteel is fielded in some final boards and not in most, and all matches end with the pool whole.

### Task 10: The whole of it

- [ ] In the running app, magnified and on both sides of the board: the five new units and three suits, their cards, the trait panel with Blacksteel and Echoes, the notes, the role's line, Field Trial, and the new abilities of Ulpianus, Gladiia, Lee and Młynar. The panel and trait list also on a phone-sized window.
- [ ] A whole match against bots, and an online one in two windows, with Blacksteel on both sides: no errors, and both see the same fight.
- [ ] The set editor opens and saves the set without problems.
- [ ] `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`: all pass.
- [ ] Docs: "As built" in the spec with the measured figures and the final numbers, and a line at the top of `2026-12-25-trait-web-design.md` that the new document replaces its web.
- [ ] Show the user the result: what was measured, what was only looked at, and every number that moved far from the spec.
