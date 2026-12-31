// What modules do in a fight: the hooks they run on, then each ability.
import assert from "node:assert/strict";
import { test } from "node:test";
import { STEP, type Fighter } from "../lib/game/combat.ts";
import { MODULE_CODE, type ModuleHooks } from "../lib/game/module-code.ts";
import { moduleById, MODULES } from "../lib/game/modules.ts";
import { bench, exactly as near, unit } from "./stage.ts";

const FOE = unit("damazti", 3);
const n = (id: string) => ({ ...moduleById(id).power, ...moduleById(id).numbers }) as Record<string, number>;
const seconds = (time: number) => Math.round(time / STEP);

/** Gives a module without code some hooks for one test. */
function hooked(hooks: ModuleHooks, run: () => void) {
  MODULE_CODE["heavy-chassis"] = () => hooks;
  try {
    run();
  } finally {
    delete MODULE_CODE["heavy-chassis"];
  }
}

// ---- Hooks --------------------------------------------------------------------

test("hooks run once for a hit, and never for what a module or trait deals", () => {
  const calls = { more: 0, less: 0, hit: 0, struck: 0 };
  hooked({
    more: () => (calls.more++, 0.5), less: () => (calls.less++, 0.5), hit: () => void calls.hit++, struck: () => void calls.struck++,
  }, () => {
    const plain = bench([unit("zima", 3)], [FOE]);
    const { me, foe, hit } = bench([unit("zima", 3, ["heavy-chassis"])], [FOE]);
    near(hit(me, foe, 100, "physical"), 1.5 * plain.hit(plain.me, plain.foe, 100, "physical"));
    assert.deepEqual(calls, { more: 1, less: 0, hit: 1, struck: 0 });
    near(hit(foe, me, 100, "physical"), 0.5 * plain.hit(plain.foe, plain.me, 100, "physical"));
    assert.deepEqual(calls, { more: 1, less: 1, hit: 1, struck: 1 });
    hit(me, foe, 100, "physical", "item");
    hit(foe, me, 100, "physical", "item");
    assert.deepEqual(calls, { more: 1, less: 1, hit: 1, struck: 1 });
  });
});

test("burns do not add up, last as long as they say, and outlive whoever lit them", () => {
  const { burn, time, cut } = n("cinder-rounds");
  const lost = (worn: string[], steps: number, fallen = false) => {
    const { fight, inside, me, foe } = bench([unit("exusiai", 24, worn), unit("exusiai", 25, worn)], [unit("mudrock", 24)]);
    for (const one of fight.fighters) one.stunned = 99;
    for (const one of [me, fight.fighters[1]]) {
      inside.strike(one, foe.id);
      one.crit = 0;
    }
    for (let step = 0; step < 20; step++) inside.fly();
    if (fallen) me.alive = fight.fighters[1].alive = false;
    const before = foe.hp;
    for (let step = 0; step < steps; step++) (inside as unknown as { smoulder(): void }).smoulder();
    return (before - foe.hp) / foe.maxHp;
  };
  near(lost(["cinder-rounds"], seconds(3)), 3 * burn);
  near(lost(["cinder-rounds"], seconds(time + 3)), time * burn);
  near(lost(["cinder-rounds"], seconds(3), true), 3 * burn);
  assert.equal(lost([], seconds(3)), 0);
  assert.equal(cut, 0.33);
});

test("two cuts of healing are no stronger than one", () => {
  const healed = (attackers: number) => {
    const { fight, inside, foe } = bench([unit("exusiai", 24, ["cinder-rounds"]), unit("exusiai", 25, ["cinder-rounds"])], [unit("mudrock", 24)]);
    for (const one of fight.fighters.slice(0, attackers)) inside.strike(one, foe.id);
    for (let step = 0; step < 20; step++) inside.fly();
    foe.hp = 100;
    inside.heal(foe, foe, 100);
    return foe.hp - 100;
  };
  near(healed(0), 100);
  near(healed(1), 67);
  near(healed(2), 67);
});

