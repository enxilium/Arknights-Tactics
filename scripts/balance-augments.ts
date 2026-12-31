// Measures what each combat augment is worth. A team fights a copy of itself that lacks the
// augment, but has more health and damage. The worth of the augment is how much more its
// rivals need to win half of the fights. Each is measured on teams that suit it, and if it
// depends on the team, on some that do not.
// Run `npm run balance:augments`, or `npm run balance:augments -- colossus` for only some. To
// try a number without saving it: `npm run balance:augments -- colossus.health=18`.
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { ALONE } from "../lib/game/augments/fight.ts";
import { augment, AUGMENTS } from "../lib/game/augments/list.ts";
import { Fight, type Entrant } from "../lib/game/combat.ts";
import { COLS } from "../lib/game/hex.ts";
import { emblemParts, EMBLEM_TRAITS, LENT, partsOf, type Item } from "../lib/game/items.ts";
import { HOLDER_ROLES, MARK_TWO } from "../lib/game/modules.ts";
import { Rng } from "../lib/game/rng.ts";
import { ALL_UNITS, baseOf, formsOf, lineOf, TRAITS, unitDef, type UnitDef } from "../lib/game/set.ts";
import { activeTrait, countTraits } from "../lib/game/traits.ts";

// Heroes and Wiš'adel have a measure of their own: `npm run balance:heroes`.
const UNITS = ALL_UNITS.filter(({ id, takenBy }) => !takenBy && !formsOf(id).length);
const distinct = (units: UnitDef[]) => units.filter(({ id }, index) => units.findIndex((one) => baseOf(one.id) === baseOf(id)) === index);
const FIGHTS = 1200;
const STEPS = 7;
const TEAM = 8;
const MOST = 0.64;
/** Units with items, and modules on each. */
const HOLDERS = 3;
const MODULES_EACH = 2;
const WORKERS = Math.max(1, Math.min(8, Math.floor(availableParallelism() * 0.6)));

/** Units by row, front first. */
type Rows = [number, number, number, number];
type Scene = {
  label: string;
  rows?: Rows;
  units?(rng: Rng): UnitDef[];
  holders?: number;
  emblem?: true;
  /** Side by side, or as far apart as a row allows. */
  close?: boolean;
  lost?: number;
  count?: number;
  /** Units the augment lets its team field besides. */
  more?: number;
  /** Exactly this many units of a trait. */
  crew?: [trait: string, many: number];
  /** Stars of the crew, 2 for everyone else. The augment marks the first of them. */
  stars?: number[];
  /** The number of the trait that says how many of its items it lends. The augment lends one more. */
  lends?: string;
};
type Job = { id: string; scene: number };
type Change = { id: string; key: string; value: number };

const shuffled = (rng: Rng, wanted: (unit: UnitDef) => boolean = () => true) => distinct(rng.shuffle(UNITS.filter(wanted)));
const costing = (rng: Rng, low: number, high: number) => [...shuffled(rng, ({ cost }) => cost <= 2).slice(0, low), ...shuffled(rng, ({ cost }) => cost >= 4).slice(0, high), ...shuffled(rng, ({ cost }) => cost === 3)].slice(0, TEAM);
const firsts = (units: UnitDef[]) => countTraits(units.map(({ id }) => id)).filter(({ def, tier }) => tier === 1 && def.tiers.length > 1).length;
/** A team with many traits at their first breakpoint: the best of several. */
const wide = (rng: Rng) => {
  const tries = Array.from({ length: 150 }, () => shuffled(rng).slice(0, TEAM));
  return tries.reduce((best, one) => (firsts(one) > firsts(best) ? one : best));
};
/** A team built on one trait. */
const deep = (rng: Rng) => {
  const { id } = rng.pick(TRAITS.filter((trait) => distinct(UNITS.filter(({ traits }) => traits.includes(trait.id))).length >= 6));
  return distinct([...shuffled(rng, ({ traits }) => traits.includes(id)).slice(0, 6), ...shuffled(rng)]).slice(0, TEAM);
};

