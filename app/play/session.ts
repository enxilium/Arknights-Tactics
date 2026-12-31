import { ArenaTracker, type ArenaId } from "@/lib/arenas";
import { Game, type Making, type Match, type Offer, type OwnedUnit, type Player, type Spot } from "@/lib/game/game";
import type { Fight, Fighter, Side } from "@/lib/game/combat";
import { SHOT } from "@/lib/game/doctors";
import type { Place } from "@/lib/game/hex";
import type { Item } from "@/lib/game/items";
import type { Ware } from "@/lib/game/lungmen";
import { npcRound } from "@/lib/game/rounds";
import { WIN_GOLD } from "@/lib/game/rules";
import { laid, type Laid } from "@/lib/game/stones";
import { Mirror } from "@/lib/net/mirror";
import { loadPlan, savePlan, togglePlanned } from "@/lib/plan";
import { landmarksOf, type Landmark } from "./landmarks";
import type { Closeup, Framing } from "./camera";
import { gifts } from "./haul";
import { Notices } from "./notices";
import { middleOf } from "./place";

/** A choice that takes the place of the shop: the form of a unit, or anything but augments. */
export type Question = OwnedUnit | Exclude<Offer, { kind: "augment" }>;

export type Drag =
  /** One of the player's own, or a stone of theirs. It has `moved` once the pointer has gone some way from where it was taken. */
  | { kind: "unit"; uid: number; spot: Spot; from: Place; moved: boolean; x: number; y: number }
  | { kind: "item"; itemUid: number; x: number; y: number }
  | { kind: "remover"; x: number; y: number }
  /** A unit from the shop. It is `out` once the pointer has left the shop. */
  | { kind: "card"; slot: number; id: string; out: boolean; x: number; y: number };

/** How far the pointer goes in pixels before a press is more than a click. */
const SLACK = 5;

/** Where an item can go: to a unit, or onto another item on the bench. */
export type ItemTarget = Spot | { item: number };

/** What was asked about: one of the viewed player's units, a fighter, or what an origin has gathered. */
export type Selection =
  | { kind: "unit"; uid: number }
  | { kind: "fighter"; fighterId: number }
  | PropSelection;

/** What an origin has gathered on the platform, and where its card goes. */
export type PropSelection = { kind: "prop"; of: Pick<Landmark, "kind" | "by" | "corner">; at: Anchor };

/** Where a unit stands on screen, and whether that is the right half. */
export type Anchor = { x: number; y: number; right: boolean };

/** A player's Doctor on the board being watched. A rival stands across it, and so does a `visitor` who came to see the rival. */
export type Guest = { player: Pick<Player, "id" | "name" | "doctor">; health: number; rival: boolean; mine: boolean; visitor?: boolean };

/** How the watched fight ended: whose Doctor is hit, and by what. Null stands for NPCs. */
export type Verdict = { fight: Fight; since: number; blows: { from: number | null; to: number; damage: number }[]; winner: number | null; gold: number };

/** Someone's gold as interest: the tens they have, and the most that count. A rival's lie across the board. */
export type Savings = { rival: boolean; tens: number; most: number };

