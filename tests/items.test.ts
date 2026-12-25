import assert from "node:assert/strict";
import { test } from "node:test";
import { Fight, STEP, unitStats, type Cue, type Entrant, type Fighter } from "../lib/game/combat.ts";
import { Game } from "../lib/game/game.ts";
import { playBotAction } from "../lib/game/bot.ts";
import { Rng } from "../lib/game/rng.ts";
import { COMPONENTS, itemName, itemPower, itemStats, relicOf, suits, type Item } from "../lib/game/items.ts";
import { RELICS, type Power } from "../lib/game/relics.ts";

const make = (id: string, uid = 0): Item => {
  const relic = RELICS.find((entry) => entry.id === id);
  assert.ok(relic, `no relic called ${id}`);
  return { uid, parts: [...relic.parts] };
};

test("every pair of components makes its own relic", () => {
  assert.equal(RELICS.length, 36);
  for (const key of ["id", "name", "icon", "text"] as const)
    assert.equal(new Set(RELICS.map((relic) => relic[key])).size, 36, key);
  const made = new Set<string>();
  for (const a of COMPONENTS)
    for (const b of COMPONENTS) {
      const there = relicOf({ uid: 0, parts: [a.id, b.id] })!;
      assert.equal(there, relicOf({ uid: 0, parts: [b.id, a.id] }));
      made.add(there.id);
    }
  assert.equal(made.size, 36);
  for (const { text } of RELICS) assert.doesNotMatch(text, /[{}]|undefined|NaN/);
});

test("a relic keeps both components' stats and has its own name", () => {
  assert.deepEqual(itemStats(make("bedrock")), { hp: 220 });
  assert.deepEqual(itemStats(make("scope")), { attack: 0.12, crit: 0.25 });
  assert.equal(itemName(make("scope")), "Scout's Scope");
  assert.equal(itemName({ uid: 0, parts: ["sugar"] }), "Sugar Pack");
});

test("copies add up, but effects on other units do not", () => {
  assert.equal(itemPower([make("scope"), make("scope")]).reach, 2 * itemPower([make("scope")]).reach);
  for (const [id, key] of [["razor", "physicalTaken"], ["wyrdmask", "soften"], ["antiriot", "artsTaken"], ["pulse", "tideSlow"]] as const)
    assert.equal(itemPower([make(id), make(id)])[key], itemPower([make(id)])[key], id);
  assert.equal(itemPower([make("branding")]).growth, 0);
  assert.ok(itemPower([{ ...make("branding"), defeats: 5 }]).growth > 0);
});

test("items know which roles they suit", () => {
  assert.ok(suits(make("lament"), "caster") && !suits(make("lament"), "tank"));
  assert.ok(suits(make("cane"), "marksman") && !suits(make("cane"), "healer"));
  assert.ok(suits({ uid: 0, parts: ["rock"] }, "tank") && !suits({ uid: 0, parts: ["rock"] }, "caster"));
});

// ---- Powers in combat -----------------------------------------------------

const unit = (defId: string, tile: number, relics: string[] = [], more: Partial<Entrant> = {}): Entrant => ({
  uid: tile,
  defId,
  star: 1,
  tile,
  items: relics.map((id, index) => make(id, index)),
  ...more,
});
const power = (id: string) => RELICS.find((relic) => relic.id === id)!.power as Power;
const near = (actual: number, expected: number, message?: string) =>
  assert.ok(Math.abs(actual - expected) < 1e-6 * Math.max(1, Math.abs(expected)), `${message ?? ""} ${actual} is not ${expected}`);

/** Reaches into a fight to set up one exact moment. */
type Bench = {
  damage(source: Fighter, target: Fighter, raw: number, type: "physical" | "arts", crit: boolean, via: string): boolean;
  heal(source: Fighter, target: Fighter, raw: number): void;
  strike(self: Fighter, target: number): void;
  useAbility(self: Fighter, target: number): void;
  refreshAll(): void;
  pass(self: Fighter): void;
};
function bench(home: Entrant[], away: Entrant[], seed = 1) {
  const fight = new Fight(home, away, seed);
  const inside = fight as unknown as Bench;
  const [me] = fight.fighters;
  const foes = fight.fighters.filter((fighter) => fighter.side === 1);
  /** Health and shield lost to one hit. */
  const hit = (source: Fighter, target: Fighter, raw: number, type: "physical" | "arts", via = "attack") => {
    const before = target.hp + target.shield;
    inside.damage(source, target, raw, type, false, via);
    return before - target.hp - target.shield;
  };
  return { fight, inside, me, foe: foes[0], foes, hit };
}
const avoided = (cues: Cue[]) => cues.filter((cue) => cue.kind === "avoid").length;
// Tile 3 of each side touches tile 3 of the other.
const FOE = unit("damazti", 3);