/** A team with some units of a trait, and no more of it. */
const crewed = (rng: Rng, [trait, many]: [string, number]) =>
  distinct([...shuffled(rng, ({ traits }) => traits.includes(trait)).slice(0, many), ...shuffled(rng, ({ traits }) => !traits.includes(trait))]).slice(0, TEAM);
/** Of teams with 4 of Rhodes Island, the one with the most classes. */
const classes = (units: UnitDef[]) => new Set(units.flatMap(({ traits }) => traits.filter((id) => TRAITS.find((one) => one.id === id)?.kind === "class"))).size;
const mixed = (rng: Rng) => Array.from({ length: 40 }, () => crewed(rng, ["rhodes", 4])).reduce((best, one) => (classes(one) > classes(best) ? one : best));

const ANY: Scene[] = [{ label: "any team" }];
const SCENES: Record<string, Scene[]> = {
  "hold-the-gate": [{ label: "4 in front", rows: [4, 0, 1, 3] }, { label: "2 in front", rows: [2, 2, 1, 3] }],
  "twin-gatekeepers": [{ label: "2 in front", rows: [2, 2, 1, 3] }, { label: "3 in front", rows: [3, 1, 1, 3] }],
  "close-ranks": [{ label: "side by side", close: true }, { label: "spread out", close: false }],
  "travelling-light": [{ label: "3 with items" }, { label: "6 with items", holders: 6 }],
  "glass-cannon": [{ label: "4 at the back", rows: [3, 1, 0, 4] }, { label: "1 at the back", rows: [3, 2, 2, 1] }],
  "common-cause": [{ label: "6 of a trait", units: deep }, { label: "any team" }],
  "common-cause-2": [{ label: "6 of a trait", units: deep }, { label: "any team" }],
  "joint-operation": [{ label: "many traits", units: wide }, { label: "6 of a trait", units: deep }],
  "new-colours": [{ label: "emblem and all", emblem: true }],
  "field-generator": [{ label: "6 with items", holders: 6 }, { label: "3 with items" }],
  "field-armament": [{ label: "6 with items", holders: 6 }, { label: "3 with items" }],
  mentors: [{ label: "4 cheap, 4 dear", units: (rng) => costing(rng, 4, 4) }, { label: "1 cheap, 3 dear", units: (rng) => costing(rng, 1, 3) }],
  "behind-the-shieldwall": [{ label: "4 in front", rows: [4, 0, 1, 3] }, { label: "2 in front", rows: [2, 2, 1, 3] }],
  "backs-to-the-wall": [{ label: "50 health lost", lost: 50 }, { label: "20 health lost", lost: 20 }],
  "rising-tempo": [{ label: "after 8 rounds", count: 8 }, { label: "at once" }],
  "extra-dormitory": [{ label: "1 more unit", more: 1 }],
  "all-hands": [{ label: "2 more units", more: 2 }],
  "eternal-flame": [{ label: "6 Kazdel, 8 fights", crew: ["kazdel", 6], count: 8 }, { label: "2 Kazdel, 8 fights", crew: ["kazdel", 2], count: 8 }],
  "landship-crew": [{ label: "4 Rhodes, classes", units: mixed }, { label: "2 Rhodes", crew: ["rhodes", 2] }],
  "family-reunion": [{ label: "8 Sui stars", crew: ["sui", 4], stars: [3, 2, 2, 1] }, { label: "10 Sui stars", crew: ["sui", 5], stars: [3, 2, 2, 2, 1] }],
  "third-halo": [{ label: "4 Laterano", crew: ["laterano", 4], lends: "marks" }, { label: "2 Laterano", crew: ["laterano", 2], lends: "marks" }],
  "field-trial": [{ label: "4 Blacksteel", crew: ["blacksteel", 4] }, { label: "2 Blacksteel", crew: ["blacksteel", 2] }],
  "made-man": [{ label: "4 Siracusa", crew: ["siracusa", 4], lends: "kingpins" }, { label: "3 Siracusa", crew: ["siracusa", 3], lends: "kingpins" }],
  "deeper-waters": [{ label: "3 Abyssal", crew: ["abyssal", 3], lends: "tools" }, { label: "2 Abyssal", crew: ["abyssal", 2], lends: "tools" }],
};
const scenes = (id: string) => SCENES[id] ?? ANY;
const MEASURED = AUGMENTS.filter(({ kind }) => kind === "combat");

