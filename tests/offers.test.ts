import assert from "node:assert/strict";
import { test } from "node:test";
import { AUGMENTS, augment, type Taken } from "../lib/game/augments/list.ts";
import { pickAugment } from "../lib/game/bot.ts";
import { drawCard, rollRarities, type Slot } from "../lib/game/augments/offers.ts";
import { HERO_AUGMENTS, versionsOf } from "../lib/game/augments/versions.ts";
import { Game, type Offer, type Player } from "../lib/game/game.ts";
import { emblemParts, EMBLEM_TRAITS } from "../lib/game/items.ts";
import { Pool } from "../lib/game/pool.ts";
import { Rng } from "../lib/game/rng.ts";
import * as R from "../lib/game/rules.ts";
import { TRAITS, UNITS } from "../lib/game/set.ts";

type AugmentOffer = Extract<Offer, { kind: "augment" }>;
const members = (trait: string) => UNITS.filter(({ traits }) => traits.includes(trait)).map(({ id }) => id);
const offerOf = (player: Player) => player.offers.find((one): one is AugmentOffer => one.kind === "augment");
/** Plays on until planning opens in a round. */
function until(game: Game, stage: number, round: number): Game {
  game.setProtection(true);
  while (game.phase !== "over" && (game.stage !== stage || game.round !== round)) game.skipRound();
  assert.equal(game.phase, "planning");
  return game;
}
let uid = 7000;
function field(player: Player, ids: string[]): void {
  player.board.fill(null);
  ids.forEach((id, index) => (player.board[index] = { uid: uid++, id, star: 1, items: [] }));
}
const chooser = (ids: string[] = [], augments: Taken[] = []) => {
  const [player] = new Game(1).players;
  field(player, ids);
  player.augments = augments;
  return player;
};
const taken = (id: string): Taken => ({ id, count: 0 });
/** Every card a player could be shown in this many tries. */
const draws = (player: Player, rarity: R.Rarity, round: R.AugmentRound, slot: Slot = "any", many = 1500, shown: string[] = []) => {
  const rng = new Rng(9);
  return Array.from({ length: many }, () => drawCard(player, rarity, round, slot, shown, rng));
};

test("rarities follow the table", () => {
  const rng = new Rng(3);
  const seen = new Map<string, number>();
  const rolls = 40000;
  for (let index = 0; index < rolls; index++) {
    const key = rollRarities(rng).map((one) => one[0].toUpperCase()).join("");
    seen.set(key, (seen.get(key) ?? 0) + 1);
  }
  assert.deepEqual([...seen.keys()].sort(), Object.keys(R.RARITIES).sort());
  for (const [key, chance] of Object.entries(R.RARITIES)) assert.ok(Math.abs((100 * seen.get(key)!) / rolls - chance) < 1, key);
});

test("a match offers three cards of one rarity to everyone at 2-1, 3-2 and 4-2, and at no other time", () => {
  const game = new Game(5);
  const offered: string[] = [];
  game.setProtection(true);
  while (game.stage < 5 && game.phase !== "over") {
    const offer = offerOf(game.players[0]);
    if (offer) {
      offered.push(`${game.stage}-${game.round}`);
      const rarity = game.rarities[offered.length - 1];
      assert.deepEqual(offer.cards.map(({ take }) => augment(take.id).rarity), Array(3).fill(rarity));
      // Borrowed Time makes its holder's next offer a rarity lower.
      for (const bot of game.living().slice(1).filter(({ augments }) => augments.at(-2)?.id !== "borrowed-time")) assert.equal(augment(bot.augments[offered.length - 1].id).rarity, rarity);
      assert.equal(game.timeTotal, R.TIME.augments);
      assert.equal(new Set(offer.cards.map(({ take }) => take.id)).size, 3);
      const kinds = offer.cards.map(({ take }) => augment(take.id).kind);
      // Little strength is on offer at 2-1, so no card is kept for it.
      if (game.stage === 2) assert.ok(kinds.filter((kind) => kind !== "combat").length >= 2, kinds.join());
      else assert.ok(kinds.includes("combat") && kinds.some((kind) => kind !== "combat"), kinds.join());
    } else if (game.phase === "planning" && game.stage > 1) assert.equal(game.timeTotal, R.TIME.planning);
    game.skipRound();
  }
  assert.deepEqual(offered, ["2-1", "3-2", "4-2"]);
});

test("the same seed gives the same offers", () => {
  const cards = () => offerOf(until(new Game(8), 2, 1).players[0])!.cards;
  assert.deepEqual(cards(), cards());
});