test("permanent bonuses show in a unit's stats", () => {
  const plain = unitStats("zima", 1, []);
  const bedrock = unitStats("zima", 1, [make("bedrock")]);
  assert.equal(bedrock.hp, Math.round((plain.hp + 220) * (1 + power("bedrock").hp)));
  near(bedrock.attack, plain.attack * (1 + power("bedrock").atk));
  near(bedrock.power, plain.power * (1 + power("bedrock").atk));
  near(bedrock.armor, plain.armor * (1 + power("bedrock").armor));
  const attack = (id: string) => unitStats(id, 1, [make("blade")]).attack / unitStats(id, 1, []).attack;
  near(attack("zima"), 1.24 + power("blade").meleeAtk);
  near(attack("exusiai"), 1.24 + power("blade").rangedAtk);
  const grown = unitStats("zima", 1, [{ ...make("branding"), defeats: 10 }]);
  near(grown.attack / plain.attack, 1 + 10 * power("branding").growth);
  near(grown.speed / plain.speed, 1 + 10 * power("branding").growth);
  assert.equal(unitStats("mostima", 1, [make("check")]).mana, 40);
  assert.equal(unitStats("mostima", 1, [make("juice")]).manaRegen, 2 + power("juice").manaRegen);
});

test("bonuses follow how many enemies attack the holder", () => {
  const ratio = (id: string, attackers: number, stat: "attack" | "speed" | "armor") => {
    const { inside, me, foes } = bench([unit("zima", 3, [id])], [unit("damazti", 3), unit("jaye", 2), unit("specter", 4)]);
    const before = me[stat];
    foes.forEach((foe, index) => (foe.target = index < attackers ? me.id : -1));
    inside.refreshAll();
    return me[stat] / before;
  };
  assert.deepEqual([0, 2].map((count) => ratio("ribbon", count, "attack")), [1, 1]);
  assert.ok(ratio("ribbon", 1, "attack") > 1.3);
  assert.equal(ratio("pauldron", 1, "armor"), 1);
  for (const stat of ["attack", "armor"] as const) near(ratio("pauldron", 2, stat), 1.4, stat);
  assert.equal(ratio("glove", 1, "speed"), 1);
  assert.ok(ratio("glove", 3, "speed") > 1.2);
});

test("bonuses follow health, time, gold, allies and distance", () => {
  const worn = (id: string, more: Partial<Entrant> = {}, allies: Entrant[] = []) =>
    bench([unit("zima", 3, [id], more), ...allies], [FOE]);
  const base = unitStats("zima", 1, []);
  let { inside, me } = worn("agent");
  const calm = me.speed;
  me.hp = me.maxHp * 0.3;
  inside.refreshAll();
  near(me.speed - calm, base.speed * power("agent").lowSpeed);
  ({ inside, me } = worn("paste"));
  const full = me.attack;
  me.hp = me.maxHp / 2;
  inside.refreshAll();
  near(full - me.attack, (base.attack * power("paste").highAtk) / 2);

  const speed = (gold: number) => worn("chalice", { gold }).me.speed;
  near(speed(39) - speed(9), 3 * base.speed * power("chalice").goldSpeed);
  assert.equal(speed(50), speed(400));
  near(worn("torch", {}, [unit("jaye", 2), unit("specter", 4)]).me.speed - worn("torch").me.speed,
    2 * base.speed * power("torch").kinSpeed);

  const late = worn("offspring");
  const armor = late.me.armor;
  late.fight.time = 8;
  late.inside.refreshAll();
  near(late.me.armor - armor, power("offspring").lateArmor);

  const tulip = bench([unit("mostima", 24, ["tulip"])], [FOE]);
  const start = tulip.me.power;
  tulip.me.calm = 30;
  tulip.inside.refreshAll();
  near(tulip.me.power - start, unitStats("mostima", 1, []).power * power("tulip").buildAtk * 10);

  const hitAt = (tile: number) => {
    const scope = bench([unit("exusiai", tile, ["scope"])], [FOE]);
    return scope.hit(scope.me, scope.foe, 100, "physical");
  };
  near(hitAt(17) / hitAt(3), 1 + 2 * power("scope").reach);
});

