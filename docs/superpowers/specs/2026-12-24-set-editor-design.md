# Set editor and real skills

Approved by the user on 2026-12-24, with hand-coded skills.

## Why

The user designs the set. They want one admin screen for units, skills, costs and the
trait web, and abilities that do what the animation shows. Until now every unit used one
of seven stand-in abilities, whatever its sprite did.

## Goals

- Each unit's ability follows one official skill, and its animation, effects, name and
  mechanics all come from that same skill. Damage lands on the animation's own hits.
- One development-only page edits units, traits and splashes, and adds units from the
  sprite, art, data and effect sources.
- Whatever a unit lacks is stated on that page.

Not goals: Hunter's Tools, Silver Shards and other choice screens; summons, deployment
points and block counts; arenas for new factions; online editing; a visual skill builder.

## Approaches

| | For | Against |
|---|---|---|
| Skills from building blocks | Everything editable | Close skills blur together |
| **Hand-coded skills (picked)** | Truest to the originals | New behaviour needs code |
| Role templates with numbers | Quick | Stays generic |

## Set file

`lib/game/set.json` holds the units and traits. `lib/game/set.ts` reads it and keeps its
exports, so the rest of the game is unchanged. Enemies stay in code. `checkSet` lists every
problem in a set, and the editor will not save one that has any.

A unit has an id, name, cost, traits, role, range, sprite, optional stats that replace its
role's, and a skill: which code it runs, its name, that code's numbers and its clips.

## Skills

`lib/game/skills.ts` has one entry for each skill: the panel's text, its numbers with
defaults, and what happens. A skill runs in this order, and leaves out what it does not use:

1. **Opening** clip, once.
2. **Hold** clip, looping. The skill acts at a steady rhythm.
3. **Strike** clip, once. The skill acts on each hit event in the clip.
4. **Stance**, for some seconds or shots. Its own attack and idle clips replace the usual
   ones, and the skill may change what an attack does.

A unit gains no SP until its skill is over. Clip timings are copied into the set file from
the sprite, because fights must not depend on downloaded files. A test compares them.

Numbers are single values. Attack, power and stars scale them, as before.

A new unit borrows a coded skill until it has its own. Seven plain ones are kept for this.

When a sprite's back view lacks a clip, the unit turns to the viewer for it, as in the
original game.

## Traits

A trait has an id, name, icon, breakpoints, a text for each and optionally an effect: a
stat bonus for its members or team, Marksman or Vanguard. Effects have a number for each
breakpoint. A trait without an effect only counts units, and says so.

## Editor

The splash page becomes `/debug/set`, with Units, Traits and Splashes. `/debug/splashes`
leads to its last tab. The draggable frame and live previews stay.

- **Units:** the list, the unit's fields, and its skill playing on its sprite beside the
  official text and numbers.
- **Traits:** a grid of units against traits, and the chosen trait's breakpoints and effect.
- **Add unit:** search operators and enemies, see what each has, then add one. Its effects are
  suggested by name and kept with the unit in the set file.

Edits stay in the page until saved. The server checks everything again before writing.

Official skill text is downloaded to `.cache/`, which Git ignores, and is only shown here.

## Builder's calls

- The seven plain skills, and the stat bonus effect for traits.
- English names for the skills of Talulah, Raidian, Closure and Wang, which have no English
  release in the data we can reach.
- Tests of the game's rules run on a frozen copy of the set, so editing never breaks them.
