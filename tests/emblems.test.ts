import assert from "node:assert/strict";
import { test } from "node:test";
import { ArenaTracker } from "../lib/arenas.ts";
import { Fight, type Entrant } from "../lib/game/combat.ts";
import { Game, type OwnedUnit, type Player } from "../lib/game/game.ts";
import { EMBLEM_TRAITS, emblemOf, isLoose, itemName, itemStats, mayHold, suits, traitsOf, type Item } from "../lib/game/items.ts";
import { forecast } from "../lib/game/income.ts";
import { earned, JACKPOT } from "../lib/game/lungmen.ts";
import { describeBoss } from "../lib/game/mob-boss.ts";
import * as R from "../lib/game/rules.ts";
import { formsOf, ROLES, TRAITS, UNITS, unitDef } from "../lib/game/set.ts";
import { countTraits, traitNumbers } from "../lib/game/traits.ts";

let uid = 5000;
const emblem = (trait: string): Item => ({ uid: uid++, parts: [`emblem-${trait}`] });
const members = (trait: string) => UNITS.filter(({ traits }) => traits.includes(trait)).map(({ id }) => id);
/** Units that lack every one of these traits, and have a single form. */
const outsiders = (...traits: string[]) => UNITS.filter((unit) => !formsOf(unit.id).length && !traits.some((id) => unit.traits.includes(id))).map(({ id }) => id);
const owned = (id: string, star = 1, items: Item[] = []): OwnedUnit => ({ uid: uid++, id, star, items });
const entrant = (id: string, tile: number, items: Item[] = [], more: Partial<Entrant> = {}): Entrant => ({ uid: uid++, defId: id, star: 1, tile, items, ...more });

/** A match whose first player has only these on the board. */
function match(board: OwnedUnit[], level = R.MAX_LEVEL, seed = 5): { game: Game; me: Player } {
  const game = new Game(seed);
  const [me] = game.players;
  for (const unit of me.board) if (unit) game.pool.give(unit.id);
  me.board.fill(null);
  me.level = level;
  board.forEach((unit, index) => {
    game.pool.lend(unit.id, R.copiesForStar(unit.star));
    me.board[index] = unit;
  });
  return { game, me };
}
const at = (index: number) => ({ area: "board", index }) as const;

test("there is an emblem for each trait with more than one breakpoint, but none for Kazimierz", () => {
  const ids = EMBLEM_TRAITS().map(({ id }) => id);
  assert.equal(ids.length, 21);
  for (const id of ["farmer", "medic", "kazimierz"]) assert.ok(!ids.includes(id), id);
  for (const trait of EMBLEM_TRAITS()) {
    const item = emblem(trait.id);
    assert.equal(emblemOf(item), trait.id);
    assert.equal(itemName(item), `${trait.name} Emblem`);
    assert.deepEqual(itemStats(item), {});
    assert.ok(!isLoose(item));
    for (const role of ROLES) assert.ok(suits(item, role));
  }
  assert.equal(emblemOf({ parts: ["attack"] }), undefined);
});

test("a holder counts for its emblem's trait, by star for Sui", () => {
  for (const { id } of EMBLEM_TRAITS()) {
    const [holder] = outsiders(id);
    const count = (items: Item[]) => countTraits([{ id: holder, star: 2, items }]).find(({ def }) => def.id === id)?.count ?? 0;
    assert.equal(count([]), 0, id);
    assert.equal(count([emblem(id)]), id === "sui" ? 2 : 1, id);
  }
});

test("a unit has its own traits and those of its emblems, none twice", () => {
  const [holder] = outsiders("ursus");
  const own = unitDef(holder).traits;
  assert.deepEqual(traitsOf(holder), own);
  assert.deepEqual(traitsOf(holder, [emblem("ursus"), emblem(own[0]), { uid: 1, parts: ["attack"] }]), [...own, "ursus"]);
});

test("neither a member nor a holder can take the same emblem", () => {
  const [holder] = outsiders("ursus");
  const { game, me } = match([owned(members("ursus")[0]), owned(holder)]);
  const items = [emblem("ursus"), emblem("ursus")];
  me.items = [...items];
  assert.equal(mayHold(items[0], ["ursus"]), false);
  assert.ok(!game.equip(me, items[0].uid, at(0)));
  assert.ok(game.equip(me, items[0].uid, at(1)));
  assert.ok(!game.equip(me, items[1].uid, at(1)));
  assert.deepEqual(me.items, [items[1]]);
});

