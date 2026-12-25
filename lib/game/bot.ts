// Bots exist to exercise the match, not to win it. They choose at random from
// the same actions a person has, with a light pull toward useful ones.
import type { Game, Player, Spot } from "./game.ts";
import { BOARD_SIZE, COLS } from "./hex.ts";
import type { Rng } from "./rng.ts";
import { ITEMS_PER_UNIT, REROLL_COST, XP_COST } from "./rules.ts";
import { isFinished, suits, type Item } from "./items.ts";
import { unitDef } from "./set.ts";

type Action = "buy" | "level" | "reroll" | "place" | "equip" | "sell";

export function playBotAction(game: Game, player: Player, rng: Rng): void {
  if (!player.alive) return;
  const benched = spots(player, "bench");
  const fielded = spots(player, "board");
  const canBuy = player.shop.flatMap((id, slot) =>
    id && unitDef(id).cost <= player.gold ? [slot] : [],
  );
  const weights: Record<Action, number> = {
    buy: canBuy.length ? 45 : 0,
    level: player.gold >= XP_COST + 4 ? 16 : 0,
    reroll: player.gold >= REROLL_COST + 8 ? 14 : 0,
    place: benched.length ? 22 : 4,
    equip: player.items.length && fielded.length ? 14 : 0,
    sell: benched.length >= 7 ? 30 : 0,
  };
  const actions = Object.keys(weights) as Action[];
  const action = actions[rng.weighted(actions.map((name) => weights[name]))];
  switch (action) {
    case "buy": {
      // A unit it already owns is three times as tempting.
      const owned = new Set([...player.board, ...player.bench].map((unit) => unit?.id));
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
    case "sell": {
      const cheap = benched.filter((spot) => player.bench[spot.index]!.star === 1);
      if (cheap.length) game.sell(player, rng.pick(cheap));
    }
  }
}

/** Picks a unit whose role suits what the item is, or would become on it. */
function equip(game: Game, player: Player, rng: Rng, fielded: Spot[]): void {
  const item = rng.pick(player.items);
  const fitting = fielded.filter((spot) => {
    const unit = player.board[spot.index]!;
    const half = isFinished(item) ? undefined : unit.items.find((entry) => !isFinished(entry));
    const result: Item = half ? { uid: 0, parts: [half.parts[0], item.parts[0]] } : item;
    return (half || unit.items.length < ITEMS_PER_UNIT) && suits(result, unitDef(unit.id).role);
  });
  game.equip(player, item.uid, rng.pick(fitting.length ? fitting : fielded));
}

function spots(player: Player, area: Spot["area"]): Spot[] {
  return player[area].flatMap((unit, index) => (unit ? [{ area, index }] : []));
}

function place(game: Game, player: Player, rng: Rng, benched: Spot[], fielded: Spot[]): void {
  const from = benched.length ? rng.pick(benched) : fielded.length ? rng.pick(fielded) : null;
  if (!from) return;
  const unit = player[from.area][from.index]!;
  const full = from.area === "bench" && fielded.length >= player.level;
  if (full) {
    // Swap only for something at least as strong.
    const weaker = fielded.filter((spot) => {
      const other = player.board[spot.index]!;
      return other.star < unit.star || (other.star === unit.star && unitDef(other.id).cost <= unitDef(unit.id).cost);
    });
    if (weaker.length) game.move(player, from, rng.pick(weaker));
    return;
  }
  const row = unitDef(unit.id).range > 1 ? 2 + rng.int(2) : rng.int(2);
  const index = row * COLS + rng.int(COLS);
  if (index < BOARD_SIZE && !player.board[index]) game.move(player, from, { area: "board", index });
}
