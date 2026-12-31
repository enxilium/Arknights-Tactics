// The playground: two teams made by hand, and the fights between them.
import assert from "node:assert/strict";
import { test } from "node:test";
import { FIGHT_CODE } from "../lib/game/augments/fight.ts";
import { STEP } from "../lib/game/combat.ts";
import { BOARD_SIZE } from "../lib/game/hex.ts";
import { ALL_UNITS, formsOf, unitDef } from "../lib/game/set.ts";
import { Field, FIGHTERS, FIGHT_AUGMENTS, GOODS, marginOf, Trial } from "../lib/playground.ts";

/** Two small teams, and the uids of the blue one. */
function teams() {
  const field = new Field();
  const blue = ["chen", "exusiai", "hoshiguma"].map((id) => field.add(id, 0)!);
  for (const id of ["ling", "gravel", "lin"]) field.add(id, 1);
  return { field, blue };
}

test("every unit that can fight is on offer, and one with forms only in its forms", () => {
  assert.ok(FIGHTERS.length > 50);
  assert.ok(FIGHTERS.every(({ id }) => !formsOf(id).length));
  assert.equal(FIGHTERS.length, ALL_UNITS.filter(({ id }) => !formsOf(id).length).length);
});

test("a unit is added to a free place in the row that suits its range, or where it is put", () => {
  const field = new Field();
  const near = field.add("hoshiguma", 0)!;
  const far = field.add("exusiai", 0)!;
  assert.ok(field.seatOf(near)!.index < 7, "a frontline unit stands in the front row");
  assert.ok(field.seatOf(far)!.index >= 21, "a marksman stands in the back row");
  const placed = field.add("chen", 1, 12)!;
  assert.deepEqual(field.seatOf(placed), { side: 1, index: 12 });
  // As many of one unit as anyone likes. They never merge.
  for (let count = 0; count < 5; count++) field.add("chen", 0);
  assert.equal(field.fielded(0).filter(({ id, star }) => id === "chen" && star === 1).length, 5);
});

test("a side holds as many units as it has places, and no more", () => {
  const field = new Field();
  for (let count = 0; count < BOARD_SIZE; count++) assert.ok(field.add("gravel", 0));
  assert.equal(field.add("gravel", 0), null);
});

test("units move, trade places and change sides", () => {
  const { field, blue: [chen, exusiai] } = teams();
  const [from, to] = [field.seatOf(chen)!, field.seatOf(exusiai)!];
  field.move(chen, to);
  assert.deepEqual([field.seatOf(chen), field.seatOf(exusiai)], [to, from]);
  field.move(chen, { side: 1, index: 27 });
  assert.equal(field.fielded(0).length, 2);
  assert.equal(field.fielded(1).length, 4);
  field.remove(chen);
  assert.equal(field.seatOf(chen), null);
});

test("stars go up and down freely", () => {
  const { field, blue: [chen] } = teams();
  field.raise(chen, 3);
  assert.equal(field.unit(chen)!.star, 3);
  field.raise(chen, 1);
  assert.equal(field.unit(chen)!.star, 1);
});

test("items follow the rules of a match: three at most, components join, and emblems must add something", () => {
  const { field, blue: [chen] } = teams();
  assert.ok(field.equip(chen, ["speed"]));
  assert.ok(field.equip(chen, ["arts"]));
  assert.deepEqual(field.unit(chen)!.items.map(({ parts }) => parts), [["speed", "arts"]]);
  assert.equal(field.equip(chen, ["emblem-yan"]), false, "Ch'en is from Yan already");
  assert.ok(field.equip(chen, ["emblem-sui"]));
  assert.ok(field.equip(chen, ["speed", "speed"]));
  assert.equal(field.equip(chen, ["speed", "speed"]), false);
  assert.equal(field.canEquip(chen, ["speed"]), false);
  field.unequip(chen, field.unit(chen)!.items[1].uid);
  assert.equal(field.unit(chen)!.items.length, 2);
});

test("a unit in the playground wears one Mark III", () => {
  const { field, blue: [chen] } = teams();
  assert.ok(field.equip(chen, ["final-aria"]));
  assert.ok(!field.equip(chen, ["prism-cannon"]));
  assert.ok(field.equip(chen, ["attack", "arts"]));
});

