// What only one of the dearest units has. The set itself is read here, not the copy that other tests use.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Fight, STEP, unitStats, type Fighter } from "../lib/game/combat.ts";
import { Game } from "../lib/game/game.ts";
import { COMPONENTS } from "../lib/game/items.ts";
import { TRAIT_BY_ID, unitDef, type TraitDef } from "../lib/game/set.ts";
import { TRAIT_CODE } from "../lib/game/trait-code.ts";
import type { TraitCode } from "../lib/game/trait-kit.ts";
import { skillNumbers } from "../lib/game/skills.ts";
import { countTraits, describeTrait, traitNumbers } from "../lib/game/traits.ts";
import { emblem, near, stage, wearing } from "./stage.ts";

const numbersOf = (trait: string, star = 1) => traitNumbers(TRAIT_BY_ID.get(trait)!, 1, star);
const atStars = (trait: string, key: string) => [1, 2, 3].map((star) => numbersOf(trait, star)[key]);
const winnerOf = (fight: Fight) => fight.result?.winner;
/** A unit against itself, both doing nothing. */
const duel = (id: string) => {
  const one = (uid: number) => ({ uid, defId: id, star: 1, items: [], tile: 24 });
  const fight = new Fight([one(1)], [one(2)], 1);
  const run = (seconds: number) => {
    for (let count = Math.round(seconds / STEP); count > 0; count--) {
      for (const fighter of fight.fighters) fighter.stunned = 99;
      fight.step();
    }
  };
  return { fight, run };
};
/** Health and shield that one hit takes. */
const cost = (one: Fighter, hit: () => unknown) => {
  one.shield = 0;
  one.hp = one.maxHp;
  hit();
  return one.maxHp - one.hp;
};

// ---- Numbers that follow stars ------------------------------------------------

test("a trait's numbers can follow the stars of its unit", () => {
  const code: TraitCode = { name: "Test", text: "", numbers: { cut: { label: "Cut", value: 5, as: "percent" } }, byStar: true };
  TRAIT_CODE["test-stars"] = code;
  try {
    const def: TraitDef = { id: "test-stars", name: "Test", kind: "class", tiers: [1], code: "test-stars", effects: ["Less by {cut}."], numbers: { cut: [7, 15, 100] } };
    assert.deepEqual([1, 2, 3].map((star) => traitNumbers(def, 1, star).cut), [7, 15, 100]);
    assert.equal(describeTrait(def, 1), "Less by 7/15/100%.");
    assert.equal(describeTrait({ ...def, numbers: undefined }, 1), "Less by 5%.");
  } finally {
    delete TRAIT_CODE["test-stars"];
  }
});

test("the copy with the most stars counts", () => {
  const [medic] = countTraits([{ id: "reed", star: 1 }, { id: "reed", star: 3 }]);
  assert.deepEqual([medic.def.id, medic.count, medic.star], ["medic", 1, 3]);
});

// ---- The web ------------------------------------------------------------------

test("each of them keeps origin and class next to a trait of its own, but for Andoain and Reed", () => {
  const traits = Object.fromEntries(["reed", "gladiia", "andoain", "talulah", "wang", "mlynar"].map((id) => [id, unitDef(id).traits]));
  assert.deepEqual(traits.andoain, ["laterano", "pathfinder"]);
  assert.deepEqual(traits.talulah, ["ursus", "caster", "movement"]);
  assert.deepEqual(traits.mlynar, ["kazimierz", "vanguard", "tenebrous"]);
  assert.deepEqual(traits.reed, ["medic"]);
});

// ---- Pathfinder ---------------------------------------------------------------

test("Pathfinder takes 7, 15 and 100% off physical and arts damage", () => {
  assert.deepEqual(atStars("pathfinder", "cut"), [7, 15, 100]);
  for (const star of [1, 2]) {
    const { friends: [ally], enemies: [foe], hurt } = stage("andoain", { star, allies: [{ at: [2, 6] }] });
    ally.armor = ally.resist = 0;
    for (const type of ["physical", "arts"] as const) near(cost(ally, () => hurt(foe, ally, 300, type)), 300 * (1 - numbersOf("pathfinder", star).cut / 100), type);
    near(cost(ally, () => hurt(foe, ally, 300, "true")), 300, "true");
  }
});

