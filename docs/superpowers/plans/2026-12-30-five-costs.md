# Unique traits for the 5-costs: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give Reed, Gladiia, Andoain, Talulah, Wang and Młynar a trait only they have, Andoain a new ability, and Wang two stones to place.

**Architecture:** Each trait is an entry of `TRAIT_CODE` that works through the hooks traits already have, with a few new hooks where none fits. Andoain
extends the magazine that Exusiai the New Covenant uses. A stone is an `OwnedUnit` with a tile, moved by `Game.move`, kept in `Player.stones`
and handed to the fight in its `Backing`.

**Tech Stack:** TypeScript run by Node, `node:test`, Next.js 16 and a canvas for the board, Cloudflare Workers for online play.

**Spec:** [`docs/superpowers/specs/2026-12-30-five-costs-design.md`](../specs/2026-12-30-five-costs-design.md)

## Global Constraints

- Do not start before the Kal'tsit and Mon3tr work is finished: it edits `set.json`, `combat.ts`, `trait-code.ts` and the same tests. Read those files again first.
- **Do not commit.** The working tree holds uncommitted work of several sessions. A task ends with passing tests, not with a commit.
- Before any Next.js code, read the guide for it in `node_modules/next/dist/docs/`.
- New rules are tested in `tests/five-costs.test.ts`, which reads the real set. Do not add it to `RULES` in `tests/frozen-set.mjs`.
- Take expected values from the set (`traitNumbers`, `skillNumbers`) in tests of behaviour. One test pins the designer's own numbers.
- One test file: `node --import ./tests/frozen-set.mjs --test tests/five-costs.test.ts`. Everything: `npm test && npm run typecheck && npm run lint`.
- Trait ids: `medic` (exists), `seaborn`, `pathfinder`, `movement` (shown as "Reunion"; `reunion` already means extra star levels), `boardmaster`, `tenebrous`.
- Each has `kind: "class"` and `tiers: [1]`, so it gets no emblem.
- Designer's numbers: Medic 3 allies, 2%. Seaborn 7/20/100% and 2/5/100%. Pathfinder 7/15/100%. Reunion 7% and 7%. Boardmaster 10%, 10%, 1 tile.

## Review Focus

1. A stone's tile is already taken when Wang is fielded, also by units the game fields itself. The stone moves aside and no fight starts with a clash. (Task 6)
2. An item, the item remover or "sell" is dropped on a stone. Nothing happens and nothing is lost. (Task 6)
3. A 3-star Pathfinder takes hits of 0 damage from both sides. No division, healing or shield goes wrong, and the fight still ends. (Task 2)
4. A browser sends a `move` with a tile of the enemy's half for a unit, or a tile past 55 for a stone. It is refused. (Task 6)
5. An old playground link, made before stones, still opens. (Task 8)

---

### Task 1: Numbers that follow stars

**Files:**
- Modify: `lib/game/trait-kit.ts`, `lib/game/traits.ts`, `lib/game/check-set.ts`, `app/debug/set/traits.tsx`
- Test: `tests/five-costs.test.ts` (create), `tests/check-set.test.ts`

**Interfaces:**
- Produces: `TraitCode.byStar?: true`. `ActiveTrait.star: number`, the most stars among its units. `traitNumbers(def: TraitDef, tier: number, star?: number): Numbers`.

- [ ] **Step 1: Write the failing tests.** Lend `TRAIT_CODE` an entry `test` with `byStar: true` and one percent number `cut`, and use a `TraitDef` with `tiers: [1]`, `numbers: { cut: [7, 15, 100] }`, text `"Less by {cut}."`:

```ts
assert.deepEqual([1, 2, 3].map((star) => traitNumbers(def, 1, star).cut), [7, 15, 100]);
assert.equal(describeTrait(def, 1), "Less by 7/15/100%.");
assert.equal(countTraits([{ id: "reed", star: 1 }, { id: "reed", star: 3 }]).find(({ def }) => def.id === "medic")!.star, 3);
```

  In `tests/check-set.test.ts`: a `byStar` trait with three values for one breakpoint has no problem, and one with two values has "its numbers do not fit its breakpoints".

