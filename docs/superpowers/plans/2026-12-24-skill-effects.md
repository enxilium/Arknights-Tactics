# Skill Effects Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Ch'en, W and Nightingale fight with their original Arknights effects, and everyone else with built-in ones.

**Architecture:** A local importer turns Unity prefabs into plain JSON and PNG. A pure simulation turns that JSON into triangles, and a small WebGL batch draws them inside the existing unit canvas. Combat gains travelling shots and says so through cues; recipes map cues to effects.

**Tech Stack:** TypeScript run directly by Node 22.18, WebGL2, `node:test`. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-24-skill-effects-design.md`

## Global Constraints

- The game install is only ever read.
- Imported files go to `public/set/effects/`, which Git ignores.
- Fights stay repeatable from teams and seed. Effects never use the fight's random numbers.
- Nothing is committed: the owner has not asked for it, and the folder holds other sessions' unfinished work in `scene.ts` and `combat.ts`.
- One tile is one unit. The original view is tilted 30 degrees.

## Review Focus

- A shot whose shooter dies in flight still lands once, and the fight still ends.
- Switching the watched board mid-fight leaves no stray effects.
- A unit facing left has its slash and muzzle on the left.
- With `public/set/effects` missing, every attack still shows a built-in effect.
- Looping effects stop when their owner dies.

---

### Task 1: Unity reader

**Files:** Create `lib/unity/bundle.ts`, `lib/unity/texture.ts`, `lib/unity/clip.ts`. Test `tests/unity.test.ts`.

**Produces:** `unpackLz4(bytes, size, swapped)`, `openBundle(bytes): Archive`, `class Library { get(ref), follow(ref) }`, `decodeTexture(format, width, height, bytes): Uint8Array` (RGBA, top row first), `encodePng(width, height, rgba)`, `bakeClip(clip): Track[]`.

- [x] Tests: both LZ4 token orders, overlapping copies, DXT1 and DXT5 blocks, PNG round trip.
- [x] Implement. Run `node --test tests/unity.test.ts`.

### Task 2: Import command

**Files:** Create `lib/effects/data.ts`, `lib/effects/convert.ts`, `scripts/import-effects.ts`. Modify `package.json`.

**Produces:** `EffectData`, `Layer`, `Curve`, `Ramp`; `npm run effects`.

- [x] Convert prefabs named by recipes. Check that Ch'en, W and Nightingale import with no missing textures.

### Task 3: Player

**Files:** Create `lib/effects/simulate.ts`, `app/play/effects.ts`. Test `tests/effects.test.ts`.

**Produces:** `class Playing { update(delta), emit(sink), done }`, `class EffectRenderer { load(), play(name, options), draw("under" | "over") }`.

- [x] Tests: bursts, rates, lifetimes, loops ending, curves, deterministic output from a seed, cleanup.

### Task 4: Travelling shots

**Files:** Modify `lib/game/combat.ts`, `lib/game/rules.ts`. Test `tests/game.test.ts`.

- [x] Tests: arrival time, lost with target, lands after shooter's death, melee unchanged, repeatable.
- [x] Run `npm run balance` before and after and compare.

### Task 5: Recipes on the board

**Files:** Create `lib/effects/recipes.ts`, `lib/effects/builtin.ts`. Modify `app/play/scene.ts`, `app/play/spine.ts`, `README.md`.

- [x] Tests: every unit and NPC resolves; every named effect belongs to an importable file.
- [x] Watch the three units in real fights, magnified, facing both ways, then all roles with the import removed.

### Task 6: The rest of the roster

**Files:** Modify `lib/effects/recipes.ts`, `lib/effects/builtin.ts`, `lib/effects/convert.ts`, `scripts/import-effects.ts`, `app/play/scene.ts`, `README.md`. Test `tests/effects.test.ts`.

- [x] Importer finds enemy and token effects in the game's shared packs.
- [x] Test: every unit and enemy has a recipe, and every recipe belongs to one.
- [x] Watch every attack and ability magnified, a sample facing left, and a full board.
- [x] Run all tests, and compare `npm run balance` with the run before.
