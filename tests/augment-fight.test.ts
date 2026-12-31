import assert from "node:assert/strict";
import { test } from "node:test";
import { FIGHT_CODE, sizeOf, type Backing } from "../lib/game/augments/fight.ts";
import { AUGMENTS, augment } from "../lib/game/augments/list.ts";
import { HERO_AUGMENTS } from "../lib/game/augments/versions.ts";
import { Fight, STEP, type Cue, type Entrant, type Fighter } from "../lib/game/combat.ts";
import { Game, type OwnedUnit } from "../lib/game/game.ts";
import { emblemParts, traitsOf, type Item } from "../lib/game/items.ts";
import { FURNACE } from "../lib/game/kazdel.ts";
import { START_HEALTH } from "../lib/game/rules.ts";
import { TRAIT_BY_ID, TRAITS, UNITS, unitDef } from "../lib/game/set.ts";
import { countTraits, traitNumbers } from "../lib/game/traits.ts";

const n = (id: string) => augment(id).numbers;
const NONE: Backing = { augments: [], lost: 0 };
const backed = (ids: string[], lost = 0, count = 0): Backing => ({ augments: ids.map((id) => ({ id, count })), lost });
let uid = 1;
const one = (defId: string, tile: number, items: Item["parts"][] = [], star = 1): Entrant => ({ uid: uid++, defId, star, tile, items: items.map((parts) => ({ uid: uid++, parts })) });
/** Units that share no trait, so that nothing but the augment is at work. */
const strangers = (count: number, wanted: (id: string) => boolean = () => true): string[] => {
  const used = new Set<string>();
  const found: string[] = [];
  for (const { id, traits } of UNITS) {
    if (found.length === count) break;
    if (!wanted(id) || traits.some((trait) => used.has(trait)) || countTraits([id]).some(({ tier }) => tier)) continue;
    for (const trait of traits) used.add(trait);
    found.push(id);
  }
  assert.equal(found.length, count);
  return found;
};
const DUMMIES = () => [one("damazti", 3), one("damazti", 24)];
/** The same team with and without augments. Enemies cannot act and hardly notice damage. */
function both(team: Entrant[], backing: Backing, foes = DUMMIES(), seed = 1) {
  const make = (own: Backing) => {
    const fight = new Fight(structuredClone(team), structuredClone(foes), seed, 1, [own, NONE]);
    const mine = fight.fighters.filter((unit) => unit.side === 0);
    const enemies = fight.fighters.filter((unit) => unit.side === 1);
    for (const enemy of enemies) {
      enemy.rescue = 0;
      enemy.hp = enemy.maxHp = 1e6;
    }
    const run = (seconds: number, still: Fighter[] = enemies) => {
      for (let count = Math.round(seconds / STEP); count > 0 && !fight.result; count--) {
        for (const unit of still) unit.stunned = 99;
        fight.step();
      }
    };
    const cues = <K extends Cue["kind"]>(kind: K) => fight.cues.filter((cue): cue is Extract<Cue, { kind: K }> => cue.kind === kind);
    return { fight, mine, enemies, run, cues };
  };
  return { plain: make(NONE), with: make(backing) };
}
const near = (actual: number, expected: number, what = "") =>
  assert.ok(Math.abs(actual - expected) <= Math.max(1e-6, Math.abs(expected) * 0.01), `${what} ${actual} is not ${expected}`);
type Fighting = { damage(source: Fighter, target: Fighter, raw: number, type: string, crit: boolean, via: string): boolean };
/** Damage of one blow of 1000 that ignores armor. */
function blow({ fight }: { fight: Fight }, source: Fighter, target: Fighter, { crit = false, via = "attack", amount = 1000, type = "true" } = {}): number {
  const before = source.damageDealt;
  (fight as unknown as Fighting).damage(source, target, amount, type, crit, via);
  return source.damageDealt - before;
}
/** How stats differ, as shares of what the unit has without augments. */
function gains(plain: Fighter, more: Fighter) {
  const base = plain.base;
  return {
    health: more.maxHp / plain.maxHp - 1,
    attack: (more.attack - plain.attack) / base.attack,
    power: (more.power - plain.power) / base.power,
    speed: (more.speed - plain.speed) / base.speed,
    armor: more.base.armor - base.armor,
    resist: more.base.resist - base.resist,
  };
}
const [A, B, C, D, E] = strangers(5);
/** Front row, second, third and back row. */
const rows = () => [one(A, 2), one(B, 9), one(C, 16), one(D, 23)];