- [ ] **Step 2: Run them.** Expected: FAIL, `traitNumbers` gives 7 for every star.
- [ ] **Step 3: Implement.** With `byStar`, a number's list holds the values for 1, 2 and 3 stars, whatever the tier. `working` and `activeTrait` pass `star` on. `describeTrait` joins the three values with `/` and writes the unit once. `checkSet` wants 3 values. In the set editor, the columns of such a trait are its stars.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.

### Task 2: Pathfinder, Reunion and Tenebrous Knight

**Files:**
- Create: `lib/game/five-costs.ts` (code of the new traits except Boardmaster)
- Modify: `lib/game/trait-kit.ts`, `lib/game/trait-code.ts`, `lib/game/combat.ts`, `lib/game/set.json`
- Test: `tests/five-costs.test.ts`, `tests/roster.test.ts`

**Interfaces:**
- Consumes: `byStar` from Task 1.
- Produces: `export const FIVE_COSTS: Record<string, TraitCode>`, spread into `TRAIT_CODE`. `TraitHooks.less?(target, source, type: DamageKind)`. `TraitField.show(source: Fighter, target: Fighter): void`, which pushes the `land` cue that `Field.show` does.

- [ ] **Step 1: Write the failing tests** with `stage` and `hurt` from `tests/stage.ts`. Fields below are what each test asserts:

```ts
test("the designer's numbers", …)            // every value under Global Constraints, read from set.json
test("Pathfinder takes 7 and 15% off physical and arts damage, and nothing off true damage", …)
test("Pathfinder at 3 stars lets only true damage through", …)
  // 1000 physical and 1000 arts: hp unchanged, damageDealt of the source unchanged, an "avoid" cue with how "block"
  // 1000 true: hp falls by 1000. A Blight Injector still burns him.
test("Pathfinder goes on after Andoain falls", …)
test("Reunion gives Damage Amp while Talulah's ability is active, and Durability otherwise", …)
  // before the cast: an ally takes ×0.93 and deals ×1. During it: takes ×1 and deals ×1.07. After it, stunned out of it, and once she fell: ×0.93.
test("Reunion stays Damage Amp at 3 stars once her ability has begun", …)
test("Młynar alone against one enemy wins at once", …)
  // two enemies: nothing. One falls: result.winner is his side within 2 steps, me.defeats is 2.
test("Młynar's rule waits for summons and for his allies, and beats what saves from falling", …)
  // a joined npc on either side holds it off; an enemy with the mod revive or undying still falls
test("Młynar against Młynar is fought out", …)   // no result within 1 second, both alive
```

- [ ] **Step 2: Run them.** Expected: FAIL, the traits do not exist.
- [ ] **Step 3: Implement.**
  - `set.json`: add the three traits, with the texts of the spec, and give them to their units as the last trait. Remove `ritualist` from Andoain.
  - Pathfinder: `less` returns `n.cut / 100` unless the type is `"true"`. In `Fight.damage`, an amount of 0 deals 0, not 1, and shows `avoid`/`block` in place of `hit`. Hooks still run.
  - Reunion: `more` and `less`, by whether any member is `alive && (using !== null || buffs.has("endless"))`. How the team shows which of the two it has comes in Task 9.
  - Tenebrous Knight: a hook with `every: STEP`. When `allies()` is one member, and `foes()` is one that lacks the trait `tenebrous`, it runs `show(me, foe)` and `end(foe, me)`.
  - A broken Mon3tr: use whatever the finished Kal'tsit work offers to tell that someone lies broken. She does not count as left on either side. Add a test for each side.
- [ ] **Step 4: Run** `npm test`. Expected: PASS. In `tests/roster.test.ts`, no class rule may need a change.

### Task 3: Medic

**Files:**
- Modify: `lib/game/trait-kit.ts`, `lib/game/trait-code.ts`, `lib/game/five-costs.ts`, `lib/game/combat.ts`, `lib/game/modules.ts`, `lib/game/set.json`, `tests/set.json`
- Test: `tests/five-costs.test.ts`; delete "Reed's damage heals the most injured ally" from `tests/traits.test.ts`

**Interfaces:**
- Produces: `TraitHooks.attacked?(source: Fighter, target: Fighter): void`, for the first strike of each attack. `TraitField.burn(source: Fighter, target: Fighter): void`. `export const BURN` in `modules.ts`.

- [ ] **Step 1: Write the failing tests.**

