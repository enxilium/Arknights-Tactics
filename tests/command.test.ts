// Kal'tsit, Mon3tr and what moved to make room for them. The set itself is read here, not the copy that other tests use.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ARENA_TILES, Fight, STEP, type Entrant, type Fighter } from "../lib/game/combat.ts";
import { distance, hexAt, type Hex } from "../lib/game/hex.ts";
import { TRAIT_BY_ID, unitDef } from "../lib/game/set.ts";
import { skillNumbers, type Skill } from "../lib/game/skills.ts";
import { traitNumbers } from "../lib/game/traits.ts";
import { emblem, lend, make, near, stage, unit, wearing, type Hit, type Options, type Spot } from "./stage.ts";

const numbersOf = (id: string, star = 1) => skillNumbers(unitDef(id), star);
const around = (centre: Hex, reach = 1) => Array.from({ length: ARENA_TILES }, (_, index) => hexAt(index)).filter((hex) => distance(hex, centre) === reach);

// ---- Ambushers ------------------------------------------------------------------

/** Who of the first team cannot be targeted. */
const hidden = (team: Entrant[]) =>
  new Fight(team, [unit("damazti", 0)], 1).fighters.filter(({ side, buffs }) => side === 0 && buffs.get("ambush")?.mods.hidden).map(({ defId }) => defId);

test("between equal Ambushers, the one with more modules cannot be targeted", () => {
  const others = [unit("damazti", 0), unit("damazti", 6)];
  const pair = (silver: Partial<Entrant>, ulpian: Partial<Entrant>) => {
    const both = [unit("silverash", 2, [], silver), unit("ulpianus", 4, [], ulpian)];
    const [first, second] = [both, both.toReversed()].map((team) => hidden([...team, ...others]));
    assert.deepEqual(first, second, "the order on the board decides");
    return first;
  };
  const [one, two, three] = [wearing(["attack"]), wearing(["attack", "speed"]), make("meltdown-reactor")];
  assert.deepEqual(pair({ items: [one] }, { items: [two] }), ["ulpianus"]);
  assert.deepEqual(pair({ items: [two] }, { items: [one] }), ["silverash"]);
  assert.deepEqual(pair({ items: [three] }, { items: [one, wearing(["armor"])] }), ["silverash"]);
  assert.deepEqual(pair({ items: [three, two] }, { star: 2 }), ["ulpianus"], "stars come first");
  assert.deepEqual(pair({ items: [one] }, { items: [emblem("caster")] }), ["silverash"], "an emblem is no module");
});

// ---- Kal'tsit -------------------------------------------------------------------

const commanded = (one: Fighter) => [...one.buffs.values()].some(({ mods }) => mods.pure);
/** Kal'tsit in the back, with some allies who do nothing yet. */
function doctor(allies: string[], more: Options = {}) {
  const spots: Spot[] = [[1, 5], [2, 5], [4, 5], [5, 5]];
  const scene = stage("kaltsit", { at: [3, 6], foes: [[3, 3], [4, 3]], allies: allies.map((id, index) => ({ id, at: spots[index] })), ...more });
  return { ...scene, n: numbersOf("kaltsit", more.star), who: () => scene.fight.fighters.filter(commanded).map(({ defId }) => defId) };
}

test("Kal'tsit heals the three most injured allies", () => {
  const { me, friends, begin, finish, run, n } = doctor(["exusiai", "lee", "jessica", "dusk"]);
  const left = [0.5, 0.2, 0.7, 0.4];
  friends.forEach((one, index) => (one.hp = one.maxHp * left[index]));
  const before = friends.map(({ hp }) => hp);
  begin();
  finish();
  run(0.5);
  assert.equal(n.hurt, 3);
  friends.forEach((one, index) => near(one.hp - before[index], index === 2 ? 0 : Math.min(me.power * n.heal, one.maxHp - before[index]), one.defId));
});

