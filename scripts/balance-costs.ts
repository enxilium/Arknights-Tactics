// Shows how units of every cost and star compare. Each takes one place in a random team of six and meets all 2-star
// units in turn, without modules and with three. It only reports: a cheap unit that stands out may just be the meta.
// Run `npm run balance:costs`, or `npm run balance:costs -- jaye crownslayer` for only some.
// `npm run balance:costs -- --boards` has whole boards meet instead: rerolls, fast 8 and level 9.
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker } from "node:worker_threads";
import { Fight, type Entrant } from "../lib/game/combat.ts";
import { COLS } from "../lib/game/hex.ts";
import { Rng } from "../lib/game/rng.ts";
import { ALL_UNITS, baseOf, formsOf, rowOf, UNIT_BY_ID, type UnitDef } from "../lib/game/set.ts";
import { backingOf, bestModules, duel, UNITS } from "./duel.ts";

const FIGHTS = 740;
const BOARD_FIGHTS = 1500;
/** How far from the middle of its cost a unit is marked. */
const APART = 12;
/** Leaves room for whatever else the computer is doing. */
const WORKERS = Math.max(1, Math.min(12, Math.floor(availableParallelism() * 0.6)));

const isTank = ({ role }: UnitDef) => role === "tank";
const isCarry = ({ role }: UnitDef) => !["tank", "healer", "support"].includes(role);
const anyone = () => true;

type Part = { costs: number[]; star: number; who: ((unit: UnitDef) => boolean)[] };
const core = (cost: number, star: number): Part => ({ costs: [cost], star, who: [isCarry, isCarry, isTank] });
const rest: Part = { costs: [1, 2, 3], star: 2, who: [isTank, anyone, anyone] };
const reroll = (cost: number): Part[] => [core(cost, 3), { costs: [4], star: 2, who: [anyone, anyone] }, rest];
/** Eight units each, and nine at level 9. Two carries and a tank have three modules each, the first in the list. */
const BOARDS: Record<string, Part[]> = {
  "1-cost reroll": reroll(1),
  "2-cost reroll": reroll(2),
  "3-cost reroll": reroll(3),
  "fast 8": [core(4, 2), { costs: [4], star: 2, who: [anyone] }, { costs: [5], star: 1, who: [anyone] }, rest],
  "level 9": [{ costs: [5], star: 2, who: [isCarry, anyone] }, { costs: [4], star: 2, who: [isCarry, isTank, anyone] }, { costs: [5], star: 1, who: [anyone] }, rest],
};
const NAMES = Object.keys(BOARDS);

function build(parts: Part[], rng: Rng): Entrant[] {
  const picked: { unit: UnitDef; star: number }[] = [];
  for (const { costs, star, who } of parts) for (const suits of who) {
    const free = (one: UnitDef) => !picked.some(({ unit }) => baseOf(unit.id) === baseOf(one.id));
    picked.push({ unit: rng.pick(UNITS.filter((one) => costs.includes(one.cost) && suits(one) && free(one))), star });
  }
  const holders = [...picked.filter(({ unit }) => isCarry(unit)).slice(0, 2), ...picked.filter(({ unit }) => isTank(unit)).slice(0, 1)];
  const rows = [0, 1, 2, 3].map((row) => rng.shuffle(Array.from({ length: COLS }, (_, column) => row * COLS + column)));
  return picked.map((one, uid) => {
    let row = rowOf(one.unit);
    while (!rows[row].length) row = (row + 1) % rows.length;
    return { uid, defId: one.unit.id, star: one.star, items: holders.includes(one) ? bestModules(one.unit.id) : [], gold: 30, tile: rows[row].pop()! };
  });
}

function meet(one: string, other: string): number {
  const rng = new Rng(7);
  let [wins, decided] = [0, 0];
  for (let seed = 0; seed < BOARD_FIGHTS; seed++) {
    const teams = [build(BOARDS[one], rng), build(BOARDS[other], rng)];
    const side = seed % 2;
    const [home, away] = side ? [teams[1], teams[0]] : teams;
    const { winner } = new Fight(home, away, seed, 1, [backingOf(home), backingOf(away)]).finish();
    if (winner === null) continue;
    decided++;
    if (winner === side) wins++;
  }
  return (100 * wins) / decided;
}

type Job = { id: string; star: number; geared: boolean } | { one: string; other: string };