test("every combat augment that changes a fight has code, and nothing else does", () => {
  const outside = ["extra-dormitory", "landship-crew", ...Object.keys(HERO_AUGMENTS)];
  assert.deepEqual(Object.keys(FIGHT_CODE).sort(), AUGMENTS.filter(({ id, kind }) => kind === "combat" && !outside.includes(id)).map(({ id }) => id).sort());
});

test("a fight without augments is the same as before", () => {
  for (let seed = 1; seed <= 50; seed++) {
    const teams = (): [Entrant[], Entrant[]] => [rows(), [one(E, 3), one(A, 10)]];
    uid = 1;
    const plain = new Fight(...teams(), seed);
    uid = 1;
    const empty = new Fight(...teams(), seed, 1, [NONE, backed([], 60)]);
    assert.deepEqual(plain.finish(), empty.finish());
    assert.deepEqual(plain.cues, empty.cues);
  }
});

test("Hold the Gate counts the front row", () => {
  const pair = both([one(A, 2), one(B, 3), one(C, 16)], backed(["hold-the-gate"]));
  pair.with.mine.forEach((unit, index) => assert.equal(unit.maxHp, Math.round(pair.plain.mine[index].maxHp * (1 + (2 * n("hold-the-gate").health) / 100))));
});

test("Twin Gatekeepers wants exactly two in front", () => {
  const { health, points } = n("twin-gatekeepers");
  for (const front of [1, 2, 3]) {
    const pair = both([A, B, C, D].map((id, index) => one(id, index < front ? index : 14 + index)), backed(["twin-gatekeepers"]));
    pair.with.mine.forEach((unit, index) => {
      const got = gains(pair.plain.mine[index], unit);
      const on = front === 2 && index < 2;
      near(got.health, on ? health / 100 : 0);
      near(got.armor, on ? points : 0);
      near(got.resist, on ? points : 0);
    });
  }
});

test("Suppressing Fire grows every 5 seconds", () => {
  const { atk, more, every } = n("suppressing-fire");
  const pair = both(rows(), backed(["suppressing-fire"]));
  for (const steps of [0, 1, 2]) {
    for (const side of [pair.plain, pair.with]) side.run(steps ? every : 1, side.fight.fighters);
    pair.with.mine.forEach((unit, index) => {
      const got = gains(pair.plain.mine[index], unit);
      near(got.attack, (atk + more * steps) / 100, `after ${steps}`);
      near(got.power, (atk + more * steps) / 100);
    });
  }
});

test("Second Phase, all three", () => {
  for (const id of ["second-phase", "second-phase-2", "second-phase-3"]) {
    const { after, more, most } = n(id);
    const pair = both(rows(), backed([id]));
    const [foe] = pair.with.enemies;
    const first = blow(pair.with, pair.with.mine[0], foe) / 1000 - 1;
    near(first, most ? more / 100 : 0, id);
    pair.with.run(after - 0.5, pair.with.fight.fighters);
    near(blow(pair.with, pair.with.mine[0], foe) / 1000 - 1, most ? more / 100 : 0, id);
    pair.with.run(1, pair.with.fight.fighters);
    near(blow(pair.with, pair.with.mine[0], foe) / 1000 - 1, (most ?? more) / 100, id);
  }
});

test("Originium Dust wears down whoever began in front, and never below 0", () => {
  const { every, points } = n("originium-dust");
  const pair = both(rows(), backed(["originium-dust"]));
  const [front, back] = pair.with.enemies;
  const [armor, resist, behind] = [front.armor, front.resist, back.armor];
  pair.with.run(3 * every + 0.2, pair.with.fight.fighters);
  near(front.armor, armor - 3 * points);
  near(front.resist, resist - 3 * points);
  near(back.armor, behind);
  pair.with.run(26, pair.with.fight.fighters);
  assert.ok(front.armor >= 0 && front.resist >= 0);
});