test("what is taken off in a fight ends at once, and the rest goes on as it was", () => {
  const { fight, inside, me, foe } = bench([unit("exusiai", 24, ["runaway-coil", "slow-burner"])], [FOE]);
  const speed = me.base.speed;
  for (let count = 0; count < 3; count++) inside.strike(me, foe.id);
  inside.refreshAll();
  const { gain } = n("runaway-coil");
  near(me.speed, speed * (1 + me.base.speedBonus + 3 * gain));
  // The other one is fused, and so gone.
  fight.regear(me, [me.items[0], { uid: 1, parts: ["prism-cannon"] }]);
  near(me.speed, speed * (1 + me.base.speedBonus + 3 * gain));
  inside.strike(me, foe.id);
  inside.refreshAll();
  near(me.speed, speed * (1 + me.base.speedBonus + 4 * gain));
  assert.equal(me.shield, 0, "no shield from the start of the fight");
  fight.regear(me, [me.items[1]]);
  near(me.speed, speed * (1 + me.base.speedBonus));
});

test("SP that comes back respects whoever can gain none", () => {
  hooked({}, () => {
    const { me } = bench([unit("mostima", 24, ["loop-capacitor"])], [FOE]);
    assert.ok(me.maxSp);
  });
  const refunded = (prepare: (me: Fighter) => void) => {
    const { me, foe, skill } = bench([unit("mostima", 24, ["loop-capacitor"])], [FOE]);
    me.sp = me.maxSp;
    me.spRegen = 0;
    prepare(me);
    skill(me, foe);
    return me.sp / me.maxSp;
  };
  near(refunded(() => {}), n("loop-capacitor").refund);
  assert.equal(refunded((me) => (me.silenced = 99)), 0);
  assert.equal(refunded((me) => void me.buffs.set("t", { mods: { sated: true }, left: 99, health: 0 })), 0);
});

// ---- Meltdown Reactor ------------------------------------------------------------

test("Meltdown Reactor speeds up with each attack, which also charge the next ability and no other", () => {
  const { gain, charge } = n("meltdown-reactor");
  const { fight, inside, me, foe, hit, skill } = bench([unit("frostnova", 24, ["meltdown-reactor"])], [unit("mudrock", 3)]);
  for (const one of fight.fighters) one.stunned = 99;
  foe.maxHp = foe.hp = 1e7;
  me.crit = 0;
  const strikes = (count: number) => {
    for (let index = 0; index < count; index++) inside.strike(me, foe.id);
  };
  const blow = (via: string) => hit(me, foe, 1000, "arts", via);
  const { speed } = me;
  const plain = blow("ability");
  strikes(4);
  inside.refreshAll();
  near(me.speed, speed + me.base.speed * gain * 4);
  near(blow("ability"), plain, "not before the ability");
  me.stunned = 0;
  skill(me, foe);
  near(blow("ability"), plain * (1 + 4 * charge));
  near(blow("attack"), plain);
  me.stunned = 0;
  skill(me, foe);
  near(blow("ability"), plain, "it starts over");
});

test("Meltdown Reactor holds its charge while an ability changes how its user attacks, and those attacks charge the next", () => {
  const { charge } = n("meltdown-reactor");
  const { inside, me, foe, hit } = bench([unit("mostima", 24, ["meltdown-reactor"])], [unit("mudrock", 3)]);
  foe.maxHp = foe.hp = 1e7;
  foe.stunned = 99;
  me.crit = 0;
  const blow = () => hit(me, foe, 1000, "arts", "ability");
  const cast = () => {
    inside.cast(me, foe);
    while (me.action) inside.act(me);
    assert.ok(me.stance && me.stanceAttacks === 1, "it attacks at once");
  };
  const plain = blow();
  for (let index = 0; index < 3; index++) inside.strike(me, foe.id);
  cast();
  for (let index = 0; index < 5; index++) {
    near(blow(), plain * (1 + 3 * charge));
    inside.strike(me, foe.id);
  }
  cast();
  near(blow(), plain * (1 + 6 * charge));
});

// ---- Mark II ----------------------------------------------------------------------

