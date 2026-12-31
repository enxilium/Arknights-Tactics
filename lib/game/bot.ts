// Bots exist to exercise the match, not to win it. They choose at random from
// the same actions a person has, with a light pull toward useful ones.
import { augment } from "./augments/list.ts";
import type { Card } from "./augments/offers.ts";
import type { Game, Player, Spot } from "./game.ts";
import { BOARD_SIZE, COLS } from "./hex.ts";
import type { Rng } from "./rng.ts";
import { ITEMS_PER_UNIT, REROLL_COST, XP_COST } from "./rules.ts";
import { CORE, isCore, isLoose, joined, mayHold, suits, tierOf, traitsOf, type Item } from "./items.ts";
import { bestForm } from "./forms.ts";
import { arrivesAs } from "./heroes.ts";
import { baseOf, formsOf, lineOf, unitDef } from "./set.ts";
import { countTraits } from "./traits.ts";

const isHero = (id: string) => unitDef(id).takenBy === "augment";

type Action = "buy" | "level" | "reroll" | "place" | "equip" | "sell" | "trade";

export function playBotAction(game: Game, player: Player, rng: Rng): void {
  if (!player.alive || tendCores(game, player)) return;
  const benched = spots(player, "bench");
  const fielded = spots(player, "board");
  const canBuy = player.shop.flatMap((id, slot) =>
    id && unitDef(id).cost <= player.gold ? [slot] : [],
  );
  // A bot stands by its hero: copies come before anything else.
  const copy = canBuy.find((slot) => isHero(arrivesAs(player, player.shop[slot]!)));
  if (copy !== undefined && game.buy(player, copy)) return;
  const wares = (game.wares(player) ?? []).filter(({ sold, price }) => !sold && price <= player.lmd);
  const open = !game.closedFor(player);
  const weights: Record<Action, number> = {
    buy: canBuy.length ? 45 : 0,
    level: open && player.gold >= XP_COST + 4 ? 16 : 0,
    reroll: open && (player.rerolls || player.gold >= REROLL_COST + 8) ? 14 : 0,
    place: benched.length ? 22 : 4,
    equip: player.items.length && fielded.length ? 14 : 0,
    sell: benched.length >= 7 ? 30 : 0,
    trade: wares.length ? 30 : 0,
  };
  const actions = Object.keys(weights) as Action[];
  const action = actions[rng.weighted(actions.map((name) => weights[name]))];
  switch (action) {
    case "buy": {
      // A unit it already owns is three times as tempting.
      const owned = new Set([...player.board, ...player.bench].map((unit) => unit && baseOf(unit.id)));
      const pull = canBuy.map((slot) => (owned.has(player.shop[slot]!) ? 3 : 1));
      game.buy(player, canBuy[rng.weighted(pull)]);
      break;
    }
    case "level":
      game.buyXp(player);
      break;
    case "reroll":
      game.reroll(player);
      break;
    case "place":
      place(game, player, rng, benched, fielded);
      break;
    case "equip":
      equip(game, player, rng, fielded);
      break;
    case "trade":
      // The dearest goods tempt the most.
      game.trade(player, wares[rng.weighted(wares.map(({ price }) => price))].uid);
      break;
    case "sell": {
      const cheap = benched.filter((spot) => player.bench[spot.index]!.star === 1 && !isHero(player.bench[spot.index]!.id));
      if (cheap.length) game.sell(player, rng.pick(cheap));
    }
  }
}

/** Spends a Fusion Core on the first Mark II of a fielded unit that a loose Mark I turns into a Mark III for its role. */
function tendCores(game: Game, player: Player): boolean {
  const core = player.items.find(isCore);
  if (!core) return false;
  const loose = player.items.filter(isLoose);
  for (const [index, unit] of player.board.entries()) {
    if (!unit || unit.items.some((item) => tierOf(item) === 3)) continue;
    for (const item of unit.items)
      for (const { uid, parts: [id] } of loose) {
        const parts = tierOf(item) === 2 && joined({ parts: [CORE, id] }, item);
        if (parts && suits({ uid: 0, parts }, unitDef(unit.id).role))
          return game.join(player, core.uid, uid) && game.equip(player, uid, { area: "board", index }, item.uid);
      }
  }
  return false;
}

/** Picks a unit whose role suits what the item is, or would become on it. */
function equip(game: Game, player: Player, rng: Rng, fielded: Spot[]): void {
  const item = rng.pick(player.items);
  const fitting = fielded.filter((spot) => {
    const unit = player.board[spot.index]!;
    const half = isLoose(item) ? unit.items.find(isLoose) : undefined;
    const result: Item = half ? { uid: 0, parts: [half.parts[0], item.parts[0]] } : item;
    return (half || unit.items.length < ITEMS_PER_UNIT) && suits(result, unitDef(unit.id).role) && mayHold(item, traitsOf(unit.id, unit.items));
  });
  game.equip(player, item.uid, rng.pick(fitting.length ? fitting : fielded));
}

/** Which offered augment a bot takes. One of a trait it fields is three times as tempting. */
export function pickAugment(player: Player, cards: readonly Card[], rng: Rng): number {
  const traits = new Set(countTraits(player.board.flatMap((unit) => unit ?? [])).map(({ def }) => def.id));
  return rng.weighted(cards.map(({ take: { id, version } }) => (traits.has(version ?? augment(id).origin ?? "") ? 3 : 1)));
}

function spots(player: Player, area: Spot["area"]): Spot[] {
  return player[area].flatMap((unit, index) => (unit ? [{ area, index }] : []));
}

function place(game: Game, player: Player, rng: Rng, benched: Spot[], fielded: Spot[]): void {
  const starOf = ({ area, index }: Spot) => (isHero(player[area][index]!.id) ? player[area][index]!.star : 0);
  // Its best hero always fights. Other copies are only there to merge.
  const best = Math.max(0, ...fielded.map(starOf));
  const hero = fielded.find((spot) => best && starOf(spot) === best);
  const heroes = benched.filter((spot) => starOf(spot) > best);
  const from = heroes.length ? rng.pick(heroes) : benched.length ? rng.pick(benched) : fielded.length ? rng.pick(fielded) : null;
  if (!from) return;
  const unit = player[from.area][from.index]!;
  const full = from.area === "bench" && fielded.length >= game.teamSize(player);
  if (full) {
    // Swap only for something at least as strong, or a better hero, which takes the place of the one before.
    const weaker = fielded.filter((spot) => {
      const other = player.board[spot.index]!;
      if (heroes.length) return !best || starOf(spot) > 0;
      if (isHero(unit.id) || spot === hero) return false;
      return other.star < unit.star || (other.star === unit.star && unitDef(other.id).cost <= unitDef(unit.id).cost);
    });
    if (weaker.length) game.move(player, from, rng.pick(weaker));
    return;
  }
  // Where it stands follows the form it will take.
  const others = fielded.flatMap((spot) => player.board[spot.index] ?? []).filter((other) => other !== unit);
  const id = formsOf(baseOf(unit.id)).length ? bestForm(others, unit.id, unit.items) : unit.id;
  const row = lineOf(unitDef(id)) === "back" ? 2 + rng.int(2) : rng.int(2);
  const index = row * COLS + rng.int(COLS);
  if (index < BOARD_SIZE && !player.board[index]) game.move(player, from, { area: "board", index });
}