test("Field Dressing heals attacks and abilities, not what items do", () => {
  for (const id of ["field-dressing", "field-dressing-2", "field-dressing-3"]) {
    const { with: on } = both(rows(), backed([id]));
    const [me] = on.mine;
    for (const via of ["attack", "ability", "item"]) {
      me.hp = 1;
      const dealt = blow(on, me, on.enemies[0], { via, amount: 100 });
      near(me.hp - 1, via === "item" ? 0 : (dealt * n(id).heal) / 100, `${id} ${via}`);
    }
  }
});

test("Field Dressing III shields up to 30% of max health", () => {
  const { with: on } = both(rows(), backed(["field-dressing-3"]));
  const [me] = on.mine;
  me.hp = me.maxHp - 5;
  me.shield = 0;
  const dealt = blow(on, me, on.enemies[0], { amount: 400 });
  near(me.hp, me.maxHp);
  near(me.shield, (dealt * n("field-dressing-3").heal) / 100 - 5);
  for (let index = 0; index < 40; index++) blow(on, me, on.enemies[0]);
  near(me.shield, (me.maxHp * n("field-dressing-3").shield) / 100);
  // More from elsewhere is kept.
  me.shield = me.maxHp;
  blow(on, me, on.enemies[0]);
  near(me.shield, me.maxHp);
});

test("Close Ranks follows who stands beside whom", () => {
  const { points } = n("close-ranks");
  const pair = both([one(A, 2), one(B, 3), one(C, 27)], backed(["close-ranks"]));
  const [first, second, alone] = pair.with.mine;
  const base = pair.plain.mine;
  pair.with.run(1, pair.with.fight.fighters);
  pair.plain.run(1, pair.plain.fight.fighters);
  near(first.armor - base[0].armor, points);
  near(second.resist - base[1].resist, points);
  near(alone.armor - base[2].armor, 0);
  second.hp = 1;
  blow(pair.with, pair.with.enemies[0], second);
  pair.with.run(1, pair.with.fight.fighters);
  near(first.armor - base[0].armor, 0);
});

test("Travelling Light, Field Generator, Field Armament and New Colours look at items", () => {
  const team = () => [one(A, 2), one(B, 9, [["attack"]]), one(C, 16, [emblemParts(unitDef(D).traits.find((id) => !unitDef(C).traits.includes(id))!)])];
  const got = (id: string) => {
    const pair = both(team(), backed([id]));
    return pair.with.mine.map((unit, index) => ({ ...gains(pair.plain.mine[index], unit), sp: unit.spRegen - pair.plain.mine[index].spRegen }));
  };
  assert.deepEqual(got("travelling-light").map(({ armor, resist }) => [armor, resist]), [Array(2).fill(n("travelling-light").points), [0, 0], [0, 0]]);
  got("field-generator").forEach(({ health, sp }, index) => {
    near(health, index ? n("field-generator").health / 100 : 0);
    near(sp, index ? n("field-generator").sp : 0);
  });
  got("field-armament").forEach(({ health, attack, power }, index) => {
    near(health, index ? n("field-armament").health / 100 : 0);
    near(attack, index ? n("field-armament").attack / 100 : 0);
    near(power, 0);
  });
  got("new-colours").forEach(({ health, speed }, index) => {
    near(health, index === 2 ? n("new-colours").health / 100 : 0);
    near(speed, index === 2 ? n("new-colours").speed / 100 : 0);
  });
});

test("Glass Cannon and Behind the Shieldwall look at where units begin", () => {
  const glass = both(rows(), backed(["glass-cannon"])).with;
  glass.mine.forEach((unit, index) => {
    near(unit.hp / unit.maxHp, index === 3 ? n("glass-cannon").health / 100 : 1);
    near(blow(glass, unit, glass.enemies[0]) / 1000 - 1, index === 3 ? n("glass-cannon").more / 100 : 0);
  });
  const wall = both([...rows(), one(E, 4)], backed(["behind-the-shieldwall"]));
  wall.with.mine.forEach((unit, index) => near(gains(wall.plain.mine[index], unit).attack, index === 2 || index === 3 ? (2 * n("behind-the-shieldwall").atk) / 100 : 0));
});

