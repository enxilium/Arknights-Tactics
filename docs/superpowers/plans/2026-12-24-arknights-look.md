# Arknights Look Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the placeholder look with faction arenas, enemy-facing sprites and an Arknights-style interface.

**Architecture:** Pure choices (which arena, which files) live in `lib/` and are tested in Node. Drawing stays in `app/play/`: a camera shared by everything on the board, a stage that paints scenery once into a cached canvas, and the existing scene for units. React draws the interface.

**Tech Stack:** Next.js 16, React 19, Canvas 2D, the vendored Spine 3.8 runtime. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-24-arknights-look-design.md`

## Global Constraints

- `lib/game/` does not change.
- Downloads come only from the commits already pinned in `scripts/fetch-set.ts`, into `public/set/` (ignored by Git).
- Spacing 4 8 12 16 24 32 48. Type 12 14 16 20 28 56.
- Works from 1080 by 720 up, and with `prefers-reduced-motion`.
- Nothing is committed without the owner's request.

## Review Focus

1. Assets from before this change (no back views, no art): the game still plays and shows the notice.
2. Swapping units quickly while planning: the arena must not flicker.
3. Watching an away fight, then another player, then home: the correct arena each time.
4. A unit that dies while turning or dashing: it falls once, facing front.
5. A window resize mid-fight: scenery, tiles and units stay aligned.

### Task 1: Arena choice and art list

**Files:** Create `lib/arenas.ts`, `lib/art.ts`, `tests/look.test.ts`. Modify `scripts/fetch-set.ts`, `app/play/spine.ts` (manifest type).

**Produces:** `type ArenaId`, `ARENAS: Record<ArenaId, Arena>`, `chooseArena(unitIds: string[], current: ArenaId): ArenaId`, `ART: ArtFile[]` where `ArtFile = { file: string; source: string }`, `artUrl(kind, id)`, `CLASS_BY_ROLE`, manifest entries with an optional `back` view.

- [x] Tests: no active faction gives `rhodes`; two Ursus give `chernobog`; a tie keeps the current arena; a stronger faction replaces it; losing the faction returns to `rhodes`; every unit, NPC, trait, component and player has an art entry; every downloaded file is a PNG.
- [x] Implement, run `node --test tests/look.test.ts`, then `npm run assets`.

### Task 2: Camera and stage

**Files:** Create `app/play/camera.ts`, `app/play/stage.ts`. Modify `app/play/scene.ts`, `app/play/palette.ts`.

**Produces:** `class Camera { tile; layout(width, height); depth(y); project(point) }`; `class Stage { layout(); show(id, now); draw(context, now); drawAir(context, now, delta) }`.

- [x] Test: tiles shrink and rows close up with distance, and `project` never crosses the horizon.
- [x] Backdrop, scanline-warped floor texture, platform sides, emblem, bench, crossfade, air particles.
- [x] `Session.arenas` updated while planning, 0.8 seconds after the last change.

### Task 3: Facing

**Files:** Modify `app/play/scene.ts`, `app/play/spine.ts`, `tests/sprites.test.ts`.

- [x] Test: every downloaded back view idles and attacks; exactly the eight named units lack one.
- [x] Actors have a wanted view (`battle` or `back`), a flip between them, a dash, and a front death. Back views load while planning.

### Task 4: Interface

**Files:** Rewrite `app/play/hud.tsx`, `app/play/play.css`. Modify `app/play/table.tsx`, `app/play/session.ts`, `app/play/palette.ts`.

- [x] Stage bar, traits, items, players, inspector, shop, phase banner, result, standings, debug toggle.
- [x] Board bars, stars, crystals, numbers and item icons use the same palette and art.

### Task 5: Verify

- [x] `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`.
- [x] In the browser: planning, combat, result, carousel, away fight, scouting, standings, each arena, 1080 by 720 and 1440 by 900, console clean.
- [x] README describes the arenas and new assets.
