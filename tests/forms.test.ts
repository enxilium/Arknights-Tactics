import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSet } from "../lib/game/check-set.ts";
import { Fight, STEP, type Entrant, type Fighter } from "../lib/game/combat.ts";
import { bestForm, carryToForms, labelOf } from "../lib/game/forms.ts";
import { emblemOf, emblemParts } from "../lib/game/items.ts";
import { Game, type OwnedUnit, type Player } from "../lib/game/game.ts";
import { Pool } from "../lib/game/pool.ts";
import * as R from "../lib/game/rules.ts";
import { ALL_UNITS, baseOf, formsOf, replaceSet, TRAITS, UNITS, unitDef, type SetData, type UnitDef } from "../lib/game/set.ts";
import { skillNumbers } from "../lib/game/skills.ts";
import { countTraits } from "../lib/game/traits.ts";

/** The frozen set has no one with forms, so Amiya joins it here. */
const clip = (name: string, duration: number, hits: number[]) => ({ name, duration, hits });
const alter = (id: string, trait: string, part: Pick<UnitDef, "role" | "range">, code: string, clips: UnitDef["skill"]["clips"]): UnitDef => ({
  id, name: "Amiya", cost: 5, traits: ["laterano", trait], ...part, job: "arts-caster", sprite: { source: "fexli", asset: id }, formOf: "amiya",
  skill: { code, name: code, numbers: {}, clips },
});
const FORMS = [
  alter("amiya-caster", "caster", { role: "caster", range: 4 }, "premonition", { open: clip("A_Skill_Begin", 2, []), hold: clip("A_Skill_Loop", 1.667, []) }),
  alter("amiya-guard", "swordmaster", { role: "fighter", range: 1 }, "yingxiao", { strike: clip("Skill_2", 3, [0.6, 0.8, 1, 1.1, 1.3, 1.4, 1.6, 1.8, 1.9, 2.3]) }),
  alter("amiya-medic", "supporter", { role: "support", range: 3 }, "visionofmercy", { strike: clip("Skill_2_Begin", 1.8, [1.1]), attack: clip("Skill_2_Attack", 1.6, [0.6]) }),
];
const AMIYA: UnitDef = { ...FORMS[0], id: "amiya", traits: ["laterano"], formOf: undefined, skill: { code: "plain-blast", name: "Spirit Burst", numbers: {}, clips: {} } };
delete AMIYA.formOf;
const SET: SetData = { units: [...ALL_UNITS, AMIYA, ...FORMS], traits: [...TRAITS] };
replaceSet(SET);

const seat = (game: Game, level = 8): Player => {
  const [me] = game.players;
  me.board.fill(null);
  me.level = level;
  return me;
};
let next = 9000;
const make = (id: string, star = 1): OwnedUnit => ({ uid: next++, id, star, items: [] });
const near = (actual: number, expected: number, what = "") =>
  assert.ok(Math.abs(actual - expected) <= Math.max(1, Math.abs(expected) * 0.01), `${what} ${actual} is not ${expected}`);

// ---- The editor ----------------------------------------------------------------
test("forms follow an edit to their unit, and nothing else changes them", () => {
  const edited = (change: Partial<UnitDef>) => carryToForms(SET, { ...SET, units: SET.units.map((unit) => (unit === AMIYA ? { ...unit, ...change } : unit)) });
  const forms = ({ units }: SetData) => units.filter(({ formOf }) => formOf === "amiya");
  assert.deepEqual(carryToForms(SET, SET), SET);
  assert.ok(forms(edited({ cost: 4 })).every(({ cost }) => cost === 4));
  assert.deepEqual(forms(edited({ traits: ["ursus"] })).map(({ traits }) => traits), [["ursus", "caster"], ["ursus", "swordmaster"], ["ursus", "supporter"]]);
  assert.deepEqual(checkSet(edited({ cost: 4, traits: ["ursus"] })).problems, []);
  assert.deepEqual(forms(carryToForms(SET, { ...SET, units: SET.units.filter((unit) => unit !== AMIYA) })), []);
});

test("forms are told apart by their own trait", () => {
  assert.deepEqual([AMIYA, ...FORMS].map(labelOf), ["Amiya", "Amiya (Caster)", "Amiya (Swordmaster)", "Amiya (Supporter)"]);
});

// ---- The set -------------------------------------------------------------------

