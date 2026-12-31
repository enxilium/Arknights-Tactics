import assert from "node:assert/strict";
import { test } from "node:test";
import { Fight, STEP, type Cue, type Entrant, type Fighter } from "../lib/game/combat.ts";
import { TRAITS, UNITS, unitDef } from "../lib/game/set.ts";
import { TRAIT_CODE } from "../lib/game/trait-code.ts";
import { countTraits, describeTrait, traitNumbers } from "../lib/game/traits.ts";

/** Front row first. The rest of a team stands from the back row on. */
const team = (ids: string[], start: number): Entrant[] =>
  ids.map((defId, index) => ({ uid: start + index, defId, star: 1, items: [], tile: index < 7 ? index : 14 + index }));
const back = (entrants: Entrant[]) => entrants.map((one, index) => ({ ...one, tile: 21 + index }));

/** A team against others who cannot act and hardly notice damage. */
function against(ids: Entrant[], foes: Entrant[] = team(["damazti", "damazti"], 50), seed = 1) {
  const fight = new Fight(ids, foes, seed);
  const mine = fight.fighters.filter((one) => one.side === 0);
  const enemies = fight.fighters.filter((one) => one.side === 1);
  for (const one of enemies) {
    one.rescue = 0;
    one.hp = one.maxHp = 1e6;
    one.base.armor = one.base.resist = 0;
  }
  const run = (seconds: number, still: Fighter[] = enemies) => {
    for (let count = Math.round(seconds / STEP); count > 0 && !fight.result; count--) {
      for (const one of still) one.stunned = 99;
      fight.step();
    }
  };
  const cues = <K extends Cue["kind"]>(kind: K) => fight.cues.filter((cue): cue is Extract<Cue, { kind: K }> => cue.kind === kind);
  return { fight, mine, enemies, run, cues };
}
const membersOf = (trait: string, count: number) => {
  const ids = UNITS.filter(({ traits }) => traits.includes(trait)).map(({ id }) => id).slice(0, count);
  assert.equal(ids.length, count, `${trait} has too few units`);
  return ids;
};
const numbersOf = (trait: string, level: number) => traitNumbers(TRAITS.find(({ id }) => id === trait)!, level);
const near = (actual: number, expected: number, what = "") =>
  assert.ok(Math.abs(actual - expected) <= Math.max(1e-6, Math.abs(expected) * 0.01), `${what} ${actual} is not ${expected}`);
/** How one unit differs with a class switched on by others and without it. */
function changed(trait: string, count: number, other = "gnosis") {
  const ids = membersOf(trait, count);
  const [alone] = against(team([ids[0]], 0)).mine;
  const { mine } = against(team([...ids, other], 0));
  const [stranger] = against(team([other], 0)).mine;
  return { alone, member: mine[0], stranger, outsider: mine.at(-1)! };
}

test("every unit has one origin and one or two classes, or only a trait of its own", () => {
  const kind = new Map(TRAITS.map((trait) => [trait.id, trait]));
  for (const { id, traits } of UNITS) {
    const shared = traits.filter((one) => kind.get(one)!.tiers.at(-1)! > 1);
    if (!shared.length) {
      assert.equal(traits.length, 1, id);
      continue;
    }
    assert.equal(shared.filter((one) => kind.get(one)!.kind === "origin").length, 1, id);
    const classes = shared.filter((one) => kind.get(one)!.kind === "class").length;
    assert.ok(classes === 1 || classes === 2, id);
  }
});

test("every trait has a text without gaps for each breakpoint", () => {
  for (const trait of TRAITS.filter(({ code }) => code)) {
    assert.ok(Object.hasOwn(TRAIT_CODE, trait.code!), trait.id);
    for (let level = 1; level <= trait.tiers.length; level++) {
      const text = describeTrait(trait, level);
      assert.ok(text && !/[{}]|NaN|undefined/.test(text), `${trait.id}: ${text}`);
    }
  }
});

test("Protectors, Brawlers and Casters gain more of what their team gains", () => {
  const guard = changed("protector", 4);
  near(guard.member.armor - guard.alone.armor, numbersOf("protector", 2).guard);
  near(guard.outsider.resist - guard.stranger.resist, numbersOf("protector", 2).team);
  const brawl = changed("brawler", 4);
  near(brawl.member.maxHp / brawl.alone.maxHp, 1 + numbersOf("brawler", 2).health / 100);
  near(brawl.outsider.maxHp / brawl.stranger.maxHp, 1 + numbersOf("brawler", 2).team / 100);
  assert.equal(brawl.member.hp, brawl.member.maxHp);
  const cast = changed("caster", 2, "waaifu");
  near(cast.member.power / cast.alone.power, 1 + numbersOf("caster", 1).power / 100);
  near(cast.outsider.power / cast.stranger.power, 1 + numbersOf("caster", 1).team / 100);
});

test("Swiftstrikers attack faster at each level, and no one else does", () => {
  for (const [level, count] of [[1, 2], [2, 4]]) {
    const { alone, member, stranger, outsider } = changed("marksmen", count);
    near(member.speed / alone.speed, 1 + numbersOf("marksmen", level).speed / 100);
    near(outsider.speed, stranger.speed);
  }
});

test("Ritualists refill SP for the team, and twice as fast for themselves", () => {
  const { member, outsider } = changed("ritualist", 2, "waaifu");
  const { sp } = numbersOf("ritualist", 1);
  near(member.spRegen, sp * 2);
  near(outsider.spRegen, sp);
});

