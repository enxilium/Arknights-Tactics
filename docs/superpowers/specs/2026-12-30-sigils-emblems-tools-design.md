# Sigils, emblems and Hunter's Tools

What traits lend looked and worked like ordinary items. The carry had to give up a module for a Mark of Empathy, and
nothing on the board told who was being supported. Emblems and Hunter's Tools did not fit the holographic modules.

## Sigils

The Mark of Empathy, the Kingpin and the Support Order are **sigils**: something attached to a unit, not worn by it. (The
code and the playground say sigil, because Mark I to III are modules.)

- A sigil lies on the item bench among the items, in the order it came. It is dragged onto a unit like an item.
- It takes no slot: its holder still has three. It is free to move, and needs no remover.
- Once attached it keeps its place on the item bench and shows its holder's portrait. Dragged from there onto another
  unit it moves; let go over the item bench, it comes off. A press that never leaves its place does nothing.
- A unit can have different sigils, but never two of the same, since a second one does nothing.
- Only a Siracusa unit can have the Kingpin, by birth or by emblem. Anyone can have the others.
- On the bench a unit keeps its sigils, which do nothing there.
- A unit that is sold, or may no longer hold a sigil, leaves it on the item bench. When copies merge, the unit that stays
  takes theirs over; a second of the same kind comes off.
- When its trait goes, a sigil goes dark. The next fight takes it away, and the player keeps in mind who had it: if the
  trait returns while that unit is still theirs, the sigil goes straight back to it.
- In a fight, sigils are locked like places on the board.
- Bots put each kind on the best fielded units whose role it suits.
- Third Halo and Made Man lend one more sigil. Hunter's Tools and Deeper Waters are as before.

### On the floor

Each sigil has a shape of its own, and light rises from it around the holder, so it is seen behind others too:
a gold winged halo (Empathy), a dark pool ringed with fangs (Kingpin), a green hexagon (Support Order). All three fit on
one unit: the hexagon at the edge of the tile, the halo inside it, the pool in the middle. A sigil that is attached drops
in with weight and throws debris; one whose trait has gone is dark and still. A benched holder shows it too, without the light.

## Emblems

Emblems stay items with a slot. They are pennants, so no module is mistaken for one.

- An origin's emblem has a background in its origin's colour.
- A class's emblem is pearl.

## Hunter's Tools

Tools stay items with a slot. Each shows the hunter's own weapon out of the game's battle sprites, in its real colours
with a lit rim, on a deep-sea screen: Gladiia's spear (Scourge of the Deep), Ulpianus's anchor (Abyssal Anchor),
Specter's saw (Infected Saw), and the staff of Skadi the Corrupting Heart. `npm run data:set` cuts them out.

## Approaches

- **A sigil stays in `player.items` and says whose it is (`on`)** — chosen. The item bench, the online copy and gifts from
  augments go on working, and it can never be lost with a unit.
- Sigils in `unit.items`, not counted: every place that counts items would need an exception.
- A list of their own beside the items: a second bench, which the player does not want.

A fighter has its sigils in `sigils`, apart from `items`, for the whole fight.

## Balance

A carry with a sigil gains a full module. Supporter, Siracusa and Laterano are measured before and after, and the
difference is reported, not tuned away.