const depth = ({ role, range }: UnitDef) => (role === "tank" ? 0 : range > 1 ? 2 : 1);

/** What the scene's trait lends, on whoever suits it, and one item more for the side with the augment. */
function lend(team: Entrant[], { crew, lends }: Scene, rng: Rng): { uid: number; item: Item } | null {
  if (!crew || !lends) return null;
  const { level, numbers } = activeTrait(team.map(({ defId, star, items }) => ({ id: defId, star, items })), crew[0])!;
  const kinds = rng.shuffle(LENT.filter(({ trait }) => trait === crew[0]));
  const hands = Array.from({ length: numbers[lends] + 1 }, (_, index) => {
    const { id, roles, own } = kinds[index % kinds.length];
    const free = team.filter(({ defId, items }) => items.length < 3 && !items.some(({ parts }) => parts[0] === id) && (!own || unitDef(defId).traits.includes(crew[0])));
    const suited = free.filter(({ defId }) => roles.includes(unitDef(defId).role));
    const { uid, items } = rng.pick(suited.length ? suited : free);
    const item: Item = { uid: 950 + index, parts: [id], level };
    if (index < numbers[lends]) items.push(item);
    return { uid, item };
  });
  return hands.at(-1)!;
}

/** A team of 8 with items on whoever suits them, and whoever comes on top. */
function build(scene: Scene, rng: Rng): { team: Entrant[]; more: Entrant[]; lent: ReturnType<typeof lend> } {
  const melee = 3 + rng.int(3);
  const any = () => [...shuffled(rng, ({ range }) => range === 1).slice(0, melee), ...shuffled(rng, ({ range }) => range > 1).slice(0, TEAM - melee)];
  const drawn = scene.units ? scene.units(rng) : scene.crew ? crewed(rng, scene.crew) : any();
  const stars = new Map(scene.stars?.map((star, index) => [drawn[index].id, star]));
  const units = [...drawn].sort((a, b) => depth(a) - depth(b));
  const near = units.filter(({ range }) => range === 1).length;
  const front = Math.max(2, Math.min(4, near - 1));
  const far = Math.max(1, Math.min(4, TEAM - near));
  const rows = scene.rows ?? [front, Math.max(0, TEAM - front - far) - 1, 1, far].map((many) => Math.max(0, many));
  const tiles = rows.flatMap((many, row) => {
    const columns = scene.close === undefined ? rng.shuffle([0, 1, 2, 3, 4, 5, 6]) : scene.close ? [3, 2, 4, 1, 5, 0, 6] : [0, 6, 3, 1, 5, 2, 4];
    return columns.slice(0, many).map((column) => row * COLS + column);
  });
  const spare = Array.from({ length: 4 * COLS }, (_, tile) => tile).filter((tile) => !tiles.includes(tile));
  const entrant = (unit: UnitDef, uid: number, tile: number): Entrant => ({ uid, defId: unit.id, star: stars.get(unit.id) ?? 2, items: [], tile });
  const team = units.map((unit, uid) => entrant(unit, uid, tiles[uid] ?? spare.pop()!));
  const holders = rng.shuffle(team).slice(0, scene.holders ?? HOLDERS);
  for (const holder of holders) {
    const suited = MARK_TWO.filter((one) => HOLDER_ROLES[one.holder].includes(unitDef(holder.defId).role));
    for (const one of rng.shuffle(suited).slice(0, scene.holders ? 1 : MODULES_EACH)) holder.items.push({ uid: 900 + holder.uid, parts: partsOf(one) });
  }
  const extra = shuffled(rng, ({ id }) => !units.some((unit) => baseOf(unit.id) === baseOf(id))).slice(0, scene.more ?? 0);
  const lent = lend(team, scene, rng);
  return { team, lent, more: extra.map((unit, index) => entrant(unit, 50 + index, lineOf(unit) === "back" ? spare.pop()! : spare.shift()!)) };
}

