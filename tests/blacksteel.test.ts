// Blacksteel: its four units, and the power armor that fights beside them.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ALONE, type Backing } from "../lib/game/augments/fight.ts";
import { Fight, type Entrant } from "../lib/game/combat.ts";
import { Game } from "../lib/game/game.ts";
import { distance, hexIndex, toArena } from "../lib/game/hex.ts";
import type { Item } from "../lib/game/items.ts";
import { FURNACE } from "../lib/game/kazdel.ts";
import { SUITS, TRAIT_BY_ID, unitDef } from "../lib/game/set.ts";
import { skillNumbers } from "../lib/game/skills.ts";
import { describeTrait } from "../lib/game/traits.ts";
import { emblem, near, wearing, stage } from "./stage.ts";

const numbersOf = (id: string) => skillNumbers(unitDef(id));

// ---- The units ----------------------------------------------------------------

test("Liskarm: whoever attacks her is struck, and enemies beside her are stunned at the end", () => {
  const n = numbersOf("liskarm");
  const { fight, me, enemies: [close, far], begin, until, step, hurt, seen } = stage("liskarm", { foes: [[3, 3], [3, 1]] });
  const { armor } = me;
  begin();
  until(() => me.stance, "no stance");
  step();
  assert.ok(Math.abs(me.armor - armor * (1 + n.guard / 100)) < 0.01);
  const arcs = (foe: typeof far) => fight.cues.flatMap((cue) => (cue.kind === "hit" && cue.source === me.id && cue.target === foe.id && cue.type === "arts" ? [cue] : []));
  assert.equal(arcs(far).length, 0);
  hurt(far, me, 10, "physical", "attack");
  assert.equal(arcs(far).length, 1);
  near(arcs(far)[0]?.amount ?? 0, (me.attack * n.arc) / 100);
  hurt(far, me, 10, "physical", "ability");
  assert.equal(arcs(far).length, 1, "only attacks");
  assert.equal(seen.filter(({ kind }) => kind === "status").length, 0);
  until(() => !me.using, "it never ends");
  assert.deepEqual(seen.flatMap((cue) => (cue.kind === "status" ? [[cue.target, cue.time]] : [])), [[close.id, n.stun]]);
});

test("Vanilla: a sweep, and a shield for each enemy it hits", () => {
  const n = numbersOf("vanilla");
  const { me, enemies: [one, two, far], begin, finish, hits } = stage("vanilla", { foes: [[3, 3], [2, 3], [3, 1]] });
  begin();
  finish();
  for (const foe of [one, two]) near(hits(foe).at(-1)!.amount, (me.attack * n.damage) / 100);
  assert.equal(hits(far).length, 0);
  near(me.shield, (me.maxHp * (n.shield + 2 * n.more)) / 100);
});

test("Jessica: smoke around her, and more attack for herself", () => {
  const n = numbersOf("jessica");
  const { me, friends: [beside, away], begin, until, step } = stage("jessica", { at: [3, 5], allies: [{ at: [4, 5] }, { at: [6, 5] }] });
  const before = [me.attack, beside.attack];
  begin();
  until(() => me.stance, "no stance");
  step();
  const dodge = (one: typeof me) => [...one.buffs.values()].reduce((sum, { mods }) => sum + (mods.dodge ?? 0), 0);
  assert.deepEqual([me, beside, away].map(dodge), [n.dodge / 100, n.dodge / 100, 0]);
  near(me.attack, before[0] * (1 + n.atk / 100));
  near(beside.attack, before[1]);
});

test("Franka: attacks hit harder, and by chance ignore armor", () => {
  const n = numbersOf("franka");
  const def = unitDef("franka");
  const strike = (chance: number) => {
    const own = def.skill.numbers;
    def.skill.numbers = { chance };
    try {
      const { me, enemies: [foe], begin, until, run, hits } = stage("franka");
      foe.base.armor = 100;
      begin();
      until(() => me.stance, "no stance");
      const from = hits().length;
      run(4);
      const struck = hits().slice(from);
      assert.ok(struck.length > 1);
      return struck.map(({ amount, type }) => [amount / ((me.attack * n.damage) / 100), type] as const);
    } finally {
      def.skill.numbers = own;
    }
  };
  for (const [share, type] of strike(100)) assert.ok(type === "true" && Math.abs(share - 1) < 0.02, `${share}`);
  for (const [share, type] of strike(0)) assert.ok(type === "physical" && Math.abs(share - 0.5) < 0.02, `${share}`);
});

// ---- The power armor ------------------------------------------------------------