test("only the unit itself is sold, and its forms are known", () => {
  assert.ok(UNITS.some(({ id }) => id === "amiya") && !UNITS.some(({ formOf }) => formOf));
  assert.deepEqual(formsOf("amiya").map(({ id }) => id), FORMS.map(({ id }) => id));
  assert.deepEqual(["amiya", "amiya-guard", "chen"].map(baseOf), ["amiya", "amiya", "chen"]);
  assert.deepEqual(formsOf("chen"), []);
});

test("a set with forms that do not fit is refused", () => {
  const after = (change: (units: UnitDef[]) => unknown) => {
    const set: SetData = structuredClone(SET);
    change(set.units);
    return checkSet(set).problems.map(({ text }) => text).join(" ");
  };
  const find = (units: UnitDef[], id: string) => units.find((unit) => unit.id === id)!;
  assert.equal(after(() => {}), "");
  assert.equal(checkSet(structuredClone(SET)).set.units.at(-1)!.formOf, "amiya");
  assert.match(after((units) => (find(units, "amiya-guard").cost = 4)), /costs the same/);
  assert.match(after((units) => (find(units, "amiya-guard").traits = ["swordmaster"])), /keeps the traits/);
  assert.match(after((units) => (find(units, "amiya-guard").formOf = "nobody")), /not in the set/);
  assert.match(after((units) => (find(units, "amiya-guard").formOf = "amiya-medic")), /not in the set/);
  assert.match(after((units) => units.splice(-2)), /second form/);
});

test("forms share one stock", () => {
  const pool = new Pool();
  const all = R.POOL_SIZE[5];
  assert.ok(pool.take("amiya", 3));
  assert.equal(pool.left("amiya-medic"), all - 3);
  pool.give("amiya-guard", 3);
  assert.equal(pool.left("amiya"), all);
  assert.throws(() => pool.give("amiya-caster"), /Too many/);
});

test("two forms count once for the trait they share and once each for their own", () => {
  const counts = new Map(countTraits(["amiya-caster", "amiya-guard", "exusiai"]).map(({ def, count }) => [def.id, count]));
  assert.deepEqual(["laterano", "caster", "swordmaster"].map((id) => counts.get(id)), [2, 1, 1]);
});

// ---- In a match ------------------------------------------------------------------

test("the form is asked for when she is fielded, and a change during a fight waits for the next one", () => {
  const game = new Game(4);
  const me = seat(game);
  me.bench[0] = make("amiya");
  const { uid } = me.bench[0];
  assert.equal(game.unformed(me), null, "nothing is asked on the bench");
  game.move(me, { area: "bench", index: 0 }, { area: "board", index: 3 });
  assert.equal(game.unformed(me)!.uid, uid);
  assert.ok(!game.takeForm(me, uid, "chen") && !game.takeForm(me, uid, "amiya") && !game.takeForm(me, 1, "amiya-guard"));
  assert.ok(game.takeForm(me, uid, "amiya-guard"));
  assert.equal(game.unformed(me), null);
  assert.ok(!game.takeForm(me, uid, "amiya-guard"), "nothing changes");
  assert.ok(game.takeForm(me, uid, "amiya-medic"));
  // Benched and fielded again, she stays as she was.
  game.move(me, { area: "board", index: 3 }, { area: "bench", index: 0 });
  game.move(me, { area: "bench", index: 0 }, { area: "board", index: 3 });
  assert.equal(game.unformed(me), null);
  game.skipPhase();
  assert.equal(game.phase, "combat");
  assert.equal(game.matchOf(0)!.match.fight.fighters.find((one) => one.side === 0 && one.uid === uid)!.defId, "amiya-medic");
  assert.ok(game.takeForm(me, uid, "amiya-guard"));
  const form = () => game.matchOf(0)!.match.fight.fighters.find((one) => one.side === 0 && one.uid === uid)!.defId;
  assert.equal(form(), "amiya-medic", "she fights on as she was");
  game.skipRound();
  game.skipPhase();
  assert.equal(form(), "amiya-guard");
});