function run(jobs: Job[]): Promise<number[]> {
  const results: number[] = [];
  let next = 0;
  return Promise.all(
    Array.from({ length: Math.min(WORKERS, jobs.length) }, () => new Promise<void>((resolve, reject) => {
      const worker = new Worker(new URL(import.meta.url));
      const give = () => {
        if (next < jobs.length) worker.postMessage([next, jobs[next++]]);
        else void worker.terminate().then(() => resolve());
      };
      worker.on("message", ([index, rate]: [number, number]) => {
        results[index] = rate;
        give();
      });
      worker.on("error", reject);
      give();
    })),
  ).then(() => results);
}

const middle = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return (sorted[(sorted.length - 1) >> 1] + sorted[sorted.length >> 1]) / 2;
};

if (!isMainThread) {
  parentPort!.on("message", ([index, job]: [number, Job]) => {
    if ("one" in job) return parentPort!.postMessage([index, meet(job.one, job.other)]);
    const rivals = UNITS.filter(({ id }) => baseOf(id) !== baseOf(job.id)).map(({ id }) => ({ id, star: 2 }));
    parentPort!.postMessage([index, duel(job, rivals, FIGHTS, job.geared).rate]);
  });
} else if (process.argv.includes("--boards")) {
  const pairs = NAMES.flatMap((one, index) => NAMES.slice(index + 1).map((other) => ({ one, other })));
  const rates = await run(pairs);
  const rate = (one: string, other: string) => {
    const [ahead, behind] = [pairs.findIndex((pair) => pair.one === one && pair.other === other), pairs.findIndex((pair) => pair.one === other && pair.other === one)];
    return ahead >= 0 ? `${rates[ahead].toFixed(0)}%` : behind >= 0 ? `${(100 - rates[behind]).toFixed(0)}%` : "–";
  };
  console.log(`How often each row beats each column\n${"".padEnd(15)}${NAMES.map((name) => name.padStart(15)).join("")}`);
  for (const one of NAMES) console.log(`${one.padEnd(15)}${NAMES.map((other) => rate(one, other).padStart(15)).join("")}`);
} else {
  const wanted = process.argv.slice(2);
  for (const id of wanted) if (!UNIT_BY_ID.has(id)) throw new Error(`No unit is called ${id}`);
  const units = ALL_UNITS.filter(({ id, takenBy }) => (takenBy || !formsOf(id).length) && (!wanted.length || wanted.includes(id)));
  // The dearest at three stars end the fight, so there is nothing to compare.
  const jobs = units.flatMap(({ id, cost }) => (cost < 4 ? [1, 2, 3] : [1, 2]).flatMap((star) => [false, true].map((geared) => ({ id, star, geared }))));
  const rates = await run(jobs);
  const rate = (id: string, star: number, geared: boolean) => rates[jobs.findIndex((job) => job.id === id && job.star === star && job.geared === geared)];
  console.log("Wins against all 2-star units, without modules and with three\n↑ and ↓ are far from the middle of the cost, * takes the place of another unit");
  for (const cost of [1, 2, 3, 4, 5]) {
    const tier = units.filter((unit) => unit.cost === cost);
    if (!tier.length) continue;
    const stars = cost < 4 ? [1, 2, 3] : [1, 2];
    const columns = stars.flatMap((star) => [false, true].map((geared) => ({ star, geared })));
    const usual = columns.map(({ star, geared }) => middle(tier.filter(({ takenBy }) => !takenBy || tier.every((one) => one.takenBy)).map(({ id }) => rate(id, star, geared))));
    const line = (name: string, cells: string[]) => console.log(`  ${name.padEnd(28)}${cells.map((cell) => cell.padStart(9)).join("")}`);
    console.log(`\nCost ${cost}`);
    line("", stars.flatMap((star) => [`${star} star`, "geared"]));
    line("middle", usual.map((value) => `${value.toFixed(0)} `));
    const strength = ({ id }: UnitDef) => rate(id, 2, false) + rate(id, 2, true);
    for (const unit of tier.sort((a, b) => strength(b) - strength(a)))
      line(`${unit.id}${unit.takenBy ? "*" : ""} (${unit.job})`, columns.map(({ star, geared }, index) => {
        const value = rate(unit.id, star, geared);
        return `${value.toFixed(0)}${tier.length > 3 && value > usual[index] + APART ? "↑" : tier.length > 3 && value < usual[index] - APART ? "↓" : " "}`;
      }));
  }
}