test("Common Cause counts allies that share a trait, also through an emblem", () => {
  const ids = UNITS.filter(({ traits }) => traits.includes("ursus")).slice(0, 2).map(({ id }) => id);
  const outsider = UNITS.find(({ id, traits }) => !ids.some((other) => unitDef(other).traits.some((trait) => traits.includes(trait))) && id !== "damazti")!.id;
  for (const id of ["common-cause", "common-cause-2"])
    for (const emblem of [false, true]) {
      const { atk, points } = n(id);
      const team = [one(ids[0], 2), one(ids[1], 9), one(outsider, 16, emblem ? [emblemParts("ursus")] : [])];
      const pair = both(team, backed([id]));
      pair.with.mine.forEach((unit, index) => {
        const allies = team.filter((other, at) => at !== index && traitsOf(other.defId, other.items).some((trait) => traitsOf(team[index].defId, team[index].items).includes(trait))).length;
        assert.equal(allies, emblem ? 2 : index === 2 ? 0 : 1);
        const got = gains(pair.plain.mine[index], unit);
        near(got.attack, (atk * allies) / 100);
        near(got.armor, points * allies);
      });
    }
});

test("Joint Operation counts traits at their first breakpoint only", () => {
  const ids = UNITS.filter(({ traits }) => traits.includes("ursus")).slice(0, 3).map(({ id }) => id);
  const { with: on } = both(ids.map((id, index) => one(id, index)), backed(["joint-operation"]));
  const first = countTraits(ids).filter(({ def, tier }) => tier === 1 && def.tiers.length > 1).length;
  assert.ok(first > 0);
  const plain = both(ids.map((id, index) => one(id, index)), NONE).plain;
  near(blow(on, on.mine[0], on.enemies[0]) / blow(plain, plain.mine[0], plain.enemies[0]) - 1, (n("joint-operation").more * first) / 100);
});

test("Fatal Precision lets abilities crit, and II makes crits harder", () => {
  for (const id of ["fatal-precision", "fatal-precision-2"]) {
    const { crit, damage = 0 } = n(id);
    const pair = both(rows(), backed([id]));
    pair.with.mine.forEach((unit, index) => near(unit.crit - pair.plain.mine[index].crit, crit / 100));
    near(blow(pair.with, pair.with.mine[0], pair.with.enemies[0], { crit: true }) / 1000, 1.4 + damage / 100);
  }
  // An ability whose blows never crit by themselves.
  const crits = (backing: Backing) => {
    let count = 0;
    for (const { id } of UNITS.filter(({ role }) => role === "caster")) {
      const side = both([one(id, 9)], backing)[backing === NONE ? "plain" : "with"];
      side.mine[0].crit = 1;
      side.mine[0].sp = side.mine[0].maxSp;
      side.mine[0].cooldown = 99;
      side.run(3);
      const cast = side.cues("hit").filter((cue) => cue.source === side.mine[0].id && cue.type === "arts");
      count += cast.filter((cue) => cue.crit).length;
    }
    return count;
  };
  assert.ok(crits(backed(["fatal-precision"])) > crits(NONE));
});

test("Emergency Rescue heals once, and not after a fatal blow", () => {
  const { below, heal } = n("emergency-rescue");
  const { with: on } = both(rows(), backed(["emergency-rescue"]));
  const [me, other] = on.mine;
  const [foe] = on.enemies;
  me.hp = me.maxHp * (below / 100) + 10;
  blow(on, foe, me, { amount: 20 });
  near(me.hp, me.maxHp * ((below + heal) / 100) - 10);
  me.hp = me.maxHp * 0.2;
  blow(on, foe, me, { amount: 1 });
  near(me.hp, me.maxHp * 0.2 - 1);
  other.hp = 5;
  blow(on, foe, other);
  assert.ok(!other.alive);
});

