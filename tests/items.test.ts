// What modules that are always on do in a fight, and items across a match.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Fight, STEP, unitStats } from "../lib/game/combat.ts";
import type { Taken } from "../lib/game/augments/list.ts";
import type { Giver } from "../lib/game/augments/match.ts";
import { Game, type Player } from "../lib/game/game.ts";
import { layOut } from "../lib/game/lungmen.ts";
import { CHESTS } from "../lib/game/ursus.ts";
import { playBotAction } from "../lib/game/bot.ts";
import { Rng } from "../lib/game/rng.ts";
import { UNITS } from "../lib/game/set.ts";
import { COMPONENTS, itemPower, moduleOf, type Item } from "../lib/game/items.ts";
import { MARK_THREE, MARK_TWO } from "../lib/game/modules.ts";
import { bench, exactly as near, make, unit } from "./stage.ts";

test("copies add up, but effects on other units do not", () => {
  const twice = (id: string) => itemPower([make(id), make(id)]);
  assert.equal(twice("blood-circuit").leech, 2 * itemPower([make("blood-circuit")]).leech);
  for (const [id, key] of [["ion-emitter", "thinResist"], ["dampening-field", "thinArmor"], ["tide-relay", "tideSp"]] as const)
    assert.equal(twice(id)[key], itemPower([make(id)])[key], id);
});

// ---- Powers in combat -----------------------------------------------------

const power = (id: string) => itemPower([make(id)]);
// Tile 3 of each side touches tile 3 of the other.
const FOE = unit("damazti", 3);

test("permanent bonuses show in a unit's stats", () => {
  const plain = unitStats("zima", 1, []);
  const worn = (id: string) => unitStats("zima", 1, [make(id)]);
  assert.equal(worn("heavy-chassis").hp, Math.round((plain.hp + 180) * (1 + power("heavy-chassis").hp)));
  near(worn("twin-blades").attack, plain.attack * (1.24 + power("twin-blades").attack));
  near(worn("crown-furnace").power, plain.power * (1.4 + power("crown-furnace").arts));
  assert.equal(worn("crown-furnace").attack, plain.attack);
  assert.equal(unitStats("mostima", 1, [make("opening-guard")]).sp, 10 + power("opening-guard").startSp);
});

test("Blood Circuit heals its holder, and what is left over hits the nearest enemy", () => {
  const { inside, me, foe, hit } = bench([unit("zima", 3, ["blood-circuit"])], [FOE]);
  me.hp = 100;
  const dealt = hit(me, foe, 100, "physical");
  near(me.hp, 100 + dealt * power("blood-circuit").leech);
  me.hp = me.maxHp;
  const before = foe.hp;
  inside.heal(me, me, 100);
  near(before - foe.hp, (100 * 100) / (100 + foe.resist));
});

test("healing past full health does nothing without a module for it", () => {
  const { inside, me, foe } = bench([unit("zima", 3, ["siphon-guard"])], [FOE]);
  inside.heal(me, me, 100);
  assert.deepEqual([foe.hp, me.shield], [foe.maxHp, 0]);
});

test("Tempo Drive restores SP with each attack", () => {
  const gained = (worn: string[]) => {
    const { inside, me, foe } = bench([unit("exusiai", 24, worn)], [FOE]);
    inside.strike(me, foe.id);
    return me.sp;
  };
  assert.equal(gained(["tempo-drive"]) - gained([]), power("tempo-drive").attackSp);
});

test("Killing Edge and Precision Lens let abilities crit, and crits hurt more", () => {
  for (const id of ["killing-edge", "precision-lens"]) {
    const crits = (worn: string[]) => {
      const { fight, me, foe, skill } = bench([unit("mostima", 3, worn)], [FOE]);
      me.crit = 1;
      skill(me, foe);
      return fight.cues.filter((cue) => cue.kind === "hit" && cue.source === me.id && cue.type !== "heal" && cue.crit).length;
    };
    assert.equal(crits([]), 0);
    assert.ok(crits([id]) > 0, id);
    const struck = (worn: string[]) => {
      const { inside, me, foe } = bench([unit("exusiai", 3, worn)], [FOE]);
      me.crit = 1;
      inside.strike(me, foe.id);
      for (let step = 0; step < 20; step++) inside.fly();
      return (foe.maxHp - foe.hp) / me.attack;
    };
    near(struck([id]) / struck([]), (1.4 + power(id).critDamage) / 1.4, id);
  }
});

