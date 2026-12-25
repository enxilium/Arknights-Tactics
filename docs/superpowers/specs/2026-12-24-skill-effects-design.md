# Skill effects: design

Status: awaiting approval. Date: 2026-12-24.

"My call" marks a decision made in this document rather than by the project owner.

## Intent

The imported Spine files animate the operators but contain almost none of what leaves their bodies: projectiles, slashes, blasts, zones, auras. An auto battler needs those so players can see who hit whom, with what, and why a fight was won.

This design adds a small library of reusable effect pieces. Each skill combines pieces in a short data file called a **recipe**. Skills that should look special use original Arknights textures inside the same pieces.

## Goals

- Every basic attack and skill has a clear source, path and result on the board.
- Adding an ordinary skill's visuals means writing data, not rendering code.
- The game looks complete with no extracted game art. Game art is an upgrade, never a requirement.
- Effects match the operators' existing attack timing and weapon positions.

## Non-goals

- The full battle simulation, traits, items, shop, economy or set roster.
- Sound.
- Reproducing original effects exactly, including Unity particle systems, shaders and 3D meshes.
- Hosting or distributing extracted art.

## Failure conditions

- Effects decide gameplay, so a dropped frame changes who wins.
- Twenty units casting at once turns the board into noise.
- Each new skill needs custom code.

## Approaches considered

| Approach | Trade-off |
|---|---|
| Effect recipes only | Fastest and most consistent, but signature skills may look generic. |
| **Recipes + game art (chosen by the owner)** | Same system, with original textures where they matter. Needs files from the owner's game install and manual matching per skill. |
| Bake original effects in Unity to sprite sheets | Closest to the source, but the most work per skill, large files, and moving targets still need custom handling. |

## What the current assets provide

Measured on the nine downloaded outfits.

| Finding | Consequence |
|---|---|
| Attack clips carry `OnAttack` markers. Exusiai: 0.30s. Ch'en's third skill: 11 markers. | Markers drive launch and hit timing. |
| Six front views have a muzzle point, and the names differ (`F_Muzzle`, `Attack_Muzzle_Up`, `F_L_Muzzle`). Castle-3 has one in front but not in back. | Launch points are mapped per outfit and view, with a fallback. |
| Looping skills for Saria and Skadi have no markers. | Combat data supplies their tick times. |
| Exusiai has one attack clip with one marker, but her skills fire 3 to 5 shots. | Combat data supplies shot count and spacing. |
| Back views can lack skill clips. Saria has 5 attack and skill clips in front, 2 in back. Skadi's outfit has no back view. | A cast uses the front view when the back view lacks its clip. |
| Combat views have no walking clip. Base views have `Move` but no attacks. | Walking units swap to the base view. The board design owns this, and the renderer must allow the swap. |

## How it fits together

```text
imported clips ──> timing data ──> COMBAT ──> cues ──> RECIPE ──> pieces ──> BOARD RENDERER
(markers, lengths)               (decides)  (facts)   (looks)               (draws)
                                                          ^
                                         textures: standard set or game art
```

Information flows one way. Nothing on the right can affect combat.

### 1. Timing data

The importer reads each clip's length and `OnAttack` times once and stores them in the outfit's `manifest.json`, along with the names of muzzle bones per view. Combat reads this file and never loads a skeleton. Older imports gain the data without downloading again, following the existing manifest upgrade path.

Attack speed scales a clip and its markers together.

### 2. Combat cues

Combat runs in fixed steps and emits a list of facts. For this work a small scripted stand-in emits the same cues; the real battle simulation replaces it later.

| Cue | Contents |
|---|---|
| `cast` | caster, skill, clip, speed, target |
| `launch` | id, caster, skill, target unit or tile, launch time, arrival time |
| `hit` | launch id if any, source, target, amount, kind (physical, arts, true, heal) |
| `zone` | id, centre, radius in tiles, start or end; ticks arrive as `hit` cues |
| `status` | unit, name, start or end |
| `link` | id, two units, start or end |
| `summon` | id, tile, kind, start or end |
| `interrupt` | caster, skill |

Rules:

- **Combat owns shot count, spacing, travel time, area and ticks.** They affect damage, so they are never in a recipe.
- **Arrival time is fixed at launch**, from distance and the skill's projectile speed. The visual homes toward a moving target and lands at that time.
- If the target dies first, the visual continues to its last position and fades.
- `interrupt` stops anything still attached to the caster. Projectiles already launched continue.

### 3. Recipes

One data file per operator, with one entry for the basic attack and one per skill. A recipe maps cues to pieces and sets only looks: piece, texture, colour, size, anchor and fade.

```ts
"skchr_angel_3": {
  launch: { piece: "projectile", texture: "tracer", tint: "gold", from: "muzzle", to: "chest" },
  hit:    { piece: "burst", texture: "spark", tint: "gold", size: 0.4 },
}
```

Anchors are `muzzle`, `weapon`, `chest`, `feet`, `overhead` and `tile`. An outfit file maps `muzzle` and `weapon` to bone names per view. A missing bone falls back to `chest`, calculated from the unit's idle bounds.

### 4. The ten pieces