test("at 3 stars only true damage gets through Pathfinder, and what is blocked says so", () => {
  const { me, fight, enemies: [foe], hurt } = stage("andoain", { star: 3 });
  const dealt = foe.damageDealt;
  const cues = fight.cues.length;
  assert.equal(cost(me, () => hurt(foe, me, 1000, "physical")), 0);
  assert.equal(cost(me, () => hurt(foe, me, 1000, "arts", "attack")), 0);
  assert.equal(foe.damageDealt, dealt);
  assert.ok([me.hp, me.taken, me.blocked].every(Number.isFinite));
  assert.deepEqual(fight.cues.slice(cues).map((cue) => cue.kind), ["avoid", "avoid"]);
  near(cost(me, () => hurt(foe, me, 1000, "true")), 1000);
});

test("Pathfinder goes on after Andoain has fallen", () => {
  const { me, fight, friends: [ally], enemies: [foe], hurt } = stage("andoain", { allies: [{ at: [2, 6] }] });
  ally.armor = 0;
  hurt(foe, me, 1e6);
  assert.ok(!me.alive && !fight.result);
  near(cost(ally, () => hurt(foe, ally, 300, "physical")), 300 * 0.93);
});

// ---- Reunion ------------------------------------------------------------------

test("Reunion gives Damage Amp while Talulah's ability is active, and Durability while it is not", () => {
  const { me, friends: [ally], enemies: [foe], begin, finish, hurt } = stage("talulah", { allies: [{ at: [2, 6] }] });
  const n = numbersOf("movement");
  assert.deepEqual([n.amp, n.guard], [7, 7]);
  /** What an ally takes and deals of 100. */
  const now = () => [cost(ally, () => hurt(foe, ally, 100)), cost(foe, () => hurt(ally, foe, 100))].map(Math.round);
  assert.deepEqual(now(), [93, 100]);
  begin();
  assert.deepEqual(now(), [100, 107]);
  finish();
  assert.deepEqual(now(), [93, 100]);
  begin();
  hurt(foe, me, 1e6);
  assert.ok(!me.alive);
  assert.deepEqual(now(), [93, 100], "her fall ends it");
});

test("a fight tells which of the two her team has, from its start and whenever that changes", () => {
  const { fight, me, begin, finish, run } = stage("talulah");
  assert.deepEqual(fight.boons.map((team) => [...team]), [["guard"], []]);
  begin();
  run(0.1);
  assert.deepEqual([...fight.boons[me.side]], ["amp"]);
  finish();
  run(0.1);
  assert.deepEqual([...fight.boons[me.side]], ["guard"]);
});

test("a stun that ends her ability ends the Damage Amp", () => {
  const { me, fight, friends: [ally], enemies: [foe], begin, hurt } = stage("talulah", { allies: [{ at: [2, 6] }] });
  begin();
  (fight as unknown as { stun(target: Fighter, time: number): void }).stun(me, 1);
  near(cost(ally, () => hurt(foe, ally, 100)), 93);
});

test("at 3 stars her ability never ends, and neither does the Damage Amp", () => {
  const { me, friends: [ally], enemies: [foe], begin, run, hurt } = stage("talulah", { star: 3, allies: [{ at: [2, 6] }] });
  begin();
  run(8);
  assert.equal(me.using, null);
  near(cost(foe, () => hurt(ally, foe, 1000)), 1070);
});

// ---- Tenebrous Knight ---------------------------------------------------------

test("Młynar wins as soon as he and one enemy are all that is left", () => {
  const { me, fight, enemies: [one, two], step, run, hurt, seen } = stage("mlynar", { foes: [[0, 0], [6, 0]] });
  run(0.5);
  assert.ok(!fight.result && two.alive);
  hurt(me, one, 1e9);
  step();
  step();
  assert.equal(winnerOf(fight), 0);
  assert.equal(me.defeats, 2);
  assert.ok(seen.some((cue) => cue.kind === "land" && cue.target === two.id), "a slash is seen");
});

