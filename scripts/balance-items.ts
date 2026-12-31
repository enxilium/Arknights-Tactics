// Measures how much each module is worth. Two identical teams of seven two-star units fight, and one of them has the
// module. Run `npm run balance` for Mark II and `npm run balance -- three` for Mark III. A Mark III is measured against
// the Mark II and the loose Mark I it is made of, on the same unit of the other team. `npm run balance -- twin-blades
// skimmer` measures only some. To try a number without editing the list: `npm run balance -- twin-blades.attack=0.3`.
// `npm run balance -- jobs` lists the best modules for each job that has units instead, for RECOMMENDED in
// lib/game/modules.ts, or `npm run balance -- jobs arts-fighter` for only some.
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { Fight, type Entrant } from "../lib/game/combat.ts";
import { COLS } from "../lib/game/hex.ts";
import { partsOf, type Item } from "../lib/game/items.ts";
import { HOLDER_ROLES, MARK_THREE, MARK_TWO, moduleById, MODULES, type Module } from "../lib/game/modules.ts";
import { Rng } from "../lib/game/rng.ts";
import { ALL_UNITS, formsOf, JOBS, rowOf, type Job as UnitJob, type Role, type UnitDef } from "../lib/game/set.ts";

/** Whoever can stand in a fight. A unit with forms always takes one first. */
// Heroes and Wiš'adel have a measure of their own: `npm run balance:heroes`.
const UNITS = ALL_UNITS.filter(({ id, takenBy }) => !takenBy && !formsOf(id).length);
/** Heroes stand in only where nobody else suits, as for a job that only they have. */
const suiting = (suited: (unit: UnitDef) => boolean): UnitDef[] => {
  const units = UNITS.filter(suited);
  return units.length ? units : ALL_UNITS.filter((unit) => unit.takenBy && suited(unit));
};
const FIGHTS = 3000;
const TARGET = { 2: [70, 80], 3: [65, 70] };
/** How far below its intended holder an item should be on every other role. */
const GAP = 8;
/** Leaves room for whatever else the computer is doing. */
const WORKERS = Math.max(1, Math.min(8, Math.floor(availableParallelism() * 0.6)));
const GROUPS: Record<string, Role[]> = {
  tank: ["tank"],
  fighter: ["fighter", "assassin"],
  marksman: ["marksman"],
  caster: ["caster"],
  healer: ["healer", "support"],
};

/** The Mark II and the loose Mark I that a Mark III can be made of: 12 ways, one for each seed in turn. */
function route({ parts }: Module, seed: number): Item[] {
  const three = parts.filter((_, index) => index !== seed % 4);
  const loose = Math.floor(seed / 4) % 3;
  const [a, b] = three.filter((_, index) => index !== loose);
  return [{ uid: 0, parts: [a, b] }, { uid: 1, parts: [three[loose]] }];
}