type Inside = { smoulder(): void; runDue(): void; runModules(): void; steps: number; release(self: Fighter): void; giveShield(target: Fighter, amount: number): void };
/** One holder against others, with what a test needs to move single things on. */
function scene(id: string, worn: string[], foes = [FOE], allies: ReturnType<typeof unit>[] = [], tile = 3) {
  const made = bench([unit(id, tile, worn), ...allies], foes);
  const deep = made.inside as unknown as Inside;
  /** Lets only the holder's modules run on. */
  const pass = (time: number) => {
    for (let step = 0; step < seconds(time); step++) {
      deep.steps++;
      made.fight.time += STEP;
      deep.runModules();
      deep.runDue();
      made.inside.fly();
      for (const one of made.fight.fighters) made.inside.pass(one);
    }
    made.inside.refreshAll();
  };
  for (const one of made.fight.fighters) {
    one.stunned = 0;
    one.crit = 0;
    one.spRegen = 0;
  }
  return { ...made, deep, pass };
}
/** How much more of 100 damage a module makes, or lets through. */
const ratio = (id: string, worn: string, foe = "damazti", way: "out" | "in" = "out", prepare: (me: Fighter) => void = () => {}) => {
  const [plain, armed] = [[], [worn]].map((items) => {
    const { me, foe: other, hit } = scene(id, items, [unit(foe, 3)]);
    prepare(me);
    return way === "out" ? hit(me, other, 100, "physical") : (hit(other, me, 100, "physical") * (100 + me.armor)) / 100;
  });
  return armed / plain;
};

test("every module does something in a fight", () => {
  for (const { id, power } of MODULES) assert.ok(Object.keys(power).length || MODULE_CODE[id], id);
  for (const { id, numbers, tier } of MODULES) assert.equal(Object.keys(numbers).length > 0 || tier === 3, !!MODULE_CODE[id], id);
});

test("Ion Emitter hurts enemies nearby who use an ability, by the length of their bar", () => {
  const lost = (tile: number) => {
    const { me, foe, deep, pass } = scene("mudrock", ["ion-emitter"], [unit("mostima", tile)]);
    const before = foe.hp;
    foe.using = { spent: false } as never;
    deep.release(foe);
    foe.using = null;
    pass(STEP);
    assert.equal(me.hp, me.maxHp);
    return ((before - foe.hp) * (100 + foe.resist)) / 100 / foe.maxSp;
  };
  near(lost(3), n("ion-emitter").shock);
  assert.equal(lost(24), 0);
});

test("modules that wait for low health answer once, to the blow that takes the holder there", () => {
  const { below, ward } = n("opening-guard");
  const guard = scene("mudrock", ["opening-guard"]);
  const strike = (one: ReturnType<typeof scene>) => one.hit(one.foe, one.me, 10, "physical");
  strike(guard);
  assert.equal(guard.me.shield, 0);
  guard.me.hp = guard.me.maxHp * below;
  strike(guard);
  near(guard.me.shield, guard.me.maxHp * ward);
  guard.me.shield = 0;
  strike(guard);
  assert.equal(guard.me.shield, 0, "once");

  const siphon = scene("zima", ["siphon-guard"]);
  siphon.me.hp = siphon.me.maxHp * n("siphon-guard").below;
  strike(siphon);
  near(siphon.me.shield, siphon.me.maxHp * n("siphon-guard").ward);

  const plate = scene("zima", ["phase-plate"]);
  plate.me.hp = plate.me.maxHp * n("phase-plate").below;
  assert.ok(strike(plate) > 0);
  assert.equal(strike(plate), 0, "nothing hurts it now");
  plate.pass(n("phase-plate").time + STEP);
  assert.ok(strike(plate) > 0);
  assert.ok(strike(plate) > 0, "once");
  const late = scene("zima", ["phase-plate"]);
  late.hit(late.foe, late.me, 1e6, "physical");
  assert.equal(late.me.alive, false, "a blow that defeats it still does");

  const rig = scene("zima", ["last-stand-rig"]);
  const { maxHp, base, attack } = rig.me;
  rig.me.hp = maxHp * n("last-stand-rig").below;
  strike(rig);
  strike(rig);
  rig.inside.refreshAll();
  near(rig.me.maxHp, maxHp * (1 + n("last-stand-rig").health));
  near(rig.me.attack, attack + base.attack * n("last-stand-rig").might);
});

