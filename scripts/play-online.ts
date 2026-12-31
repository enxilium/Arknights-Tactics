// Plays a whole match through a running match server, as three people who act at random, and reports
// whether everyone saw the same. Run `npm run server:fast` first. Its time runs 30 times as fast.
import { Rng } from "../lib/game/rng.ts";
import { tierOf } from "../lib/game/items.ts";
import { Link, openLobby } from "../lib/net/link.ts";
import { playAtRandom } from "../tests/net-play.ts";

const SPEED = 30;
const PEOPLE = 3;
const server = process.argv[2] ?? "http://127.0.0.1:8788";
const now = () => (performance.now() / 1000) * SPEED;
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
const until = async (what: string, ready: () => boolean) => {
  for (const began = performance.now(); !ready(); await pause(10)) if (performance.now() - began > 5000) throw new Error(`Waited too long for ${what}`);
};

const code = await openLobby(server);
const join = (index: number) => new Link({ server, code, name: `Person ${index + 1}`, key: `play-online-person-${index}`, now });
const links = Array.from({ length: PEOPLE }, (_, index) => join(index));
await until("the lobby", () => links.every(({ lobby }) => lobby?.people.length === PEOPLE));
// They may have arrived in another order.
links.find(({ lobby }) => lobby!.you === lobby!.host)!.start();
await until("the match", () => links.every(({ mirror }) => mirror));

const seed = Date.now();
const rng = new Rng(seed);
process.on("uncaughtExceptionMonitor", () => console.error(`Failed with seed ${seed} in lobby ${code}, ${links.map(({ mirror, live, refused }) => `${mirror?.stage}-${mirror?.round} ${live ? "live" : refused ?? "away"}`).join(", ")}`));
const began = performance.now();
let fights = 0;
let drops = 0;
let drifted = 0;
const counted = new Set<unknown>();
const fused = new Set<number>();
while (links.some(({ mirror }) => mirror!.phase !== "over")) {
  if (performance.now() - began > 90_000) throw new Error("The match does not end");
  links.forEach((link) => {
    const mirror = link.mirror!;
    mirror.tick();
    for (const match of mirror.matches) if (match.damage && !counted.has(match)) fights += Number(!!counted.add(match));
    for (const unit of [...mirror.me.board, ...mirror.me.bench]) for (const item of unit?.items ?? []) if (tierOf(item) === 3) fused.add(item.uid);
    if (link.live && rng.chance(0.3)) playAtRandom(mirror, mirror.me, rng);
  });
  // Someone's network drops now and then.
  if (rng.chance(0.002)) {
    const index = rng.int(PEOPLE);
    drifted += links[index].mirror!.drifted;
    links[index].close();
    links[index] = join(index);
    drops++;
    await until("a seat back", () => !!links[index].mirror);
  }
  await pause(16);
}
await pause(200);
for (const { mirror } of links) mirror!.tick();
const seen = links.map(({ mirror }) => JSON.stringify(mirror!.players.map(({ name, place, health, level, gold, record }) => [name, place, health, level, gold, record])));
const different = drifted + links.reduce((sum, { mirror }) => sum + mirror!.drifted, 0) + seen.filter((one) => one !== seen[0]).length;
console.log(`${((performance.now() - began) / 1000).toFixed(0)} s, ${fights} fights seen, ${fused.size} Mark III fused, ${drops} connections dropped, ${different} different, ended in ${links[0].mirror!.stage}-${links[0].mirror!.round}`);
for (const link of links) link.close();
process.exitCode = different ? 1 : 0;