test("she commands whoever dealt the most damage, but no tank and not herself", () => {
  const { me, friends: [low, high, tank], begin, finish, who } = doctor(["exusiai", "dusk", "nearl"]);
  [low.damageDealt, high.damageDealt, tank.damageDealt, me.damageDealt] = [100, 200, 900, 800];
  begin();
  finish();
  assert.deepEqual(who(), [high.defId]);
});

test("before anyone has dealt damage, the one with the most attack or power is commanded", () => {
  const { friends: [first, second], begin, finish, who } = doctor(["exusiai", "dusk"]);
  [first.attack, first.power, second.attack, second.power] = [100, 1, 50, 1.5];
  for (const [one, attack, power] of [[first, 100, 1], [second, 50, 3]] as const) Object.assign(one.base, { attack, power });
  begin();
  finish();
  assert.deepEqual(who(), ["dusk"]);
});

test("with only tanks beside her she commands the best of them, and alone she commands no one", () => {
  const { friends: [low, high], begin, finish, who } = doctor(["nearl", "hoshiguma"]);
  [low.damageDealt, high.damageDealt] = [10, 20];
  begin();
  finish();
  assert.deepEqual(who(), ["hoshiguma"]);
  const alone = doctor([]);
  alone.begin();
  alone.finish();
  assert.equal(alone.me.casts, 1);
  assert.deepEqual(alone.who(), []);
});

test("whoever is commanded deals true damage with attacks, abilities and their splash, for as long as it lasts", () => {
  const { me, friends: [w], enemies, begin, finish, run, seen, n } = doctor(["w"], { idle: false, at: [6, 6] });
  for (const foe of enemies) foe.base.armor = 300;
  w.splash = 0.5;
  begin();
  finish();
  me.stunned = 99;
  w.sp = w.maxSp;
  run(n.time + 6);
  const hits = seen.filter((cue): cue is Hit => cue.kind === "hit" && cue.type !== "heal" && cue.source === w.id);
  const glow = seen.find((cue) => cue.kind === "glow" && cue.source === me.id && cue.target === w.id);
  assert.ok(glow, "nothing shows whom she commands");
  const during = hits.filter(({ at }) => at > glow.at + 0.05 && at < glow.at + n.time);
  const after = hits.filter(({ at }) => at > glow.at + n.time + 0.1);
  const moves = new Set(seen.flatMap((cue) => (cue.kind === "land" && cue.source === w.id && cue.at > glow.at && cue.at < glow.at + n.time ? [cue.by] : [])));
  assert.deepEqual([...moves].sort(), ["ability", "attack"]);
  assert.equal(new Set(during.map(({ target }) => target)).size, 2, "no splash");
  assert.deepEqual([...new Set(during.map(({ type }) => type))], ["true"]);
  assert.deepEqual([...new Set(after.map(({ type }) => type))], ["physical"]);
  assert.ok(during.some(({ amount }) => Math.abs(amount - w.attack) <= 1), "armor still counts");
});

test("what a module or a trait deals keeps its own kind", () => {
  const { friends: [ally], enemies: [foe], begin, finish, hurt, fight } = doctor(["exusiai"]);
  begin();
  finish();
  assert.ok(commanded(ally));
  ally.modules.thorns = 1;
  hurt(foe, ally, 10, "physical", "attack");
  const back = fight.cues.filter((cue) => cue.kind === "hit" && cue.source === ally.id && cue.target === foe.id);
  assert.deepEqual(back.map((cue) => cue.kind === "hit" && cue.type), ["arts"]);
});

test("at three stars the whole team is commanded", () => {
  const { begin, finish, who } = doctor(["exusiai", "dusk", "nearl", "lee"], { star: 3 });
  begin();
  finish();
  assert.deepEqual(who().sort(), ["dusk", "exusiai", "lee", "nearl"]);
});

// ---- Mon3tr ---------------------------------------------------------------------