test("For the Fallen waits for three, and does not count a sacrifice", () => {
  const { atk, points } = n("for-the-fallen");
  const ids = strangers(5);
  const pair = both(ids.map((id, index) => one(id, index)), backed(["for-the-fallen"]));
  const survivor = pair.with.mine[4];
  const plain = pair.plain.mine[4];
  const settle = () => [pair.with, pair.plain].forEach((side) => side.run(0.1, side.fight.fighters));
  for (const index of [0, 1, 2]) {
    settle();
    near(gains(plain, survivor).attack, 0);
    pair.with.mine[index].hp = 1;
    blow(pair.with, pair.with.enemies[0], pair.with.mine[index]);
  }
  settle();
  near(gains(plain, survivor).attack, atk / 100);
  near(survivor.armor - plain.armor, points);

  const kazdel = UNITS.filter(({ traits }) => traits.includes("kazdel")).map(({ id }) => id);
  const furnace = both(kazdel.map((id, index) => one(id, index ? index - 1 : FURNACE)), backed(["for-the-fallen"])).with;
  const gone = furnace.mine.filter(({ sacrificed }) => sacrificed).length;
  assert.ok(gone > 0, "nobody was sacrificed");
  const standing = furnace.mine.filter(({ alive, npc }) => alive && !npc);
  for (const unit of standing.slice(0, 2)) {
    unit.hp = 1;
    blow(furnace, furnace.enemies[0], unit, { amount: 1e7 });
  }
  assert.ok(standing.slice(2).every(({ buffs }) => !buffs.has("for-the-fallen")));
});

test("Mentors counts cheap units", () => {
  const cost = (wanted: number[]) => strangers(1, (id) => wanted.includes(unitDef(id).cost))[0];
  const [low, two, high] = [cost([1]), cost([2]), cost([4, 5])];
  const pair = both([one(low, 0), one(two, 1), one(high, 2)], backed(["mentors"]));
  pair.with.mine.forEach((unit, index) => {
    const got = gains(pair.plain.mine[index], unit);
    near(got.health, index === 2 ? (2 * n("mentors").health) / 100 : 0);
    near(got.speed, index === 2 ? (2 * n("mentors").speed) / 100 : 0);
  });
});

test("Colossus makes a team larger, and no other augment does", () => {
  for (const { id } of AUGMENTS) assert.equal(sizeOf([{ id }]), id === "colossus" ? 1.15 : 1, id);
  assert.equal(sizeOf([]), 1);
});

test("Colossus, All Hands on Deck, Backs to the Wall and Rising Tempo", () => {
  const got = (id: string, lost = 0, count = 0) => {
    const pair = both(rows(), backed([id], lost, count));
    return gains(pair.plain.mine[0], pair.with.mine[0]);
  };
  near(got("colossus").health, n("colossus").health / 100);
  near(got("all-hands").health, -n("all-hands").health / 100);
  near(got("backs-to-the-wall", 50).health, n("backs-to-the-wall").health / 2);
  near(got("backs-to-the-wall", 50).speed, n("backs-to-the-wall").speed / 2);
  near(got("backs-to-the-wall").speed, 0);
  near(got("rising-tempo", 0, 0).speed, n("rising-tempo").speed / 100);
  near(got("rising-tempo", 0, 5).speed, (n("rising-tempo").speed + 5 * n("rising-tempo").each) / 100);
});

test("health from several augments adds up before it multiplies", () => {
  const pair = both([one(A, 2), one(B, 3)], backed(["colossus", "hold-the-gate", "twin-gatekeepers"]));
  near(gains(pair.plain.mine[0], pair.with.mine[0]).health, (n("colossus").health + 2 * n("hold-the-gate").health + n("twin-gatekeepers").health) / 100);
});

test("helpers of traits gain nothing", () => {
  const kazdel = UNITS.filter(({ traits }) => traits.includes("kazdel")).map(({ id }) => id);
  const team = kazdel.map((id, index) => one(id, index ? index - 1 : FURNACE));
  const { with: on, plain } = both(team, backed(["second-phase-3", "field-dressing-3", "close-ranks", "suppressing-fire", "for-the-fallen"]));
  const [helper] = on.mine.filter(({ npc }) => npc);
  assert.ok(helper, "Theresa did not come");
  for (const side of [on, plain]) side.run(6, side.fight.fighters);
  assert.equal(helper.buffs.size, plain.mine.find(({ npc }) => npc)!.buffs.size);
  helper.hp = 1;
  const other = plain.mine.find(({ npc }) => npc)!;
  near(blow(on, helper, on.enemies[0]), blow(plain, other, plain.enemies[0]));
  near(helper.hp, 1);
});

