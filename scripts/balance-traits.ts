// Measures what each trait is worth at every level. A team fights a copy of itself that
// has no use of the trait, but more health and damage. The worth of the trait is how much
// more its rivals need to win half of the fights.
// Run `npm run balance:traits`, or `npm run balance:traits -- yan medic` for only some. To
// try a number without saving it: `npm run balance:traits -- yan.each=5,8,12`.
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { Fight, type Entrant } from "../lib/game/combat.ts";
import { LENT } from "../lib/game/items.ts";
import { FURNACE } from "../lib/game/kazdel.ts";
import { Rng } from "../lib/game/rng.ts";
import { ALL_UNITS, baseOf, formsOf, lineOf, TRAITS, UNIT_BY_ID, unitDef, type TraitDef, type UnitDef } from "../lib/game/set.ts";
import { countsStars } from "../lib/game/traits.ts";

/** Whoever can stand in a fight. A unit with forms always takes one first. */
// Heroes and Wiš'adel have a measure of their own: `npm run balance:heroes`.
const UNITS = ALL_UNITS.filter(({ id, takenBy }) => !takenBy && !formsOf(id).length);
/** No unit twice, whatever form it is in. */
const distinct = (units: UnitDef[]) => units.filter(({ id }, index) => units.findIndex((one) => baseOf(one.id) === baseOf(id)) === index);

const FIGHTS = 360;
const STEPS = 6;
/** Traits are met with about this many units on the board. */
const TEAM = 8;
const MOST = 0.8;
/** The Glory a player has by the time each level of Kazimierz is common: about stages 3, 4 and 5, after collecting from stage 2 on. */
const GLORY = [200, 450, 650];
/** Leaves room for whatever else the computer is doing. */
const WORKERS = Math.max(1, Math.min(8, Math.floor(availableParallelism() * 0.6)));

type Job = { id: string; level: number };
type Change = { id: string; key: string; values: number[] };
type Row = Job & { need: number; worth: number };

/** What an origin lends, on whoever suits it best. */
function lend(trait: TraitDef, level: number, team: Entrant[], rng: Rng): void {
  const lent = LENT.filter((item) => item.trait === trait.id);
  if (!lent.length) return;
  const numbers = (key: string) => trait.numbers?.[key]?.[level - 1] ?? 0;
  const items = trait.id === "abyssal" ? rng.shuffle([...lent]).slice(0, numbers("tools")) : lent.flatMap((item) => Array(item.many ? numbers(item.many) : 1).fill(item) as typeof lent);
  items.forEach((item, index) => {
    const free = team.filter(({ items: held }) => !held.length);
    const suited = free.filter(({ defId }) => (item.roles as string[]).includes(unitDef(defId).role));
    const holder = suited.find(({ defId }) => unitDef(defId).traits.includes(trait.id)) ?? suited[0] ?? free[0];
    holder.items.push({ uid: 9000 + index, parts: [item.id], level });
  });
}

/** Stands the strongest outsider on the Soul Furnace, which no one else is given a place on. */
function feed(team: Entrant[]): void {
  const [best] = team.filter(({ defId }) => !unitDef(defId).traits.includes("kazdel")).sort((a, b) => unitDef(b.defId).cost - unitDef(a.defId).cost);
  if (best) best.tile = FURNACE;
}