/** What each attack of Meltdown did to some enemies beside her: its hits, and the health it brought back. */
function meltdown(count: number, elusive = false) {
  const n = numbersOf("mon3tr");
  const { fight, me, enemies, begin, finish, seen } = stage("mon3tr", { foes: ([[3, 3], [0, 0], [6, 0], [0, 2]] as Spot[]).slice(0, count) });
  const near = around(me.hex);
  enemies.forEach((foe, index) => fight.stand(foe, near[index]));
  const start = (me.hp = me.maxHp / 10);
  if (elusive) for (const foe of enemies) foe.buffs.set("test", { mods: { elusive: true }, left: 99, health: 0 });
  begin();
  const from = seen.length;
  finish();
  const during = seen.slice(from);
  const hits = during.filter((cue): cue is Hit => cue.kind === "hit" && cue.type !== "heal" && cue.source === me.id);
  const times = [...new Set(hits.map(({ at }) => at))];
  return { n, me, hits, rounds: times.map((time) => hits.filter(({ at }) => at === time)), healed: me.hp - start };
}

test("Mon3tr strikes up to three enemies beside her, and heals for each", () => {
  for (const [foes, most] of [[4, 3], [1, 1]]) {
    const { n, me, hits, rounds, healed } = meltdown(foes);
    assert.ok(rounds.length >= 3, `${rounds.length} attacks`);
    for (const round of rounds) {
      assert.equal(new Set(round.map(({ target }) => target)).size, most);
      assert.equal(round.length, most);
    }
    for (const { type, amount } of hits) {
      assert.equal(type, "true");
      near(amount, (me.attack * n.damage) / 100);
    }
    near(healed, (hits.length * me.maxHp * n.heal) / 100);
  }
});

test("a dodged claw heals nothing", () => {
  const { hits, healed } = meltdown(2, true);
  assert.equal(hits.length, 0);
  assert.equal(healed, 0);
});

// ---- Command Link ---------------------------------------------------------------

const linked = () => traitNumbers(TRAIT_BY_ID.get("command")!, 1);
/** Two teams who do nothing by themselves. */
function link(home: Entrant[], away: Entrant[] = [unit("damazti", 0), unit("damazti", 6)]) {
  const fight = new Fight(home, away, 1);
  const inside = fight as unknown as { damage(...args: unknown[]): boolean };
  for (const one of fight.fighters) {
    one.rescue = one.crit = 0;
    if (one.defId === "damazti") one.maxHp = one.hp = 1e6;
  }
  const run = (seconds: number) => {
    for (let count = Math.round(seconds / STEP); count > 0; count--) {
      for (const one of fight.fighters) one.stunned = Math.max(one.stunned, 50);
      fight.step();
    }
  };
  const kill = (who: Fighter, by = fight.fighters.find(({ side }) => side !== who.side)!) => {
    inside.damage(by, who, 1e9, "true", false, "ability");
    assert.ok(!who.alive);
  };
  const of = (id: string, side = 0) => fight.fighters.filter((one) => one.defId === id && one.side === side);
  const times = (kind: "death" | "rise", who: Fighter) => fight.cues.filter((cue) => cue.kind === kind && cue.id === who.id).length;
  return { fight, run, kill, of, times, claw: of("mon3tr")[0], doctor: of("kaltsit")[0], foes: fight.fighters.filter(({ side }) => side === 1) };
}
const pair = () => [unit("mon3tr", 3), unit("kaltsit", 24)];

test("each use of Kal'tsit's ability fortifies Mon3tr, wherever she stands", () => {
  const n = linked();
  const { me, friends: [claw], begin, run, until } = stage("kaltsit", { at: [0, 7], allies: [{ id: "mon3tr", at: [6, 4] }] });
  run(0.1);
  const [armor, resist] = [claw.armor, claw.resist];
  near(armor, claw.base.armor);
  begin();
  until(() => claw.armor > armor, "nothing fortifies her");
  near(claw.armor, claw.base.armor * (1 + n.guard / 100));
  near(claw.resist, claw.base.resist * (1 + n.guard / 100));
  me.stunned = 99;
  run(n.time + 0.2);
  assert.deepEqual([claw.armor, claw.resist], [armor, resist]);
});

