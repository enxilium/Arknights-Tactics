import assert from "node:assert/strict";
import { test } from "node:test";
import { Fight, STEP, type Fighter } from "../lib/game/combat.ts";
import { TIME } from "../lib/game/rules.ts";
import { bench, near, unit } from "./stage.ts";

/** Two who cannot hurt each other enough to end the fight, played up to a moment in seconds. */
function lasting(seconds: number, home = 24, away = 24) {
  const fight = new Fight([unit("damazti", home)], [unit("damazti", away)], 1);
  const calm = (moves = false) => {
    for (const one of fight.fighters) {
      one.hp = one.maxHp;
      one.stunned = moves ? 0 : 99;
    }
  };
  while (fight.time < seconds - STEP / 2) {
    calm();
    fight.step();
  }
  calm(true);
  return { fight, calm };
}

test("overtime begins after 30 seconds, and a fight ends after 40 at the latest", () => {
  assert.ok(!lasting(29.9).fight.overtime);
  const { fight, calm } = lasting(30.05);
  assert.ok(fight.overtime);
  while (!fight.result) {
    calm();
    fight.step();
  }
  assert.ok(Math.abs(fight.time - 40) <= STEP, `it ends at ${fight.time}`);
  assert.deepEqual(fight.result, { winner: null, survivors: [1, 1] });
});

test("everyone walks twice as fast in overtime", () => {
  const pace = (seconds: number) => {
    const { fight, calm } = lasting(seconds);
    const steps: { at: number; time: number }[] = [];
    while (steps.length < 2) {
      const from = fight.cues.length;
      calm(true);
      fight.step();
      for (const cue of fight.cues.slice(from)) if (cue.kind === "move" && cue.id === 0) steps.push({ at: fight.time, time: cue.time });
    }
    return { seen: steps[0].time, takes: steps[1].at - steps[0].at };
  };
  const [usual, late] = [pace(1), pace(TIME.combat + 1)];
  assert.equal(late.seen, usual.seen / 2);
  assert.ok(Math.abs(late.takes - usual.takes / 2) <= STEP + 1e-6, `${late.takes} after ${usual.takes}`);
});

/** The same moment before overtime and in it. */
function twice<T>({ fight }: { fight: Fight }, moment: () => T): [usual: T, late: T] {
  const usual = moment();
  while (!fight.overtime) {
    for (const one of fight.fighters) one.stunned = 99;
    fight.step();
  }
  return [usual, moment()];
}

test("in overtime damage doubles, and healing falls to a third", () => {
  const scene = bench([unit("damazti", 3)], [unit("damazti", 3)]);
  const { inside, me, foe, hit } = scene;
  const [usual, late] = twice(scene, () => {
    foe.hp = foe.maxHp;
    foe.shield = 0;
    const lost = hit(me, foe, 100, "physical", "item");
    me.hp = 1;
    inside.heal(me, me, 100);
    return { lost, healed: me.hp - 1 };
  });
  near(late.lost, usual.lost * 2);
  near(late.healed, usual.healed * 0.33);
});

test("in overtime stuns are a third as long, and shields a third as large", () => {
  const scene = bench([unit("damazti", 3)], [unit("damazti", 3)]);
  const { fight, me, foe } = scene;
  const inside = fight as unknown as { stun(target: Fighter, seconds: number): void; giveShield(target: Fighter, amount: number): void };
  const [usual, late] = twice(scene, () => {
    foe.stunned = me.shield = 0;
    inside.stun(foe, 3);
    inside.giveShield(me, 300);
    const [stun, shield] = [fight.cues.findLast(({ kind }) => kind === "status"), fight.cues.findLast(({ kind }) => kind === "shield")];
    return { stun: foe.stunned, shield: me.shield, seen: [stun?.kind === "status" && stun.time, shield?.kind === "shield" && shield.amount] };
  });
  assert.deepEqual(usual, { stun: 3, shield: 300, seen: [3, 300] });
  near(late.shield, 99);
  assert.ok(Math.abs(late.stun - 0.99) < 1e-6);
  assert.deepEqual(late.seen, [late.stun, 99]);
});

test("healing that becomes a shield is only cut once in overtime", () => {
  const scene = bench([unit("damazti", 3)], [unit("damazti", 3)]);
  const { inside, me } = scene;
  const [usual, late] = twice(scene, () => {
    me.modules.hoard = 1;
    me.hp = me.maxHp;
    me.shield = 0;
    inside.heal(me, me, 300);
    return me.shield;
  });
  assert.ok(usual > 0);
  near(late, usual * 0.33);
});

test("nor is the shield of an augment that comes from healing", () => {
  const backing = [{ augments: [{ id: "field-dressing-3", count: 0 }], lost: 0 }, { augments: [], lost: 0 }] as const;
  const fight = new Fight([unit("damazti", 3)], [unit("damazti", 3)], 1, 1, backing as unknown as ConstructorParameters<typeof Fight>[4]);
  const inside = fight as unknown as { damage(...args: unknown[]): boolean };
  const [me, foe] = fight.fighters;
  const [usual, late] = twice({ fight }, () => {
    foe.maxHp = foe.hp = 1e7;
    me.hp = me.maxHp;
    me.shield = 0;
    inside.damage(me, foe, 200, "true", false, "attack");
    return me.shield;
  });
  assert.ok(usual > 0);
  // Of twice the damage.
  near(late, usual * 2 * 0.33);
});

test("Vigil's shadows hold a third as much in overtime, and still make up his whole shield", () => {
  const scene = bench([unit("vigil", 3)], [unit("damazti", 3)]);
  const { me, foe, skill } = scene;
  const [usual, late] = twice(scene, () => {
    me.shield = 0;
    me.layers = [];
    me.stunned = 0;
    skill(me, foe);
    return { shield: me.shield, layers: me.layers.map(({ left }) => left) };
  });
  assert.equal(late.layers.length, usual.layers.length);
  near(late.shield, usual.shield * 0.33);
  near(late.layers.reduce((sum, left) => sum + left, 0), late.shield);
});