test("everything asked is listed, with the offer of augments first since it alone cannot wait", () => {
  const game = new Game(4);
  const me = seat(game);
  game.grantAugment(me, "made-to-order");
  me.board[3] = make("amiya");
  const [pick] = me.offers;
  assert.deepEqual(game.questions(me), [me.board[3], pick]);
  const augments = { uid: 1, kind: "augment" as const, options: ["0"], cards: [] };
  me.offers.push(augments);
  assert.deepEqual(game.questions(me), [augments, me.board[3], pick]);
  me.offers = [pick];
  while (game.phase !== "carousel") game.skipPhase();
  assert.ok(!game.questions(me).includes(me.board[3]!), "her form is not asked for on the carousel");
});

test("a form that was not chosen in time is lent for the fight, and the question stays", () => {
  const game = new Game(4);
  const me = seat(game);
  me.board[3] = make("amiya");
  me.board[4] = make("chen");
  game.skipPhase();
  assert.equal(game.matchOf(0)!.match.fight.fighters.find(({ side, tile }) => side === 0 && tile === 3)!.defId, "amiya-guard");
  assert.equal(game.unformed(me)!.uid, me.board[3]!.uid);
});

test("the Supporter form brings its item, and takes it along", () => {
  const game = new Game(4);
  const me = seat(game);
  const supporter = UNITS.find(({ traits, id }) => traits.includes("supporter") && id !== "amiya")!;
  me.board[2] = make(supporter.id);
  me.board[3] = make("amiya");
  const aid = () => me.items.filter(({ parts }) => parts[0] === "aid").length;
  game.takeForm(me, me.board[3]!.uid, "amiya-medic");
  assert.equal(aid(), 1);
  game.takeForm(me, me.board[3]!.uid, "amiya-guard");
  game.skipPhase();
  assert.equal(aid(), 0);
});

test("copies combine in any form, keep the one that was chosen, and all return to the pool", () => {
  const game = new Game(4);
  const me = seat(game);
  const total = game.pool.left("amiya");
  const give = (unit: OwnedUnit, index: number) => {
    game.pool.take(unit.id);
    me.bench[index] = unit;
  };
  give(make("amiya"), 0);
  give(make("amiya-guard"), 1);
  me.gold = 50;
  me.shop[0] = null;
  game.pool.take("amiya");
  me.shop[0] = "amiya";
  assert.ok(game.buy(me, 0));
  const owned = me.bench.flatMap((unit) => unit ?? []);
  assert.deepEqual(owned.map(({ id, star }) => [id, star]), [["amiya-guard", 2]]);
  assert.equal(game.pool.left("amiya"), total - 3);
  assert.ok(game.sell(me, { area: "bench", index: me.bench.findIndex(Boolean) }));
  assert.equal(game.pool.left("amiya"), total);
});

test("a fielded form is kept when copies on the bench join it", () => {
  const game = new Game(4);
  const me = seat(game);
  me.board[3] = make("amiya-caster");
  me.bench[0] = make("amiya-guard");
  game.pool.take("amiya", 3);
  me.shop[0] = "amiya";
  me.gold = 50;
  game.buy(me, 0);
  assert.deepEqual([me.board[3]!.id, me.board[3]!.star, me.bench.some(Boolean)], ["amiya-caster", 2, false]);
});

test("the best form is the one whose trait does the most", () => {
  const of = (trait: string, count: number) => UNITS.filter(({ traits, id }) => traits.includes(trait) && id !== "amiya").slice(0, count).map(({ id }) => id);
  for (const { id, traits } of FORMS) {
    const { tiers } = TRAITS.find((trait) => trait.id === traits[1])!;
    const others = of(traits[1], tiers[0] - 1);
    assert.equal(bestForm(others, "amiya"), id, `${others}`);
    // It does not matter which form she is in now.
    assert.equal(bestForm(others, "amiya-caster"), id);
  }
});

test("bots never fight without a form, and matches end with every copy accounted for", () => {
  let seen = 0;
  for (const seed of [1, 2, 3]) {
    const game = new Game(seed, { human: false });
    for (const player of game.players) {
      game.pool.take("amiya");
      player.bench[0] = make("amiya");
    }
    for (let guard = 0; game.phase !== "over"; guard++) {
      assert.ok(guard < 2000);
      game.skipPhase();
      if (game.phase !== "combat") continue;
      for (const { fight } of game.matches)
        for (const { defId, npc } of fight.fighters) {
          if (npc) continue;
          assert.equal(formsOf(defId).length, 0, defId);
          if (unitDef(defId).formOf) seen++;
        }
    }
  }
  assert.ok(seen > 0);
});