function measure({ id, level }: Job): Row {
  const trait = TRAITS.find((one) => one.id === id)!;
  const need = trait.tiers[level - 1];
  const members = UNITS.filter(({ traits }) => traits.includes(id));
  // A trait that counts stars is met with fewer units of more stars.
  const star = countsStars(trait) ? [2, 3].find((one) => Math.ceil(need / one) <= Math.min(distinct(members).length, TEAM)) : 2;
  const wanted = countsStars(trait) ? Math.ceil(need / (star ?? 1)) : need;
  if (!star || distinct(members).length < wanted) return { id, level, need, worth: NaN };
  const others = UNITS.filter(({ traits }) => !traits.includes(id));
  // The rivals are the same units, told apart by name, that never learned the trait.
  for (const unit of UNITS) UNIT_BY_ID.set(`${unit.id}~`, { ...unit, traits: unit.traits.filter((other) => other !== id) });
  const play = (extra: number) => {
    const rng = new Rng(17);
    let [wins, decided] = [0, 0];
    for (let seed = 0; seed < FIGHTS; seed++) {
      const own = distinct(rng.shuffle([...members])).slice(0, wanted);
      const ids = distinct([...own, ...rng.shuffle([...others])]).slice(0, Math.max(wanted, TEAM)).map((unit) => unit.id);
      const front = rng.shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
      const back = rng.shuffle([21, 22, 23, 24, 25, 26, 27, 14, 15, 16, 18, 19]);
      const mine: Entrant[] = [];
      const theirs: Entrant[] = [];
      ids.forEach((defId, uid) => {
        const tile = (lineOf(unitDef(defId)) === "back" ? back : front).pop()!;
        mine.push({ uid, defId, star, items: [], tile });
        theirs.push({ uid, defId: `${defId}~`, star, items: [], tile });
      });
      if (trait.code === "kazimierz") for (const one of mine) one.glory = GLORY[level - 1];
      lend(trait, level, mine, rng);
      if (id === "kazdel") feed(mine);
      const side = seed % 2;
      const fight = new Fight(side ? theirs : mine, side ? mine : theirs, seed);
      for (const rival of fight.fighters.filter((one) => one.side !== side)) {
        rival.hp = rival.maxHp = rival.maxHp * (1 + extra);
        rival.amp += extra;
      }
      const { winner } = fight.finish();
      if (winner === null) continue;
      decided++;
      if (winner === side) wins++;
    }
    return wins / decided;
  };
  let [low, high] = [0, MOST];
  for (let step = 0; step < STEPS; step++) {
    const middle = (low + high) / 2;
    if (play(middle) > 0.5) low = middle;
    else high = middle;
  }
  return { id, level, need, worth: (low + high) / 2 };
}

if (isMainThread) {
  const args = process.argv.slice(2);
  const changes = args.filter((arg) => arg.includes("=")).map((arg): Change => {
    const [, id, key, values] = /^(\w+)\.(\w+)=([\d.,]+)$/.exec(arg) ?? [];
    const trait = TRAITS.find((one) => one.id === id);
    const list = values?.split(",").map(Number) ?? [];
    if (!trait || list.length !== trait.tiers.length) throw new Error(`Cannot apply ${arg}`);
    return { id, key, values: list };
  });
  const named = new Set([...args.filter((arg) => !arg.includes("=")), ...changes.map(({ id }) => id)]);
  for (const id of named) if (!TRAITS.some((trait) => trait.id === id)) throw new Error(`No trait is called ${id}`);
  const queue = TRAITS.filter(({ id }) => !named.size || named.has(id)).flatMap(({ id, tiers }) => tiers.map((_, index): Job => ({ id, level: index + 1 })));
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
  for (const { id, kind, tiers } of TRAITS) {
    const mine = rows.filter((row) => row.id === id).sort((a, b) => a.level - b.level);
    if (!mine.length) continue;
    const cells = mine.map(({ need, worth }) => `${String(need).padStart(2)}: ${Number.isNaN(worth) ? "too few units" : worth > MOST - 0.02 ? `over ${MOST * 100}%` : `${(100 * worth).toFixed(0).padStart(3)}%`}`.padEnd(tiers.length > 4 ? 14 : 16));
    console.log(`${id.padEnd(12)}${kind.padEnd(8)}${cells.join("")}`);
  }
} else {
  for (const { id, key, values } of workerData as Change[]) {
    const trait = TRAITS.find((one) => one.id === id)! as { numbers?: Record<string, readonly number[]> };
    trait.numbers = { ...trait.numbers, [key]: values };
  }
  parentPort!.on("message", (job: Job) => parentPort!.postMessage(measure(job)));
}