test("everything that can be worn is on offer once", () => {
  const all = Object.values(GOODS()).flat().map((parts) => [...parts].sort().join("+"));
  assert.equal(new Set(all).size, all.length);
  for (const id of ["speed", "speed+speed", "arts+speed", "final-aria", "kingpin", "emblem-sui"]) assert.ok(all.includes(id), id);
  for (const id of ["emblem-kazimierz", "core"]) assert.ok(!all.includes(id), id);
});

test("only augments that change a fight are on offer", () => {
  const ids = FIGHT_AUGMENTS.map(({ id }) => id);
  for (const id of Object.keys(FIGHT_CODE)) assert.ok(ids.includes(id), id);
  assert.ok(ids.includes("landship-crew"));
  assert.ok(!ids.includes("emergency-funds"));
});

test("a fight is the game's own, and the same number gives the same fight", () => {
  const { field } = teams();
  const [one, two] = [field.fight(5), field.fight(5)];
  assert.deepEqual([one.finish(), one.time], [two.finish(), two.time]);
  assert.equal(one.fighters.filter(({ side }) => side === 0).length, 3);
  // Nothing that happens in a fight reaches the teams.
  const before = field.encode();
  field.fight(6).finish();
  assert.equal(field.encode(), before);
});

test("augments, Glory and lost health reach the fight", () => {
  const { field } = teams();
  const plain = field.fight(1).fighters[0].maxHp;
  field.toggleAugment(0, "colossus");
  field.set(0, { glory: 120, health: 60 });
  const { fighters, backing } = field.fight(1);
  assert.ok(fighters[0].maxHp > plain);
  assert.deepEqual([fighters[0].glory, backing[0].lost], [120, 40]);
  field.toggleAugment(0, "colossus");
  assert.deepEqual(field.teams[0].augments, []);
});

test("what a trait lends has that trait's level, and Family Reunion finds its unit", () => {
  const field = new Field();
  for (const id of ALL_UNITS.filter(({ traits }) => traits.includes("siracusa")).slice(0, 6).map(({ id }) => id)) field.add(id, 0);
  const [boss] = field.fielded(0);
  assert.ok(field.equip(boss.uid, ["kingpin"]));
  field.add("gravel", 1);
  assert.ok(field.fight(1).fighters[0].items[0].level! >= 2);

  const ling = field.add("ling", 0)!;
  field.raise(ling, 3);
  field.toggleAugment(0, "family-reunion");
  assert.ok(field.fight(1).fighters.find(({ uid }) => uid === ling)!.reunion > 0);
});

test("sides can be cleared, copied and swapped", () => {
  const { field } = teams();
  field.toggleAugment(1, "colossus");
  field.copy(1, 0);
  const kinds = (side: 0 | 1) => field.teams[side].units.map((unit) => unit?.id ?? null);
  assert.deepEqual(kinds(0), kinds(1));
  assert.equal(new Set([...field.fielded(0), ...field.fielded(1)].map(({ uid }) => uid)).size, 6, "a copy is someone else");
  field.clear(1);
  assert.deepEqual([field.fielded(1).length, field.teams[1].augments.length], [0, 0]);
  field.swap();
  assert.deepEqual([field.fielded(0).length, field.fielded(1).length], [0, 3]);
  assert.equal(field.teams[1].augments[0].id, "colossus");
});

test("a link brings back both teams, and a broken one brings back what it can", () => {
  const { field, blue: [chen] } = teams();
  field.raise(chen, 2);
  field.equip(chen, ["speed", "arts"]);
  field.toggleAugment(1, "rising-tempo");
  field.count(1, "rising-tempo", 4);
  field.set(1, { glory: 50 });
  const text = field.encode();
  assert.match(text, /^[\w-]+$/);
  const back = Field.decode(text)!;
  assert.equal(back.encode(), text);
  assert.deepEqual(back.fight(3).finish(), field.fight(3).finish());
  assert.equal(back.teams[1].augments[0].count, 4);

  for (const bad of ["", "nonsense", btoa("[1,2]"), btoa("null"), btoa('[[[[0,"nobody",1,[]],[99,"chen",1,[]],[2,"chen",9,["what","speed"]]],[["nothing",1]],-5,"x",9999],[]]')]) {
    const made = Field.decode(bad);
    if (made) for (const unit of [...made.fielded(0), ...made.fielded(1)]) assert.ok(unitDef(unit.id) && unit.star >= 1 && unit.star <= 3);
  }
});