test("Impact Damper takes less damage, and more so while above half health", () => {
  const { less, high } = n("impact-damper");
  near(ratio("mudrock", "impact-damper", "damazti", "in"), 1 - high);
  near(ratio("mudrock", "impact-damper", "damazti", "in", (me) => (me.hp = me.maxHp * 0.5)), 1 - less);
});

test("Bastion Frame follows how many enemies attack its holder", () => {
  const { me, foes, pass } = scene("mudrock", ["bastion-frame"], [unit("damazti", 3), unit("jaye", 2), unit("specter", 4)]);
  const { armor, resist } = me.base;
  for (const count of [0, 2, 3, 1]) {
    foes.forEach((foe, index) => (foe.target = index < count ? me.id : -1));
    pass(STEP);
    near(me.armor, armor + count * n("bastion-frame").points);
    near(me.resist, resist + count * n("bastion-frame").points);
  }
});

test("Slag Heart sets one enemy nearby alight after another", () => {
  const { foes, pass } = scene("mudrock", ["slag-heart"], [unit("damazti", 3), unit("jaye", 2), unit("specter", 24)]);
  const burning = () => foes.filter(({ fire }) => fire).length;
  pass(1);
  assert.equal(burning(), 0);
  pass(1);
  assert.equal(burning(), 1);
  pass(2);
  assert.equal(burning(), 2);
  pass(4);
  assert.equal(foes[2].fire, null, "too far away");
});

test("Dampening Field protects its holder as the fight begins", () => {
  const { me, pass } = scene("mudrock", ["dampening-field"], [unit("damazti", 24)]);
  const { points, time } = n("dampening-field");
  pass(time - 0.5);
  near(me.armor, me.base.armor + points);
  pass(1);
  near(me.armor, me.base.armor);
});

test("Coin Toss doubles one of its two gifts", () => {
  const { might, heal } = n("coin-toss");
  const seen = new Set<string>();
  for (let seed = 0; seed < 20; seed++) {
    const { me } = bench([unit("zima", 3, ["coin-toss"])], [FOE], seed);
    const mods = [...me.buffs.values()].map((buff) => buff.mods);
    const sum = (key: "atk" | "drain") => mods.reduce((total, one) => total + (one[key] ?? 0), 0);
    seen.add(`${sum("atk") / might} ${sum("drain") / heal}`);
  }
  assert.deepEqual([...seen].sort(), ["1 2", "2 1"]);
});

test("Clear Signal keeps stuns away for a while and speeds up meanwhile", () => {
  const { time, gain, every } = n("clear-signal");
  const { me, pass, inside } = scene("zima", ["clear-signal"], [unit("damazti", 24)]);
  const stun = () => ((inside as unknown as { stun(who: Fighter, time: number): void }).stun(me, 1), me.stunned > 0);
  const { base } = me;
  pass(every * 3 + STEP);
  near(me.speed, base.speed * (1 + base.speedBonus + 3 * gain));
  assert.ok(!stun());
  pass(time);
  near(me.speed, base.speed * (1 + base.speedBonus + Math.floor((time - 0.01) / every) * gain));
  assert.ok(stun());
});

test("Breaker Arm grows with crits, and they all fade together", () => {
  const { gain, most, time } = n("breaker-arm");
  const { me, foe, inside, hit, pass } = scene("zima", ["breaker-arm"], [unit("mudrock", 3)]);
  foe.maxHp = foe.hp = 1e7;
  const plain = hit(me, foe, 100, "physical");
  const crit = () => inside.damage(me, foe, 1, "physical", true, "attack");
  for (let count = 1; count <= most + 1; count++) {
    crit();
    near(hit(me, foe, 100, "physical"), plain * (1 + gain * Math.min(most, count)), `${count}`);
    pass(time / 2);
  }
  pass(time / 2);
  near(hit(me, foe, 100, "physical"), plain);
});