test("nothing saves the last enemy from him", () => {
  const { fight, enemies: [foe], step } = stage("mlynar", { foes: [[0, 0]] });
  foe.buffs.set("saved", { mods: { undying: true, immune: true, revive: 1 }, left: 99, health: 0 });
  step();
  assert.equal(winnerOf(fight), 0);
});

test("an ally or a summoned helper on either side holds it off", () => {
  const ally = stage("mlynar", { foes: [[0, 0]], allies: [{ at: [6, 7] }] });
  ally.run(1);
  assert.equal(ally.fight.result, null);
  for (const side of [0, 1] as const) {
    const { fight, run } = stage("mlynar", { foes: [[0, 0]] });
    const joined = (fight as unknown as { join(id: string, side: number, stats: object): Fighter | null }).join("suit-lypa", side, { hp: 1e6, attack: 0, armor: 0, resist: 0 });
    assert.ok(joined);
    joined.stunned = 99;
    run(1);
    assert.equal(fight.result, null, `helper of side ${side}`);
  }
});

test("two of him fight it out", () => {
  const { fight, run } = duel("mlynar");
  run(1);
  assert.equal(fight.result, null);
  assert.ok(fight.fighters.every(({ alive }) => alive));
});

// ---- Medic --------------------------------------------------------------------

/** Hurts someone down to a share of its health. */
const wound = (one: Fighter, share: number) => void (one.hp = one.maxHp * share);
const strikeOf = (fight: Fight) => (self: Fighter, target: Fighter, first = true) =>
  (fight as unknown as { strike(self: Fighter, target: number, first?: boolean): void }).strike(self, target.id, first);
const reedsWard = (star = 1) => {
  const set = stage("reed", { star, at: [3, 6], allies: [{ at: [1, 6] }, { at: [2, 6] }, { at: [4, 6] }, { at: [5, 6] }, { at: [6, 6] }] });
  return { ...set, strike: strikeOf(set.fight) };
};

test("each of Reed's attacks heals the 3 most injured allies for 2% of what they lack", () => {
  const { me, friends: [a, b, c, d, well], enemies: [foe], strike } = reedsWard();
  assert.deepEqual([numbersOf("medic").heal, numbersOf("medic").allies], [2, 3]);
  // The one that lacks the most health is not the one with the smallest share of it.
  d.maxHp *= 10;
  for (const [one, share] of [[a, 0.2], [b, 0.3], [c, 0.4], [d, 0.5]] as const) wound(one, share);
  const lacks = [a, b, c].map((one) => one.maxHp - one.hp);
  const before = [a, b, c, d, well, me].map((one) => one.hp);
  strike(me, foe);
  [a, b, c].forEach((one, index) => near(one.hp - before[index], lacks[index] * 0.02));
  assert.deepEqual([d, well, me].map((one) => one.hp), before.slice(3));
  const once = a.hp;
  strike(me, foe, false);
  assert.equal(a.hp, once, "a second strike is not another attack");
});

test("she can be among them herself, and heals no one with what is not an attack", () => {
  const { me, friends: [a], enemies: [foe], strike, hurt } = reedsWard();
  wound(me, 0.5);
  wound(a, 0.5);
  const lacks = me.maxHp - me.hp;
  const before = me.hp;
  hurt(me, foe, 500, "arts", "ability");
  assert.equal(me.hp, before);
  strike(a, foe);
  assert.equal(me.hp, before, "only her attacks");
  strike(me, foe);
  near(me.hp - before, lacks * 0.02);
});

test("whoever she healed burns and wounds enemies for the rest of the fight", () => {
  const { me, friends: [healed, well], enemies: [foe], strike, hurt, run } = reedsWard();
  hurt(healed, foe, 100, "physical", "attack");
  assert.equal(foe.fire, null, "not before she healed");
  wound(healed, 0.5);
  strike(me, foe);
  assert.equal(foe.fire, null, "her own attacks do not burn while she needs no healing");
  hurt(well, foe, 100, "physical", "attack");
  hurt(healed, foe, 100, "physical", "item");
  assert.equal(foe.fire, null);
  for (const via of ["attack", "ability"] as const) {
    foe.fire = null;
    hurt(healed, foe, 100, "arts", via);
    assert.deepEqual([foe.fire!.by, foe.fire!.burn, foe.fire!.cut, foe.fire!.left], [healed, 0.01, 0.33, 5 / STEP], via);
  }
  run(5.2);
  healed.hp = healed.maxHp;
  foe.fire = null;
  hurt(healed, foe, 100, "physical", "attack");
  assert.ok(foe.fire, "also once it is well again");
});