test("a plan saved before there were modules brings its units back without their items", () => {
  const { field, blue: [chen] } = teams();
  field.equip(chen, ["speed", "arts"]);
  field.equip(chen, ["attack"]);
  const packed = JSON.parse(atob(field.encode().replaceAll("-", "+").replaceAll("_", "/")));
  const old = JSON.stringify(packed).replace(/"(speed\+arts|arts\+speed)"/, '"steel+bow"').replace('"attack"', '"steel"');
  assert.notEqual(old, JSON.stringify(packed));
  const back = Field.decode(btoa(old))!;
  assert.deepEqual(back.fielded(0).map(({ id }) => id), field.fielded(0).map(({ id }) => id));
  assert.ok(back.fielded(0).every(({ items }) => !items.length));
});

test("one team can be packed by itself and brought back on either side, leaving the other alone", () => {
  const { field, blue: [chen] } = teams();
  field.raise(chen, 2);
  field.equip(chen, ["speed", "arts"]);
  field.toggleAugment(0, "rising-tempo");
  field.count(0, "rising-tempo", 4);
  field.set(0, { glory: 50 });
  const packed = field.pack(0);
  const red = field.pack(1);
  assert.notEqual(packed, red);
  field.clear(0);
  assert.ok(field.unpack(packed, 1));
  assert.equal(field.pack(1), packed);
  assert.ok(field.unpack(packed, 0));
  assert.deepEqual([field.pack(0), field.fielded(0).length, field.teams[0].glory], [packed, 3, 50]);
  const uids = [...field.fielded(0), ...field.fielded(1)].flatMap(({ uid, items }) => [uid, ...items.map((item) => item.uid)]);
  assert.equal(new Set(uids).size, uids.length, "everyone is someone else");
  assert.ok(!field.unpack("nonsense", 0));
  assert.equal(field.pack(0), packed);
});

test("the margin of a win rate shrinks with more fights, and is never nothing", () => {
  assert.ok(Math.abs(marginOf(250, 500) - 0.0437) < 0.001);
  assert.ok(marginOf(500, 1000) < marginOf(250, 500));
  assert.ok(marginOf(0, 500) > 0.003);
  assert.equal(marginOf(0, 500), marginOf(500, 500));
});

test("a trial tells who wins how often, and what each unit did on average", () => {
  const { field } = teams();
  const trial = new Trial(field, 11);
  trial.run(20);
  const { fights, wins, draws, units, seconds } = trial.score;
  assert.equal(fights, 20);
  assert.equal(wins[0] + wins[1] + draws, 20);
  assert.equal(units.length, 6);
  assert.ok(seconds > STEP);
  assert.ok(units.some(({ damageDealt }) => damageDealt > 0));
  assert.ok(units.every(({ survived }) => survived >= 0 && survived <= 1));
  // One fight at a time gives the same as all at once.
  const again = new Trial(field, 11);
  for (let count = 0; count < 20; count++) again.run(1);
  assert.deepEqual(again.score, trial.score);
  // A mirror is about even.
  field.copy(0, 1);
  const even = new Trial(field, 1);
  even.run(200);
  assert.ok(Math.abs(even.score.wins[0] - even.score.wins[1]) < 60, String(even.score.wins));
});

// ---- Wang's stones -------------------------------------------------------------

const tilesOf = (field: Field, side: 0 | 1) => field.stones(side).map(({ tile }) => tile);

test("each side has stones while Wang stands on it, and they reach the fight", () => {
  const field = new Field();
  field.add("chen", 0);
  field.add("chen", 1);
  assert.deepEqual([field.stones(0), field.stones(1)], [[], []]);
  assert.equal(field.setup(1).backing[1].stones, undefined);
  const wang = field.add("wang", 1)!;
  assert.deepEqual([tilesOf(field, 0), tilesOf(field, 1)], [[], [10, 31]]);
  assert.deepEqual(field.setup(1).backing.map(({ stones }) => stones), [undefined, { white: 10, black: 31 }]);
  field.move(wang, { side: 0, index: 20 });
  assert.deepEqual([tilesOf(field, 0), tilesOf(field, 1)], [[10, 31], []]);
});

