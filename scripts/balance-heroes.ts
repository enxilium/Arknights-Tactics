// Measures the units that take the place of others. Two teams of six, two stars each,
// differ in one unit. A hero at three stars should win about half against a 2-star unit of
// cost 4 that is not a tank, and at one star against its own cost. Wiš'adel should against
// other 5-costs.
// Run `npm run balance:heroes`, or `npm run balance:heroes -- wisadel` for only some. To try
// a number without saving it: `npm run balance:heroes -- wisadel.damage=280`.
// `npm run balance:heroes -- --takedowns` has bots play matches with W instead, and tells
// how long she takes to turn.
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { Game, type OwnedUnit } from "../lib/game/game.ts";
import { isEvolved } from "../lib/game/heroes.ts";
import * as R from "../lib/game/rules.ts";
import { ALL_UNITS, UNIT_BY_ID, type UnitDef } from "../lib/game/set.ts";
import { SKILLS } from "../lib/game/skills.ts";
import { duel, UNITS, type Contender, type Outcome } from "./duel.ts";

const FIGHTS = 1600;
const MATCHES = 200;
/** Leaves room for whatever else the computer is doing. */
const WORKERS = Math.max(1, Math.min(8, Math.floor(availableParallelism() * 0.6)));

type Measure = { one: Contender; against: string; rivals: Contender[]; goal: [low: number, high: number] };
type Change = { id: string; key: string; value: number };
/** What came of a match: the fights W needed after her third star, or null if her player fell first. */
type Turn = { before: number; fights: number | null };
type Job = { kind: "duel"; measure: Measure } | { kind: "match"; seed: number };
type Done = Outcome | Turn;

const measures: Measure[] = ALL_UNITS.filter(({ takenBy }) => takenBy).flatMap((unit): Measure[] => {
  const of = (cost: number, star: number, wanted: (other: UnitDef) => boolean = () => true) => UNITS.filter((other) => other.cost === cost && other.id !== unit.formOf && wanted(other)).map(({ id }) => ({ id, star }));
  if (unit.takenBy === "takedowns") return [{ one: { id: unit.id, star: 2 }, against: "2-star 5-costs", rivals: of(5, 2), goal: [45, 55] }];
  return [
    { one: { id: unit.id, star: 3 }, against: "2-star 4-costs", rivals: of(4, 2, ({ role }) => role !== "tank"), goal: [45, unit.id === "skadi-heart" ? 60 : 55] },
    { one: { id: unit.id, star: 1 }, against: `1-star ${unit.cost}-costs`, rivals: of(unit.cost, 1), goal: [0, 58] },
  ];
});

/** One bot is given W at 2-1, her second star at 2-5 and her third at 4-1, and always fields her. */
function play(seed: number): Turn {
  const game = new Game(seed, { human: false });
  const [me] = game.players;
  const units = () => [...me.board, ...me.bench].filter((unit): unit is OwnedUnit => !!unit);
  const mine = () => units().find(({ id }) => id === "w" || isEvolved(id));
  const stars = [[2, 1, 1], [2, 5, 2], [4, 1, 3]];
  let [before, fights] = [0, 0];
  let third = false;
  while (game.phase !== "over" && me.alive) {
    if (game.phase === "planning") {
      const due = stars.find(([stage, round]) => stage === game.stage && round === game.round);
      if (due) {
        const [, , star] = due;
        // Whatever copies the bot has bought make way for the one it is given.
        const held = units().filter(({ id }) => id === "w");
        const takedowns = held.reduce((sum, unit) => sum + (unit.takedowns ?? 0), 0);
        for (const unit of held) for (const place of [me.board, me.bench]) if (place.includes(unit)) place[place.indexOf(unit)] = null;
        for (const { star: old } of held) game.pool.give("w", R.copiesForStar(old));
        game.pool.lend("w", R.copiesForStar(star));
        const given: OwnedUnit = { ...(held[0] ?? { uid: 1_000_000, id: "w", items: [] }), star, takedowns };
        // She takes someone's place if the board is full.
        const full = me.board.filter(Boolean).length >= game.teamSize(me);
        me.board[full ? me.board.findIndex(Boolean) : me.board.indexOf(null)] = given;
        if (star === 3) [third, before] = [true, takedowns];
      }
      const w = mine();
      if (w && me.bench.includes(w)) {
        const index = me.bench.indexOf(w);
        const to = me.board.findIndex(Boolean);
        [me.bench[index], me.board[to]] = [me.board[to], w];
      }
    }
    if (third && units().some(({ id }) => isEvolved(id))) return { before, fights };
    const wasCombat = game.phase === "combat";
    game.skipPhase();
    if (third && wasCombat) fights++;
  }
  return { before, fights: null };
}

