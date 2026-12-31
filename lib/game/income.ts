// What a player can expect to be paid before they can next spend it.
import { nameOf } from "./augments/list.ts";
import { eachAugment, lessonsOf, type Outcome, type Payday } from "./augments/match.ts";
import type { Game, Player } from "./game.ts";
import { itemPower } from "./items.ts";
import { JACKPOT } from "./lungmen.ts";
import * as R from "./rules.ts";

/** The least and the most a source can pay. */
export type Range = readonly [least: number, most: number];
export type Income = {
  /** What the amounts depend on: two columns while a fight against a player is undecided, otherwise one. */
  outcomes: readonly ("Win" | "Loss")[];
  /** One amount per outcome. Sources that pay nothing are left out. */
  sources: { name: string; amounts: Range[] }[];
  totals: Range[];
};

const exactly = (amount: number): Range => [amount, amount];

/** Null once a player is out or the match is over. Loot that drops in a fight is not foreseen. */
export function forecast(game: Game, player: Player): Income | null {
  if (!player.alive || game.phase === "over") return null;
  const unfought = game.phase === "planning" || (game.phase === "combat" && !game.fought(player.id));
  const undecided = unfought && game.kind === "pvp";
  const own = game.phase === "combat" ? game.matchOf(player.id) : null;
  const yan = own ? own.match.fight.trait(own.side, "yan") : game.trait(player, "yan");
  const columns = (undecided ? [true, false] : [null]).map((won) => {
    const paid: [string, Range][] = [];
    const add = (name: string, [least, most]: Range) => {
      const known = paid.find(([other]) => other === name);
      if (known) known[1] = [known[1][0] + least, known[1][1] + most];
      else paid.push([name, [least, most]]);
    };
    /** EXP, and the gold that augments pay for the levels it brings. */
    const learn = (from: { level: number; xp: number }, gain: number) => {
      const after = R.levelUp(from.level, from.xp, gain);
      for (const level of after.reached) eachAugment(player, (code, me) => code.levelGold && add(nameOf(me), exactly(code.levelGold(me, level))));
      return after;
    };
    if (won) paid.push(["Victory", exactly(R.WIN_GOLD)]);
    if (undecided && (yan?.level ?? 0) >= JACKPOT.level) paid.push(["Yan jackpot", exactly(JACKPOT.prime)]);
    if (unfought) paid.push(...fightPay(game, player));
    let taught = 0;
    if (won !== null) {
      const result: Outcome = { won, lost: !won, healthier: healthier(game, player) };
      eachAugment(player, (code, me) => {
        if (code.spoils) add(nameOf(me), code.spoils(me, result));
        taught += code.study?.(me, result) ?? 0;
      });
    }
    const studied = learn(player, taught);
    const held = (end: 0 | 1) => paid.reduce((sum, [, range]) => sum + range[end], player.gold);
    const [stage, round] = R.nextPlanning(game.stage, game.round);
    const limit = game.interestLimit(player);
    const interest: Range = [R.interest(held(0), limit), R.interest(held(1), limit)];
    const wages = (interest: number): Payday => ({ stage, round, kind: R.roundKind(stage, round), interest });
    eachAugment(player, (code, me) => code.wages && add(nameOf(me), [code.wages(me, wages(interest[0])), code.wages(me, wages(interest[1]))]));
    learn(studied, R.XP_PER_ROUND + lessonsOf(player));
    const streak = won === null ? player.streak : won ? Math.max(0, player.streak) + 1 : Math.min(0, player.streak) - 1;
    paid.unshift(
      ["Round", exactly(R.baseIncome(stage, round))],
      ["Interest", interest],
      [streak > 0 ? "Win streak" : "Loss streak", exactly(R.streakGold(streak))],
    );
    return new Map(paid);
  });
  const names = [...new Set(columns.flatMap((column) => [...column.keys()]))];
  const sources = names
    .map((name) => ({ name, amounts: columns.map((column) => column.get(name) ?? exactly(0)) }))
    .filter(({ amounts }) => amounts.some(([, most]) => most > 0));
  return {
    outcomes: undecided ? ["Win", "Loss"] : [],
    sources,
    totals: columns.map((_, index) => [0, 1].map((end) => sources.reduce((sum, { amounts }) => sum + amounts[index][end], 0)) as unknown as Range),
  };
}

/** Whether the rival had more health as the fight began. Null until they are known. */
function healthier(game: Game, player: Player): boolean | null {
  const own = game.phase === "combat" ? game.matchOf(player.id) : null;
  const rival = own && game.players[own.side === 0 ? own.match.away! : own.match.home];
  return rival ? game.entered.get(rival.id)! > game.entered.get(player.id)! : null;
}

/** What the fight itself pays: so far, and at most. */
function fightPay(game: Game, player: Player): [string, Range][] {
  const own = game.phase === "combat" ? game.matchOf(player.id) : null;
  const mine = own?.match.fight.fighters.filter(({ side }) => side === own.side);
  let [least, most] = [0, 0];
  for (const { items, defeats } of mine ?? game.fielded(player).map(({ items }) => ({ items, defeats: 0 }))) {
    const { bounty } = itemPower(items);
    least += bounty * Math.min(R.MAX_BOUNTIES, defeats);
    most += bounty * R.MAX_BOUNTIES;
  }
  return [["Skimmer", [least, most]], ["Support Order", exactly(own?.match.fight.gold[own.side] ?? 0)], ["Seaborn", exactly(own?.match.fight.found[own.side].gold ?? 0)]];
}