/** What the scene needs to know. A match gives it, and so does the set editor's stage. */
export type Show = Pick<Session, "artMissing" | "notify" | "fail" | "poll" | "arena" | "atHome" | "drag" | "selection" | "doctors" | "verdict"> & {
  game: Pick<Game, "tick" | "phase" | "carousel" | "elapsed"> & {
    /** Everyone in the match, to tell whose Doctor goes where. */
    players?: Pick<Player, "id" | "name" | "doctor">[];
    matchOf(playerId: number): { match: { fight: Fight | null }; side: Side } | null;
  };
  viewed: Pick<Player, "id" | "board" | "bench" | "orbs" | "items" | "augments">;
  me: Pick<Player, "items" | "augments">;
  /** Whose boards are in sight, also while their Doctors are elsewhere. The same as `doctors` unless given. */
  owners?: Guest[];
  /** Whether what is dragged could go there. Without this it can go anywhere. */
  takes?: (spot: Spot) => boolean;
  /** How many units the player has fielded while there is still room for more. */
  room?: { fielded: number; most: number } | null;
  /** The gold of whoever's boards are in sight. */
  savings?: Savings[];
  /** What the origins in sight have gathered, which stands in the corners of the platform. */
  landmarks?: Landmark[];
  /** How some of them stood before a change that is to be seen again. Each is given once. */
  again?: () => Landmark[];
  /** Who has augments to be shown on the board, and how many. */
  projectors?: { rival: boolean; augments: number }[];
  /** Everyone who may be met in the next fight, so that they are loaded in time. */
  field?: string[];
  /** Shows part of the board up close, or only the board. */
  focus?: Framing;
  /** Enlarges part of the picture, for a look at details. */
  closeup?: Closeup | null;
  /** Takes over an item for the item bench, from where it was found or taken off. `turn` counts those that come at once, `of` those thrown out together. */
  deliver?: (item: Item, from: { x: number; y: number }, turn: number, of?: number) => void;
  /** Lights a trait in the list as its sign shows on the board. */
  flare?: (trait: string) => void;
  /** The other side's team, for the playground, where both are placed by hand. No two units of the two teams share a uid. */
  across?: Pick<Player, "board" | "augments">;
  /** Stones on the board before a fight. */
  stones?: Laid[];
  /** Blacksteel's suits, which stand with their team before a fight already. */
  suits?: Fighter[];
  /** Whether someone there could wear the item that is dragged, by uid. */
  wears?: (uid: number) => boolean;
  /** How fast time goes by. 1 unless given, and 0 stands still. */
  rate?: number;
};

/**
 * An item on its way to the item bench, from a point on the screen or an augment on the board. It bursts out after `pause`
 * milliseconds, along with others if it is one `of` several, and then they leave in `turn`.
 */
export type Parcel = { id: number; item: Item; from: { x: number; y: number } | { socket: number }; pause: number; turn: number; of: number };
type AugmentOffer = Extract<Offer, { kind: "augment" }>;

/** How long after an answer something new still counts as coming from it, in milliseconds. A server takes a moment. */
const ANSWER = 3000;
/** Milliseconds until a chosen augment gives its items, and until its card is gone. */
const PACE = { augment: 110, card: 600 };
/** Milliseconds that someone else's board is watched before the player's Doctor comes along, so that it is not dragged through all of them. */
const FOLLOWS = 400;

/** Connects one match to the interface. The scene drives time; React listens. */
export class Session {
  readonly game: Game;
  /** Whose match this is on this screen. */
  readonly seat: number;
  viewing: number;
  selection: Selection | null = null;
  drag: Drag | null = null;
  /** What letting go of the held module can make, beside a unit or else in its place on the item bench. */
  preview: { items: Item[]; at: Anchor | null } | null = null;
  /** A charged module that was dropped where it fits several Mark II. */
  private held: { itemUid: number; spot: Spot; unit: number; moment: string } | null = null;
  hoveredUnit: Spot | null = null;
  /** Worked out anew only when the match has changed. */
  private suited: { key: string; suits: Fighter[] } = { key: "", suits: [] };
  /** The questions that were put away, by their offers or units. */
  private tucked = new Set<number>();
  /** The round in which the player turned to the Lungmen shop. */
  private visiting: string | null = null;
  artMissing = false;
  parcels: Parcel[] = [];
  /** How often each trait has been lit since this player's board came into view. */
  flares = new Map<string, number>();
  /** The units this player wants to field, and whether the planner is open. */
  plan = loadPlan();
  planning = false;
  /** The last round's fights, which stay until the next one's begin. */
  private fights: Match[] = [];
  private arenas: ArenaTracker;
  problem: string | null = null;
  private listeners = new Set<() => void>();
  private revision = 0;
  private beats = 0;
  private seen = "";
  private struck = 0;
  /** What the others achieved, for the player list. */
  readonly notices = new Notices();
  /** When the player turned to another board, or last sent their Doctor after it. */
  private turned = 0;