function run<T extends Done>(jobs: Job[], changes: Change[]): Promise<T[]> {
  const results: T[] = [];
  let next = 0;
  return Promise.all(
    Array.from({ length: Math.min(WORKERS, jobs.length) }, () => new Promise<void>((resolve, reject) => {
      const worker = new Worker(new URL(import.meta.url), { workerData: changes });
      const give = () => {
        if (next < jobs.length) worker.postMessage([next, jobs[next++]]);
        else void worker.terminate().then(() => resolve());
      };
      worker.on("message", ([index, result]: [number, T]) => {
        results[index] = result;
        give();
      });
      worker.on("error", reject);
      give();
    })),
  ).then(() => results);
}

if (!isMainThread) {
  for (const { id, key, value } of workerData as Change[]) {
    const unit = UNIT_BY_ID.get(id)! as UnitDef;
    unit.skill = { ...unit.skill, numbers: { ...unit.skill.numbers, [key]: value } };
  }
  parentPort!.on("message", ([index, job]: [number, Job]) => {
    parentPort!.postMessage([index, job.kind === "duel" ? duel(job.measure.one, job.measure.rivals, FIGHTS) : play(job.seed)]);
  });
} else if (process.argv.includes("--takedowns")) {
  const turns = await run<Turn>(Array.from({ length: MATCHES }, (_, seed) => ({ kind: "match", seed: seed + 1 })), []);
  const seen = turns.filter(({ before, fights }) => fights !== null || before);
  const late = seen.map(({ fights }) => fights ?? Infinity).sort((a, b) => a - b);
  const early = seen.filter(({ before }) => before >= R.TAKEDOWNS).length;
  const counts = seen.map(({ before }) => before).sort((a, b) => a - b);
  console.log(`${seen.length} of ${MATCHES} matches reached her third star. She had ${counts[counts.length >> 1]} takedowns by then in the middle one, and ${R.TAKEDOWNS} already in ${early}.`);
  console.log(`Fights after it until she turned: ${[0.1, 0.25, 0.5, 0.75, 0.9].map((share) => `${share * 100}% ${late[Math.floor(late.length * share)]}`).join(", ")}. Her player fell first in ${late.filter((fights) => fights === Infinity).length}.`);
} else {
  const args = process.argv.slice(2);
  const changes = args.filter((arg) => arg.includes("=")).map((arg): Change => {
    const [, id, key, value] = /^([\w-]+)\.(\w+)=([\d.]+)$/.exec(arg) ?? [];
    if (!id || !(key in SKILLS[UNIT_BY_ID.get(id)?.skill.code ?? ""]?.numbers)) throw new Error(`Cannot apply ${arg}`);
    return { id, key, value: Number(value) };
  });
  const wanted = args.map((arg) => arg.split(".")[0]);
  const chosen = measures.filter(({ one }) => !wanted.length || wanted.includes(one.id));
  if (!chosen.length) throw new Error(`No hero is called ${wanted.join(" or ")}`);
  const rows = await run<Outcome>(chosen.map((measure) => ({ kind: "duel", measure })), changes);
  chosen.forEach(({ one, against, goal: [low, high] }, index) => {
    const { rate, casts, damage } = rows[index];
    console.log(
      `${rate > high ? "↑" : rate < low ? "↓" : " "} ${one.id.padEnd(17)}${one.star} stars  against ${against.padEnd(15)}` +
        `${rate.toFixed(1).padStart(5)}%  ${casts.toFixed(1)} uses  ${Math.round(damage).toString().padStart(5)} damage`,
    );
  });
}
