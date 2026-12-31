# Skill effects: design

Status: approved. Date: 2026-12-24, revised the same day after reading the game's own files.

"My call" marks a decision made in this document rather than by the project owner.

## Intent

The sprites animate the operators but contain almost none of what leaves their bodies: projectiles, slashes, blasts, zones, auras. Players need those to see who hit whom, with what, and why a fight was won.

The game's original effects are imported whole from the owner's own Arknights install and played on the board. A short **recipe** per unit says which effect plays at which moment.

## Goals

- Every basic attack and ability has a clear source, path and result on the board.
- Covering another unit means writing a recipe, not rendering code.
- The game stays complete without imported effects. They are an upgrade, never a requirement.
- Combat decides, effects only draw.

## Non-goals

- Real abilities. Each role still uses its stand-in, and only recipes change when real ones arrive.
- Sound.
- Matching the original exactly. Heat-haze distortion, lights and rim shading are left out.
- Hosting or distributing extracted art.

## Failure conditions

- A dropped frame changes who wins.
- Twenty units casting at once turns the board into noise.
- Each new skill needs custom code.

## Approaches considered

| Approach | Trade-off |
|---|---|
| Recipes over our own effects, with game images matched by hand | The first design. Works without the game, but every skill needs manual matching and still looks approximate. |
| **Recipes over whole imported effects (chosen by the owner)** | Timing, colour, size and movement come from the game. Needs a reader for the game's files and a particle player. |
| Bake effects in Unity to sprite sheets | Closest to the source, but large files, and beams and projectiles still need custom handling. |

## What the game files provide

Measured on the owner's install.

| Finding | Consequence |
|---|---|
| 45 of 52 units match an effect file by name, `talr` is probably Talulah, and FrostNova can use Winter's Scar. Raidian's file holds no attack effects. | 46 units have effects. Exusiai, Theresa, Theresis, Damazti, Andoain and Raidian need the built-in ones. |
| Effects are named by moment: `attack_01_start`, `_trail`, `_hit`, `_buff`, `_range`. | A recipe is mostly a list of names. |
| Every effect stores where it appears, whether it flips with facing, and its delay. | Placement is read, not guessed. |
| Half of all effects have 5 particle systems or fewer and 90% have 13 or fewer. One of Degenbrecher's has 302. | Cheap to simulate, with a limit for the outliers. |
| Four in five systems are flat images. The rest are meshes. | One small textured-triangle renderer covers both. |
| Afterimages, blast clouds and dissolves are moved by animation clips. | The importer converts clips too. |
| Shaders are alpha blend, additive, and either with a dissolve mask. | One shader program covers them. Newer ones also slide, ripple and take colours from a ramp: see [the skill choice design](2026-12-25-skill-choice-design.md). |

## How it fits together

```text
game install --> IMPORTER --> public/set/effects (ignored by Git)
                                      |
COMBAT --> cues --> RECIPE --> EFFECT PLAYER --> board
```

### 1. Importer

`npm run effects` reads the install and writes one JSON file per unit plus PNG textures. It only reads the game's folder. The path defaults to the known location and can be given as an argument. It is written in this project's own TypeScript with no new packages (my call).

It keeps only effects that recipes name. Textures are shared between effects. A unit that fails is reported and skipped.

### 2. Combat

Ranged attacks now travel. Range 1 still lands at once.

| Cue | Contents |
|---|---|
| `launch` | shot, source, target, attack or ability, flight time |
| `land` | shot (none for blows struck by hand), source, target, attack or ability. Sent before its `hit` cues |

- Projectile speed is one number in the rules: 10 tiles a second, at least 0.1 seconds (my call).
- Damage is worked out from the attacker's stats at launch and applied on arrival. It lands even if the attacker has died.
- If the target dies first, the shot is lost, but a caster's blast still goes off where the target stood.
- SP from attacking is gained at launch.
- Damaging abilities travel the same way. Shields and heals stay instant.

### 3. Recipes

One row per unit and enemy, with an attack and a skill. Enemies have no ability, so they have no skill:

| Field | Meaning |
|---|---|
| `start` | plays on the attacker, either in time with the animation or as the blow lands. It can sit on the weapon |
| `trail` | flies from attacker to target |
| `hit` | plays on the target when it lands |
| `flurry` | several hits in quick succession for one landing |
| `aura` | plays on the target for a set time |
| `scale` | draws `hit` larger or smaller than the game does |

A row can also set the colour of the built-in effects it falls back on, and can name a built-in effect itself.

Whatever a recipe leaves out comes from the role's built-in effects, tinted by damage type: a tracer or bolt, a slash, a spark and a heal.

### 4. Effect player

- Positions are 3D in the original, seen from 30 degrees. The player projects them to the board with one tile as one unit.
- Shots and muzzle flashes start at the weapon's own point in the sprite, when it has one.
- Ground effects draw under units. Everything else draws over them.
- A looping effect used for a single moment stops after 0.8 seconds (my call).
- Effects follow fight time, so they stop when the fight is not being watched and never pile up.
- Randomness is the player's own and never touches combat.

### 5. Readability

- Basic attack hits are drawn at 80% size, so abilities stand out.
- Healing keeps its reserved green number. Damage effects never use healing art, even when the original unit is a medic.
- **Limit (my call):** 2,500 particles. When full, new basic-attack effects are skipped first.

### 6. When something is missing

| Problem | Behaviour |
|---|---|
| Effects never imported | Built-in effects |
| Recipe names an effect that did not import | Built-in effect for that moment |
| Texture still loading | That layer is skipped until ready |

## Coverage

Ch'en, W and Nightingale came first, to prove the approach:

| Unit | Attack | Ability |
|---|---|---|
| Ch'en | sword slash and spark | Shadowless: five of its ten afterimage cuts, at three quarters of their size. All ten hid the target (my call) |
| W | grenade with smoke, then a blast | King of Hearts. Her stand-in ability fires one shot, which fits this better than D12's delayed bombs (my call) |
| Nightingale | staff glow, blue bolt | her healing crosses, and Arts Shield's dome over the ally she heals |

The owner then asked for the whole roster. All 50 units and 14 enemies have recipes, and the recipes themselves are the list of what each one uses. Choices that apply across them (my calls):

- Units without a fitting effect of their own keep the built-in one, in their colour.
- Healers strike with the built-in spark, because their own hits are healing effects.
- Miksaparato's shields are left out. They need the 3D scene to cut them to shape, and show as squares here.

Sanctuary's field was tried and dropped: it covers most of the board in square tiles, while her stand-in heals one ally (my call).

## Testing

- **Reader:** synthetic compressed blocks and textures, since game files are not committed.
- **Combat:** shots arrive on time, are lost with their target, land after their shooter's death, and fights stay repeatable.
- **Player:** particle counts, lifetimes and cleanup from fixed data; nothing remains after an effect ends.
- **Recipes:** every unit and enemy has one, and every name is a game effect or a built-in one.
- **Visual:** every unit's attack and ability in real fights, magnified, plus a sample facing the other way and a full board.
- **Balance:** the relic simulation before and after travelling shots.

## Risks

| Risk | Response |
|---|---|
| Effects look wrong without the original shaders. | Three units first, then each of the rest checked close up. |
| A game update changes the files. | The importer reports what it cannot read. Imported copies keep working. |
| Rights | Extracted art stays its owners' property, stays out of Git and is not distributed. |
