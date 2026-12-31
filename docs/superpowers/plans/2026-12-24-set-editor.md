# Set editor and real skills: implementation plan

**Goal:** a development page that edits the set, and an ability for each unit that follows its animation.
**Spec:** [the design](../specs/2026-12-24-set-editor-design.md)
**Carried out:** in one session, task by task. Nothing is committed unless the user asks.

## Constraints

- No new packages. Extracted art and official text stay out of Git.
- Fights stay deterministic and know nothing about sprites.
- `/debug` and its API answer only in development and only to this app.
- Other sessions' uncommitted work is kept.

## Review focus

- A unit whose target dies in the middle of a long skill: it picks another or stops.
- A stun during an opening, hold or stance: nothing stays switched on.
- Two saves at once, or a save after the file changed on disk: nothing is lost silently.
- A trait removed while units still have it.
- A download that fails half way through adding a unit: the set is left as it was.

## Tasks

- [x] **1. Set file.** `set.json`, `set.ts`, `check-set.ts`; tests on a frozen copy.
- [x] **2. Sprite reading on the server.** `lib/sprite-file.ts` gives clips, lengths and hits.
- [x] **3. Skill engine.** Timeline, stance, buffs and movement in `combat.ts`; `timing.ts`.
- [x] **4. Skills.** All 52 and the seven plain ones in `skills.ts`, each with a test.
- [x] **5. Playback.** Scene plays the clips named by the cues; recipes match the skills.
- [x] **6. Balance.** `npm run balance:units` compares each unit with others of its cost.
- [x] **7. Editor.** Units, Traits and Splashes on one page, with a checked save.
- [x] **8. Add unit.** Search, report, download, and suggested effects.
- [x] **9. Checks.** Tests, types, lint, build, every screen up close; docs.