test("Momentum Rig counts attacks and blows, and hardens when full", () => {
  const { gain, most, points } = n("momentum-rig");
  const { me, foe, inside, hit } = scene("zima", ["momentum-rig"]);
  const { attack, power, base } = me;
  me.maxHp = me.hp = foe.maxHp = foe.hp = 1e6;
  inside.strike(me, foe.id);
  hit(foe, me, 10, "physical", "ability");
  hit(foe, me, 10, "physical", "item");
  inside.refreshAll();
  near(me.attack, attack + base.attack * 2 * gain);
  near(me.power, power + base.power * 2 * gain);
  near(me.armor, base.armor);
  for (let count = 0; count < most + 5; count++) hit(foe, me, 1, "physical");
  inside.refreshAll();
  near(me.attack, attack + base.attack * most * gain);
  near(me.armor, base.armor + points);
  near(me.resist, base.resist + points);
});

test("Afterburner speeds its holder up after each ability", () => {
  const { gain, time } = n("afterburner");
  const { me, foe, skill, inside, pass } = scene("chen", ["afterburner"], [unit("mudrock", 3)]);
  foe.maxHp = foe.hp = 1e6;
  const { base } = me;
  skill(me, foe);
  inside.refreshAll();
  near(me.speed, base.speed * (1 + base.speedBonus + gain));
  pass(time);
  near(me.speed, base.speed * (1 + base.speedBonus));
});

test("Siege Breaker hits tanks harder, and no one else", () => {
  near(ratio("exusiai", "siege-breaker", "mudrock"), 1 + n("siege-breaker").more);
  near(ratio("exusiai", "siege-breaker", "mostima"), 1);
});

test("Rupture Relay and Armor Piercer weaken whom they hurt, for a while and only once", () => {
  for (const [id, key] of [["rupture-relay", "resist"], ["armor-piercer", "armor"]] as const) {
    const { thin, time } = n(id);
    const { fight, foe, hit, pass } = scene("exusiai", [id], [unit("mudrock", 3)], [unit("w", 24, [id])]);
    for (const one of fight.fighters.slice(0, 2)) hit(one, foe, 10, "physical");
    pass(STEP);
    near(foe[key], foe.base[key] * (1 - thin), id);
    pass(time);
    near(foe[key], foe.base[key], id);
  }
});

test("Split Barrel also hits the nearest other enemy", () => {
  const { me, foes, inside, pass } = scene("exusiai", ["split-barrel"], [unit("damazti", 3), unit("jaye", 2), unit("specter", 24)]);
  inside.strike(me, foes[0].id);
  pass(1);
  near(foes[1].maxHp - foes[1].hp, (me.attack * n("split-barrel").share * 100) / (100 + foes[1].armor));
  assert.equal(foes[2].hp, foes[2].maxHp);
  const lost = foes[1].hp;
  inside.damage(me, foes[0], 100, "physical", false, "ability");
  assert.equal(foes[1].hp, lost, "attacks only");
});

test("Slow Burner grows for as long as the fight lasts", () => {
  const { gain, every } = n("slow-burner");
  const { me, pass } = scene("mostima", ["slow-burner"], [unit("damazti", 24)]);
  const { power, base } = me;
  pass(every - STEP);
  near(me.power, power);
  pass(STEP);
  near(me.power, power + base.power * gain);
  pass(3 * every);
  near(me.power, power + base.power * 4 * gain);
});

test("Ablative Shell pays once its shield is gone", () => {
  const { shield, gain } = n("ablative-shell");
  const { fight, me, foe, hit, inside, deep } = scene("mostima", ["ablative-shell"]);
  const { power, base } = me;
  near(me.shield, me.maxHp * shield);
  hit(foe, me, 1, "physical");
  inside.refreshAll();
  near(me.power, power);
  me.shield = 1;
  hit(foe, me, 10, "physical");
  inside.refreshAll();
  near(me.power, power + base.power * gain);
  deep.giveShield(me, 1);
  hit(foe, me, 10, "physical");
  inside.refreshAll();
  near(me.power, power + base.power * gain, "once");
  fight.regear(me, []);
  fight.regear(me, [{ uid: 5, parts: ["arts", "armor"] }]);
  hit(foe, me, 10, "physical");
  inside.refreshAll();
  near(me.power, me.base.power * (1 + me.base.powerBonus), "not when it is put on in the fight");
});