// ---- Her skills --------------------------------------------------------------------

/** She stands before enemies who do nothing and hardly notice damage. */
function stage(id: string, tiles: number[]) {
  const entrant = (defId: string, tile: number, uid: number): Entrant => ({ uid, defId, star: 1, items: [], tile });
  const fight = new Fight([entrant(id, 3, 0)], tiles.map((tile, index) => entrant("damazti", tile, 50 + index)), 1);
  const [me, ...foes] = fight.fighters;
  for (const foe of foes) {
    foe.rescue = 0;
    foe.maxHp = foe.hp = 1e6;
    foe.base.armor = foe.base.resist = 200;
  }
  me.crit = 0;
  const step = () => {
    for (const foe of foes) foe.stunned = 99;
    fight.step();
  };
  const until = (done: () => boolean) => {
    for (let guard = 0; !done(); guard++) {
      assert.ok(guard < 2000, id);
      step();
    }
  };
  const hits = () => fight.cues.flatMap((cue) => (cue.kind === "hit" && cue.source === me.id ? [cue] : []));
  const before = { attack: me.attack, power: me.power, maxHp: me.maxHp };
  /** Starts the skill at once, and forgets whatever came before it. */
  const use = () => {
    until(() => !me.action);
    me.sp = me.maxSp;
    until(() => !!me.using);
    fight.cues.length = 0;
  };
  return { fight, me, foes, step, until, hits, use, before, run: (time: number) => { for (let left = time; left > 0; left -= STEP) step(); }, n: skillNumbers(unitDef(id)) };
}

/** The rows of a fight that broke, and when. Side 0 sits at row 7, and side 1 at row 0. */
const broken = (fight: Fight) => fight.cues.flatMap((cue) => (cue.kind === "shatter" ? [cue] : []));

test("Premonition breaks every row in turn, from her own edge to the far one, and only then attacks again", () => {
  const { fight, me, use, until } = stage("amiya-caster", [3]);
  use();
  until(() => !me.using);
  assert.deepEqual(broken(fight).map(({ row }) => row), [7, 6, 5, 4, 3, 2, 1, 0]);
  const last = fight.cues.findLastIndex(({ kind }) => kind === "shatter");
  assert.ok(!fight.cues.slice(0, last).some((cue) => cue.kind === "attack" && cue.id === me.id));
});

test("the other side sees Premonition from where it sits", () => {
  const fight = new Fight([{ uid: 1, defId: "damazti", star: 1, items: [], tile: 3 }], [{ uid: 2, defId: "amiya-caster", star: 1, items: [], tile: 3 }], 1);
  const [foe, me] = fight.fighters;
  foe.hp = foe.maxHp = 1e6;
  me.sp = me.maxSp;
  for (let time = 0; time < 9 && broken(fight).length < 8; time += STEP) {
    foe.stunned = 99;
    fight.step();
  }
  assert.deepEqual(broken(fight).map(({ row }) => row), [0, 1, 2, 3, 4, 5, 6, 7]);
});

test("a row hurts who stands on it as it breaks, and for as long as it stays broken", () => {
  const { fight, me, foes, use, run, until, hits, n } = stage("amiya-caster", [3, 24]);
  for (const foe of foes) foe.base.resist = 0;
  use();
  until(() => broken(fight).some(({ row }) => row === foes[0].hex.row));
  const [first] = hits();
  assert.deepEqual([first.target, first.type, hits().length], [foes[0].id, "arts", 1]);
  near(first.amount, me.power * n.damage, "as it breaks");
  run(n.time + 1.5);
  const from = (foe: Fighter) => hits().filter(({ target, type }) => target === foe.id && type === "arts");
  const after = from(foes[0]).slice(1);
  near(after.reduce((sum, { amount }) => sum + amount, 0), me.power * n.burn * n.time, "while it is broken");
  // The one at the back is hurt later, by the same.
  run(4);
  assert.equal(from(foes[1]).length, after.length + 1);
});

test("whoever steps onto broken ground is hurt, and whoever leaves it is not", () => {
  const { fight, foes, use, run, until, hits } = stage("amiya-caster", [3]);
  const [foe] = foes;
  const home = foe.hex;
  use();
  until(() => broken(fight).length === 1);
  assert.equal(hits().length, 0);
  foe.hex = { col: 0, row: 7 };
  run(1.1);
  const there = hits().length;
  assert.ok(there >= 2);
  foe.hex = { ...home, row: 0 };
  run(0.6);
  assert.equal(hits().length, there);
});

