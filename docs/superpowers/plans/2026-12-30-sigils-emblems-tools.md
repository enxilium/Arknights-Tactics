# Sigils, Emblems and Tools Implementation Plan

**Goal:** Three lent items become sigils that take no slot and show on the floor; emblems and Hunter's Tools get their new look.

**Architecture:** A sigil stays in `player.items` with `on`, its holder's uid. `Entrant.sigils` and `Fighter.sigils` carry it
into a fight. Looks are painted by `tiles.ts` (tiles) and a new `sigils.ts` (floor).

**Spec:** `docs/superpowers/specs/2026-12-30-sigils-emblems-tools-design.md`

## Global Constraints

- Other sessions edit this tree: re-read before each edit, small edits in place, no commits.
- Tests first. `npm test`, `npm run typecheck`, `npm run lint` pass at the end.
- No balance numbers change.

## Review Focus

- The holder leaves in some other way than a sale (merged, sacrificed): the sigil must not point at nobody.
- An emblem is taken off a Kingpin's holder: the Kingpin comes off too.
- A mere click on an attached sigil: nothing changes.
- An old playground link with a sigil among a unit's three items still opens.
- A fight begins while a sigil is in hand: letting go changes nothing.

## Tasks

- [ ] **1. Rules** — `items.ts`: `Lent.sigil?: true`, `Item.on?: number`, `isSigil(item)`; `game.ts`: `canEquip/equip` attach,
  `detach(player, itemUid): boolean`, `sigilsOf(player, unitUid): Item[]`, `Player.bound: { id: string; on: number }[]`,
  settle after sale, merge, strip, form and loss; `combat.ts`: `Entrant.sigils?`, `Fighter.sigils`; `holds` reads both.
  Tests: `tests/sigils.test.ts`.
- [ ] **2. Bots, online, scripts** — `tendSigils(game, player)` in `bot.ts`; act `["detach", number]`; both balance scripts
  put sigils in `sigils`. Tests: `sigils.test.ts`, `mirror.test.ts`, `protocol.test.ts`.
- [ ] **3. Tiles** — weapon pictures in `prop-art.ts`; pennants and the deep-sea screen in `tiles.ts`, everywhere a tile shows.
- [ ] **4. Item bench and cards** — holder's portrait, dark when idle, drop to take off, sigils on a unit's card.
- [ ] **5. Floor** — `app/play/sigils.ts`, drawn by `scene.ts` before and during fights.
- [ ] **6. Playground** — `Field` keeps sigils apart, old links open, a group of their own, links to the states.
- [ ] **7. Measure and finish** — `npm run balance:traits`, specs, README, all checks, a magnified look in the game.