test("an emblem never combines", () => {
  const [holder] = outsiders("ursus");
  const { game, me } = match([owned(holder)]);
  const mark = emblem("ursus");
  const steel: Item = { uid: uid++, parts: ["attack"] };
  me.items = [mark, steel];
  assert.ok(!game.join(me, steel.uid, mark.uid));
  assert.ok(game.equip(me, mark.uid, at(0)));
  assert.ok(game.equip(me, steel.uid, at(0)));
  assert.deepEqual(me.board[0]!.items.map(({ parts }) => parts), [["emblem-ursus"], ["attack"]]);
});

test("a holder gets a class's bonus for members", () => {
  const two = members("brawler").slice(0, 2);
  const [holder, other] = outsiders("brawler");
  const team = (items: Item[]) => new Fight([entrant(two[0], 0), entrant(two[1], 1), entrant(holder, 2, items), entrant(other, 3)], [entrant("damazti", 3)], 1).fighters[2];
  const n = traitNumbers(TRAITS.find(({ id }) => id === "brawler")!, 1);
  assert.ok(n.health > n.team);
  const ratio = team([emblem("brawler")]).maxHp / team([]).maxHp;
  assert.ok(Math.abs(ratio - (100 + n.health) / (100 + n.team)) < 0.01, String(ratio));
});

test("takedowns by holders pay for Yan and Karlan", () => {
  const [holder] = outsiders("yan");
  const fight = new Fight([entrant(holder, 0, [emblem("yan")])], [entrant("damazti", 3)], 1);
  fight.fighters[0].defeats = 3;
  assert.equal(earned(fight, 0, { lmd: 5, kill: 2 }), 11);

  const [guest] = outsiders("karlan");
  const { game, me } = match([...members("karlan").slice(0, 3).map((id) => owned(id)), owned(guest, 1, [emblem("karlan")])]);
  const won = new Fight(me.board.flatMap((unit, tile) => (unit ? [entrant(unit.id, tile, unit.items)] : [])), [entrant("damazti", 3)], 1);
  won.result = { winner: 0, survivors: [4, 0] };
  won.fighters[3].defeats = 2;
  type Inside = { collect(player: Player, fight: Fight, side: 0): void };
  (game as unknown as Inside).collect(me, won, 0);
  assert.equal(me.shards, 2 * game.trait(me, "karlan")!.numbers.takedown);
});

test("an emblem given during a fight earns nothing for that fight", () => {
  type Inside = { collect(player: Player, fight: Fight, side: 0): void; earnLmd(player: Player, fight: Fight, side: 0): void; matches: unknown[]; phase: string };
  const played = (trait: string, born: number, early: boolean) => {
    const [guest] = outsiders(trait);
    const mark = emblem(trait);
    const { game, me } = match([...members(trait).slice(0, born).map((id) => owned(id)), owned(guest, 1, early ? [mark] : [])]);
    const inside = game as unknown as Inside;
    Object.assign(game, { stage: 2, round: 2 });
    assert.equal(game.kind, "pvp");
    const fight = new Fight(me.board.flatMap((unit, tile) => (unit ? [{ ...entrant(unit.id, tile, [...unit.items]), uid: unit.uid }] : [])), [entrant("damazti", 3)], 1);
    inside.matches = [{ home: me.id, away: 1, ghost: false, fight, drops: new Map(), damage: null, endedAt: 0 }];
    inside.phase = "combat";
    if (!early) {
      me.items = [mark];
      assert.ok(game.equip(me, mark.uid, at(born)));
      assert.ok(emblemOf(fight.fighters[born].items[0]), "it is worn at once");
    }
    fight.fighters[born].defeats = 2;
    fight.result = { winner: 0, survivors: [born + 1, 0] };
    me.shards = me.lmd = 0;
    inside.collect(me, fight, 0);
    inside.earnLmd(me, fight, 0);
    return { shards: me.shards, lmd: me.lmd, active: game.trait(me, trait) !== null };
  };
  const first = (trait: string) => TRAITS.find(({ id }) => id === trait)!.tiers[0];
  const [yan, karlan] = [first("yan"), first("karlan")];
  // The trait was active without it: only the holder's takedowns are left out.
  assert.ok(played("yan", yan, true).lmd > played("yan", yan, false).lmd && played("yan", yan, false).lmd > 0);
  assert.ok(played("karlan", karlan, true).shards > 0);
  assert.equal(played("karlan", karlan, false).shards, 0);
  // The emblem is what makes it active: nothing until the next fight.
  assert.ok(played("yan", yan - 1, true).lmd > 0);
  assert.deepEqual(played("yan", yan - 1, false), { shards: 0, lmd: 0, active: true });
  assert.ok(played("karlan", karlan - 1, true).shards > 0);
  assert.deepEqual(played("karlan", karlan - 1, false), { shards: 0, lmd: 0, active: true });
});