test("Mon3tr bursts as she falls, and returns two seconds later without SP", () => {
  const n = linked();
  const { fight, claw, foes: [close, far], kill, run, times } = link(pair());
  fight.stand(close, around(claw.hex)[0]);
  fight.stand(far, around(claw.hex, 2)[0]);
  [close.stunned, far.stunned] = [0, 0];
  claw.sp = 40;
  kill(claw, far);
  near(1e6 - close.hp, (claw.maxHp * n.burst) / 100);
  near(close.stunned, n.stun);
  assert.deepEqual([far.hp, far.stunned], [1e6, 0]);
  assert.ok(fight.cues.some((cue) => cue.kind === "hit" && cue.target === close.id && cue.type === "true"));
  run(n.wait - 0.1);
  assert.ok(!claw.alive);
  run(0.2);
  assert.ok(claw.alive);
  near(claw.hp, (claw.maxHp * n.health) / 100);
  assert.ok(claw.sp < 1, "she keeps her SP");
  assert.deepEqual([claw.shield, times("rise", claw)], [0, 1]);
});

test("she does not return if Kal'tsit fell meanwhile, or a second time", () => {
  const { wait } = linked();
  const lost = link([...pair(), unit("damazti", 0)]);
  lost.kill(lost.claw);
  lost.run(wait / 2);
  lost.kill(lost.doctor);
  lost.run(wait);
  assert.deepEqual([lost.claw.alive, lost.times("rise", lost.claw)], [false, 0]);
  const again = link(pair());
  again.fight.stand(again.foes[0], around(again.claw.hex)[0]);
  again.kill(again.claw);
  again.run(wait + 0.1);
  const { hp } = again.foes[0];
  again.kill(again.claw, again.foes[1]);
  assert.equal(again.foes[0].hp, hp, "a second burst");
  again.run(wait * 2);
  assert.equal(again.claw.alive, false);
});

test("neither does anything without the other", () => {
  const { wait } = linked();
  const { fight, claw, foes: [close], kill, run } = link([unit("mon3tr", 3), unit("damazti", 24)]);
  fight.stand(close, around(claw.hex)[0]);
  kill(claw);
  run(wait * 2);
  assert.deepEqual([claw.alive, close.hp], [false, 1e6]);
});

test("a broken Mon3tr keeps no team standing", () => {
  const { wait } = linked();
  const lost = link(pair());
  lost.kill(lost.claw);
  lost.run(0.5);
  lost.kill(lost.doctor);
  lost.run(STEP);
  assert.equal(lost.fight.result?.winner, 1);
  const won = link(pair());
  won.kill(won.claw);
  for (const foe of won.foes) won.kill(foe, won.doctor);
  won.run(STEP);
  assert.equal(won.fight.result?.winner, 0);
  for (const { run, claw, times } of [lost, won]) {
    run(wait * 2);
    assert.deepEqual([claw.alive, times("rise", claw)], [false, 0]);
  }
});

test("she is seen lying there for as long as she may return", () => {
  const { wait } = linked();
  const { fight, claw, doctor, kill, run } = link([...pair(), unit("damazti", 0)]);
  const told = () => fight.cues.flatMap((cue) => (cue.kind === "lie" && cue.id === claw.id ? [cue.time] : []));
  kill(claw);
  assert.deepEqual(told(), [wait]);
  run(wait / 2);
  kill(doctor);
  assert.deepEqual(told(), [wait, 0]);
  const late = link(pair());
  late.kill(late.claw);
  late.run(wait + 0.1);
  late.kill(late.claw);
  assert.equal(late.fight.cues.filter(({ kind }) => kind === "lie").length, 1, "she cannot return a second time");
});

test("she rises beside her tile if someone took it", () => {
  const { fight, claw, foes: [foe], kill, run } = link(pair());
  const place = claw.hex;
  kill(claw);
  fight.stand(foe, place);
  run(linked().wait + 0.1);
  assert.ok(claw.alive);
  assert.equal(distance(claw.hex, place), 1);
});