test("Blight Injector burns with everything, Cinder Rounds with attacks", () => {
  for (const [id, abilities] of [["blight-injector", true], ["cinder-rounds", false]] as const)
    for (const [via, burns] of [["attack", true], ["ability", abilities], ["item", false]] as const) {
      const { me, foe, hit } = scene("mostima", [id]);
      hit(me, foe, 1, "arts", via);
      assert.equal(!!foe.fire, burns, `${id} ${via}`);
    }
});

// ---- Mark III ---------------------------------------------------------------------

test("Final Aria refunds an ability that defeats someone, once for each use", () => {
  const { fight, me, foes, inside, hit, deep } = scene("mostima", ["final-aria"], [unit("damazti", 3), unit("jaye", 2), unit("specter", 4)]);
  assert.ok(me.modules.sharp && me.modules.attackSp === n("final-aria").attackSp);
  const use = () => {
    me.using = { spent: false } as never;
    deep.release(me);
    me.using = null;
  };
  use();
  hit(me, foes[0], 1e6, "arts", "attack");
  assert.equal(me.sp, 0, "an attack");
  hit(me, foes[1], 1e6, "arts", "ability");
  near(me.sp, me.maxSp * n("final-aria").refund);
  me.sp = 0;
  foes[0].alive = foes[1].alive = true;
  foes[0].hp = 1;
  hit(me, foes[0], 1e6, "arts", "ability");
  assert.equal(me.sp, 0, "once");
  use();
  foes[1].hp = 1;
  hit(me, foes[1], 1e6, "arts", "ability");
  near(me.sp, me.maxSp);
  assert.ok(fight && inside);
});

test("Deadeye Array thins armor, and its crits hit someone else too", () => {
  const { thin, share, critDamage } = n("deadeye-array");
  const { me, foes, inside } = scene("exusiai", ["deadeye-array"], [unit("damazti", 3), unit("mudrock", 2)]);
  inside.damage(me, foes[0], 100, "physical", false, "attack");
  assert.equal(foes[1].hp, foes[1].maxHp);
  inside.refreshAll();
  near(foes[0].armor, foes[0].base.armor * (1 - thin));
  inside.damage(me, foes[0], 100, "physical", true, "attack");
  near(foes[1].maxHp - foes[1].hp, (100 * (me.critDamage + critDamage) * share * 100) / (100 + foes[1].armor));
});

test("Binary Engine strikes a second time, for less and without SP", () => {
  const { echo, attackSp = 0, thin } = n("binary-engine");
  const { me, foe, inside, pass } = scene("exusiai", ["binary-engine"], [unit("mudrock", 3)]);
  foe.maxHp = foe.hp = 1e6;
  me.sp = 0;
  me.spRegen = 0;
  inside.strike(me, foe.id);
  for (let step = 0; step < 20; step++) inside.fly();
  const once = foe.maxHp - foe.hp;
  const { sp, attacks } = me;
  pass(1);
  near(foe.maxHp - foe.hp, once * (1 + echo));
  near(me.sp, sp + me.rule.passiveSp, "only what comes by itself");
  assert.equal(me.attacks, attacks);
  near(foe.resist, foe.base.resist * (1 - thin));
  assert.equal(attackSp, 0);
});

test("Prism Cannon's ability crits jump to the two enemies next to the target", () => {
  const { share } = n("prism-cannon");
  const { me, foes, inside } = scene("mostima", ["prism-cannon"], [unit("damazti", 3), unit("jaye", 2), unit("specter", 4), unit("w", 24)]);
  near(me.shield, me.maxHp * n("prism-cannon").shield);
  inside.damage(me, foes[0], 100, "arts", true, "attack");
  inside.damage(me, foes[0], 100, "arts", false, "ability");
  assert.ok(foes.slice(1).every(({ hp, maxHp }) => hp === maxHp));
  inside.damage(me, foes[0], 100, "arts", true, "ability");
  for (const foe of foes.slice(1, 3)) near(foe.maxHp - foe.hp, (100 * me.critDamage * share * 100) / (100 + foe.resist));
  assert.equal(foes[3].hp, foes[3].maxHp);
});