| Piece | Used for |
|---|---|
| Projectile | bullets, arrows, arts bolts; optional trail |
| Lob | grenades and mines, on an arc with a ground shadow |
| Beam | continuous line between two points |
| Slash | melee arcs and line cuts |
| Burst | muzzle flash, impact, explosion, heal pop |
| Zone | ground areas such as fields and sticky liquid |
| Aura | glow or ring attached to a unit |
| Link | tether or chain between units |
| Status | looping mark above or on a unit: stun, sleep, slow, bomb |
| Summon | appearance, idle and removal of a placed object |

On paper, these cover all 24 skills of the eight downloaded operators that have skills. A skill that truly needs new code adds a new piece that any recipe can use.

### 5. Board renderer

One canvas draws everything, using the Spine 3.8 runtime already in the project.

- **One Spine runtime.** 3.5 files are decoded by the existing legacy decoder, then converted to the 3.8 data format. A trial over 24 skeletons, 202 clips and 10,278 frames matched the original runtime in bone positions, mesh shapes, draw order, visibility, attachments and events. The conversion turns `skins` into a list, spreads curve arrays into four fields, and removes `curve: "linear"`. Keeping that last value corrupts poses.
- **No new graphics library (my call).** The vendored runtime already batches textured shapes and supports additive blending. The official PixiJS v8 runtime targets Spine 4.2.
- **Draw order:** ground zones and shadows, units sorted by depth, projectiles and bursts, then status marks and numbers.
- Damage and healing numbers are drawn by the renderer directly from `hit` cues, not by recipes.
- Effect time follows combat time, so pause and speed controls affect both.

The existing `/data` workshop player stays as it is.

### 6. Game art

Extraction happens outside the app. The owner unpacks bundles from their own game install with an existing tool, then adds chosen images to `public/effects/`, which is ignored by Git. The app never downloads game bundles.

An index file lists each texture:

```json
{ "id": "chen-red-slash", "file": "chen/slash.png", "columns": 4, "rows": 2, "fps": 24, "blend": "add", "fallback": "slash" }
```

- Every game texture names a fallback from the standard set. If the file is missing, the fallback is drawn.
- The standard set is about 12 simple greyscale shapes made for this project and tinted by recipes. It is committed.
- Unity meshes and particle settings are ignored. Movement comes from our pieces.
- Extracted art keeps its original owners' rights, as the README already states for sprites.

### 7. Readability

- **Two weights:** basic attacks are small and end within 0.3s of the hit. Skills may be larger and last longer.
- **Colour has a job:** operator colour for attacks, one reserved green for healing, and one reserved colour per status.
- Zone edges match the true gameplay radius. Decoration may not extend past it.
- Enemy zones use a distinct edge pattern as well as colour.
- **Budget (my call):** at most 1,500 effect sprites. When full, basic attack trails and sparks go first. Zones, status marks and skill projectiles are never dropped.
- A reduced effects setting removes flashes and trails.

### 8. When something is missing

| Problem | Behaviour |
|---|---|
| Skill has no recipe | Default projectile or slash based on range, with a development warning |
| Texture missing | Named fallback |
| Anchor bone missing | `chest` |
| Skeleton fails to load | Placeholder marker; combat continues |
| Late or duplicate cue | Ignored safely by id |

## First version

A test stage at `/stage` with a small board, target dummies, and controls for skill, speed, pause and reduced effects. It proves three different kinds of skill:

| Skill | Combat data | What the player sees |
|---|---|---|
| Exusiai, Overloading Mode | 5 shots, 0.06s apart, starting at the 0.30s marker | Five gold tracers from the muzzle, each with a small spark |
| Ch'en, Shadowless | 10 slashes on the first 10 markers; stun on the tenth | Red cuts on the target from changing angles, a heavier final cut, then a stun mark |
| Saria, Calcification | Zone for the skill's length, 1s ticks | Pulsing field on the ground, green heal pops on allies, slow marks on enemies |

The clip for Shadowless has 11 markers and the description says 10 slashes. The unused eleventh is my call. Spacing and tick rates are starting values for tuning.

Work happens in three steps, each usable alone:

1. Timing data, the single-runtime loader and the shared board renderer.
2. The pieces, recipes and scripted cues, with the three skills using the standard set.
3. A game art trial on Ch'en only, comparing both versions side by side. **This step needs the owner's extracted files.** Its result decides how many other skills get the same treatment.

## Testing

- **Conversion:** compare converted poses with the legacy runtime using small synthetic skeletons, since real assets are not committed. An optional check covers any locally imported outfits. Non-finite numbers must fail.
- **Cues:** the same input always gives the same cue list, and changing or removing recipes does not alter it.
- **Pieces:** projectiles arrive on time for moving, dead and out-of-range targets; interrupts clean up; nothing remains after a fight.
- **Recipes:** every named piece, anchor and texture exists, and every game texture has a fallback.
- **Visual:** check the three skills on the stage at 1x and 2x speed, mirrored, paused, and with game art removed.
- **Load:** 20 units attacking and casting at 60 frames per second on the owner's Mac.

## Risks

| Risk | Response |
|---|---|
| The conversion trial compared numbers, not pixels, and covered 8 of 433 outfits (the ninth is already 3.8). Spine 3.6 and 3.7 are untested. | Check visually in step 1. Test each outfit when it joins the set. |
| Nobody on this project has extracted an effect yet, and textures may look poor without their Unity shaders. | Step 3 is a one-operator trial. The standard set remains complete. |
| Many skills may need hand tuning. | The stage reloads recipes on save. |

## Left to the builder

File layout, internal names, shape drawing, pooling, and exact easing and sizes, within the rules above.