function measure({ id, scene: index }: Job): number {
  const scene = scenes(id)[index];
  const play = (extra: number) => {
    const rng = new Rng(29);
    let [wins, decided] = [0, 0];
    for (let seed = 0; seed < FIGHTS; seed++) {
      const { team, more, lent } = build(scene, rng);
      const mine = structuredClone([...team, ...more]);
      if (lent) mine.find(({ uid }) => uid === lent.uid)!.items.push(lent.item);
      const marked = scene.stars && mine.find(({ star }) => star === 3);
      if (marked) marked.reunion = augment("family-reunion").numbers.stars;
      if (scene.emblem) {
        const free = mine.find(({ items }) => !items.length)!;
        const open = rng.shuffle(EMBLEM_TRAITS()).filter(({ id: trait }) => !unitDef(free.defId).traits.includes(trait));
        const active = open.find(({ id: trait }) => mine.some(({ defId }) => unitDef(defId).traits.includes(trait))) ?? open[0];
        free.items.push({ uid: 990, parts: emblemParts(active.id) });
      }
      const side = seed % 2;
      const own = { augments: [{ id, count: scene.count ?? 0 }], lost: scene.lost ?? 0 };
      const fight = new Fight(side ? team : mine, side ? mine : team, seed, 1, side ? [ALONE, own] : [own, ALONE]);
      for (const rival of fight.fighters.filter((one) => one.side !== side)) {
        rival.hp = rival.maxHp = rival.maxHp * (1 + extra);
        rival.amp += extra;
      }
      const { winner } = fight.finish();
      if (winner === null) continue;
      decided++;
      if (winner === side) wins++;
      // Four standard errors away from an even fight, more of them would change nothing.
      if (decided >= 100 && Math.abs(wins - decided / 2) > 2 * Math.sqrt(decided)) break;
    }
    return wins / decided;
  };
  let [low, high] = [-0.04, MOST - 0.04];
  for (let step = 0; step < STEPS; step++) {
    const middle = (low + high) / 2;
    if (play(middle) > 0.5) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

if (isMainThread) {
  const args = process.argv.slice(2);
  const changes = args.filter((arg) => arg.includes("=")).map((arg): Change => {
    const [, id, key, value] = /^([\w-]+)\.(\w+)=([\d.]+)$/.exec(arg) ?? [];
    if (!id || !(key in augment(id).numbers)) throw new Error(`Cannot apply ${arg}`);
    return { id, key, value: Number(value) };
  });
  const named = new Set([...args.filter((arg) => !arg.includes("=")), ...changes.map(({ id }) => id)]);
  for (const id of named) if (!MEASURED.some((one) => one.id === id)) throw new Error(`No combat augment is called ${id}`);
  const wanted = MEASURED.filter(({ id }) => !named.size || named.has(id));
  const queue = wanted.flatMap(({ id }) => scenes(id).map((_, scene): Job => ({ id, scene })));
  const worths = new Map<string, number>();
  await Promise.all(
    Array.from({ length: Math.min(WORKERS, queue.length) }, () => new Promise<void>((resolve, reject) => {
      const worker = new Worker(new URL(import.meta.url), { workerData: changes });
      const next = () => {
        const job = queue.shift();
        if (job) worker.postMessage(job);
        else void worker.terminate().then(() => resolve());
      };
      worker.on("message", ({ id, scene, worth }: Job & { worth: number }) => {
        worths.set(`${id}/${scene}`, worth);
        next();
      });
      worker.on("error", reject);
      next();
    })),
  );
  for (const { id, rarity } of wanted) {
    const cells = scenes(id).map(({ label }, scene) => `${label}: ${(100 * worths.get(`${id}/${scene}`)!).toFixed(1)}%`.padEnd(26));
    console.log(`${id.padEnd(24)}${rarity.padEnd(11)}${cells.join("")}`);
  }
} else {
  for (const { id, key, value } of workerData as Change[]) (augment(id).numbers as Record<string, number>)[key] = value;
  parentPort!.on("message", (job: Job) => parentPort!.postMessage({ ...job, worth: measure(job) }));
}