test("a weaker fire takes nothing from a stronger one", () => {
  const { me, friends: [healed], enemies: [foe], strike, hurt } = reedsWard();
  wound(healed, 0.5);
  strike(me, foe);
  foe.fire = { by: me, burn: 0.013, cut: 0.33, left: 10, age: 7 };
  hurt(healed, foe, 100, "physical", "attack");
  assert.deepEqual([foe.fire.burn, foe.fire.age, foe.fire.left], [0.013, 7, 5 / STEP]);
});

// ---- Seaborn ------------------------------------------------------------------

/** What Gladiia finds when she uses her ability many times. */
const finds = (star: number, times: number) => {
  const { me, fight } = stage("gladiia", { star });
  const inside = fight as unknown as { traits: [{ used?(who: Fighter): void }[], unknown] };
  for (let time = 0; time < times; time++) for (const { used } of inside.traits[0]) used?.(me);
  return fight.found[0];
};

test("Gladiia finds gold and modules at the rates of her stars", () => {
  assert.deepEqual([atStars("seaborn", "gold"), atStars("seaborn", "module")], [[7, 20, 100], [2, 5, 100]]);
  for (const star of [1, 2]) {
    const { gold, modules } = finds(star, 20_000);
    const n = numbersOf("seaborn", star);
    assert.ok(Math.abs(gold / 200 - n.gold) < 1 && Math.abs(modules / 200 - n.module) < 1, `${star}: ${gold / 200}%, ${modules / 200}%`);
  }
  assert.deepEqual(finds(3, 4), { gold: 4, modules: 4 });
});

test("only the ability of the best Gladiia finds anything", () => {
  const { fight, friends: [ally], enemies: [foe] } = stage("gladiia", { star: 3, allies: [{ at: [2, 6] }] });
  const inside = fight as unknown as { traits: { used?(who: Fighter): void }[][] };
  for (const { used } of inside.traits[0]) used?.(ally);
  for (const { used } of inside.traits[1]) used?.(foe);
  assert.deepEqual(fight.found, [{ gold: 0, modules: 0 }, { gold: 0, modules: 0 }]);
});

test("at 3 stars she finds 1 gold and 1 module in a whole fight, and is seen to", () => {
  const { me, fight, begin, run, seen } = stage("gladiia", { star: 3 });
  begin();
  run(20);
  assert.equal(me.casts, 1);
  assert.deepEqual(fight.found[0], { gold: 1, modules: 1 });
  assert.deepEqual(seen.filter((cue) => cue.kind === "find").map((cue) => cue.kind === "find" && [cue.id, cue.what]), [[me.id, "gold"], [me.id, "module"]]);
});

test("what she found is paid once the fight is over", () => {
  const game = new Game(3);
  const [player] = game.players;
  const { fight } = stage("gladiia", { star: 3 });
  fight.found[0] = { gold: 2, modules: 3 };
  const [gold, items] = [player.gold, player.items.length];
  (game as unknown as { reward(player: unknown, fight: Fight, side: 0 | 1): void }).reward(player, fight, 0);
  assert.equal(player.gold - gold, 2);
  const now = player.items.slice(items);
  assert.equal(now.length, 3);
  assert.ok(now.every(({ parts }) => parts.length === 1 && COMPONENTS.some(({ id }) => id === parts[0])));
});

// ---- From Dust Unto Dust ------------------------------------------------------

const attacksOf = (seen: { kind: string }[]) => seen.filter(({ kind }) => kind === "attack").length;