type Fielded = { id: string; star?: number; items?: Item[]; tile?: number };
const TILES = [3, 1, 5, 17, 15, 19];
/** A fight of these units against one that stands far away. */
function field(units: Fielded[], foes: Fielded[] = [{ id: "zuole", tile: 24 }], backing: Backing = ALONE) {
  const team = (list: Fielded[]): Entrant[] => list.map(({ id, star = 1, items = [], tile }, uid) => ({ uid, defId: id, star, items, tile: tile ?? TILES[uid] }));
  const fight = new Fight(team(units), team(foes), 1, 1, [backing, ALONE]);
  const [mine, theirs] = [0, 1].map((side) => fight.fighters.filter((one) => one.side === side && one.npc));
  return { fight, members: fight.fighters.filter((one) => one.side === 0 && !one.npc), mine, theirs };
}
const four: Fielded[] = [{ id: "liskarm" }, { id: "vanilla" }, { id: "franka" }, { id: "jessica" }];
const share = (level: number) => TRAIT_BY_ID.get("blacksteel")!.numbers!.share[level - 1] / 100;
const sum = (list: number[]) => list.reduce((total, one) => total + one, 0);

test("each breakpoint brings one suit of its own, for either side", () => {
  assert.equal(field(four.slice(0, 1)).mine.length, 0);
  for (const [index, count] of [2, 3, 4].entries())
    assert.deepEqual(field(four.slice(0, count)).mine.map(({ defId }) => defId), [SUITS[index].id]);
  const both = field(four, four.slice(0, 3));
  assert.deepEqual([...both.mine, ...both.theirs].map(({ defId }) => defId), [SUITS[2].id, SUITS[1].id]);
});

test("a suit has its share of what the units have, and grows with their stars and items", () => {
  for (const [index, count] of [2, 3, 4].entries()) {
    const { members, mine: [suit] } = field(four.slice(0, count));
    near(suit.maxHp, sum(members.map(({ maxHp }) => maxHp)) * share(index + 1), "health");
    near(suit.attack, sum(members.map(({ attack }) => attack)) * share(index + 1), "attack");
    near(suit.armor, sum(members.map(({ armor }) => armor)) / count, "armor");
    near(suit.resist, sum(members.map(({ resist }) => resist)) / count, "resistance");
    assert.deepEqual([suit.hp, suit.maxSp, suit.traits.length], [suit.maxHp, 0, 0]);
  }
  const plain = field(four.slice(0, 2)).mine[0];
  assert.ok(field([{ id: "liskarm", star: 2 }, four[1]]).mine[0].maxHp > plain.maxHp);
  assert.ok(field([{ id: "liskarm", items: [wearing(["attack", "attack"])] }, four[1]]).mine[0].attack > plain.attack);
});

test("its share takes in what Rhodes Island gives the units", () => {
  for (const [index, count] of [2, 3, 4].entries()) {
    const { fight, members, mine: [suit] } = field([...four.slice(0, count), { id: "stormeye" }, { id: "closure" }]);
    assert.ok(fight.trait(0, "rhodes"));
    const part = suit.maxHp / sum(members.slice(0, count).map(({ maxHp }) => maxHp));
    assert.ok(Math.abs(part - share(index + 1)) < 0.001, `${count} units: ${part}`);
  }
});

test("it stands in the middle of the front, or as near as there is room", () => {
  const free = field([{ id: "liskarm", tile: 0 }, { id: "vanilla", tile: 6 }]).mine[0];
  assert.deepEqual(free.hex, toArena(3, 0));
  const { fight, mine: [beside] } = field(four);
  assert.equal(distance(beside.hex, toArena(3, 0)), 1);
  assert.equal(new Set(fight.fighters.map(({ hex }) => hexIndex(hex))).size, fight.fighters.length);
});

/** The suit of so many units with five enemies beside it, who never move or fall. */
function brawl(count: number) {
  const { fight, mine: [suit], members } = field(four.slice(0, count).map((unit, index) => ({ ...unit, tile: 21 + index })), [21, 22, 23, 24, 25].map((tile) => ({ id: "damazti", tile })));
  for (const one of members) one.stunned = 1e6;
  const foes = fight.fighters.filter(({ side }) => side === 1);
  suit.base.armor = 1e9;
  for (const foe of foes) {
    foe.maxHp = foe.hp = 1e9;
    foe.base.armor = foe.base.resist = 0;
    foe.stunned = 1e6;
  }
  // Everyone beside it.
  const around = Array.from({ length: 56 }, (_, index) => ({ col: index % 7, row: Math.floor(index / 7) })).filter((hex) => distance(hex, { col: 3, row: 3 }) === 1);
  fight.stand(suit, { col: 3, row: 3 });
  foes.forEach((foe, index) => fight.stand(foe, around[index]));
  return { fight, suit, foes };
}
function attack({ fight, suit }: ReturnType<typeof brawl>) {
  const { attacks } = suit;
  const from = fight.cues.length;
  while (suit.attacks === attacks) fight.step();
  const cues = fight.cues.slice(from);
  return {
    hit: new Set(cues.flatMap((cue) => (cue.kind === "hit" && cue.source === suit.id ? [cue.target] : []))).size,
    amounts: cues.flatMap((cue) => (cue.kind === "hit" && cue.source === suit.id ? [cue.amount] : [])),
    stunned: cues.flatMap((cue) => (cue.kind === "status" ? [cue.time] : [])),
  };
}

