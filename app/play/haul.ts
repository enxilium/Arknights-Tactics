// Finds out what a player gained, by comparing them with a moment ago, so that it can be seen happening: what opened loot
// turned into, what augments gave, who starred up and what came off a unit.
import type { Orb, OwnedUnit, Player, Spot } from "../../lib/game/game.ts";
import type { Item } from "../../lib/game/items.ts";
import { isEvolved, worthOf } from "../../lib/game/heroes.ts";
import { baseOf } from "../../lib/game/set.ts";

type Holder = Pick<Player, "board" | "bench" | "items">;
/** What a player had a moment ago: the items on their item bench, and each unit with what it wore. */
export type Holdings = { items: Set<number>; units: Map<number, { id: string; form: string; star: number; spot: Spot; worn: number[] }> };

export type Catch =
  /** `was` is the stars the unit had, or 0 for one that is new. A copy that completes an upgrade goes to that unit. */
  | { kind: "unit"; uid: number; spot: Spot; was: number }
  | { kind: "item"; item: Item }
  | { kind: "gold"; gold: number };

const everyone = ({ board, bench }: Holder): { unit: OwnedUnit; spot: Spot }[] =>
  (["board", "bench"] as const).flatMap((area) => ({ board, bench })[area].flatMap((unit, index) => (unit ? [{ unit, spot: { area, index } }] : [])));

export const holdingsOf = (player: Holder): Holdings => ({
  items: new Set(player.items.map(({ uid }) => uid)),
  units: new Map(everyone(player).map(({ unit: { uid, id, star, items }, spot }) => [uid, { id: baseOf(id), form: id, star, spot, worn: items.map((item) => item.uid) }])),
});

/** The items that augments have handed over since this was last asked, each with its augment's place. */
export function gifts({ augments, items }: Pick<Player, "augments" | "items">, known: Set<number>): { item: Item; by: number }[] {
  return augments.flatMap(({ gave = [] }, by) =>
    gave.flatMap((uid) => {
      const item = known.has(uid) ? undefined : items.find((one) => one.uid === uid);
      known.add(uid);
      return item ? { item, by } : [];
    }),
  );
}

/** What each crystal became, in their order. */
export function caught(orbs: readonly Orb[], before: Holdings, player: Holder): Catch[] {
  const taken = new Set<number>();
  return orbs.map(({ loot }): Catch => {
    if (loot.kind === "gold") return { kind: "gold", gold: loot.gold };
    if (loot.kind === "unit") {
      const kin = everyone(player).filter(({ unit }) => baseOf(unit.id) === baseOf(loot.id));
      const found =
        kin.find(({ unit }) => !before.units.has(unit.uid) && !taken.has(unit.uid)) ??
        kin.find(({ unit }) => unit.star > (before.units.get(unit.uid)?.star ?? unit.star) || (isEvolved(unit.id) && before.units.get(unit.uid)?.form !== unit.id));
      // Without room for it, it was sold.
      if (!found) return { kind: "gold", gold: worthOf({ id: loot.id, star: 1 }).gold };
      taken.add(found.unit.uid);
      return { kind: "unit", uid: found.unit.uid, spot: found.spot, was: before.units.get(found.unit.uid)?.star ?? 0 };
    }
    const parts: Item["parts"] = loot.kind === "module" ? loot.parts : [loot.id];
    const item = player.items.find(({ uid, parts: own }) => !before.items.has(uid) && !taken.has(uid) && own.join() === parts.join());
    if (item) taken.add(item.uid);
    return { kind: "item", item: item ?? { uid: 0, parts } };
  });
}

/** A unit that starred up, the stars it had, and the places of the copies that went into it. */
export type Raise = { uid: number; spot: Spot; was: number; star: number; from: Spot[] };

/** Where the copies of a unit stood that are gone now. */
function copiesInto(before: Holdings, player: Holder, id: string): Spot[] {
  const here = new Set(everyone(player).map(({ unit }) => unit.uid));
  return [...before.units].flatMap(([uid, copy]) => (!here.has(uid) && copy.id === baseOf(id) ? [copy.spot] : []));
}

export function raised(before: Holdings, player: Holder): Raise[] {
  return everyone(player).flatMap(({ unit: { uid, id, star }, spot }) => {
    const from = copiesInto(before, player, id);
    // The leftmost copy stays, which may be the one that was just bought.
    const was = before.units.get(uid)?.star ?? (from.length ? star - 1 : star);
    return star > was ? [{ uid, spot, was, star, from }] : [];
  });
}

/** Whoever has turned into someone else for its takedowns: who it was, and the stars it had before any copies went into it. */
export function turned(before: Holdings, player: Holder): (Raise & { form: string })[] {
  return everyone(player).flatMap(({ unit: { uid, id, star }, spot }) => {
    const old = before.units.get(uid);
    if (!isEvolved(id) || old?.form === id) return [];
    const from = copiesInto(before, player, id);
    return [{ uid, spot, form: old?.form ?? baseOf(id), was: old?.star ?? 2, star, from }];
  });
}

/** What units wore a moment ago and is on the item bench now, by unit. */
export function stripped(before: Holdings, player: Holder): { uid: number; spot: Spot; items: Item[] }[] {
  return everyone(player).flatMap(({ unit: { uid }, spot }) => {
    const worn = before.units.get(uid)?.worn ?? [];
    const items = player.items.filter((item) => worn.includes(item.uid));
    return items.length ? [{ uid, spot, items }] : [];
  });
}
