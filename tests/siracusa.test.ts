import assert from "node:assert/strict";
import { test } from "node:test";
import { CHOICES } from "../lib/game/choices.ts";
import { Fight, STEP, type Fighter } from "../lib/game/combat.ts";
import { bossNumbers, describeBoss, MOB_BOSS } from "../lib/game/mob-boss.ts";
import { TRAITS, UNITS, unitDef, type UnitDef } from "../lib/game/set.ts";
import { describeLent, traitNumbers } from "../lib/game/traits.ts";

const pack = UNITS.filter(({ traits }) => traits.includes("siracusa")).map(({ id }) => id);
const near = (actual: number, expected: number, what = "") =>
  assert.ok(Math.abs(actual - expected) <= Math.max(1e-6, Math.abs(expected) * 0.01), `${what} ${actual} is not ${expected}`);

/**
 * A Siracusan with one of its skills beside two of the pack, against three enemies around
 * it. Only the first of them all acts by itself.
 */
function stage(id: string, code: string, { held = true, others = pack.filter((one) => one !== id).slice(0, 2) } = {}) {
  const def = unitDef(id) as UnitDef;
  const own = def.skill;
  const choice = CHOICES[id].find((one) => one.code === code)!;
  def.skill = { code, name: choice.name, numbers: {}, clips: Object.fromEntries(Object.entries(choice.clips).map(([slot, name]) => [slot, { name, duration: 1.2, hits: [0.5] }])) };
  const entrant = (defId: string, tile: number, uid: number) => ({ uid, defId, star: 2, tile, items: held && !uid ? [{ uid: 9, parts: ["kingpin"] as [string], level: 1 }] : [] });
  const fight = new Fight([entrant(id, 3, 0), ...others.map((one, index) => entrant(one, 21 + index, index + 1))], [3, 2, 4].map((tile, index) => entrant("damazti", tile, 50 + index)), 4);
  const mine = fight.fighters.filter(({ side }) => side === 0);
  const foes = fight.fighters.filter(({ side }) => side === 1);
  const [me] = mine;
  for (const one of fight.fighters) {
    one.rescue = one.crit = 0;
    one.maxHp = 1e6;
    one.hp = 9e5;
  }
  for (const foe of foes) foe.base.armor = foe.base.resist = 0;
  const run = (seconds: number, until = () => false) => {
    for (let count = Math.round(seconds / STEP); count > 0 && !until(); count--) {
      for (const one of fight.fighters) if (one !== me) one.stunned = 99;
      fight.step();
    }
  };
  /** Until its skill has had its first effect. */
  const use = () => {
    const before = me.casts;
    if (!me.using) me.sp = me.maxSp;
    run(6, () => me.casts > before);
    assert.equal(me.casts, before + 1, `${id}: ${code} is never used`);
  };
  type Inside = { damage(source: Fighter, target: Fighter, raw: number, type: string, crit: boolean, via: string): boolean };
  const strike = (source: Fighter, target: Fighter, raw = 100, via = "ability") => {
    const before = target.hp + target.shield;
    (fight as unknown as Inside).damage(source, target, raw, "true", false, via);
    return before - target.hp - target.shield;
  };
  return { fight, me, mine, foes, run, use, strike, restore: () => void (def.skill = own) };
}

/** Runs a check with every skill a unit can be given. */
function each(id: string, check: (code: string) => void) {
  assert.ok(CHOICES[id].length > 1, id);
  for (const { code } of CHOICES[id]) check(code);
}
const numbers = (id: string) => bossNumbers(MOB_BOSS[id], 0);
const share = (id: string, key: string) => numbers(id)[key] / 100;
const with_ = (id: string, code: string, options: Parameters<typeof stage>[2], check: (made: ReturnType<typeof stage>) => void) => {
  const made = stage(id, code, options);
  try {
    check(made);
  } finally {
    made.restore();
  }
};

test("every Siracusan gains something of its own as the Mob Boss, and its text has no gaps", () => {
  assert.deepEqual(Object.keys(MOB_BOSS).sort(), [...pack].sort());
  assert.equal(new Set(Object.values(MOB_BOSS).map(({ name }) => name)).size, pack.length);
  for (const id of pack)
    for (let level = 1; level <= 4; level++) {
      const card = describeLent({ uid: 0, parts: ["kingpin"], level }, id)!;
      assert.ok(card.includes(describeBoss(id, level).text));
      assert.doesNotMatch(card, /[{}]|NaN|undefined/);
    }
  assert.doesNotMatch(describeLent({ uid: 0, parts: ["kingpin"], level: 1 })!, /[{}]/);
  assert.equal(describeBoss("gnosis").name, "Associate");
});

test("the last level improves the shares, not how long things last", () => {
  const { percent } = traitNumbers(TRAITS.find(({ id }) => id === "siracusa")!, 4);
  assert.ok(percent > 0);
  const [plain, better] = [numbers("aosta"), bossNumbers(MOB_BOSS.aosta, percent)];
  near(better.burst, plain.burst * (1 + percent / 100));
  assert.equal(better.time, plain.time);
});

