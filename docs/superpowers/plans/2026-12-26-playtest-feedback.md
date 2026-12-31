# Playtest feedback: plan

Spec: `docs/superpowers/specs/2026-12-26-playtest-feedback-design.md`. Done in this order, in one session.
Nothing is committed until asked.

- [x] **Rules.** `Player.removers`, `Game.canStrip(player, spot)` and `Game.strip(player, spot)`; act `["strip", Spot]`;
      the carousel's component goes through `gainComponent`; `Fighter.healed` and `Fighter.blocked`.
      Tests: `tests/removers.test.ts`, `tests/tracker.test.ts`, `tests/net-protocol.test.ts`, the random player of `tests/net-play.ts`.
- [x] **Trait members.** `membersOf(trait, team)` in `lib/game/traits.ts`, with a test for forms and emblems.
- [x] **Screens.** Owned marker, cost, trait tip, remover in the item rail.
- [x] **Tracker.** `app/play/tracker.tsx`, `Session.lastFight`.
- [x] **Planner.** `lib/plan.ts` (reading, toggling, saving), `app/play/planner.tsx`.
- [x] **Lag.** `lib/effects/simulate.ts`, `app/play/{effects,spine,stage,scene,session,pace,images,images.worker}.ts`. The new effect code must
      give the same triangles as the old for every effect in the set. (It does, but for one mistake of the old code that is
      now right: particles drawn as meshes handed their rotation to the shader in place of their own numbers.)
- [x] **Checks.** Tests, lint, types, site build, a whole match through the server, and the slowed fight again.