```ts
test("each of Reed's attacks heals the 3 most injured allies for 2% of what they lack", …)
  // four hurt allies, by share of health: the three lowest gain (maxHp - hp) * 0.02, the fourth and a full one gain nothing
test("her ability's burning and blasts heal no one, and its attacks do", …)
test("whoever she healed burns and wounds with attacks and abilities, for the rest of the fight", …)
  // target.fire is { burn: 0.01, cut: 0.33 } for 5 seconds; damage from an item lights nothing; an ally she never healed lights nothing
test("her fire and a module's do not add up", …)
```

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** Move Medic to `five-costs.ts` with the numbers `heal: 2` and `allies: 3`. An ally is lit when it was below full health as she healed it. `burn` shares one method with `ModuleField.burn`. Update Medic's text and numbers in both set files.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.

### Task 4: Seaborn

**Files:**
- Modify: `lib/game/five-costs.ts`, `lib/game/trait-kit.ts`, `lib/game/combat.ts`, `lib/game/game.ts`, `lib/game/set.json`, `app/play/scene.ts`
- Test: `tests/five-costs.test.ts`

**Interfaces:**
- Produces: `TraitField.module(): void`. `Fight.modules: [number, number]`. Cue `{ kind: "find"; id: number; what: "gold" | "module" }`, pushed through `TraitField.found(who: Fighter, what: "gold" | "module"): void`.

- [ ] **Step 1: Write the failing tests.**

```ts
test("Gladiia finds gold and modules at the rates of her stars", …)
  // 2000 uses at 1 and at 2 stars, seeds 1 to n: within 2 points of 7/2 and 20/5
test("at 3 stars she finds exactly 1 gold and 1 module in a fight", …)
test("what she found is paid after the fight, won or lost, and not for a copy of the team", …)
  // Game: gold + fight.gold[side], one more loose Mark I in player.items for each fight.modules[side]
```

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** The hook `used` rolls `chance` twice, for the member with the most stars only. `Game.reward` gives each module with `gainComponent(player, this.rng.pick(COMPONENTS).id)`. The scene shows a short rising "+1" with the picture of gold or of a module above her.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.

### Task 5: Andoain, From Dust Unto Dust

**Files:**
- Modify: `lib/game/skills/kit.ts`, `lib/game/skills/laterano.ts`, `lib/game/skills/finales.ts`, `lib/game/choices.ts`, `lib/game/combat.ts`, `lib/game/set.json`, `lib/effects/recipes.ts`
- Test: `tests/five-costs.test.ts`, `tests/finales.test.ts`, `tests/abilities.test.ts`

**Interfaces:**
- Produces: `Skill.clip?(n: Numbers): number`, the attacks before it is used: no SP, a full magazine at the start, one round for each attack, and full again once the ability is over. `Skill.evenPace?: true`: attack speed it gains becomes attack. `Fighter.evenPace: boolean`.

- [ ] **Step 1: Write the failing tests.**

```ts
test("Andoain fires 5 rounds, uses his ability and reloads", …)
  // maxSp 0, magazine 5, rounds 5; cast cue after the 5th attack and not before; rounds 5 again once it is over
test("the ability strikes the 5 enemies with the lowest health", …)
  // 7 enemies with different hp, one far away and lowest: exactly the 5 lowest are hit once each for n.damage; with 2 enemies, 2 hits
test("attack speed becomes attack", …)
  // +30% speed: speed stays the base 0.75, attack is base * 1.3. A slow of 50% on top: attack is base, never less. The same in unitStats
test("SP does nothing for him", …)          // SP components, starting SP, a Tide Relay beside him, team SP of Ritualists: rounds as without
test("a second strike uses no round", …)    // Swordmaster emblem
test("a stun during the scan starts it over without reloading", …)
```

  In `tests/finales.test.ts`, replace both Andoain tests: every enemy is hit at least once a second until the fight ends, also a single one, and he uses it once. The shared test of a win 1.5 to 5 seconds after the cast stays.

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Turn `ashestoashes` into the new ability: `clip: () => 5`, `evenPace`, and marks that are the 5 lowest `hp`, nearest first among equals. Rename the choice to "From Dust Unto Dust". Andoain's `job` becomes `attack-specialist` and his skill this one, with the clips of the choice.
  - `Fight.act` casts when a unit with a clip has 0 rounds and is not `sated`. `finishSkill` reloads. Being stunned out of a cast does not go through it.
  - `Fight.refresh` and `unitStats`: with `evenPace`, `speed` is `base.speed`, and `max(0, speedBonus + speed mods)` is added to the attack bonuses.
  - Finale `ashestoashes`, "Dust Without End": "Scans the whole battlefield and fires at every enemy for {damage}, again and again, until no one is left." Once a second, with `once` and `forever`. It has the same `clip` and `evenPace`.
  - Ricochet and its finale stay as a choice in the set editor.
