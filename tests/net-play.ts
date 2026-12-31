// Someone who plays at random, for tests of matches over a connection.
import type { Game, Player, Spot } from "../lib/game/game.ts";
import type { Rng } from "../lib/game/rng.ts";
import { formsOf } from "../lib/game/set.ts";

export function playAtRandom(game: Game, me: Player, rng: Rng): void {
  if (!me.alive) return;
  const spots = (area: Spot["area"], taken: boolean): Spot[] => me[area].flatMap((unit, index) => (!!unit === taken ? [{ area, index }] : []));
  const some = <T>(list: T[]): T | undefined => (list.length ? rng.pick(list) : undefined);
  const asked = game.questions(me)[0];
  if (asked && "kind" in asked) {
    if (asked.kind === "augment" && rng.chance(0.3)) game.rerollCard(me, asked.uid, rng.int(3));
    else game.choose(me, asked.uid, rng.pick(asked.options as string[]));
    return;
  }
  if (asked) return void game.takeForm(me, asked.uid, rng.pick(formsOf(asked.id)).id);
  const unit = some([...spots("board", true), ...spots("bench", true)]);
  const item = some(me.items);
  if (item && rng.chance(0.3)) return void game.join(me, item.uid, rng.pick(me.items).uid);
  if (item && unit && rng.chance(0.6)) {
    const ways = game.outcomes(me, item.uid, unit);
    return void game.equip(me, item.uid, unit, ways.length > 1 ? rng.pick(ways).from : undefined);
  }
  if (unit && me.removers && rng.chance(0.2)) return void game.strip(me, unit);
  const ware = some(game.wares(me) ?? []);
  switch (rng.int(10)) {
    case 0: return void game.reroll(me);
    case 1: return void game.buyXp(me);
    case 2: return void (unit && game.sell(me, unit));
    case 3: return void game.toggleLock(me);
    case 4: return void (ware && game.trade(me, ware.uid));
    case 5: {
      const option = some(game.carousel?.options.filter(({ takenBy }) => takenBy === null) ?? []);
      return void game.steer(me, option ? { option: option.uid } : { x: rng.next() * 7, y: rng.next() * 6 });
    }
    case 6: case 7: {
      const to = some([...spots("board", false), ...spots("board", true)]);
      return void (unit && to && game.move(me, unit, to));
    }
    default: return void game.buy(me, rng.int(5));
  }
}