test("Swordmasters strike twice, each time for a share, and at six for true damage too", () => {
  const blows = (ids: string[]) => {
    const { mine, run, cues } = against(team(ids, 0), team(["damazti"], 50));
    const [me, ...others] = mine;
    me.crit = me.maxSp = 0;
    run(12, [...others]);
    const hits = cues("hit").filter(({ source }) => source === me.id);
    const attacks = cues("attack").filter(({ id }) => id === me.id).length;
    return { per: hits.length / attacks, first: hits[0].amount, kinds: new Set(hits.map(({ type }) => type)) };
  };
  const plain = blows(membersOf("swordmaster", 1));
  const four = blows(membersOf("swordmaster", 4));
  assert.ok(four.per > 1.8 && four.per <= 2.01, `${four.per}`);
  assert.ok(Math.abs(four.first / plain.first - numbersOf("swordmaster", 2).efficiency / 100) < 0.03);
  assert.ok(!four.kinds.has("true"));
  assert.ok(blows(membersOf("swordmaster", 6)).kinds.has("true"));
});

test("the strongest Ambusher is passed over while two others stand, and all strike harder at first", () => {
  const ids = [...membersOf("ambusher", 2), "waaifu", "gnosis"];
  const n = numbersOf("ambusher", 1);
  const { fight, mine, enemies, run } = against(team(ids, 0));
  const hidden = () => mine.filter(({ buffs }) => buffs.get("ambush")?.mods.hidden).map(({ defId }) => defId);
  const [best] = [...ids.slice(0, 2)].sort((a, b) => unitDef(b).cost - unitDef(a).cost);
  assert.deepEqual(hidden(), [best]);
  type Inside = { damage(source: Fighter, target: Fighter, raw: number, type: string, crit: boolean, via: string): boolean };
  const strike = (source: Fighter, target: Fighter, raw = 200) => {
    const { hp } = target;
    (fight as unknown as Inside).damage(source, target, raw, "true", false, "attack");
    return hp - target.hp;
  };
  const all = [...mine, ...enemies];
  const early = strike(mine[0], enemies[0]);
  const other = strike(mine[2], enemies[0]);
  run(n.seconds + 0.2, all);
  near(early / strike(mine[0], enemies[0]), 1 + n.damage / 100);
  near(other, strike(mine[2], enemies[0]));
  strike(enemies[0], mine[2], 1e6);
  assert.deepEqual(hidden(), [], "only one other ally is left");
});

test("Bombardiers' skills splash to whoever stands beside the target, and their attacks do not", () => {
  const { fight, mine: [me], enemies } = against(back(team(membersOf("bombardier", 4), 0)));
  type Inside = { blow(source: Fighter, target: Fighter, amount: number, options: object, by: string, via: string): void };
  const strike = (by: string) => {
    const before = enemies.map(({ hp }) => hp);
    (fight as unknown as Inside).blow(me, enemies[0], 1000, {}, by, by);
    return enemies.map(({ hp }, index) => before[index] - hp);
  };
  assert.equal(strike("attack")[1], 0);
  const [main, side] = strike("ability");
  near(side / main, numbersOf("bombardier", 2).effectiveness / 100);
});

test("the Supporters' buff strengthens whoever holds it, more at each level", () => {
  const holder = (count: number, held: boolean, defeats = 0) => {
    const entrants = team([...membersOf("supporter", count), "waaifu"], 0);
    if (held) entrants.at(-1)!.items = [{ uid: 1, parts: ["aid"], level: count - 1, defeats }];
    const made = against(entrants);
    type Inside = { damage(source: Fighter, target: Fighter, raw: number, type: string, crit: boolean, via: string): boolean };
    const strike = (target: Fighter, raw: number) => (made.fight as unknown as Inside).damage(made.mine.at(-1)!, target, raw, "true", false, "attack");
    return { ...made, me: made.mine.at(-1)!, strike };
  };
  const plain = holder(2, false).me;
  const two = holder(2, true).me;
  near(two.base.attackBonus - plain.base.attackBonus, numbersOf("supporter", 1).percent / 100);
  assert.equal(two.sp, plain.sp);
  near(holder(3, true).me.sp - plain.sp, numbersOf("supporter", 2).sp);
  const four = holder(4, true, 4);
  four.strike(four.enemies[0], 1e7);
  assert.equal(four.fight.gold[0], 1, "the fifth takedown");
  const five = holder(5, true);
  const [foe] = five.enemies;
  foe.hp = foe.maxHp * 0.11;
  five.strike(foe, 1);
  assert.ok(foe.alive);
  foe.hp = foe.maxHp * 0.09;
  five.strike(foe, 1);
  assert.ok(!foe.alive);
});

test("Tacticians shield the front rows and sharpen the back rows", () => {
  const n = numbersOf("tactician", 1);
  const ids = ["swire", "closure", "gnosis", "leizi"];
  const entrants = team(ids, 0).map((one, index) => ({ ...one, tile: [0, 21, 7, 14][index] }));
  const { mine } = against(entrants);
  assert.deepEqual(mine.map((one) => one.shield), [n.shield * 2, 0, n.shield, 0]);
  assert.deepEqual(mine.map((one) => Math.round(one.amp * 100)), [0, n.damage * 2, 0, n.damage]);
});

test("a class needs enough different members", () => {
  const { mine } = against(team(["skadi", "skadi"], 0));
  assert.equal(mine[0].twin, 0);
  assert.equal(countTraits(["skadi", "skadi"]).find(({ def }) => def.id === "swordmaster")!.tier, 0);
  assert.ok(unitDef("skadi").traits.includes("swordmaster"));
});