test("each card can be rerolled once, into another of its kind and rarity", () => {
  for (let seed = 1; seed <= 25; seed++) {
    const game = until(new Game(seed), 2, 1);
    const [me] = game.players;
    const offer = offerOf(me)!;
    const before = offer.cards.map(({ take }) => take);
    const shown = [...me.seen];
    for (const index of [0, 1, 2]) {
      const { slot } = offer.cards[index];
      assert.ok(game.rerollCard(me, offer.uid, index));
      const { take, rerolled } = offer.cards[index];
      assert.ok(rerolled);
      assert.notEqual(take.id, before[index].id);
      assert.ok(!shown.includes(take.id));
      assert.equal(augment(take.id).rarity, game.rarities[0]);
      if (slot !== "any") assert.equal(augment(take.id).kind === "combat", slot === "combat");
      assert.ok(!game.rerollCard(me, offer.uid, index));
    }
    assert.equal(new Set(offer.cards.map(({ take }) => take.id)).size, 3);
    assert.ok(!game.rerollCard(me, offer.uid, 3));
  }
});

test("taking a card closes the offer and keeps the augment", () => {
  const game = until(new Game(5), 2, 1);
  const [me] = game.players;
  const offer = offerOf(me)!;
  assert.ok(!game.choose(me, offer.uid, "3"));
  const { id, version } = offer.cards[2].take;
  assert.ok(game.choose(me, offer.uid, "2"));
  assert.equal(offerOf(me), undefined);
  assert.deepEqual(me.augments.map((one) => [one.id, one.version]), [[id, version]]);
});

test("an offer stays open through the fight, and its first card is taken, once, as the round ends", () => {
  const game = until(new Game(5), 2, 1);
  const [me] = game.players;
  const { id } = offerOf(me)!.cards[0].take;
  game.tick(R.TIME.augments + 1);
  assert.equal(game.phase, "combat");
  assert.ok(offerOf(me));
  assert.equal(me.augments.length, 0);
  game.skipRound();
  assert.deepEqual(me.augments.map((one) => one.id), [id]);
  assert.equal(offerOf(me), undefined);
  game.skipRound();
  assert.equal(me.augments.length, 1);
});

test("a card can be taken while the fight is on", () => {
  const game = until(new Game(5), 2, 1);
  const [me] = game.players;
  const { uid, cards } = offerOf(me)!;
  const { id } = cards[1].take;
  game.skipPhase();
  assert.ok(game.choose(me, uid, "1"));
  assert.deepEqual(me.augments.map((one) => one.id), [id]);
});

test("a player who is knocked out with an offer open gains nothing", () => {
  const game = until(new Game(5), 2, 1);
  const [me] = game.players;
  (game as unknown as { eliminate(player: Player): void }).eliminate(me);
  assert.deepEqual([me.offers, me.augments], [[], []]);
  game.skipRound();
  assert.deepEqual(me.augments, []);
});

test("shop, bench and board work while the offer is open", () => {
  const game = until(new Game(5), 2, 1);
  const [me] = game.players;
  me.gold = 50;
  me.bench.fill(null);
  assert.ok(game.reroll(me) && game.buyXp(me) && game.buy(me, 0));
  assert.ok(offerOf(me));
});

test("augments come before a question that was already waiting", () => {
  const game = new Game(5);
  const [me] = game.players;
  me.offers.push({ uid: 1, kind: "shards", milestone: 0, options: ["cash", "double"] });
  until(game, 2, 1);
  assert.deepEqual(me.offers.map(({ kind }) => kind), ["augment", "shards"]);
});

test("augments keep to their rounds and kinds", () => {
  const me = chooser(members("ursus").slice(0, 5));
  for (const round of R.AUGMENT_ROUNDS)
    for (const rarity of ["silver", "gold", "prismatic"] as const)
      for (const slot of ["combat", "goods"] as const) {
        const cards = draws(me, rarity, round, slot);
        // Without heroes, silver has no strength to offer at 2-1.
        if (rarity === "silver" && round === "2-1" && slot === "combat") {
          assert.ok(cards.every(({ id }) => augment(id).kind !== "combat"));
          continue;
        }
        for (const { id } of cards) {
          const def = augment(id);
          assert.ok(def.rounds.includes(round) && def.rarity === rarity && (def.kind === "combat") === (slot === "combat"), `${id} at ${round}`);
        }
        // The copy of the set these rules are tested on has no heroes.
        const possible = AUGMENTS.filter((one) => !Object.hasOwn(HERO_AUGMENTS, one.id) && one.rarity === rarity && one.rounds.includes(round) && (one.kind === "combat") === (slot === "combat") && (one.origin ?? "ursus") === "ursus");
        assert.equal(new Set(cards.map(({ id }) => id)).size, possible.length, `${rarity} ${slot} at ${round}`);
      }
});