- [ ] **Step 4: Run** `npm test`. Expected: PASS, with "whoever uses SP is no specialist" comparing against `magazine` or `clip`.

### Task 6: Stones as units

**Files:**
- Create: `lib/game/stones.ts`
- Modify: `lib/game/hex.ts`, `lib/game/game.ts`, `lib/game/bot.ts`, `lib/game/set.json`, `lib/game/trait-code.ts`
- Test: `tests/stones.test.ts` (create), `tests/net-protocol.test.ts`, `tests/mirror.test.ts`

**Interfaces:**
- Produces:

```ts
// hex.ts. Tiles 0 to 27 are the player's own, 28 to 55 the enemy's, each half counted as its owner does.
export const farHalf = (tile: number): boolean;
export function arenaAt(tile: number, side: 0 | 1): Hex;
// stones.ts
export type StoneId = "white-stone" | "black-stone";
export type Stone = OwnedUnit & { id: StoneId; tile: number };          // star 1, items always []
export const STONE_HOME: Record<StoneId, number>;                       // 10 and 31
export function settleStones(player: Player): void;                     // moves a stone off a taken tile, to the nearest free own one
export function tendStones(game: Game, player: Player): void;           // for bots
// game.ts
Player.stones: Stone[];                                                 // always both, also without Wang
Game.stones(player: Player): Stone[];                                   // [] unless Boardmaster is active
Game.pieceAt(player: Player, spot: Spot): OwnedUnit | null;             // a unit, or else a stone in play
```

- [ ] **Step 1: Write the failing tests.**

```ts
test("Wang brings a white and a black stone to where they are of use", …)      // tiles 10 and 31; [] without him
test("a stone moves as a unit does, and onto the enemy's half too", …)
test("a unit cannot go onto the enemy's half, and nothing goes past tile 55", …)
test("a stone and a unit swap, as do two stones", …)
test("a unit from the bench or shop moves the stone aside, and one from the enemy's half finds no room on a unit", …)
test("a stone holds no module or emblem, and cannot be sold, stripped or benched", …)
  // equip, strip, sell and move to the bench on its spot: false, player.items and gold as before, stone.items is []
test("stones count for neither the team size nor any trait", …)
test("stones stay put from round to round and come back with Wang", …)
test("a stone gives way to a unit that took its tile while he was gone, or that the game fielded itself", …)
test("stones cannot be moved in a fight", …)
test("a bot puts the white stone where most of its units stand", …)
```

  In `tests/mirror.test.ts`: after a `move` of a stone, both browsers have the same `stones`. In `tests/net-protocol.test.ts`: `["move", { area: "board", index: 40 }, …]` is read, since the game itself refuses it for units.

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** `unitAt` keeps finding units only, so items and selling never reach a stone. `canMove` and `move` use `pieceAt`. `lend` and the start of a fight call `settleStones`. The Boardmaster trait goes into the set with Wang, for now without a hook. `tendStones` runs beside `tendFurnace`.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.

### Task 7: Stones in a fight

**Files:**
- Modify: `lib/game/stones.ts`, `lib/game/augments/fight.ts` (`Backing`), `lib/game/trait-kit.ts`, `lib/game/combat.ts`, `lib/game/game.ts`
- Test: `tests/stones.test.ts`, `tests/mirror.test.ts`

**Interfaces:**
- Consumes: `arenaAt`, `Game.stones` from Task 6.
- Produces: `Backing.stones?: { white: number; black: number }`. `TraitField.stone(which: "white" | "black"): Hex | null`. `export const BOARDMASTER: TraitCode`, with `amp: 10`, `guard: 10`, `reach: 1`.

- [ ] **Step 1: Write the failing tests.**