test("the Yan jackpot is not foreseen for an emblem given during a fight", () => {
  const yan = TRAITS.find(({ id }) => id === "yan")!;
  const born = members("yan").slice(0, yan.tiers[JACKPOT.level - 1] - 2);
  const guests = outsiders("yan").slice(0, 2);
  const { game, me } = match([...born, ...guests].map((id) => owned(id)), 11);
  Object.assign(game, { stage: 2, round: 2 });
  const marks = [emblem("yan"), emblem("yan")];
  const [one, two] = guests.map((_, index) => at(born.length + index));
  me.items = [...marks];
  assert.ok(game.equip(me, marks[0].uid, one));
  game.skipPhase();
  assert.equal(game.phase, "combat");
  const seen = () => forecast(game, me)!.sources.some(({ name }) => name === "Yan jackpot");
  assert.ok(!seen());
  assert.ok(game.equip(me, marks[1].uid, two));
  assert.equal(game.trait(me, "yan")!.level, JACKPOT.level);
  assert.ok(!seen());
});

test("an emblem's origin counts for Under One Roof", () => {
  const home = members("rhodes").slice(0, 2);
  const [holder] = outsiders("rhodes", "yan");
  const life = (items: Item[]) => new Fight([entrant(home[0], 0), entrant(home[1], 1), entrant(holder, 2, items)], [entrant("damazti", 3)], 1).fighters[2].maxHp;
  assert.ok(life([emblem("yan")]) > life([]));
});

test("a Siracusan by emblem may be the Mob Boss, whose ability alone grows stronger", () => {
  const pack = members("siracusa").slice(0, 2);
  const [holder] = outsiders("siracusa").filter((id) => unitDef(id).role === "marksman");
  const { game, me } = match([...pack.map((id) => owned(id)), owned(holder)]);
  const kingpin: Item = { uid: uid++, parts: ["kingpin"], level: 1 };
  me.items = [kingpin, emblem("siracusa")];
  assert.ok(!game.equip(me, kingpin.uid, at(2)));
  assert.ok(game.equip(me, me.items[1].uid, at(2)));
  assert.ok(game.equip(me, kingpin.uid, at(2)));

  assert.equal(describeBoss(holder).text, "This ability deals 20% more damage.");
  const boss = (items: Item[]) => new Fight([entrant(pack[0], 0), entrant(pack[1], 1), entrant(holder, 2, items)], [entrant("damazti", 3)], 1).fighters[2];
  assert.equal(boss([emblem("siracusa")]).craft, 0);
  assert.equal(boss([emblem("siracusa"), kingpin]).craft, 0.2);
  assert.equal(boss([emblem("siracusa"), kingpin]).amp, boss([emblem("siracusa")]).amp);
});

test("craft raises what an ability deals, attacks made while it lasts included, and nothing else", () => {
  type Inside = {
    field(self: unknown): { blow(target: unknown, amount: number): void; heal(target: unknown, amount: number): void };
    blow(source: unknown, target: unknown, amount: number, options: object, by: string, via: string): void;
  };
  const hits = (craft: number) => {
    const fight = new Fight([entrant("exusiai", 3)], [entrant("damazti", 3)], 1);
    const inside = fight as unknown as Inside;
    const [me, foe] = fight.fighters;
    me.craft = craft;
    me.crit = 0;
    me.maxHp = foe.maxHp = foe.hp = 1e7;
    const loss = (strike: () => void) => {
      const before = foe.hp;
      strike();
      return before - foe.hp;
    };
    const { hp } = me;
    inside.field(me).heal(me, 1000);
    return {
      heal: me.hp - hp,
      ability: loss(() => inside.field(me).blow(foe, 1000)),
      during: loss(() => inside.blow(me, foe, 1000, {}, "ability", "attack")),
      attack: loss(() => inside.blow(me, foe, 1000, {}, "attack", "attack")),
    };
  };
  const [plain, more] = [hits(0), hits(0.2)];
  for (const [what, expected] of [["ability", 1.2], ["during", 1.2], ["attack", 1], ["heal", 1]] as const) {
    assert.ok(plain[what] > 0, what);
    assert.ok(Math.abs(more[what] / plain[what] - expected) < 0.01, `${what}: ${plain[what]} ${more[what]}`);
  }
});