test("Lifeline Pump strengthens healing given and received", () => {
  const mended = (healer: string[], patient: string[]) => {
    const { fight, inside, me } = bench([unit("nightingale", 24, healer), unit("mudrock", 3, patient)], [FOE]);
    const tank = fight.fighters[1];
    tank.hp = 10;
    inside.heal(me, tank, 100);
    return tank.hp - 10;
  };
  assert.equal(mended([], []), 100);
  near(mended(["lifeline-pump"], []), 100 * (1 + power("lifeline-pump").mending));
  near(mended([], ["lifeline-pump"]), 100 * (1 + power("lifeline-pump").mending));
});

test("Null Mantle heals every second", () => {
  const { fight, me, foe } = bench([unit("mudrock", 3, ["null-mantle"])], [unit("damazti", 24)]);
  me.hp = 100;
  foe.stunned = 9;
  for (let step = 0; step < 1 / STEP; step++) fight.step();
  near(me.hp, 100 + me.maxHp * power("null-mantle").regen);
});

test("Spine Plating returns armor as damage for attacks, not for abilities", () => {
  const { me, foe, hit } = bench([unit("mudrock", 3, ["spine-plating"])], [FOE]);
  hit(foe, me, 50, "physical");
  near(foe.maxHp - foe.hp, (100 * me.armor * power("spine-plating").thorns) / (100 + foe.resist));
  const lost = foe.hp;
  hit(foe, me, 50, "physical", "ability");
  assert.equal(foe.hp, lost);
});

test("effects on units nearby reach as far as they say, and do not stack", () => {
  for (const [id, stat, key] of [["ion-emitter", "resist", "thinResist"], ["dampening-field", "armor", "thinArmor"]] as const) {
    const left = (tile: number, copies: number) => {
      const { inside, foe } = bench([unit("mudrock", 3, Array(copies).fill(id))], [unit("hoshiguma", tile)]);
      inside.refreshAll();
      return foe[stat];
    };
    near(left(3, 1) / left(3, 0), 1 - power(id)[key], id);
    assert.equal(left(3, 1), left(3, 2));
    assert.equal(left(24, 1), left(24, 0));
  }
  const tide = (copies: number, tile: number) => {
    const { fight, inside } = bench([unit("closure", 3, Array(copies).fill("tide-relay")), unit("zima", tile)], [FOE]);
    const ally = fight.fighters[1];
    const before = ally.sp;
    for (let step = 0; step < 1 / STEP; step++) inside.pass(ally);
    return ally.sp - before;
  };
  near(tide(1, 2) - tide(0, 2), power("tide-relay").tideSp);
  near(tide(1, 2), tide(2, 2));
  near(tide(1, 24), tide(0, 24));
});

test("chances to dodge never add up to more than half", () => {
  const { fight, me, foe, hit } = bench([unit("zima", 3)], [FOE]);
  me.buffs.set("test", { left: 99, mods: { dodge: 0.9 } } as never);
  for (let count = 0; count < 2000; count++) {
    me.hp = me.maxHp;
    hit(foe, me, 1, "physical");
  }
  const rate = fight.cues.filter((cue) => cue.kind === "avoid").length / 2000;
  assert.ok(rate > 0.45 && rate < 0.55, `dodged ${rate}`);
});

test("two units can defeat each other through Spine Plating", () => {
  const { fight, inside, me, foe } = bench([unit("zima", 3)], [unit("mudrock", 3, ["spine-plating"])]);
  me.hp = foe.hp = 1;
  me.crit = 0;
  inside.strike(me, foe.id);
  fight.step();
  assert.deepEqual([me.alive, foe.alive], [false, false]);
  assert.deepEqual(fight.result, { winner: null, survivors: [0, 0] });
  assert.deepEqual([me.defeats, foe.defeats], [1, 1]);
});