```ts
test("allies within 1 tile of the white stone deal 10% more and take 10% less", …)   // on it, beside it, and 2 tiles away: not
test("enemies within 1 tile of the black stone deal 10% less and take 10% more", …)
test("it counts where a unit is now", …)                    // stand() moves someone in and out
test("a unit near its own white stone and the enemy's black one feels both", …)
test("a stone is no one: it blocks no path, is no target, and keeps no team alive", …)
test("the stones stay after Wang falls", …)
test("the away side's stones are turned round as its units are", …)
```

  In `tests/mirror.test.ts`: a fight with four stones ends the same in the browser as on the server, and `drifted` is 0.

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement** with `more` and `less` of the owner's side alone: an enemy near the black stone gives `more` to what it is dealt and `less` to what it deals. Shares within one hook add up. No change to targets, paths or the end of a fight.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.

### Task 8: Stones on the board

**Files:**
- Create: `app/play/stones.ts` (drawing)
- Modify: `app/play/scene.ts`, `app/play/session.ts`, `app/play/table.tsx`, `lib/playground.ts`, `app/playground/sandbox.ts`, `app/playground/playground.tsx`
- Test: `tests/playground.test.ts`, `tests/sandbox.test.ts`

**Interfaces:**
- Consumes: `Game.stones`, `Game.pieceAt`, `arenaAt`.
- Produces: `Team.stones: { white: number; black: number }` in the playground, and `Field.moveStone(side: Side, which: "white" | "black", tile: number): void`. In a packed team the pair is a sixth entry.

- [ ] **Step 1: Write the failing tests** for the playground: both sides have stones while Wang stands there; a dragged stone keeps its tile through `encode` and `decode`; a link without the sixth entry opens with the stones at `STONE_HOME`; a tile that is not a whole number from 0 to 55 does too.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement the playground,** then run the tests. Expected: PASS.
- [ ] **Step 4: Implement the board.** A stone is lifted with the drag of kind `unit`, by `session.lifts` through `pieceAt`. `spotAt` offers tiles 28 to 55, and no bench, only while a stone is in hand. Items, the remover and the shop pass over stones. Each is a large go stone, plainly black or white, on a ring of 1 tile. While one is dragged, the tiles it would reach light up. They are drawn on the floor below units, for the viewed player, the opponent across, and both sides of a fight.
- [ ] **Step 5: Look at it** in the browser at `/` and `/playground`, magnified, on both halves and from both seats: at rest, dragged, under a unit, in a fight, during Wang's 3-star ability, and at a phone's width. Fix what is hard to see.
- [ ] **Step 6: Run** `npm test && npm run typecheck && npm run lint`. Expected: PASS.

### Task 9: Symbols, signs, texts and balance

**Files:**
- Modify: `lib/game/set.json` (icons), `app/play/signs.ts`, `app/play/scene.ts`, `lib/game/modules.ts`, `README.md`, `docs/superpowers/specs/2026-12-29-trait-web-rework-design.md`, `docs/superpowers/specs/2026-12-30-five-costs-design.md`
- Test: the tests that already ask every trait for its symbol, sign and text

- [ ] **Step 1: Give each new trait a symbol** from the art the set editor offers, and an entrance in `signs.ts` with a color of its own. Reunion marks its team in one of two colors, for Damage Amp and Durability. Look at each, magnified.
- [ ] **Step 2: Look at the cards and trait panel** of the four units with three traits, in the shop, the panel and on a phone. No name may be cut off.
- [ ] **Step 3: Measure** with `npm run balance:units -- reed gladiia andoain talulah wang mlynar`, and all 5-costs once. Each of the six should win 42 to 58%. Change the damage of the ability first. Reed's healing is the one trait number that may go up without asking. Ask before changing any other.
- [ ] **Step 4: Count what Seaborn earns** in 200 matches of bots: gold and modules a fight at 1 and 2 stars. Report it. Change nothing.
- [ ] **Step 5: Check Andoain's recommended modules** by measuring him with attack speed and with attack. Give him a list of his own only if the best three are not in the one for Attack Specialists.
- [ ] **Step 6: Bring the documents up to date:** README, the units in the trait web design, and an "As built" part in the spec with the measured numbers.
- [ ] **Step 7: Run everything:** `npm test && npm run typecheck && npm run lint && npm run build`. Expected: PASS.