test("rerolls for the rest of the match are only offered last", () => {
  const rounds = R.AUGMENT_ROUNDS.filter((round) => draws(chooser(), "prismatic", round, "goods").some(({ id }) => id === "endless-headhunting"));
  assert.deepEqual(rounds, ["4-2"]);
});

test("a card remembers the stage it was drawn at", () => {
  for (const round of R.AUGMENT_ROUNDS) for (const take of draws(chooser(), "silver", round, "any", 50)) assert.equal(take.at, round);
});

test("nothing shown before comes back while anything else is left", () => {
  const me = chooser();
  const combat = AUGMENTS.filter(({ id, rarity, kind, rounds }) => !Object.hasOwn(HERO_AUGMENTS, id) && rarity === "silver" && kind === "combat" && rounds.includes("3-2")).map(({ id }) => id);
  me.seen = combat.slice(1);
  assert.ok(draws(me, "silver", "3-2", "combat", 50).every(({ id }) => id === combat[0]));
  // The kind gives way first, and only then may something come back.
  me.seen = [...combat];
  assert.ok(draws(me, "silver", "3-2", "combat", 50).every(({ id }) => augment(id).kind !== "combat"));
  me.seen = AUGMENTS.flatMap(({ id }) => (["starter-kit", "stockpile"].includes(id) ? versionsOf(id).map((version) => `${id}/${version}`) : [id]));
  assert.ok(draws(me, "silver", "3-2", "combat", 50).every(({ id }) => combat.includes(id)));
});

test("a Crest is one entry: only one shows at a time, and another version may come later", () => {
  const me = chooser(members("ursus").slice(0, 1));
  assert.ok(draws(me, "gold", "2-1", "goods", 500, ["crest"]).every(({ id }) => id !== "crest"));
  const versions = EMBLEM_TRAITS().map(({ id }) => id);
  me.seen = versions.slice(1).map((id) => `crest/${id}`);
  const crests = draws(me, "gold", "2-1", "goods").filter(({ id }) => id === "crest");
  assert.ok(crests.length && crests.every(({ version }) => version === versions[0]));
});

test("Crests and Crowns are likelier, and half of them are of traits the player fields", () => {
  const me = chooser(members("ursus").slice(0, 1));
  const own = UNITS.find(({ id }) => id === members("ursus")[0])!.traits.length;
  const cards = draws(me, "gold", "3-2", "goods", 20000);
  const crests = cards.filter(({ id }) => id === "crest");
  const others = cards.filter(({ id }) => id === "made-to-order");
  assert.ok(Math.abs(crests.length / others.length - 3) < 0.4, String(crests.length / others.length));
  const mine = crests.filter(({ version }) => UNITS.find(({ id }) => id === members("ursus")[0])!.traits.includes(version!)).length / crests.length;
  assert.ok(Math.abs(mine - (0.5 + (0.5 * own) / 22)) < 0.05, String(mine));
});

test("Cash in Hand never meets an augment that improves interest", () => {
  const rivals = ["savings-account", "lungmen-investor", "trust-fund"];
  const poor = chooser([], [taken("cash-in-hand")]);
  for (const rarity of ["silver", "gold", "prismatic"] as const) assert.ok(draws(poor, rarity, "2-1").every(({ id }) => !rivals.includes(id)));
  for (const id of rivals) assert.ok(draws(chooser([], [taken(id)]), "gold", "2-1").every((one) => one.id !== "cash-in-hand"));
});

test("Workshop Habit never meets Salvage Yard, which would remake one module for ever", () => {
  const meets = (has: string, rarity: R.Rarity, other: string) => draws(chooser([], has ? [taken(has)] : []), rarity, augment(other).rounds.at(-1)!, "goods").some(({ id }) => id === other);
  assert.ok(meets("", "gold", "salvage-yard") && meets("", "silver", "workshop-habit"));
  assert.ok(!meets("workshop-habit", "gold", "salvage-yard") && !meets("salvage-yard", "silver", "workshop-habit"));
});