test("a unit that falls to Spine Plating mid-attack finishes the attack safely", () => {
  for (const id of ["shu", "jaye", "ines", "hoederer", "lin"]) {
    const { fight, inside, me, foe, skill } = bench([unit(id, 3)], [unit("mudrock", 3, ["spine-plating"], { star: 3 })]);
    skill(me, foe);
    inside.cast(me, foe);
    while (me.using && !me.stance) inside.act(me);
    me.hp = 1;
    me.shield = 0;
    inside.strike(me, foe.id);
    fight.step();
    assert.ok(fight.fighters.length === 2, id);
  }
});

test("fights full of modules end, replay identically and stay in bounds", () => {
  for (let seed = 0; seed < 104; seed++) {
    const units = Array.from({ length: 7 }, (_, index) => UNITS[(seed * 5 + index * 9) % UNITS.length].id);
    const team = (shift: number) =>
      units.map((id, index) =>
        unit(id, index < 3 ? index : 21 + index, [MARK_TWO[(seed * 7 + index * 3 + shift) % 36].id, MARK_TWO[(seed * 7 + index * 3 + 1 + shift) % 36].id, MARK_THREE[(seed + index + shift) % 14].id]));
    const fight = new Fight(team(0), team(11), seed);
    while (!fight.result) {
      fight.step();
      for (const f of fight.fighters) {
        assert.ok(f.hp >= 0 && f.hp <= f.maxHp + 1e-6 && f.sp <= f.maxSp + 1e-6);
        assert.ok([f.hp, f.shield, f.attack, f.power, f.speed, f.armor, f.resist].every(Number.isFinite));
      }
    }
    const again = new Fight(team(0), team(11), seed);
    again.finish();
    assert.deepEqual(again.cues, fight.cues);
  }
});

// ---- Items across a match --------------------------------------------------

/** Gives the first player one strong unit on an otherwise empty board. */
function hero(game: Game, id: string, items: Item[]) {
  const me = game.players[0];
  me.board.fill(null);
  me.bench.fill(null);
  for (let copy = 0; copy < 9; copy++) assert.ok(game.pool.take(id));
  return (me.board[3] = { uid: 9001, id, star: 3, items });
}

test("Skimmer pays for defeats, up to 3 for each copy", () => {
  const run = (worn: string[], defeats: number) => {
    const game = new Game(4);
    hero(game, "zima", worn.map((id, index) => make(id, 500 + index)));
    while (game.phase !== "combat") game.skipPhase();
    const { fight } = game.matchOf(0)!.match;
    const before = game.players[0].gold;
    fight.fighters[0].defeats = defeats;
    fight.finish();
    game.skipPhase();
    return game.players[0].gold - before;
  };
  assert.equal(run(["skimmer"], 9) - run([], 9), 3);
  assert.equal(run(["skimmer", "skimmer"], 9) - run([], 9), 6);
});

test("a copied board earns its owner nothing", () => {
  const game = new Game(8, { human: false });
  let ghosts = 0;
  while (game.phase !== "over" && ghosts < 5) {
    game.skipPhase();
    if (game.phase !== "combat") continue;
    for (const match of game.matches.filter((entry) => entry.ghost)) {
      ghosts++;
      const owner = game.players[match.away!];
      const own = game.matches.find((entry) => !entry.ghost && [entry.home, entry.away].includes(owner.id))!;
      const tag: Item = { uid: 70_000 + ghosts, parts: ["aid"] };
      const worn = owner.board.find((entry) => entry)!;
      worn.items = [tag];
      for (const { fight, side } of [{ fight: match.fight, side: 1 }, { fight: own.fight, side: own.home === owner.id ? 0 : 1 }]) {
        const copy = fight.fighters.find((entry) => entry.side === side && entry.uid === worn.uid)!;
        copy.items = [{ ...tag }];
        copy.defeats = fight === match.fight ? 7 : 0;
        copy.hp = 0;
        copy.alive = false;
      }
      game.skipPhase();
      assert.equal(tag.defeats, undefined);
      break;
    }
  }
  assert.ok(ghosts > 0, "no copied board came up");
});