test("Andoain fires 5 rounds, uses his ability and is loaded again", () => {
  const { me, step, until, seen, run } = stage("andoain");
  assert.deepEqual([me.maxSp, me.magazine, me.rounds], [0, 5, 5]);
  assert.equal(unitDef("andoain").job, "attack-specialist");
  const rounds: number[] = [];
  until(() => {
    if (rounds.at(-1) !== me.rounds) rounds.push(me.rounds);
    return seen.some(({ kind }) => kind === "cast");
  }, "he never uses it");
  assert.deepEqual(rounds, [5, 4, 3, 2, 1, 0]);
  assert.equal(attacksOf(seen), 5);
  until(() => !me.using, "it never ends");
  assert.deepEqual([me.casts, me.rounds], [1, 5]);
  step();
  run(12);
  assert.ok(me.casts >= 2, "and all over again");
});

test("he strikes the 5 enemies with the lowest health, however far away", () => {
  const foes: [number, number][] = [[3, 3], [2, 3], [4, 3], [1, 2], [5, 2], [0, 0], [6, 0]];
  const { me, enemies, begin, finish, run, hits } = stage("andoain", { foes });
  // The two next to him are the healthiest.
  enemies.forEach((foe, index) => (foe.hp = 1e6 - index * 1e5));
  begin();
  const { damage } = skillNumbers(unitDef("andoain"), 1);
  const from = hits().length;
  finish();
  run(0.8);
  const blows = hits().slice(from).filter(({ amount }) => amount > me.attack * 1.05);
  assert.deepEqual(blows.map(({ target }) => target).sort((a, b) => a - b), enemies.slice(2).map(({ id }) => id));
  for (const { amount } of blows) near(amount, (me.attack * damage) / 100);
});

test("with fewer than 5 enemies each is hit once", () => {
  const { me, begin, finish, run, hits } = stage("andoain", { foes: [[3, 3], [1, 0]] });
  begin();
  finish();
  run(0.8);
  assert.equal(hits().filter(({ amount }) => amount > me.attack * 1.05).length, 2);
});

test("attack speed he gains becomes attack, and he never fires faster", () => {
  const { me, fight, step } = stage("andoain");
  const inside = fight as unknown as { buff(target: Fighter, name: string, mods: object, seconds: number): void };
  step();
  const { speed, attack } = me;
  inside.buff(me, "fast", { speed: 0.3 }, 99);
  step();
  assert.equal(me.speed, speed);
  near(me.attack, attack * 1.3);
  inside.buff(me, "slow", { speed: -0.5 }, 99);
  step();
  assert.equal(me.speed, speed, "nor slower");
  near(me.attack, attack);
});

test("attack speed of his modules is shown as attack too", () => {
  const plain = unitStats("andoain", 1, []);
  const quick = unitStats("andoain", 1, [wearing(["speed", "speed"])]);
  assert.equal(quick.speed, plain.speed);
  assert.ok(quick.attack > plain.attack);
});

test("SP does nothing for him", () => {
  const { me, fight, step } = stage("andoain", { items: [wearing(["sp", "sp"])] });
  assert.equal(me.rounds, 5);
  me.rounds = 2;
  (fight as unknown as { fill(self: Fighter, amount: number): void }).fill(me, 80);
  assert.equal(me.rounds, 2);
  me.stunned = 99;
  for (let count = 0; count < 200; count++) step();
  assert.equal(me.rounds, 2);
});

test("a second strike uses no round", () => {
  const { me, seen, until } = stage("andoain", { items: [emblem("swordmaster")] });
  until(() => seen.some(({ kind }) => kind === "cast"), "he never uses it");
  assert.equal(attacksOf(seen), 5);
  assert.equal(me.attacks, 5);
});

test("a stun during the scan starts it over, without loading him", () => {
  const { me, fight, begin, step, run, until, seen } = stage("andoain");
  begin();
  run(0.3);
  (fight as unknown as { stun(target: Fighter, time: number): void }).stun(me, 0.5);
  assert.deepEqual([me.using, me.rounds, me.casts], [null, 0, 0]);
  const before = attacksOf(seen);
  step();
  until(() => me.casts === 1, "he never starts over");
  assert.equal(attacksOf(seen), before);
});