test("two pairs against each other each burst once", () => {
  const n = linked();
  const { fight, claw, of, kill, run, times } = link([...pair(), unit("damazti", 0)], [...pair(), unit("damazti", 0)]);
  const [other, mine, theirs] = [of("mon3tr", 1)[0], of("damazti")[0], of("damazti", 1)[0]];
  const beside = around(claw.hex);
  fight.stand(other, beside[0]);
  fight.stand(mine, around(other.hex).find((hex) => distance(hex, claw.hex) === 1)!);
  fight.stand(theirs, beside.find((hex) => distance(hex, other.hex) > 1)!);
  other.hp = 1;
  kill(claw);
  assert.ok(!other.alive, "her burst breaks the other one");
  near(1e6 - theirs.hp, (claw.maxHp * n.burst) / 100);
  near(1e6 - mine.hp, (other.maxHp * n.burst) / 100);
  run(n.wait + 0.1);
  for (const one of [claw, other]) assert.deepEqual([one.alive, times("death", one), times("rise", one)], [true, 1, 1]);
  assert.equal(fight.result, null);
});

test("each of two Mon3trs returns once, and one Kal'tsit left of two is enough", () => {
  const { of, kill, run, times } = link([...pair(), unit("mon3tr", 0), unit("kaltsit", 27)]);
  const [claws, [doctor]] = [of("mon3tr"), of("kaltsit")];
  kill(claws[0]);
  kill(claws[1]);
  kill(doctor);
  run(linked().wait + 0.1);
  for (const claw of claws) assert.deepEqual([claw.alive, times("rise", claw)], [true, 1]);
});

test("Młynar alone against Kal'tsit wins while Mon3tr lies broken", () => {
  const { fight, claw, kill, run } = link(pair(), [unit("mlynar", 3)]);
  kill(claw);
  run(STEP * 2);
  assert.equal(fight.result?.winner, 1);
});

test("whoever breaks Mon3tr as an ability opens is stunned, and still strikes the rest", () => {
  const strike: Skill = { text: "", numbers: {}, open: (f) => f.foes().forEach((foe) => f.blow(foe, 1e4, { type: "true" })) };
  lend("damazti", strike, () => {
    const { fight, claw, foes: [foe] } = link([...pair(), unit("zima", 0), unit("zima", 27)], [unit("damazti", 3)]);
    fight.stand(foe, around(claw.hex)[0]);
    [foe.sp, foe.crit] = [foe.maxSp, 0];
    (fight as unknown as { cast(self: Fighter, target: Fighter): void }).cast(foe, claw);
    fight.step();
    assert.ok(!claw.alive);
    near(foe.stunned, linked().stun);
    assert.deepEqual([foe.casts, foe.sp, foe.using], [1, 0, null]);
    assert.ok(fight.fighters.filter(({ side }) => side === 0).every(({ alive }) => !alive));
  });
});

test("Młynar wins even if the last enemy is Mon3tr, whose burst would fell him", () => {
  const { fight, claw, doctor, foes: [knight], kill, run } = link(pair(), [unit("mlynar", 3)]);
  fight.stand(knight, around(claw.hex)[0]);
  kill(doctor, knight);
  knight.hp = 1;
  run(STEP * 2);
  assert.ok(!claw.alive);
  assert.equal(fight.result?.winner, 1);
});

test("only one who is seen lying is told that she may not return", () => {
  const { fight, claw, doctor, of, kill, run } = link([...pair(), unit("damazti", 0)], [unit("kaltsit", 24), unit("damazti", 0)]);
  const told = () => fight.cues.filter(({ kind }) => kind === "lie").length;
  kill(doctor);
  kill(claw);
  run(1.5);
  kill(of("kaltsit", 1)[0]);
  assert.equal(told(), 0);
  // Nor does the fall of the enemy's Kal'tsit end the waiting of one who may.
  const other = link([...pair(), unit("damazti", 0)], [unit("kaltsit", 24), unit("damazti", 0)]);
  other.kill(other.claw);
  other.kill(other.of("kaltsit", 1)[0]);
  assert.equal(other.fight.cues.filter(({ kind }) => kind === "lie").length, 1);
});