test("a stone goes to either half, trades places on its own, and gives way to units", () => {
  const field = new Field();
  field.add("wang", 1, 27);
  const chen = field.add("chen", 1, 3)!;
  const [white, black] = field.stones(1);
  field.moveStone(white.uid, { side: 0, index: 5 });
  assert.equal(white.tile, BOARD_SIZE + 5, "on the other side's fifth tile");
  field.moveStone(white.uid, { side: 1, index: 3 });
  assert.equal(white.tile, BOARD_SIZE + 5, "from there it cannot trade places with a unit");
  field.moveStone(white.uid, { side: 1, index: 8 });
  field.moveStone(white.uid, { side: 1, index: 3 });
  assert.deepEqual([white.tile, field.seatOf(chen)], [3, { side: 1, index: 8 }]);
  field.moveStone(white.uid, { side: 0, index: 3 });
  assert.deepEqual([white.tile, black.tile], [31, 3], "the two stones trade places");
  field.add("gravel", 1, 3);
  assert.notEqual(black.tile, 3);
  assert.equal(field.teams[1].units[black.tile], null);
});

test("a link keeps where the stones lie, and one from before there were any still opens", () => {
  const field = new Field();
  field.add("wang", 0, 27);
  const before = field.encode();
  assert.equal(JSON.parse(atob(before))[0].length, 5, "at home they take no room in a link");
  assert.deepEqual(tilesOf(Field.decode(before)!, 0), [10, 31]);
  const [white, black] = field.stones(0);
  field.moveStone(white.uid, { side: 0, index: 2 });
  field.moveStone(black.uid, { side: 1, index: 20 });
  const link = field.encode();
  assert.deepEqual(tilesOf(Field.decode(link)!, 0), [2, 48]);
  assert.equal(Field.decode(link)!.encode(), link);
  for (const bad of [[2], [2, 56], [-1, 31], [1.5, 31], ["2", 31], [4, 4], "x", null]) {
    const packed = JSON.parse(atob(before));
    packed[0].push(bad);
    assert.deepEqual(tilesOf(Field.decode(btoa(JSON.stringify(packed)))!, 0), [10, 31], JSON.stringify(bad));
  }
  const taken = JSON.parse(atob(before));
  taken[0].push([27, 31]);
  assert.notEqual(tilesOf(Field.decode(btoa(JSON.stringify(taken)))!, 0)[0], 27, "a unit is there");
});

test("stones go with their team when it is copied or the sides are swapped", () => {
  const field = new Field();
  field.add("wang", 0, 27);
  field.moveStone(field.stones(0)[0].uid, { side: 0, index: 2 });
  field.copy(0, 1);
  assert.deepEqual([tilesOf(field, 0), tilesOf(field, 1)], [[2, 31], [2, 31]]);
  assert.equal(new Set([...field.stones(0), ...field.stones(1)].map(({ uid }) => uid)).size, 4);
  field.clear(0);
  field.swap();
  assert.deepEqual([tilesOf(field, 0), tilesOf(field, 1)], [[2, 31], []]);
});

test("on a full side a stone lies under a unit, and taking it away leaves the unit there", () => {
  const field = new Field();
  field.add("wang", 0, 0);
  for (let index = 1; index < BOARD_SIZE; index++) field.add("gravel", 0, index);
  const [white] = field.stones(0);
  const before = field.fielded(0).map(({ uid }) => uid);
  field.moveStone(white.uid, { side: 0, index: 5 });
  assert.deepEqual(field.fielded(0).map(({ uid }) => uid).sort(), [...before].sort());
  field.moveStone(white.uid, { side: 1, index: 5 });
  assert.equal(white.tile, BOARD_SIZE + 5);
  assert.deepEqual(field.fielded(0).map(({ uid }) => uid).sort(), [...before].sort());
});

test("what a team's origins have gathered is kept in the link, and older links still open", () => {
  const field = new Field();
  field.add("zima", 0);
  const bare = field.pack(0);
  field.set(0, { infamy: 44, shards: 48 });
  field.set(1, { shards: -5 });
  const { teams } = Field.decode(field.encode())!;
  assert.deepEqual([teams[0].infamy, teams[0].shards, teams[1].shards], [44, 48, 0]);
  assert.deepEqual(teams[0].stones.map(({ tile }) => tile), field.teams[0].stones.map(({ tile }) => tile));
  // A team that has gathered nothing is the same as when it was saved before.
  field.set(0, { infamy: 0, shards: 0 });
  assert.equal(field.pack(0), bare);
});