test("a bot fuses with a core once a unit has a Mark II for it, and keeps the core until then", () => {
  /** What a bot is left with that fields one unit, after one thing it does. */
  const after = (id: string, worn: Item[], loose: string[], phase: "planning" | "combat" = "planning") => {
    const game = new Game(4);
    const bot = game.players[1];
    if (phase === "combat") game.skipPhase();
    assert.equal(game.phase, phase);
    bot.board.fill(null);
    bot.bench.fill(null);
    bot.shop.fill(null);
    bot.gold = 0;
    bot.board[24] = { uid: 1, id, star: 1, items: worn };
    bot.items = loose.map((part, index) => ({ uid: 11 + index, parts: [part] }));
    playBotAction(game, bot, new Rng(1));
    return [bot.board[24]!.items, bot.items].map((items) => items.map(({ parts }) => parts.join("+")));
  };
  const blood = () => make("blood-circuit", 1);
  for (const phase of ["planning", "combat"] as const)
    assert.deepEqual(after("mostima", [make("spine-plating", 2), blood()], ["core", "crit"], phase), [["armor+armor", "final-aria"], []], phase);
  // Nothing there makes a Mark III for a caster with it.
  const kept = (worn: Item[], loose: string[], id = "mostima") => assert.ok(after(id, worn, loose).flat().includes("core"), loose.join());
  kept([blood()], ["core", "attack"]);
  kept([blood()], ["core"]);
  kept([make("twin-blades", 1)], ["core", "crit"]);
  kept([make("final-aria", 1), make("blood-circuit", 2)], ["core", "crit"]);
  kept([blood()], ["core", "crit"], "mudrock");
});

test("no random reward is a Mark III, a core or a charged module", () => {
  const plain = ({ parts }: Pick<Item, "parts">) => parts.every((id) => COMPONENTS.some((one) => one.id === id));
  for (let seed = 0; seed < 200; seed++) {
    const game = new Game(seed, { human: false });
    const [me] = game.players;
    me.items = [];
    me.offers = [];
    const inside = game as unknown as {
      giver(player: Player, me: Taken): Giver;
      spill(player: Player, chest: (typeof CHESTS)[number]): void;
    };
    const taken = { id: "made-to-order", count: 0 };
    me.augments.push(taken);
    const give = inside.giver(me, taken);
    give.component();
    give.pair(2);
    give.module();
    give.module({ with: "sp" });
    give.pick("module", 5);
    give.pick("component", 5);
    for (const chest of CHESTS) inside.spill(me, chest);
    const loot = me.orbs.flatMap(({ loot }) => (loot.kind === "component" ? [{ parts: [loot.id] as Item["parts"] }] : loot.kind === "module" ? [loot] : []));
    const wares = [1, 2, 3].flatMap((level) => layOut(level, 6, game.pool, new Rng(seed), () => 0).wares)
      .flatMap((ware) => (ware.kind === "component" ? [{ parts: [ware.id] as Item["parts"] }] : ware.kind === "module" ? [ware] : []));
    assert.ok(loot.length > 3 && wares.length > 3);
    for (const item of [...me.items, ...loot, ...wares]) assert.ok(plain(item), `seed ${seed}: ${item.parts.join("+")}`);
    for (const offer of me.offers) if (offer.kind === "pick")
      for (const id of offer.options) assert.ok([...COMPONENTS, ...MARK_TWO].some((one) => one.id === id), `seed ${seed}: ${id}`);
  }
});

test("bots give items to units they suit", () => {
  for (let seed = 0; seed < 20; seed++) {
    const game = new Game(seed);
    const bot = game.players[1];
    bot.board.fill(null);
    bot.bench.fill(null);
    bot.shop.fill(null);
    bot.gold = 0;
    bot.board[3] = { uid: 1, id: "mudrock", star: 1, items: [] };
    bot.board[24] = { uid: 2, id: "mostima", star: 1, items: [] };
    bot.items = [make("crown-furnace", 1), make("spine-plating", 2)];
    const rng = new Rng(seed);
    for (let turn = 0; turn < 200 && bot.items.length; turn++) playBotAction(game, bot, rng);
    for (const unit of [...bot.board, ...bot.bench])
      for (const item of unit?.items ?? [])
        assert.equal(moduleOf(item)!.id, unit!.id === "mudrock" ? "spine-plating" : "crown-furnace");
  }
});

