// Measures how strong each unit is for its cost. Two teams of six differ in one unit:
// the one being measured, against another of the same cost. An even unit wins half.
// Run `npm run balance:units`, or `npm run balance:units -- chen w` for only some. To try
// a number without saving it: `npm run balance:units -- chen.damage=90`. Add `--picks` to
// measure every skill a character could be given, each in place of the one in the set.
// There, `chen:sheathed.damage=90` names a number of one of them.
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { CHOICES, choicesOf } from "../lib/game/choices.ts";
import { baseOf, UNIT_BY_ID, type UnitDef } from "../lib/game/set.ts";
import { SKILLS } from "../lib/game/skills.ts";
import { clipsOf } from "../lib/set-file.ts";
import { duel, UNITS } from "./duel.ts";

// Heroes and Wiš'adel have a measure of their own: `npm run balance:heroes`.
const FIGHTS = 1600;
/** Beyond these, a unit is worth another look. */
const EVEN = [42, 58];
/** Leaves room for whatever else the computer is doing. */
const WORKERS = Math.max(1, Math.min(8, Math.floor(availableParallelism() * 0.6)));

/** `code` is the skill it is measured with, or none for its own. */
type Job = { id: string; code?: string };
type Change = Job & { key: string; value: number };
type Row = Job & { rate: number; casts: number; damage: number };

/** Gives a unit one of its other skills, with the numbers that skill starts with. */
function give({ id, code }: Job, changes: Change[]): void {
  const unit = UNIT_BY_ID.get(id)! as UnitDef;
  if (code) {
    const { name, clips, numbers } = choicesOf(unit, clipsOf(id) ?? []).find((one) => one.code === code)!;
    unit.skill = { code, name, numbers, clips };
  }
  const mine = changes.filter((change) => change.id === id && change.code === code);
  unit.skill = { ...unit.skill, numbers: { ...unit.skill.numbers, ...Object.fromEntries(mine.map(({ key, value }) => [key, value])) } };
}

function measure(job: Job): Row {
  const { id } = job;
  const unit = UNIT_BY_ID.get(id)!;
  const peers = UNITS.filter((other) => other.cost === unit.cost && baseOf(other.id) !== baseOf(id));
  return { ...job, ...duel({ id, star: 2 }, peers.map((peer) => ({ id: peer.id, star: 2 })), FIGHTS) };
}

if (isMainThread) {
  const args = process.argv.slice(2).filter((arg) => arg !== "--picks");
  const picks = args.length < process.argv.length - 2;
  const jobOf = (text: string): Job => {
    const [id, code] = text.split(":");
    if (!UNIT_BY_ID.has(id)) throw new Error(`No unit is called ${id}`);
    if (code && !CHOICES[id]?.some((one) => one.code === code)) throw new Error(`${id} has no skill called ${code}`);
    return code ? { id, code } : { id };
  };
  const changes = args.filter((arg) => arg.includes("=")).map((arg): Change => {
    const [, who, key, value] = /^([\w:-]+)\.(\w+)=([\d.]+)$/.exec(arg) ?? [];
    const job = jobOf(who ?? arg);
    if (!key || !(key in SKILLS[job.code ?? UNIT_BY_ID.get(job.id)!.skill.code].numbers)) throw new Error(`Cannot apply ${arg}`);
    return { ...job, key, value: Number(value) };
  });
  const named = [...args.filter((arg) => !arg.includes("=")).map(jobOf), ...changes.map(({ id, code }): Job => (code ? { id, code } : { id }))];
  const same = (a: Job, b: Job) => a.id === b.id && a.code === b.code;
  const wanted = named.filter((job, index) => named.findIndex((other) => same(job, other)) === index);
  const queue = (wanted.length ? wanted : UNITS.map(({ id }): Job => ({ id }))).flatMap((job): Job[] =>
    picks && !job.code ? (CHOICES[job.id] ?? []).map(({ code }) => ({ id: job.id, code })) : [job]);
  const rows: Row[] = [];
  await Promise.all(
    Array.from({ length: Math.min(WORKERS, queue.length) }, () => new Promise<void>((resolve, reject) => {
      const worker = new Worker(new URL(import.meta.url), { workerData: changes });
      const next = () => {
        const job = queue.shift();
        if (job) worker.postMessage(job);
        else void worker.terminate().then(() => resolve());
      };
      worker.on("message", (row: Row) => {
        rows.push(row);
        next();
      });
      worker.on("error", reject);
      next();
    })),
  );
  for (const cost of [1, 2, 3, 4, 5]) {
    const tier = rows.filter((row) => UNIT_BY_ID.get(row.id)!.cost === cost).sort((a, b) => b.rate - a.rate);
    if (tier.length) console.log(`\nCost ${cost}`);
    for (const { id, code, rate, casts, damage } of tier)
      console.log(
        `  ${rate > EVEN[1] ? "↑" : rate < EVEN[0] ? "↓" : " "} ${(code ? `${id}:${code}` : id).padEnd(picks || code ? 29 : 13)}${UNIT_BY_ID.get(id)!.role.padEnd(10)}` +
          `${rate.toFixed(1).padStart(5)}%  ${casts.toFixed(1)} uses  ${Math.round(damage).toString().padStart(5)} damage`,
      );
  }
} else {
  const own = new Map(UNITS.map((unit) => [unit.id, unit.skill]));
  parentPort!.on("message", (job: Job) => {
    give(job, workerData as Change[]);
    parentPort!.postMessage(measure(job));
    (UNIT_BY_ID.get(job.id)! as UnitDef).skill = own.get(job.id)!;
  });
}