test("damage relics raise the right damage", () => {
  const ratio = (id: string, type: "physical" | "arts") => {
    const [plain, armed] = [[], [id]].map((relics) => bench([unit("exusiai", 3, relics)], [FOE]));
    return armed.hit(armed.me, armed.foe, 100, type) / plain.hit(plain.me, plain.foe, 100, type);
  };
  near(ratio("avenger", "physical"), 1 + power("avenger").physical);
  assert.equal(ratio("avenger", "arts"), 1);
  near(ratio("lament", "arts"), 1 + power("lament").arts);
  assert.equal(ratio("lament", "physical"), 1);
});

test("Rusted Razor marks enemies for everyone, and two do not stack", () => {
  const second = (relics: string[]) => {
    const { me, foe, hit, fight } = bench([unit("exusiai", 24, relics), unit("w", 25)], [FOE]);
    const ally = fight.fighters[1];
    const first = hit(ally, foe, 100, "physical");
    hit(me, foe, 10, "physical");
    return hit(ally, foe, 100, "physical") / first;
  };
  near(second(["razor"]), 1 + power("razor").physicalTaken);
  near(second(["razor", "razor"]), 1 + power("razor").physicalTaken);
});

test("nearby effects reach 2 tiles and do not stack", () => {
  const soft = (tile: number, copies: number) => {
    const { me, foe, hit } = bench([unit("mudrock", 3, Array(copies).fill("wyrdmask"))], [unit("exusiai", tile)]);
    return hit(foe, me, 100, "physical");
  };
  near(soft(3, 1) / soft(24, 1), 1 - power("wyrdmask").soften);
  assert.equal(soft(3, 1), soft(3, 2));
  const arts = (copies: number) => {
    const { fight, foe, hit } = bench([unit("mudrock", 3, Array(copies).fill("antiriot")), unit("mostima", 24)], [FOE]);
    return hit(fight.fighters[1], foe, 100, "arts");
  };
  near(arts(1) / arts(0), 1 + power("antiriot").artsTaken);
  assert.equal(arts(1), arts(2));
  const tide = (copies: number) =>
    bench([unit("closure", 3, Array(copies).fill("pulse")), unit("zima", 2)], [FOE]).fight.fighters.map((f) => f.speed);
  const [, ally, enemy] = tide(1).map((value, index) => value / tide(0)[index]);
  near(ally, 1 + power("pulse").tideSpeed);
  near(enemy, 1 - power("pulse").tideSlow);
  assert.deepEqual(tide(1), tide(2));
});

test("taking damage gives mana, speed and returns armor as damage", () => {
  const manaFrom = (relics: string[]) => {
    const { me, foe, hit } = bench([unit("mudrock", 3, relics)], [FOE]);
    const before = me.mana;
    hit(foe, me, 1, "arts");
    return me.mana - before;
  };
  assert.ok(Math.abs(manaFrom(["unleashings"]) - manaFrom([]) - power("unleashings").hurtMana) < 0.05);
  const husk = bench([unit("zima", 3, ["husk"])], [FOE]);
  const calm = husk.me.speed;
  husk.hit(husk.foe, husk.me, 1, "physical");
  husk.inside.refreshAll();
  assert.ok(husk.me.speed > calm);
  const spikes = bench([unit("mudrock", 3, ["spikes"])], [FOE]);
  spikes.hit(spikes.foe, spikes.me, 50, "physical");
  near(spikes.foe.maxHp - spikes.foe.hp, (100 * spikes.me.armor * power("spikes").thorns) / (100 + spikes.foe.resist));
  const lost = spikes.foe.hp;
  spikes.hit(spikes.foe, spikes.me, 50, "physical", "ability");
  assert.equal(spikes.foe.hp, lost, "abilities are not attacks");
});