test("a match brings its players' augments into fights, copies included, and none to game enemies", () => {
  const game = new Game(3);
  game.setProtection(true);
  game.grantAugment(game.players[0], "colossus");
  game.players[0].health = 70;
  game.skipPhase();
  const [own] = game.matches.filter(({ home }) => home === 0);
  assert.deepEqual(own.fight.backing, [{ augments: [{ id: "colossus", count: 0 }], lost: START_HEALTH - 70 }, { augments: [], lost: 0 }]);

  const odd = new Game(3);
  odd.setProtection(true);
  while (odd.stage < 2) odd.skipRound();
  const out = odd.players[7];
  (odd as unknown as { eliminate(player: typeof out): void }).eliminate(out);
  for (const player of odd.living()) {
    odd.grantAugment(player, "colossus");
    if (!player.board.some(Boolean)) player.board[0] = { uid: 99000 + player.id, id: A, star: 1, items: [] } satisfies OwnedUnit;
  }
  odd.skipPhase();
  const copied = odd.matches.find(({ ghost }) => ghost)!;
  assert.ok(copied.fight.backing.every(({ augments }) => augments.some(({ id }) => id === "colossus")));
});

test("a fighter counts its attacks, the SP it spends and the damage it takes", () => {
  const { plain } = both([one(A, 2)], NONE);
  const [unit] = plain.mine;
  unit.twin = 0.5;
  unit.maxSp = 60;
  unit.sp = 0;
  plain.run(12);
  const attacks = plain.cues("attack").filter(({ id }) => id === unit.id).length;
  // The last one may still be on its way.
  assert.ok(attacks > 3 && attacks - unit.attacks <= 1 && unit.attacks <= attacks, `${unit.attacks} of ${attacks}`);
  assert.ok(unit.casts > 0);
  assert.equal(unit.spent, 60 * unit.casts);
  const [foe] = plain.enemies;
  const before = foe.taken;
  const dealt = blow(plain, unit, foe);
  assert.ok(dealt > 0);
  assert.equal(foe.taken - before, dealt);
});

test("Blood Debt adds to the Infamy of each fallen Despot, for its owner alone", () => {
  const ursus = UNITS.filter(({ traits }) => traits.includes("ursus")).map(({ id }) => id);
  const spots = [0, 1, 2, 3, 4, 5, 6, 21, 22, 23];
  const field = (many: number) => ursus.slice(0, many).map((id, index) => one(id, spots[index]));
  for (const count of [3, 5, 7])
    for (const side of [0, 1] as const) {
      const pair = both(field(count), NONE);
      const own = backed(["blood-debt"]);
      const fight = new Fight(field(count), DUMMIES(), 1, 1, side ? [NONE, own] : [own, NONE]);
      const fell = (which: Fight) => {
        for (const unit of which.fighters) unit.stunned = 99;
        for (let step = 0; step < 4; step++) which.step();
        const { target } = which.cues.find((cue) => cue.kind === "mark" && which.fighters[cue.target].side === 1) as Extract<Cue, { kind: "mark" }>;
        const despot = which.fighters[target];
        blow({ fight: which }, which.fighters[0], despot, { amount: 1e9 });
        return which.infamy[0];
      };
      const usual = fell(pair.plain.fight);
      assert.ok(usual > 0);
      assert.equal(fell(fight), usual + (side ? 0 : n("blood-debt").infamy), `${count} on side ${side}`);
      assert.equal(fight.infamy[1], 0);
    }
});

const of = (trait: string) => UNITS.filter(({ traits }) => traits.includes(trait)).map(({ id }) => id);

test("Eternal Flame strengthens Kazdel units by the fights with a sacrifice, and no one else", () => {
  const [a, b] = of("kazdel");
  const stranger = strangers(1, (id) => !unitDef(id).traits.includes("kazdel"))[0];
  const holder = strangers(2, (id) => !unitDef(id).traits.includes("kazdel") && id !== stranger)[1];
  const team = [one(a, 1), one(b, 2), one(holder, 3, [emblemParts("kazdel")]), one(stranger, 4)];
  const pair = both(team, backed(["eternal-flame"], 0, 8));
  const share = (8 * n("eternal-flame").each) / 100;
  pair.with.mine.forEach((unit, index) => {
    const got = gains(pair.plain.mine[index], unit);
    for (const key of ["health", "attack", "power"] as const) near(got[key], index < 3 ? share : 0, `${unit.defId} ${key}`);
    near(got.speed, 0);
  });
});