test("Plague Vector bursts from whoever falls with its burn, even after its holder", () => {
  const { me, foes, hit, inside, fight } = scene("mostima", ["plague-vector"], [unit("damazti", 3), unit("jaye", 2), unit("specter", 24)], [unit("w", 24)]);
  hit(me, foes[0], 1, "arts", "ability");
  me.alive = false;
  inside.damage(fight.fighters[1], foes[0], 1e6, "arts", false, "item");
  assert.deepEqual(foes.map(({ fire, alive }) => alive && !!fire), [false, true, false]);
});

test("Plague Vector bursts from a burning enemy, whoever lit it last", () => {
  const { me, foes, hit, fight } = scene("mostima", ["plague-vector"], [unit("damazti", 3), unit("jaye", 2)], [unit("w", 24, ["cinder-rounds"])]);
  hit(me, foes[0], 1, "arts", "ability");
  hit(fight.fighters[1], foes[0], 1, "physical", "attack");
  assert.equal(foes[0].fire!.by, fight.fighters[1]);
  hit(me, foes[0], 1e6, "arts", "item");
  assert.deepEqual(foes.map(({ fire, alive }) => alive && !!fire), [false, true]);
});

test("Blitz Harness gathers momentum, and races after each ability", () => {
  const { gain, haste, time } = n("blitz-harness");
  const { me, foe, inside, skill, pass } = scene("chen", ["blitz-harness"], [unit("mudrock", 3)]);
  foe.maxHp = foe.hp = 1e6;
  const { attack, base } = me;
  inside.strike(me, foe.id);
  inside.refreshAll();
  near(me.attack, attack + base.attack * gain);
  skill(me, foe);
  inside.refreshAll();
  near(me.speed, base.speed * (1 + base.speedBonus + haste));
  pass(time);
  near(me.speed, base.speed * (1 + base.speedBonus));
});

test("Undying Oath returns its holder once, ready to use its ability", () => {
  const { me, foe, hit } = scene("zima", ["undying-oath"]);
  assert.equal(me.modules.startSp, n("undying-oath").startSp);
  hit(foe, me, 1e6, "physical");
  assert.ok(me.alive);
  near(me.hp, me.maxHp * n("undying-oath").back);
  assert.equal(me.sp, me.maxSp);
  hit(foe, me, 1e6, "physical");
  assert.ok(!me.alive);
});

test("Guillotine Frame finishes off the weak, but no one who cannot fall", () => {
  const left = (share: number, prepare: (foe: Fighter) => void = () => {}, via = "attack") => {
    const { me, foe, hit } = scene("zima", ["guillotine-frame"], [unit("mudrock", 3)]);
    foe.shield = 0;
    foe.hp = foe.maxHp * share;
    prepare(foe);
    hit(me, foe, 1, "physical", via);
    assert.equal(me.defeats, foe.alive ? 0 : 1);
    return foe.alive;
  };
  const { below } = n("guillotine-frame");
  assert.ok(left(below + 0.02));
  assert.ok(!left(below - 0.01));
  assert.ok(!left(below - 0.01, undefined, "ability"));
  assert.ok(left(below - 0.01, undefined, "item"));
  for (const mods of [{ undying: true }, { immune: true }]) assert.ok(left(below - 0.01, (foe) => void foe.buffs.set("t", { mods, left: 9, health: 0 })));
});

test("the blow that Undying Oath returns someone from does not finish them, but the next one may", () => {
  const { me, foe, hit } = scene("zima", ["guillotine-frame"], [unit("mudrock", 3, ["undying-oath"])]);
  assert.ok(n("undying-oath").back < n("guillotine-frame").below);
  hit(me, foe, 1e6, "physical");
  assert.ok(foe.alive);
  near(foe.hp, foe.maxHp * n("undying-oath").back);
  hit(me, foe, 1, "physical");
  assert.ok(!foe.alive);
});