test("Sworn Kin names the origin most fielded, from 4 units on and while it can still grow", () => {
  const kin = (ids: string[]) => new Set(draws(chooser(ids), "prismatic", "3-2").filter(({ id }) => id === "sworn-kin").map(({ version }) => version));
  assert.equal(kin(members("ursus").slice(0, 3)).size, 0);
  assert.deepEqual([...kin([...members("ursus").slice(0, 4), ...members("laterano").slice(0, 5)])], ["laterano"]);
  assert.deepEqual([...kin([...members("ursus").slice(0, 4), ...members("laterano").slice(0, 4)])].sort(), ["laterano", "ursus"]);
  // Kazimierz can still grow, but has no emblem, so the next origin is named.
  assert.equal(kin(members("kazimierz").slice(0, 5)).size, 0);
  assert.deepEqual([...kin([...members("kazimierz").slice(0, 5), ...members("ursus").slice(0, 4)])], ["ursus"]);
  // Four units are all that Abyssal Hunters can use.
  const abyssal = TRAITS.find(({ id }) => id === "abyssal")!;
  assert.equal(abyssal.tiers.at(-1), 4);
  assert.equal(kin(members("abyssal")).size, 0);
});

test("Open Dossier needs three fielded traits that have an emblem", () => {
  const some = (ids: string[]) => draws(chooser(ids), "gold", "3-2", "goods").some(({ id }) => id === "open-dossier");
  assert.ok(!some([]));
  assert.ok(some(members("ursus").slice(0, 5)));
});

test("matches of bots alone play to the end and lose no unit", () => {
  for (const seed of [1, 2, 3]) {
    const game = new Game(seed, { human: false });
    while (game.phase !== "over") game.skipPhase();
    const [winner] = game.players.filter(({ place }) => place === 1);
    assert.equal(winner.augments.length, Math.min(3, winner.augments.length));
    assert.ok(winner.augments.length >= 2);
    (game as unknown as { eliminate(player: Player): void }).eliminate(winner);
    assert.equal(game.pool.total(), new Pool().total());
  }
});

test("Borrowed Time makes the next offer one rarity lower, rerolls included, for its owner alone", () => {
  const seen = new Set<R.Rarity>();
  for (let seed = 1; seen.size < 3; seed++) {
    const game = new Game(seed);
    const usual = game.rarities[1];
    if (seen.has(usual)) continue;
    seen.add(usual);
    until(game, 2, 1);
    const [me] = game.players;
    assert.ok(game.grantAugment(me, "borrowed-time"));
    me.offers = [];
    until(game, 3, 2);
    const lower = { silver: "silver", gold: "silver", prismatic: "gold" }[usual];
    const offer = offerOf(me)!;
    const rarities = () => offer.cards.map(({ take }) => augment(take.id).rarity);
    assert.deepEqual(rarities(), [lower, lower, lower], usual);
    for (const index of [0, 1, 2]) assert.ok(game.rerollCard(me, offer.uid, index));
    assert.deepEqual(rarities(), [lower, lower, lower], usual);
    // A bot may have borrowed too.
    for (const { augments: [first, second] } of game.living().slice(1)) assert.equal(augment(second.id).rarity, first.id === "borrowed-time" ? lower : usual);
    me.offers = [];
    until(game, 4, 2);
    assert.ok(offerOf(me)!.cards.every(({ take }) => augment(take.id).rarity === game.rarities[2]));
  }
});

test("a borrower who is knocked out first is offered nothing", () => {
  const game = until(new Game(5), 2, 1);
  const [me] = game.players;
  game.grantAugment(me, "borrowed-time");
  (game as unknown as { eliminate(player: Player): void }).eliminate(me);
  until(game, 3, 2);
  assert.equal(offerOf(me), undefined);
});

test("the augment of an origin needs two different units of it, emblem holders included", () => {
  const [a, b] = members("ursus");
  const other = members("laterano")[0];
  const comes = (player: Player) => draws(player, "gold", "2-1", "goods").some(({ id }) => id === "blood-debt");
  assert.ok(!comes(chooser([a])));
  assert.ok(!comes(chooser([a, a])));
  assert.ok(!comes(chooser([a, other])));
  assert.ok(comes(chooser([a, b])));
  const holder = chooser([a, other]);
  holder.board[1]!.items.push({ uid: uid++, parts: emblemParts("ursus") });
  assert.ok(comes(holder));
});

test("a bot takes the augment of an origin it fields three times as often as another card", () => {
  const rng = new Rng(4);
  const cards = ["blood-debt", "emergency-funds-2", "title-sponsor"].map((id) => ({ take: taken(id), slot: "any" as const, rerolled: false }));
  const bot = chooser(members("ursus").slice(0, 2));
  const picks = [0, 0, 0];
  for (let index = 0; index < 5000; index++) picks[pickAugment(bot, cards, rng)]++;
  assert.ok(Math.abs(picks[0] / 5000 - 0.6) < 0.03 && Math.abs(picks[1] / 5000 - 0.2) < 0.03, picks.join());
});