test("Landship Crew counts different classes at half strength, emblems too, while Rhodes Island is active", () => {
  const { share } = n("landship-crew");
  const kind = (id: string) => TRAIT_BY_ID.get(id)!.kind;
  const ids = of("rhodes");
  const amp = (team: Entrant[]) => {
    const pair = both(team, backed(["landship-crew"]));
    const traits = team.flatMap(({ defId, items }) => traitsOf(defId, items));
    const count = (wanted: string) => new Set(traits.filter((id) => kind(id) === wanted)).size;
    return { plain: pair.plain.mine[0], more: pair.with.mine[0], origins: count("origin"), classes: count("class") };
  };
  const { tiers } = TRAIT_BY_ID.get("rhodes")!;
  const team = () => ids.slice(0, tiers[0]).map((id, index) => one(id, index));
  const own = amp(team());
  const each = own.plain.amp / own.origins;
  assert.ok(each > 0 && own.classes > 1);
  near(own.more.amp, each * (own.origins + (own.classes * share) / 100));
  // A class of an emblem is one more.
  const missing = TRAITS.find(({ id, kind: its, tiers: steps }) => its === "class" && steps.length > 1 && !team().some(({ defId }) => unitDef(defId).traits.includes(id)))!.id;
  const [first, ...rest] = team();
  const worn = amp([{ ...first, items: [{ uid: uid++, parts: emblemParts(missing) }] }, ...rest]);
  assert.equal(worn.classes, own.classes + 1);
  near(worn.more.amp - own.more.amp, (each * share) / 100);
  const few = amp(team().slice(0, tiers[0] - 1));
  assert.equal(few.more.amp, few.plain.amp);
  assert.equal(few.more.maxHp, few.plain.maxHp);
});

test("the star levels of Family Reunion count in a fight as well", () => {
  const [a, b] = of("sui");
  const { stars } = n("family-reunion");
  const team = (reunion?: number) => [{ ...one(a, 1, [], 3), reunion }, one(b, 2, [], 1)];
  const count = (reunion?: number) => new Fight(team(reunion), DUMMIES(), 1).trait(0, "sui")!.count;
  assert.deepEqual([count(), count(stars)], [4, 4 + stars]);
  // It reaches the next breakpoint, so its shares are at work too.
  const { tiers } = TRAIT_BY_ID.get("sui")!;
  assert.ok(tiers.includes(5));
  const plain = new Fight(team(), DUMMIES(), 1).fighters[0];
  const more = new Fight(team(stars), DUMMIES(), 1).fighters[0];
  assert.ok(more.maxHp > plain.maxHp);
  assert.equal(more.reunion, stars);
});

test("both holders of a Kingpin are Mob Bosses", () => {
  const ids = of("siracusa").slice(0, 4);
  const team = (holders: number) => ids.map((id, index) => one(id, index, index < holders ? [["kingpin"]] : []));
  assert.ok(traitNumbers(TRAIT_BY_ID.get("siracusa")!, 2).focus > 0);
  const { plain } = both(team(2), NONE);
  const foe = plain.enemies[0];
  for (const unit of plain.mine) unit.target = foe.id;
  const [first, second, third] = plain.mine.map((unit) => blow(plain, unit, foe) / (1 + unit.amp));
  assert.ok(first > third && second > third);
});

test("four augments of origins strengthen its units a little, emblem holders included, and no one else", () => {
  for (const [id, trait] of [["family-reunion", "sui"], ["third-halo", "laterano"], ["made-man", "siracusa"], ["deeper-waters", "abyssal"]]) {
    const member = of(trait)[0];
    const [holder, stranger] = strangers(2, (other) => !unitDef(other).traits.includes(trait));
    const pair = both([one(member, 1), one(holder, 2, [emblemParts(trait)]), one(stranger, 3)], backed([id]));
    const { more } = n(id);
    assert.ok(more > 0);
    pair.with.mine.forEach((unit, index) => {
      const got = gains(pair.plain.mine[index], unit);
      for (const key of ["health", "attack", "power"] as const) near(got[key], index < 2 ? more / 100 : 0, `${id} ${unit.defId} ${key}`);
      near(got.speed, 0);
    });
  }
});