test("Hunger Engine turns healing into a shield and grows with whom it defeats", () => {
  const { hoard, share } = n("hunger-engine");
  const { me, foes, inside, hit } = scene("zima", ["hunger-engine"], [unit("damazti", 3), unit("jaye", 2)]);
  inside.heal(me, me, 1e6);
  near(me.shield, me.maxHp * hoard);
  inside.heal(me, me, 1e6);
  near(me.shield, me.maxHp * hoard, "no more than that");
  let { maxHp } = me;
  for (const foe of foes) {
    maxHp += foe.maxHp * share;
    hit(me, foe, 1e6, "physical");
    near(me.maxHp, maxHp);
    near(me.hp, maxHp);
  }
});

test("Ghost Signal gains SP with crits and dodges every attack after its ability", () => {
  const { sp, dodge, time } = n("ghost-signal");
  const { me, foe, inside, hit, skill, pass } = scene("chen", ["ghost-signal"], [unit("mudrock", 3)]);
  foe.maxHp = foe.hp = 1e6;
  me.sp = 0;
  inside.damage(me, foe, 1, "physical", true, "attack");
  assert.equal(me.sp, sp);
  inside.damage(me, foe, 1, "physical", false, "attack");
  assert.equal(me.sp, sp);
  assert.ok([...me.buffs.values()].some(({ mods, left }) => mods.steady && left <= time));
  assert.ok(hit(foe, me, 10, "physical") > 0);
  skill(me, foe);
  for (let count = 0; count < 20; count++) assert.equal(hit(foe, me, 10, "physical"), 0);
  assert.ok(hit(foe, me, 10, "physical", "ability") > 0);
  pass(dodge + STEP);
  assert.ok(hit(foe, me, 10, "physical") > 0);
});

test("Citadel Protocol stands untouched for a moment at half health", () => {
  const { below, time, thorns, regen } = n("citadel-protocol");
  const { me, foe, hit, pass } = scene("mudrock", ["citadel-protocol"]);
  assert.deepEqual([me.modules.thorns, me.modules.regen], [thorns, regen]);
  me.hp = me.maxHp * below;
  hit(foe, me, 10, "physical");
  assert.equal(hit(foe, me, 10, "physical"), 0);
  pass(time + STEP);
  assert.ok(hit(foe, me, 10, "physical") > 0);
});

test("Command Relay strengthens the whole team with each ability, up to a limit", () => {
  const { might, most, guard } = n("command-relay");
  const { fight, me, deep, inside } = scene("mudrock", ["command-relay"], [FOE], [unit("w", 24)]);
  assert.equal(me.modules.guard, guard);
  const ally = fight.fighters[1];
  const { attack, power, base } = ally;
  for (let use = 1; use <= most + 1; use++) {
    me.using = { spent: false } as never;
    deep.release(me);
    inside.refreshAll();
    near(ally.attack, attack + base.attack * might * Math.min(use, most));
    near(ally.power, power + base.power * might * Math.min(use, most));
  }
  me.using = null;
});

test("Aegis Broadcast shields the whole team, and strengthens only the healing it gives", () => {
  const { ward: share, giving, tideSp } = n("aegis-broadcast");
  const { fight, me, foe, deep, inside } = scene("nightingale", ["aegis-broadcast"], [FOE], [unit("mudrock", 24)]);
  const ally = fight.fighters[1];
  assert.equal(me.modules.tideSp, tideSp);
  me.using = { spent: false } as never;
  deep.release(me);
  me.using = null;
  for (const one of [me, ally]) near(one.shield, one.maxHp * share);
  assert.equal(foe.shield, 0);
  ally.hp = me.hp = 10;
  inside.heal(me, ally, 100);
  near(ally.hp, 10 + 100 * (1 + giving));
  inside.heal(ally, me, 100);
  near(me.hp, 110);
});
