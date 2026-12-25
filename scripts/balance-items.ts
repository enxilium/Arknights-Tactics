// Measures how much each relic is worth. Two identical teams of seven two-star
// units fight, and one of them has the relic. Run `npm run balance`, or
// `npm run balance -- scope razor` for only some relics. To try a number without
// editing the list: `npm run balance -- scope.reach=0.05`.
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { Fight, type Entrant } from "../lib/game/combat.ts";
import type { Item } from "../lib/game/items.ts";
import { HOLDER_ROLES, RELICS, type Power, type Relic } from "../lib/game/relics.ts";
import { Rng } from "../lib/game/rng.ts";
import { UNITS, type Role } from "../lib/game/set.ts";

const FIGHTS = 3000;
const TARGET = [70, 80];
/** How far below its intended holder an item should be on every other role. */
const GAP = 8;
/** Leaves room for whatever else the computer is doing. */
const WORKERS = Math.max(1, Math.min(8, Math.floor(availableParallelism() * 0.6)));
/** What relics that depend on the match are measured with. */
const GOLD = 30;
const DEFEATS = 10;

const GROUPS: Record<string, Role[]> = {
  tank: ["tank"],
  fighter: ["fighter", "assassin"],
  marksman: ["marksman"],
  caster: ["caster"],
  healer: ["healer", "support"],
};

const items = (relics: Relic[]): Item[] =>
  relics.map((relic, uid) => ({ uid, parts: [...relic.parts], defeats: DEFEATS }));

/** Win rate of the team whose first unit holds the relics, and its defeats. */
function measure(relics: Relic[], roles: Role[], fights = FIGHTS) {
  const rng = new Rng(5);
  const holders = UNITS.filter((unit) => roles.includes(unit.role));
  let wins = 0;
  let decided = 0;
  let defeats = 0;
  for (let seed = 0; seed < fights; seed++) {
    const holder = holders[seed % holders.length];
    const team = [holder, ...rng.shuffle(UNITS.filter((unit) => unit !== holder)).slice(0, 6)];
    const front = rng.shuffle([0, 1, 2, 3, 4, 5, 6]);
    const back = rng.shuffle([21, 22, 23, 24, 25, 26, 27]);
    const tiles = team.map((unit) => (unit.range > 1 ? back : front).pop()!);
    const entrants = (armed: boolean): Entrant[] =>
      team.map((unit, index) => ({
        uid: index,
        defId: unit.id,
        star: 2,
        tile: tiles[index],
        items: armed && index === 0 ? items(relics) : [],
        gold: GOLD,
      }));
    const side = seed % 2;
    const fight = new Fight(entrants(side === 0), entrants(side === 1), seed);
    const { winner } = fight.finish();
    defeats += fight.fighters[side === 0 ? 0 : 7].defeats;
    if (winner === null) continue;
    decided++;
    if (winner === side) wins++;
  }
  return { rate: (100 * wins) / decided, defeats: defeats / fights };
}

type Job = { relic: string; copies: number; roles: Role[] };
type Result = ReturnType<typeof measure>;

const byId = (id: string): Relic => {
  const found = RELICS.find((relic) => relic.id === id);
  if (!found) throw new Error(`No relic is called ${id}`);
  return found;
};

/** Applies trial numbers such as `scope.reach=0.05`. */
function override(changes: string[]): void {
  for (const change of changes) {
    const [, id, key, value] = /^(\w+)\.(\w+)=([\d.]+)$/.exec(change) ?? [];
    if (!id || !(key in byId(id).power)) throw new Error(`Cannot apply ${change}`);
    byId(id).power[key as keyof Power] = Number(value);
  }
}

function runAll(jobs: Job[], changes: string[]): Promise<Result[]> {
  const results: Result[] = [];
  let next = 0;
  let finished = 0;
  return new Promise((resolve, reject) => {
    for (let index = 0; index < Math.min(WORKERS, jobs.length); index++) {
      const worker = new Worker(new URL(import.meta.url), { workerData: changes });
      let current = next++;
      worker.on("error", reject);
      worker.on("message", (result: Result) => {
        results[current] = result;
        if (++finished === jobs.length) resolve(results);
        if (next >= jobs.length) return void worker.terminate();
        current = next++;
        worker.postMessage(jobs[current]);
      });
      worker.postMessage(jobs[current]);
    }
  });
}

async function report(): Promise<void> {
  const args = process.argv.slice(2);
  const changes = args.filter((arg) => arg.includes("="));
  override(changes);
  const wanted = new Set(args.map((arg) => arg.split(".")[0]));
  wanted.forEach(byId);
  const relics = RELICS.filter((relic) => !wanted.size || wanted.has(relic.id));
  const jobs = relics.flatMap(({ id, holder }) => [
    ...[1, 2, 3].map((copies): Job => ({ relic: id, copies, roles: HOLDER_ROLES[holder] })),
    ...Object.values(GROUPS).map((roles): Job => ({ relic: id, copies: 1, roles })),
  ]);
  const results = await runAll(jobs, changes);
  const width = 3 + Object.keys(GROUPS).length;
  const show = (value: number) => +value.toFixed(1);
  console.table(
    Object.fromEntries(
      relics.map((relic, index) => {
        const [one, two, three, ...groups] = results.slice(index * width, (index + 1) * width);
        const roles = HOLDER_ROLES[relic.holder];
        const rates = Object.entries(GROUPS).map(([name, group], at) => ({ name, group, rate: groups[at].rate }));
        const others = rates.filter(({ group }) => !group.some((role) => roles.includes(role)));
        const rival = others.reduce((best, entry) => (entry.rate > best.rate ? entry : best));
        const notes = [
          one.rate < TARGET[0] ? "weak" : one.rate > TARGET[1] ? "strong" : "",
          one.rate - rival.rate < GAP ? `also ${rival.name}` : "",
        ].filter(Boolean);
        return [
          relic.id,
          {
            for: relic.holder,
            one: show(one.rate),
            two: show(two.rate),
            three: show(three.rate),
            ...Object.fromEntries(rates.map(({ name, rate }) => [name, show(rate)])),
            defeats: +one.defeats.toFixed(2),
            note: notes.join(", "),
          },
        ];
      }),
    ),
  );
}

if (isMainThread) await report();
else {
  override(workerData as string[]);
  parentPort!.on("message", ({ relic, copies, roles }: Job) =>
    parentPort!.postMessage(measure(Array(copies).fill(byId(relic)), roles)),
  );
}