test("Suzuran protects the team while her ability lasts", () => {
  each("suzuran", (code) =>
    with_("suzuran", code, {}, ({ me, mine, foes, run, use, strike }) => {
      const plain = strike(foes[0], mine[1]);
      use();
      near(strike(foes[0], mine[1]) / plain, 1 - share("suzuran", "less"), code);
      run(12, () => !me.using);
      near(strike(foes[0], mine[1]), plain, code);
    }));
});

test("enemies burst soon after Aosta's ability hit them, and no others", () => {
  each("aosta", (code) =>
    with_("aosta", code, {}, ({ me, mine, foes, run, use, strike }) => {
      use();
      run(3, () => me.stanceAttacks > 0);
      run(0.5);
      const [prey, near_] = foes;
      strike(me, prey, 1);
      const { hp } = near_;
      prey.hp = 1;
      strike(mine[1], prey, 1e3, "attack");
      assert.ok(!prey.alive);
      near((hp - near_.hp) / (prey.maxHp * share("aosta", "burst")), 1 + me.amp, code);
    }));
  // The hit that brings it down is enough, but one that a burst brings down does not burst in turn.
  with_("aosta", "shadownails", {}, ({ me, foes, use, strike }) => {
    use();
    assert.ok(me.using);
    const [prey, left, right] = foes;
    prey.hp = left.hp = 1;
    const { hp } = right;
    strike(me, prey, 1e3);
    assert.ok(!prey.alive && !left.alive);
    near((hp - right.hp) / (prey.maxHp * share("aosta", "burst")), 1 + me.amp);
  });
  with_("aosta", "shadownails", {}, ({ mine, foes, strike }) => {
    foes[0].hp = 1;
    const { hp } = foes[1];
    strike(mine[1], foes[0], 1e3, "attack");
    assert.equal(foes[1].hp, hp);
  });
});

test("Vulpisfoglia finishes the wounded, and is ready again once one falls", () => {
  each("vulpisfoglia", (code) =>
    with_("vulpisfoglia", code, {}, ({ me, foes, use, run, strike }) => {
      use();
      assert.ok(me.using);
      const plain = strike(me, foes[1]);
      foes[1].hp = foes[1].maxHp * 0.4;
      near(strike(me, foes[1]) / plain, 1 + share("vulpisfoglia", "more"), code);
      assert.ok(me.sp < me.maxSp);
      foes[1].hp = 1;
      strike(me, foes[1]);
      assert.equal(me.sp, me.maxSp, code);
      const before = me.casts;
      run(16, () => me.casts > before);
      assert.equal(me.casts, before + 1, code);
    }));
});

test("the pack is shielded when Vigil uses his ability, whichever it is", () => {
  each("vigil", (code) =>
    with_("vigil", code, {}, ({ me, mine: [, fallen, standing], use, strike, foes }) => {
      fallen.hp = 1;
      strike(foes[0], fallen, 1e3);
      assert.ok(!fallen.alive);
      const [before, own] = [standing.shield, me.shield];
      use();
      near(standing.shield - before, me.maxHp * share("vigil", "shield"), code);
      assert.ok(me.shield - own >= me.maxHp * share("vigil", "shield") * 0.99, code);
      assert.equal(fallen.shield, 0, code);
    }));
});

// The second enemy stands a tile too far away to reach her.
test("Penance calls whoever can reach her to order", () => {
  each("penance", (code) =>
    with_("penance", code, {}, ({ me, mine, foes, use }) => {
      for (const foe of foes) foe.target = mine[1].id;
      const { shield } = me;
      use();
      assert.deepEqual(foes.map(({ target }) => target), [me.id, mine[1].id, me.id], code);
      assert.ok(me.shield - shield >= me.maxHp * share("penance", "shield") * 2, code);
    }));
});

test("Lappland takes strength from everyone her ability strikes, once for each use", () => {
  each("lappland", (code) =>
    with_("lappland", code, {}, ({ me, foes, use, run, strike }) => {
      use();
      const taken = share("lappland", "taken");
      for (const foe of foes) strike(me, foe, 1);
      strike(me, foes[0], 1);
      for (const foe of foes) near(foe.buffs.get("tribute")!.mods.atk!, -taken, code);
      near(me.buffs.get("wealth")!.mods.atk!, taken * 3, code);
      run(14, () => !me.using);
      use();
      strike(me, foes[0], 1);
      near(foes[0].buffs.get("tribute")!.mods.atk!, -taken * 2, code);
    }));
});

test("nothing changes without the Kingpin, or without enough of the pack", () => {
  with_("lappland", "lament", { held: false }, ({ me, foes, use, strike }) => {
    use();
    strike(me, foes[0], 1);
    assert.ok(!me.buffs.has("wealth"));
  });
  with_("lappland", "lament", { others: ["gnosis"] }, ({ me, foes, use, strike }) => {
    use();
    strike(me, foes[0], 1);
    assert.ok(!me.buffs.has("wealth"));
  });
});

test("a strike that ends the fight is not followed by another", () => {
  for (const [id, code] of [["vulpisfoglia", "discreet"], ["penance", "lastword"]])
    with_(id, code, {}, ({ fight, foes, use }) => {
      for (const foe of foes) foe.hp = foe === foes[0] ? 1 : 0;
      for (const foe of foes.slice(1)) foe.alive = false;
      use();
      assert.equal(fight.result?.winner ?? 0, 0);
    });
});