  constructor(game = new Game(), seat = 0) {
    this.game = game;
    this.seat = this.viewing = seat;
    this.arenas = new ArenaTracker(this.game.players.length);
    gifts(this.me, this.known);
  }

  get me(): Player {
    return this.game.players[this.seat];
  }

  get viewed(): Player {
    return this.game.players[this.viewing];
  }

  /** The viewed player's stones. In a fight both sides' come from the fight. */
  get stones(): Laid[] {
    return this.game.stones(this.viewed).map((stone) => laid(stone, false));
  }

  get suits(): Fighter[] {
    const { game, viewed } = this;
    if (game.phase !== "planning") return [];
    const key = `${game.version}:${viewed.id}`;
    if (this.suited.key !== key) this.suited = { key, suits: [game.suitOf(viewed) ?? []].flat() };
    return this.suited.suits;
  }

  get atHome(): boolean {
    return this.viewing === this.seat;
  }

  /** Whether the player's own shop is at hand. It stays behind while they watch someone else. */
  get shopping(): boolean {
    return this.me.alive && !this.taken && (this.atHome || this.game.phase === "carousel");
  }

  /** Whether a server runs the match, which then has no debug tools. */
  get online(): boolean {
    return this.game instanceof Mirror;
  }

  arenaOf(playerId: number): ArenaId {
    return this.arenas.ids[playerId];
  }

  /** Where the viewed player is right now. Fights happen at the home side. */
  get arena(): ArenaId {
    const { game, viewing } = this;
    if (game.phase === "carousel") return "kazimierz";
    const fighting = game.phase === "combat" || game.phase === "aftermath";
    const match = fighting ? game.matchOf(viewing)?.match : null;
    return match?.fight.garden ? "garden" : this.arenaOf(match?.home ?? viewing);
  }

  /** Whose Doctors are on the board: those who belong there and are at home, and whoever visits one of them. */
  get doctors(): Guest[] {
    const { game, owners } = this;
    if (game.phase === "carousel") return owners;
    const visitors = game.living().flatMap((player): Guest[] => {
      const host = player.doctor.host === null ? null : owners.find((owner) => owner.player.id === player.doctor.host);
      return host ? [{ player, health: this.healthOf(player), rival: host.rival, mine: player === this.me, visitor: true }] : [];
    });
    return [...owners.filter(({ player }) => player.doctor.host === null), ...visitors];
  }

  /** Whose boards are in sight: everyone on the carousel, otherwise the viewed player and whom they fight. */
  get owners(): Guest[] {
    const { game, viewed } = this;
    if (game.phase === "carousel") return game.living().map((player) => ({ player, health: player.health, rival: false, mine: player === this.me }));
    const seat = game.phase === "combat" || game.phase === "aftermath" ? game.matchOf(viewed.id) : null;
    const across = seat && (seat.side === 0 ? seat.match.away : seat.match.home);
    const guest = (player: Player, rival: boolean): Guest => ({ player, health: this.healthOf(player), rival, mine: player === this.me });
    // Someone knocked out by this fight is there until it is cleared away.
    if (!seat) return viewed.alive ? [guest(viewed, false)] : [];
    return across === null ? [guest(viewed, false)] : [guest(viewed, false), guest(game.players[across!], true)];
  }

  /** Whom the viewed player fights now. */
  get rival(): Player | null {
    const across = this.game.phase === "carousel" ? undefined : this.owners.find(({ rival }) => rival);
    return across ? this.game.players[across.player.id] : null;
  }

