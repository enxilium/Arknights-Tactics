# Choosing among a unit's own skills

## Why

The editor's Behaviour list changed what a skill does but never how it looks: clips stayed put and
battle effects were stored per unit. The set's designer wants to see each of a character's
Arknights skills played in full, then decide which one the unit uses.

## What was decided with the designer

- A pick changes everything together: animation, effects, name, text and what happens in a fight.
- Every skill is written in code now, so any pick is ready to play and roughly as strong.
- Files missing from the local install may be fetched from the publisher's update server for any
  character. They stay on this Mac, ignored by Git.

## Approaches

1. **Effects belong to a skill (chosen).** A unit lists its own skills. Each has a code, a name and
   clips, and the unit's recipe holds the look of each code.
2. Let the editor swap clips and effects by hand. Flexible, but 130 skills would be set up by hand.
3. Copy the look into set.json with each pick. The set file would then repeat what the recipes say.

## How it works

- `lib/game/choices.ts` lists each unit's skills in the game's order: code, name and clips by slot.
- `RECIPES[unit].skills[code]` is the look of each one. `npm run effects` copies all of them.
- A choice may start from numbers of its own. ATK Up γ belongs to three units, and casters need
  more of it than a fighter does.
- A unit added in the editor carries its own list (`choices`) in set.json. Its skills have looks and
  clips found by name, and run a plain behaviour until one is written.
- The editor's list of official skills is the picker. Numbers tuned for one skill are kept while
  another is tried.

- A description can be rewritten for each skill (`texts` in set.json, by look). It names numbers in
  braces, so they stay right when tuned. The text in code is the one used without it.
- The preview switches between a close-up and the whole board without starting over.

## New in the fight

- **Wave**: something sweeps the whole board, one along each row, from the edge behind its user to
  the edge ahead. It passes through enemies and hits each of them once.
- **Charge**: gives SP to an ally. It stands in for Deployment Points.
- **Burst**: a blow drawn with the skill's `burst` effects, for a finish that looks unlike the rest.
- **Link**: joins two enemies with a band on the floor, for Wang's Linked Stars.

## New in the look

- A blend between two clips is tried out first, from the exact moment the old clip is left. If it
  would show two bodies at once or whip a weapon round, the new clip starts at once instead.
- A unit holds its last pose for 0.1 seconds before it relaxes, as its next action may come a step later.
- Things in flight keep their body until they land.
- **Lines** from the user to a target: hooks, chains, lightning and Logos's beam.
- **Bands** between two units, stretched to the distance between them.
- **Several lasting effects** at once.
- **Newer materials**: sliding images, colour ramps, ripples, and particles that dissolve at their
  own pace. The formula was read from the game's own shader. Talulah's flames depend on it.
- **Summons** stand beside their owner during a skill. They are part of the owner's skill, not units.

## Balance

`npm run balance:units -- --picks` gives each unit each of its skills in turn and compares it with
others of its cost. Every pick wins between about 43% and 60% of its fights, within a point or two of chance.

## Files fetched

Ten files, all for Talulah, whom the local install does not have yet. No other character needed any.
`npm run effects:unreleased` fetches them into `.cache/unreleased/`.

## Not covered

Theresis, Mephisto and Stormeye have a single ability in the game, so they have no choice.
Enemies have no official skill list. Their choices follow their boss abilities and clips.