/** Win rate of the team whose first unit holds the modules, and its defeats. */
function measure(modules: Module[], suited: (unit: UnitDef) => boolean, fights = FIGHTS) {
  const rng = new Rng(5);
  const holders = suiting(suited);
  const worn = modules.map((one, uid): Item => ({ uid, parts: partsOf(one) }));
  let wins = 0;
  let decided = 0;
  let defeats = 0;
  for (let seed = 0; seed < fights; seed++) {
    const holder = holders[seed % holders.length];
    const team = [holder, ...rng.shuffle(UNITS.filter((unit) => unit !== holder)).slice(0, 6)];
    const rows = [0, 1, 2, 3].map((row) => rng.shuffle([0, 1, 2, 3, 4, 5, 6].map((column) => row * COLS + column)));
    const tiles = team.map((unit) => rows[rowOf(unit)].pop()!);
    const entrants = (armed: boolean): Entrant[] =>
      team.map((unit, index) => ({
        uid: index,
        defId: unit.id,
        star: 2,
        tile: tiles[index],
        // What it is made of goes round once for each time all holders do.
        items: index ? [] : armed ? worn : modules[0].tier === 3 ? route(modules[0], Math.floor(seed / holders.length)) : [],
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

type Job = { id: string; copies: number; roles?: Role[]; job?: UnitJob };
type Result = ReturnType<typeof measure>;

/** Applies trial numbers such as `siege-breaker.more=0.15`. */
function override(changes: string[]): void {
  for (const change of changes) {
    const [, id, key, value] = /^([\w-]+)\.(\w+)=([\d.]+)$/.exec(change) ?? [];
    const { power, numbers } = moduleById(id);
    const list = (key in power ? power : numbers) as Record<string, number>;
    if (!(key in list)) throw new Error(`Cannot apply ${change}`);
    list[key] = Number(value);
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

/** Whether a module is meant for most units of a job. Healers and supports make use of what casters do. */
function meantFor({ holder }: Module, job: UnitJob): boolean {
  const roles = HOLDER_ROLES[holder];
  const units = suiting((unit) => unit.job === job);
  const served = units.filter(({ role }) => roles.includes(role) || (roles.includes("caster") && (role === "healer" || role === "support")));
  return served.length * 2 > units.length;
}

/** The modules that win most on units of each job, of those meant for them. */
async function recommend(wanted: string[]): Promise<void> {
  const names = (Object.keys(JOBS) as UnitJob[]).filter((job) => (!wanted.length || wanted.includes(job)) && ALL_UNITS.some((unit) => unit.job === job));
  const pairs = names.flatMap((job) => MODULES.filter((one) => meantFor(one, job)).map(({ id, tier }) => ({ job, id, tier })));
  const results = await runAll(pairs.map(({ job, id }): Job => ({ id, copies: 1, job })), []);
  for (const name of names) {
    const best = (wantedTier: number, many: number) =>
      pairs.flatMap(({ job, id, tier }, index) => (job === name && tier === wantedTier ? [{ id, rate: results[index].rate }] : []))
        .sort((a, b) => b.rate - a.rate).slice(0, many).map(({ id, rate }) => `${id} ${rate.toFixed(1)}`).join(", ");
    console.log(`${name.padEnd(18)} ${best(2, 7)}\n${" ".repeat(18)} ${best(3, 5)}`);
  }
}

async function report(): Promise<void> {
  const args = process.argv.slice(2);
  if (args[0] === "jobs") return recommend(args.slice(1));
  const list = args[0] === "three" ? MARK_THREE : MARK_TWO;
  if (list === MARK_THREE) args.shift();
  const changes = args.filter((arg) => arg.includes("="));
  override(changes);
  const wanted = new Set(args.map((arg) => arg.split(".")[0]));
  const modules = wanted.size ? [...wanted].map(moduleById) : list;
  const jobs = modules.flatMap(({ id, holder }) => [
    ...[1, 2, 3].map((copies): Job => ({ id, copies, roles: HOLDER_ROLES[holder] })),
    ...Object.values(GROUPS).map((roles): Job => ({ id, copies: 1, roles })),
  ]);
  const results = await runAll(jobs, changes);
  const width = 3 + Object.keys(GROUPS).length;
  const show = (value: number) => +value.toFixed(1);
  console.table(
    Object.fromEntries(
      modules.map((entry, index) => {
        const [one, two, three, ...groups] = results.slice(index * width, (index + 1) * width);
        const roles = HOLDER_ROLES[entry.holder];
        const rates = Object.entries(GROUPS).map(([name, group], at) => ({ name, group, rate: groups[at].rate }));
        const others = rates.filter(({ group }) => !group.some((role) => roles.includes(role)));
        const rival = others.reduce((best, entry) => (entry.rate > best.rate ? entry : best));
        const notes = [
          one.rate < TARGET[entry.tier][0] ? "weak" : one.rate > TARGET[entry.tier][1] ? "strong" : "",
          one.rate - rival.rate < GAP ? `also ${rival.name}` : "",
        ].filter(Boolean);
        return [
          entry.id,
          {
            for: entry.holder,
            one: show(one.rate),
            ...(entry.tier === 2 ? { two: show(two.rate), three: show(three.rate) } : {}),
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
  parentPort!.on("message", ({ id, copies, roles, job }: Job) =>
    parentPort!.postMessage(measure(Array(copies).fill(moduleById(id)), (unit) => (job ? unit.job === job : roles!.includes(unit.role)))),
  );
}