  get room(): { fielded: number; most: number } | null {
    const { game, me } = this;
    if (!this.atHome || !me.alive || game.phase !== "planning") return null;
    const [fielded, most] = [game.fielded(me).length, game.teamSize(me)];
    return fielded < most ? { fielded, most } : null;
  }

  get savings(): Savings[] {
    const { game } = this;
    if (game.phase === "carousel") return [];
    return this.owners.map(({ player: { id }, rival }) => ({ rival, tens: game.interest(game.players[id]), most: game.interestLimit(game.players[id]) }));
  }

  get landmarks(): Landmark[] {
    const { game } = this;
    if (game.phase === "carousel") return [];
    return this.owners.flatMap(({ player: { id }, rival }) => landmarksOf(game.players[id], id, rival));
  }

  get projectors(): { rival: boolean; augments: number }[] {
    const { game } = this;
    if (game.phase === "carousel") return [];
    return this.owners.map(({ player: { id }, rival }) => ({ rival, augments: game.players[id].augments.length })).filter(({ augments }) => augments);
  }

  /** Everyone who may be met in the next fight. The viewed player's own units come first. */
  get field(): string[] {
    const { game, viewed } = this;
    const npcs = npcRound(game.stage, game.round).lineup.map(([id]) => `npc-${id}`);
    return [viewed, ...game.living()].flatMap(({ board }) => board.flatMap((unit) => unit?.id ?? [])).concat(npcs);
  }

  /** A player's health as it is shown. A shot that is still in the air has not taken any yet. */
  healthOf(player: Player): number {
    const { game } = this;
    const match = game.fought(player.id) ? game.matchOf(player.id)?.match : null;
    return match && game.time - match.endedAt < SHOT.lands ? Math.max(player.health, game.entered.get(player.id) ?? 0) : player.health;
  }