test("merging copies returns the spare of two equal emblems", () => {
  const [id] = outsiders("ursus");
  const { game, me } = match([owned(id, 1, [emblem("ursus")]), owned(id, 1, [emblem("ursus"), emblem("yan")])]);
  assert.ok(me.items.length === 0);
  me.shop[0] = id;
  game.pool.lend(id, 1);
  me.gold = 50;
  assert.ok(game.buy(me, 0));
  const [unit] = game.fielded(me);
  assert.equal(unit.star, 2);
  assert.deepEqual(unit.items.map(emblemOf), ["ursus", "yan"]);
  assert.deepEqual(me.items.map(emblemOf), ["ursus"]);
});

test("a merged unit keeps the Kingpin only along with the emblem that lets it", () => {
  const [id] = outsiders("siracusa");
  const blades = (): Item => ({ uid: uid++, parts: ["attack", "attack"] });
  const kept = { both: 0, emblem: 0, neither: 0 };
  for (let seed = 1; seed <= 40; seed++) {
    const kingpin: Item = { uid: uid++, parts: ["kingpin"], level: 1 };
    const { game, me } = match([owned(id, 1, [blades(), blades(), kingpin]), owned(id, 1, [blades(), emblem("siracusa")])], R.MAX_LEVEL, seed);
    me.shop[0] = id;
    game.pool.lend(id, 1);
    me.gold = 50;
    assert.ok(game.buy(me, 0));
    const held = game.fielded(me)[0].items.map(({ parts }) => parts[0]);
    assert.equal(held.length, R.ITEMS_PER_UNIT);
    assert.equal(held.length + me.items.length, 5);
    const [boss, sworn] = [held.includes("kingpin"), held.includes("emblem-siracusa")];
    assert.ok(sworn || !boss, `seed ${seed}`);
    kept[boss ? "both" : sworn ? "emblem" : "neither"]++;
  }
  assert.ok(kept.both && kept.emblem && kept.neither, JSON.stringify(kept));
});

test("selling returns the emblem, and a round leaves it alone", () => {
  const [holder] = outsiders("laterano");
  const { game, me } = match([owned(holder, 1, [emblem("laterano")])]);
  me.shop.fill(null);
  game.skipRound();
  assert.deepEqual(game.fielded(me).flatMap(({ items }) => items.map(emblemOf)), ["laterano"]);
  const index = me.board.findIndex((unit) => unit?.items.length);
  assert.ok(game.sell(me, at(index)));
  assert.ok(me.items.some((item) => emblemOf(item) === "laterano"));
});

test("putting on an emblem can move the arena", () => {
  const [holder] = outsiders("ursus");
  const units = [...members("ursus").slice(0, 2).map((id) => owned(id)), owned(holder)];
  const tracker = new ArenaTracker(1);
  tracker.update([units], true, 0);
  tracker.update([units], true, 5);
  const before = tracker.ids[0];
  units[2].items.push(emblem("ursus"));
  tracker.update([units], true, 10);
  tracker.update([units], true, 15);
  assert.notEqual(tracker.ids[0], before);
});

test("emblems reach the last breakpoints", () => {
  const reach = (trait: string, emblems: number) => {
    const own = members(trait);
    const board = [...own.map((id) => owned(id)), ...outsiders(trait).slice(0, emblems).map((id) => owned(id, 1, [emblem(trait)]))];
    const { game, me } = match(board);
    return { units: board.length, level: game.trait(me, trait)!.level };
  };
  const last = (trait: string) => TRAITS.find(({ id }) => id === trait)!.tiers.length;
  assert.deepEqual(reach("ursus", 2), { units: 10, level: last("ursus") });
  assert.deepEqual(reach("laterano", 2), { units: 10, level: last("laterano") });
  assert.deepEqual(reach("siracusa", 1), { units: 7, level: last("siracusa") });
  const sui = [...members("sui").map((id) => ({ id, star: 2 })), { id: outsiders("sui")[0], star: 3, items: [emblem("sui")] }];
  assert.equal(countTraits(sui).find(({ def }) => def.id === "sui")!.tier, last("sui"));
});