test("blocks and dodges stop hits, stuns and debuffs", () => {
  const shell = bench([unit("mudrock", 3, ["finshell"])], [unit("closure", 3)]);
  const { blocks } = power("finshell");
  for (let count = 0; count < blocks; count++) assert.equal(shell.hit(shell.foe, shell.me, 100, "arts"), 0);
  assert.equal(avoided(shell.fight.cues), blocks);
  assert.ok(shell.hit(shell.foe, shell.me, 100, "arts") > 0);

  const brooch = bench([unit("zima", 3, ["brooch"])], [unit("closure", 3)]);
  for (let count = 0; count < power("brooch").abilityDodges; count++) {
    brooch.inside.useAbility(brooch.foe, brooch.me.id);
    assert.deepEqual([brooch.me.hp, brooch.me.stunned], [brooch.me.maxHp, 0]);
  }
  brooch.inside.useAbility(brooch.foe, brooch.me.id);
  assert.ok(brooch.me.stunned > 0);

  const { fight, me, foe, hit } = bench([unit("zima", 3, ["glove", "glove", "glove"])], [FOE]);
  me.crowded = true;
  for (let count = 0; count < 2000; count++) {
    me.hp = me.maxHp;
    hit(foe, me, 1, "physical");
  }
  const rate = avoided(fight.cues) / 2000;
  assert.ok(rate > 0.45 && rate < 0.55, `dodged ${rate}, and the cap is half`);
});

test("a dodge gives Glorious Kazimierz its ATK", () => {
  const { fight, inside, me, foe, hit } = bench([unit("zima", 3, ["kazimierz"])], [FOE]);
  const calm = me.attack;
  while (!avoided(fight.cues)) hit(foe, me, 1, "physical");
  inside.refreshAll();
  near(me.attack - calm, unitStats("zima", 1, []).attack * power("kazimierz").dodgeAtk);
});

test("healing relics heal, shield and overflow", () => {
  const plate = bench([unit("mudrock", 3, ["woodplate"])], [FOE]);
  near(plate.me.shield, plate.me.maxHp * power("woodplate").shield);

  const hymnoi = bench([unit("mudrock", 3, ["hymnoi"])], [unit("damazti", 24)]);
  hymnoi.me.hp = 100;
  hymnoi.foe.stunned = 9;
  for (let step = 0; step < 1 / STEP; step++) hymnoi.fight.step();
  near(hymnoi.me.hp, 100 + hymnoi.me.maxHp * power("hymnoi").regen);

  const mended = (healer: string[], patient: string[]) => {
    const { fight, inside, me } = bench([unit("nightingale", 24, healer), unit("mudrock", 3, patient)], [FOE]);
    const tank = fight.fighters[1];
    tank.hp = 10;
    inside.heal(me, tank, 100);
    return tank.hp - 10;
  };
  assert.equal(mended([], []), 100);
  near(mended(["feast"], []), 100 * (1 + power("feast").mending));
  near(mended([], ["feast"]), 100 * (1 + power("feast").mending));

  const cane = bench([unit("zima", 3, ["cane"])], [FOE]);
  cane.me.hp = 100;
  const dealt = cane.hit(cane.me, cane.foe, 100, "physical");
  near(cane.me.hp, 100 + dealt * power("cane").leech);
  cane.me.hp = cane.me.maxHp;
  const before = cane.foe.hp;
  cane.inside.heal(cane.me, cane.me, 100);
  near(before - cane.foe.hp, (100 * 100) / (100 + cane.foe.resist));
});

test("mana relics", () => {
  const gained = (relics: string[]) => {
    const { inside, me, foe } = bench([unit("exusiai", 24, relics)], [FOE]);
    inside.strike(me, foe.id);
    return me.mana;
  };
  assert.equal(gained(["bloodbath"]) - gained([]), power("bloodbath").attackMana);
  const { fight, me } = bench([unit("mostima", 24, ["clotheskaz"])], [unit("mudrock", 24, [], { star: 3 })]);
  me.mana = me.maxMana;
  while (!me.casts) fight.step();
  assert.ok(me.mana >= me.maxMana * power("clotheskaz").refill);
});

test("Devotion fires with every attack and healing ability", () => {
  for (const [id, act] of [["exusiai", "strike"], ["nightingale", "useAbility"]] as const) {
    const { fight, inside, me, foe } = bench([unit(id, 3, ["devotion"])], [FOE]);
    inside[act](me, foe.id);
    const bolts = fight.cues.filter((cue) => cue.kind === "hit" && cue.type === "arts");
    assert.equal(bolts.length, 1, id);
  }
});