  get verdict(): Verdict | null {
    const { game, viewed } = this;
    const seat = game.fought(viewed.id) ? game.matchOf(viewed.id) : null;
    if (!seat?.match.damage) return null;
    const { fight, damage, endedAt, home, away } = seat.match;
    const { winner } = fight.result!;
    const sides = [home, away];
    const blows = sides.flatMap((to, side) => (to === null || side === winner ? [] : [{ from: sides[1 - side], to, damage: damage[side] }]));
    return { fight, since: game.time - endedAt, blows, winner: winner === null ? null : sides[winner], gold: away === null ? 0 : WIN_GOLD };
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  snapshot = () => this.revision;
  /** The same for what also follows the clock. */
  beat = () => this.revision + this.beats;

  notify = () => {
    this.unpack();
    this.revision++;
    for (const listener of this.listeners) listener();
  };

  /** The viewed player's fight, or the last one they had. */
  get lastFight(): { fight: Fight; side: Side } | null {
    const { viewing } = this;
    const own = this.fights.find(({ home, away, ghost }) => home === viewing || (away === viewing && !ghost));
    return own ? { fight: own.fight, side: own.home === viewing ? 0 : 1 } : null;
  }

  /** Redraws the interface when the match changed, and what follows the clock when that moved visibly. */
  poll(): void {
    const { game, drag } = this;
    this.follow();
    // A new shop takes back a unit that was being dragged out of it.
    if (drag?.kind === "card" && this.me.shop[drag.slot] !== drag.id) this.drop(null);
    // So does whatever moves a unit that is being carried, such as an upgrade or the start of a fight.
    if (drag?.kind === "unit" && !this.lifts(drag)) this.drop(null);
    const boards = game.players.map(({ board }) => board.flatMap((unit) => unit ?? []));
    if (this.arenas.update(boards, game.boardOpen, performance.now() / 1000)) this.seen = "";
    // While a fight is open in the inspector its numbers change constantly.
    const rate = this.selection && game.phase === "combat" ? 8 : 4;
    const landed = game.matches.filter(({ damage, endedAt }) => damage && game.time - endedAt >= SHOT.lands).length;
    if (game.matches.length) this.fights = game.matches;
    const now = `${game.version}:${game.phase}:${landed}`;
    const struck = Math.ceil(game.timeLeft * rate);
    const clock = performance.now() / 1000;
    if (now !== this.seen) this.notices.watch(game.players.filter((player) => player !== this.me), clock);
    else if (this.notices.turn(clock)) return this.notify();
    if (now === this.seen && struck === this.struck) return;
    this.struck = struck;
    if (now !== this.seen) {
      this.seen = now;
      return this.notify();
    }
    this.beats++;
    for (const listener of this.listeners) listener();
  }

  view(playerId: number): void {
    if (this.viewing === playerId) return;
    this.viewing = playerId;
    this.flares.clear();
    this.selection = null;
    this.turned = this.atHome ? 0 : performance.now();
    this.follow();
    this.notify();
  }

  /** Has the player's Doctor come along to the board they watch, and home with them at once. */
  private follow(): void {
    const { game, me, viewed } = this;
    // Nobody stays with someone who is out.
    const host = viewed.alive ? viewed.id : me.id;
    if ((me.doctor.host ?? me.id) === host || performance.now() - this.turned < FOLLOWS) return;
    this.turned = performance.now();
    game.visit(me, host);
  }

  select(selection: Selection | null): void {
    this.selection = selection;
    this.notify();
  }

  /** Whatever was asked about is no longer there. */
  ignore = (): void => this.select(null);

  /** The augments to choose from. The shop is gone until one is taken. */
  get choice(): AugmentOffer | null {
    const { game, me } = this;
    if (!me.alive || game.phase === "over") return null;
    return me.offers.find((offer): offer is AugmentOffer => offer.kind === "augment") ?? null;
  }

  /** Whether the choice lies over the board now. */
  get choosing(): boolean {
    return this.atHome && this.choice !== null && !this.tucked.has(this.choice.uid);
  }

  putAway(offer: number): void {
    this.tucked.add(offer);
    this.notify();
  }

  /** Brings the choice back, also from someone else's board. */
  ask(offer: number): void {
    this.tucked.delete(offer);
    this.view(this.me.id);
    this.notify();
  }

  /** What must be answered before the player can shop again. */
  get question(): Question | null {
    const { game, me } = this;
    if (!me.alive || game.phase === "over") return null;
    return game.questions(me).find((one): one is Question => !("kind" in one && one.kind === "augment")) ?? null;
  }

  /** The Lungmen wares while they lie in the place of the shop, until the round ends. */
  get market(): Ware[] | null {
    const { game, me, visiting, question } = this;
    return visiting === `${game.stage}-${game.round}` && game.shopOpen && !question ? game.wares(me) : null;
  }

  visitMarket(open: boolean): void {
    this.visiting = open ? `${this.game.stage}-${this.game.round}` : null;
    this.notify();
  }

  /** Buys experience or new cards, if the shop is there to be seen. */
  shop(what: "reroll" | "buyXp"): void {
    if (this.shopping && !this.choice && !this.question && !this.market && !this.fusing) this.act((game, me) => game[what](me));
  }

  private posted = 0;
  /** The items from augments that have been seen. Those from before this screen was open need no showing. */
  private known = new Set<number>();
  /** Where the last answer lay, for what it gives. */
  private answered: { at: { x: number; y: number }; since: number; pause: number } | null = null;
  /** The augment that was just chosen, while its card is still to be seen. */
  taken: { offer: AugmentOffer; index: number; place: number } | null = null;

  /** Answers a question with one of the cards on screen. */
  answer(offer: number, option: string, card: Element): void {
    const asked = this.me.offers.find(({ uid }) => uid === offer);
    const augment = asked?.kind === "augment" ? asked : null;
    this.answered = { at: middleOf(card.querySelector(".well, .tile") ?? card), since: performance.now(), pause: augment ? PACE.augment : 0 };
    if (augment && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const taken = (this.taken = { offer: augment, index: Number(option), place: this.me.augments.length });
      setTimeout(() => {
        if (this.taken !== taken) return;
        this.taken = null;
        this.notify();
      }, PACE.card);
    }
    this.act((game, me) => game.choose(me, offer, option));
  }

  /** Sends what augments gave to the item bench, from the card that was chosen or else from the augment on the board. */
  private unpack(): void {
    const found = gifts(this.me, this.known);
    if (!found.length) return;
    const { answered } = this;
    const age = answered ? performance.now() - answered.since : ANSWER;
    const chosen = age < ANSWER ? answered : null;
    this.answered = null;
    const pause = chosen ? Math.max(0, chosen.pause - age) : 0;
    const parcels = found.map(({ item, by }, index) => ({ id: ++this.posted, item, from: chosen?.at ?? { socket: by }, pause, turn: index, of: found.length }));
    this.parcels = [...this.parcels, ...parcels];
  }

  deliver = (item: Item, from: { x: number; y: number }, turn: number, of = 1): void => {
    this.parcels = [...this.parcels, { id: ++this.posted, item, from, pause: 0, turn, of }];
    this.notify();
  };

  /** Called once a parcel is where it belongs. */
  receive(id: number): void {
    this.parcels = this.parcels.filter((parcel) => parcel.id !== id);
    this.notify();
  }

  flare = (trait: string): void => {
    this.flares.set(trait, (this.flares.get(trait) ?? 0) + 1);
    this.notify();
  };

  fail(message: string): void {
    this.problem = message;
    this.notify();
  }

  hover(spot: Spot | null): void {
    this.hoveredUnit = spot;
  }

  // ---- Dragging -------------------------------------------------------------

  startDrag(drag: Drag): void {
    this.drag = drag;
    this.notify();
  }

  /** Whether a unit or a stone is there and may be taken up. */
  private lifts({ uid, spot }: { uid: number; spot: Spot }): boolean {
    const { game, me } = this;
    return this.atHome && me.alive && game.pieceAt(me, spot)?.uid === uid && (spot.area === "bench" || game.boardOpen);
  }

  /** Takes up one of the player's own units, which then follows the pointer. */
  lift(uid: number, spot: Spot, at: Place): boolean {
    if (!this.lifts({ uid, spot })) return false;
    this.startDrag({ kind: "unit", uid, spot, from: at, moved: false, ...at });
    return true;
  }

  /** The scene reads the position every frame, so this does not redraw the interface. */
  moveDrag(x: number, y: number): void {
    const { drag } = this;
    if (drag?.kind === "unit") this.drag = { ...drag, x, y, moved: drag.moved || Math.hypot(x - drag.from.x, y - drag.from.y) > SLACK };
    else if (drag) this.drag = { ...drag, x, y };
  }

  /** Called while a unit from the shop is dragged. Redraws only when it leaves or returns. */
  carryOut(out: boolean): void {
    if (this.drag?.kind !== "card" || this.drag.out === out) return;
    this.drag = { ...this.drag, out };
    this.notify();
  }

  takes = (spot: Spot): boolean => {
    const { drag, game, me, atHome } = this;
    if (!drag || !atHome) return false;
    if (drag.kind === "remover") return game.canStrip(me, spot);
    if (drag.kind === "item") return game.canEquip(me, drag.itemUid, spot);
    if (drag.kind === "card") return game.hasRoom(me, spot);
    const home = spot.area === drag.spot.area && spot.index === drag.spot.index;
    return home || game.canMove(me, drag.spot, spot);
  };

  /** Called while an item is dragged. Redraws only when the outcome changes. */
  aim(target: ItemTarget | null, at: Anchor | null): void {
    const { drag } = this;
    const made = drag?.kind === "item" && target ? this.game.outcomes(this.me, drag.itemUid, target) : [];
    const uids = (items: Item[] = []) => items.map(({ uid }) => uid).join();
    const items = made.map((one) => one.made);
    if (uids(items) === uids(this.preview?.items)) return;
    this.preview = items.length ? { items, at } : null;
    this.notify();
  }

  /** Lets go of what is dragged, over the shop, a place, an item, or none of these. Null calls it off. */
  drop(target: ItemTarget | "shop" | "elsewhere" | null): void {
    const { drag } = this;
    this.preview = null;
    this.drag = null;
    // A card that was in hand as augments were offered goes back.
    if (drag && target && !(this.choice && (drag.kind === "card" || target === "shop")))
      this.act((game, me) => {
        const spot = typeof target === "object" && "area" in target ? target : undefined;
        if (drag.kind === "card")
          return target !== "shop" && me.shop[drag.slot] === drag.id && game.buy(me, drag.slot, spot);
        if (drag.kind === "unit") {
          if (target === "shop") return game.sell(me, drag.spot);
          return spot && game.move(me, drag.spot, spot);
        }
        if (drag.kind === "remover") return spot && game.strip(me, spot);
        if (typeof target === "object" && "item" in target) return game.join(me, drag.itemUid, target.item);
        if (!spot) return false;
        if (game.outcomes(me, drag.itemUid, spot).length < 2) return game.equip(me, drag.itemUid, spot);
        this.held = { itemUid: drag.itemUid, spot, unit: game.unitAt(me, spot)!.uid, moment: this.moment };
      });
    else this.notify();
  }

  // ---- Fusing -------------------------------------------------------------

  private get moment(): string {
    const { stage, round, phase } = this.game;
    return `${stage}-${round} ${phase}`;
  }

  /** Which Mark II a charged module may use up. It is asked until the next phase, while the unit stays where it is. */
  get fusing(): { itemUid: number; spot: Spot; options: Making[] } | null {
    const { game, me, held } = this;
    if (!held || held.moment !== this.moment || game.unitAt(me, held.spot)?.uid !== held.unit) return null;
    const options = game.outcomes(me, held.itemUid, held.spot);
    return options.length > 1 ? { itemUid: held.itemUid, spot: held.spot, options } : null;
  }

  /** Answers with the Mark II that goes. Null calls it off, and the charged module stays where it was. */
  fuse(from: number | null): void {
    const { fusing } = this;
    this.held = null;
    this.act((game, me) => fusing && from !== null && game.equip(me, fusing.itemUid, fusing.spot, from));
  }

  // ---- The plan -----------------------------------------------------------

  togglePlanner(): void {
    this.planning = !this.planning;
    this.notify();
  }

  togglePlan(unit: string): void {
    this.keep(togglePlanned(this.plan, unit));
  }

  clearPlan(): void {
    this.keep([]);
  }

  private keep(plan: string[]): void {
    this.plan = plan;
    savePlan(plan);
    this.notify();
  }

  // ---- Actions ------------------------------------------------------------

  debug(action: (game: Game, me: Player) => void): void {
    this.selection = null;
    this.act(action);
  }

  /** Runs a player action and redraws right away. */
  act(action: (game: Game, me: Player) => unknown): void {
    action(this.game, this.me);
    this.notify();
  }

  /** Whether the player's own Doctor is in sight and can be sent somewhere. */
  get steers(): boolean {
    return this.me.alive && (this.game.phase === "carousel" || (this.me.doctor.host ?? this.seat) === this.viewing);
  }

  steer(goal: Place | { option: number }): void {
    if (this.steers) this.game.steer(this.me, goal);
  }

  /** Sells the unit in hand, or else the one under the pointer. */
  sellHovered(): void {
    if (this.choice) return;
    if (this.drag?.kind === "unit") return this.drop("shop");
    const spot = this.hoveredUnit;
    if (!spot || !this.atHome) return;
    this.hoveredUnit = null;
    this.act((game, me) => game.sell(me, spot));
  }
}