test("the first suit hits one enemy, and the others four at once", () => {
  assert.equal(attack(brawl(2)).hit, 1);
  for (const count of [3, 4]) {
    const scene = brawl(count);
    const { hit, amounts } = attack(scene);
    assert.equal(hit, 4);
    for (const amount of amounts) near(amount, scene.suit.attack);
  }
});

test("every fourth attack of the last suit stuns, and no other does", () => {
  for (const [count, wanted] of [[3, [0, 0, 0, 0, 0, 0, 0, 0]], [4, [0, 0, 0, 4, 0, 0, 0, 4]]] as const) {
    const scene = brawl(count);
    const seen = wanted.map(() => attack(scene).stunned);
    assert.deepEqual(seen.map(({ length }) => length), wanted);
    assert.ok(seen.flat().every((time) => time === 1));
  }
});

test("whoever the Soul Furnace took adds nothing to the suit, which still comes", () => {
  const { mine, members } = field([...four.slice(0, 2), { id: "franka", tile: FURNACE }, { id: "w", tile: 27 }, { id: "ines", tile: 6 }]);
  const alive = members.filter(({ sacrificed, traits }) => !sacrificed && traits.includes("blacksteel"));
  assert.equal(alive.length, 2);
  assert.deepEqual(mine.map(({ defId }) => defId), [SUITS[1].id]);
  near(mine[0].maxHp, sum(alive.map(({ maxHp }) => maxHp)) * share(2));
});

test("a Blacksteel Emblem counts for the breakpoint and for the strength", () => {
  const { mine, members } = field([{ id: "liskarm" }, { id: "patriot", items: [emblem("blacksteel")] }, { id: "zima" }]);
  assert.deepEqual(mine.map(({ defId }) => defId), [SUITS[0].id]);
  near(mine[0].maxHp, (members[0].maxHp + members[1].maxHp) * share(1));
});

test("its text says one second, and seconds for any other length", () => {
  const trait = TRAIT_BY_ID.get("blacksteel")!;
  const said = (stun: number) => describeTrait({ ...trait, numbers: { ...trait.numbers, stun: [0, 0, stun] } }, 3);
  assert.ok(said(1).endsWith("stuns for 1 second."), said(1));
  assert.ok(said(1.5).endsWith("stuns for 1.5 seconds."), said(1.5));
});

// ---- Field Trial ------------------------------------------------------------------

test("Field Trial shields the suit and strengthens Blacksteel, emblem holders too", () => {
  const units = [{ id: "liskarm" }, { id: "patriot", items: [emblem("blacksteel")] }, { id: "zima" }];
  const plain = field(units);
  const trial = field(units, undefined, { augments: [{ id: "field-trial", count: 0 }], lost: 0 });
  const more = trial.members.map((one, index) => [one.maxHp / plain.members[index].maxHp, one.attack / plain.members[index].attack, one.power / plain.members[index].power]);
  for (const [index, gain] of [1.08, 1.08, 1].entries()) for (const share of more[index]) assert.ok(Math.abs(share - gain) < 0.01, `${index}: ${share}`);
  assert.equal(plain.mine[0].shield, 0);
  near(trial.mine[0].shield, trial.mine[0].maxHp * 0.3);
});

// ---- Before the fight ------------------------------------------------------------

test("the suit stands on the board as soon as Blacksteel is active, right where it will fight", () => {
  const game = new Game(1);
  const [me, foe] = game.players;
  for (const { board } of [me, foe]) board.fill(null);
  const put = (id: string, tile: number, star = 1) => (me.board[tile] = { uid: 900 + tile, id, star, items: [] });
  put("liskarm", 3);
  assert.equal(game.suitOf(me), null);
  put("vanilla", 10, 2);
  // Its place in the middle of the front is taken, so it has another.
  const suit = game.suitOf(me)!;
  assert.equal(suit.defId, SUITS[0].id);
  assert.ok(![3, 10].includes(suit.tile));
  foe.board[24] = { uid: 990, id: "zuole", star: 1, items: [] };
  const fight = new Fight(
    [{ uid: 903, defId: "liskarm", star: 1, tile: 3, items: [] }, { uid: 910, defId: "vanilla", star: 2, tile: 10, items: [] }],
    [{ uid: 990, defId: "zuole", star: 1, tile: 24, items: [] }], 7);
  const real = fight.fighters.find(({ defId }) => defId === SUITS[0].id)!;
  for (const key of ["tile", "maxHp", "attack", "armor", "resist"] as const) assert.equal(suit[key], real[key], key);
  put("franka", 12);
  assert.equal(game.suitOf(me)!.defId, SUITS[1].id);
  me.board[12] = me.board[10] = null;
  assert.equal(game.suitOf(me), null);
});