test("Peek into the Eternal Night drains its holder without defeating it", () => {
  const { inside, me } = bench([unit("zima", 3, ["night"])], [FOE]);
  assert.ok(me.attack > unitStats("zima", 1, []).attack);
  for (let step = 0; step < 1 / STEP; step++) inside.pass(me);
  near(me.maxHp - me.hp, me.maxHp * power("night").feverCost);
  for (let step = 0; step < 5000; step++) inside.pass(me);
  assert.ok(me.alive);
  assert.equal(me.hp, 1);
});

test("two units can defeat each other through Hand of Spikes", () => {
  const { fight, inside, me, foe } = bench([unit("zima", 3)], [unit("mudrock", 3, ["spikes"])]);
  me.hp = foe.hp = 1;
  me.crit = 0;
  inside.strike(me, foe.id);
  fight.step();
  assert.deepEqual([me.alive, foe.alive], [false, false]);
  assert.deepEqual(fight.result, { winner: null, survivors: [0, 0] });
  assert.deepEqual([me.defeats, foe.defeats], [1, 1]);
});

test("fights full of relics end, replay identically and stay in bounds", () => {
  const units = ["mudrock", "zima", "jaye", "exusiai", "mostima", "nightingale", "closure"];
  for (let seed = 0; seed < 40; seed++) {
    const team = (shift: number) =>
      units.map((id, index) =>
        unit(id, index < 3 ? index : 21 + index, [0, 1, 2].map((slot) => RELICS[(seed * 7 + index * 3 + slot + shift) % 36].id), { gold: 35 }));
    const fight = new Fight(team(0), team(11), seed);
    while (!fight.result) {
      fight.step();
      for (const f of fight.fighters) {
        assert.ok(f.hp >= 0 && f.hp <= f.maxHp + 1e-6 && f.mana <= f.maxMana + 1e-6);
        assert.ok([f.hp, f.shield, f.attack, f.power, f.speed, f.armor, f.resist].every(Number.isFinite));
      }
    }
    const again = new Fight(team(0), team(11), seed);
    again.finish();
    assert.deepEqual(again.cues, fight.cues);
  }
});

// ---- Relics across a match ------------------------------------------------

/** Gives the first player one strong unit on an otherwise empty board. */
function hero(game: Game, id: string, items: Item[]) {
  const me = game.players[0];
  me.board.fill(null);
  me.bench.fill(null);
  for (let copy = 0; copy < 9; copy++) assert.ok(game.pool.take(id));
  return (me.board[3] = { uid: 9001, id, star: 3, items });
}

test("defeats pay gold and grow Hand of Branding", () => {
  const run = (relics: string[], defeats: number) => {
    const game = new Game(4);
    const unit = hero(game, "zima", relics.map((id, index) => make(id, 500 + index)));
    while (game.phase !== "combat") game.skipPhase();
    const { fight } = game.matchOf(0)!.match;
    const before = game.players[0].gold;
    fight.fighters[0].defeats = defeats;
    fight.finish();
    const total = fight.fighters[0].defeats;
    game.skipPhase();
    return { game, unit, total, gold: game.players[0].gold - before };
  };
  const plain = run([], 9);
  assert.equal(run(["snatcher"], 9).gold - plain.gold, 3);
  assert.equal(run(["snatcher", "snatcher"], 9).gold - plain.gold, 6);

  const { game, unit, total } = run(["branding", "scope"], 1);
  assert.equal(unit.items[0].defeats, total);
  assert.equal(unit.items[1].defeats, undefined);
  assert.equal(run(["branding"], 50).unit.items[0].defeats, 20);
  game.skipRound();
  assert.ok(game.sell(game.players[0], { area: "board", index: 3 }));
  assert.ok(game.players[0].items.find((item) => item.uid === 500)!.defeats! >= total, "selling keeps the count");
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
      const tag = make("branding", 70_000 + ghosts);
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
    bot.items = [make("lament", 1), make("spikes", 2)];
    const rng = new Rng(seed);
    for (let turn = 0; turn < 200 && bot.items.length; turn++) playBotAction(game, bot, rng);
    for (const unit of [...bot.board, ...bot.bench])
      for (const item of unit?.items ?? [])
        assert.equal(relicOf(item)!.id, unit!.id === "mudrock" ? "spikes" : "lament");
  }
});
