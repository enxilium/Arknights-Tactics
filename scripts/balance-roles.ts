// Measures how often units of each role fall before they ever use their ability, and how long fights last:
// what the SP rules in lib/game/roles.ts are set by. Run `npm run balance:roles`.
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { Fight, type Entrant } from "../lib/game/combat.ts";
import { COLS } from "../lib/game/hex.ts";
import { Rng } from "../lib/game/rng.ts";
import { kindOf, type Kind } from "../lib/game/roles.ts";
import { baseOf, rowOf, unitDef } from "../lib/game/set.ts";
import { UNITS } from "./duel.ts";

const FIGHTS = 3000;
const TEAM = 7;
/** At most this share of a role may never use its ability, in percent, and fights should last this long on average, in seconds. */
const NEVER = 10;
const LENGTH = [15, 25];
/** Leaves room for whatever else the computer is doing. */
const WORKERS = Math.max(1, Math.min(8, Math.floor(availableParallelism() * 0.6)));

type Count = { units: number; never: number; casts: number };
type Part = { time: number; kinds: Partial<Record<Kind, Count>>; ids: Record<string, Count> };

/** Two random teams of two-star units without items, everyone in its own row, in every `WORKERS`th fight. */
function measure(first: number): Part {
  const part: Part = { time: 0, kinds: {}, ids: {} };
  for (let seed = first; seed < FIGHTS; seed += WORKERS) {
    const rng = new Rng(seed + 1);
    const team = (): Entrant[] => {
      const picked: string[] = [];
      for (const { id } of rng.shuffle(UNITS)) if (picked.length < TEAM && !picked.some((other) => baseOf(other) === baseOf(id))) picked.push(id);
      const rows = [0, 1, 2, 3].map((row) => rng.shuffle([0, 1, 2, 3, 4, 5, 6].map((column) => row * COLS + column)));
      return picked.map((defId, uid) => ({ uid, defId, star: 2, items: [], gold: 30, tile: rows[rowOf(unitDef(defId))].pop()! }));
    };
    const fight = new Fight(team(), team(), seed);
    fight.finish();
    part.time += fight.time;
    for (const { npc, maxSp, defId, casts } of fight.fighters) {
      if (npc || !maxSp) continue;
      const kind = kindOf(unitDef(defId).job);
      for (const count of [(part.kinds[kind] ??= { units: 0, never: 0, casts: 0 }), (part.ids[defId] ??= { units: 0, never: 0, casts: 0 })]) {
        count.units++;
        count.casts += casts;
        if (!casts) count.never++;
      }
    }
  }
  return part;
}

if (isMainThread) {
  const parts = await Promise.all(Array.from({ length: WORKERS }, (_, index) => new Promise<Part>((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: index });
    worker.once("message", resolve);
    worker.once("error", reject);
  })));
  const sum = (rows: Record<string, Count>[]) => {
    const all: Record<string, Count> = {};
    for (const [key, { units, never, casts }] of rows.flatMap((row) => Object.entries(row))) {
      const count = (all[key] ??= { units: 0, never: 0, casts: 0 });
      count.units += units;
      count.never += never;
      count.casts += casts;
    }
    return Object.entries(all).map(([key, { units, never, casts }]) => ({ key, never: (100 * never) / units, casts: casts / units })).sort((a, b) => b.never - a.never);
  };
  for (const { key, never, casts } of sum(parts.map(({ kinds }) => kinds)))
    console.log(`${never > NEVER ? "↑" : " "} ${key.padEnd(10)}${never.toFixed(1).padStart(5)}% never use their ability  ${casts.toFixed(1)} uses`);
  const time = parts.reduce((total, part) => total + part.time, 0) / FIGHTS;
  console.log(`${time < LENGTH[0] ? "↓" : time > LENGTH[1] ? "↑" : " "} fights last ${time.toFixed(1)} seconds`);
  const rare = sum(parts.map(({ ids }) => ids)).filter(({ never }) => never > 2 * NEVER);
  if (rare.length) console.log(`  most often never: ${rare.map(({ key, never }) => `${key} ${never.toFixed(0)}%`).join(", ")}`);
} else parentPort!.postMessage(measure(workerData as number));