test("a stun leaves the rest of the rows whole, and those that are broken stay broken", () => {
  const { fight, me, foes, use, run, until, hits } = stage("amiya-caster", [3]);
  use();
  until(() => broken(fight).some(({ row }) => row === foes[0].hex.row));
  const { length } = broken(fight);
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
  (fight as any).stun(me, 5);
  const before = hits().length;
  run(2);
  assert.equal(broken(fight).length, length);
  assert.ok(hits().length > before);
});

test("Shadowless slashes the weakest enemy nearby ten times, unseen", () => {
  const { me, foes, use, step, run, until, hits, before, n } = stage("amiya-guard", [3, 2, 24]);
  foes[1].hp = 5e5;
  foes[2].hp = 10;
  use();
  step();
  until(() => {
    assert.ok(!me.using || hits().length === 10 || [...me.buffs.values()].some(({ mods }) => mods.hidden), "seen before the last slash");
    return !me.using;
  });
  assert.equal(hits().length, 10);
  assert.ok(hits().every(({ target }) => target === foes[1].id), "the weakest of all is out of reach");
  assert.deepEqual(hits().map(({ type }) => type), [...Array(9).fill("arts"), "true"]);
  near(hits().at(-1)!.amount, (2 * before.attack * n.damage) / 100, "the last slash");
  run(0.6);
  assert.ok(![...me.buffs.values()].some(({ mods }) => mods.hidden), "she is seen again");
});

test("Shadowless moves on when an enemy falls", () => {
  const { foes, use, until, hits, me } = stage("amiya-guard", [3, 2]);
  foes[1].hp = 5;
  use();
  until(() => !me.using);
  assert.ok(!foes[1].alive);
  assert.equal(hits().filter(({ target }) => target === foes[0].id).length, 9);
});

test("a stun does not leave her unseen", () => {
  const { me, use, run, fight } = stage("amiya-guard", [3]);
  use();
  run(0.6);
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
  (fight as any).stun(me, 2);
  assert.equal(me.using, null);
  run(0.7);
  assert.ok( ![...me.buffs.values()].some(({ mods }) => mods.hidden));
});

test("Vision of Mercy slows everyone in range, then strikes two at once", () => {
  const { me, foes, use, run, until, hits, n } = stage("amiya-medic", [3, 2, 24]);
  const speed = foes[0].speed;
  use();
  until(() => hits().length > 0);
  assert.deepEqual(new Set(hits().map(({ target }) => target)), new Set([foes[0].id, foes[1].id]));
  run(0.1);
  near(foes[0].speed * 100, speed * (100 - n.slow), "speed");
  near(foes[2].speed * 100, speed * 100, "speed out of range");
  const first = hits().length;
  run(2);
  const later = hits().slice(first);
  assert.ok(later.length >= 2 && later.length % 2 === 0 && later.every(({ type }) => type === "true"));
  near(later[0].amount, me.power * n.shot, "damage");
});

test("a form that brings the trait of an emblem returns the emblem", () => {
  const game = new Game(5);
  const me = seat(game);
  const amiya = make("amiya");
  amiya.items.push({ uid: next++, parts: emblemParts("caster") });
  me.board[0] = amiya;
  assert.ok(game.takeForm(me, amiya.uid, "amiya-guard"));
  assert.deepEqual(amiya.items.map(emblemOf), ["caster"]);
  assert.ok(game.takeForm(me, amiya.uid, "amiya-caster"));
  assert.deepEqual([amiya.items, me.items.map(emblemOf)], [[], ["caster"]]);
});

test("a trait an emblem already gives is no reason to take a form", () => {
  const casters = UNITS.filter(({ id, traits }) => id !== "amiya" && traits.includes("caster")).slice(0, 3).map(({ id }) => id);
  assert.equal(bestForm(casters, "amiya"), "amiya-caster");
  assert.notEqual(bestForm([...casters, ...UNITS.filter(({ traits }) => traits.includes("swordmaster")).slice(0, 1).map(({ id }) => id)], "amiya", [{ uid: 1, parts: emblemParts("caster") }]), "amiya-caster");
});
