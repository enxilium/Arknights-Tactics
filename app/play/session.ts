import { ArenaTracker, type ArenaId } from "@/lib/arenas";
import { Game, type Player, type Spot } from "@/lib/game/game";

export type Drag =
  | { kind: "unit"; spot: Spot; x: number; y: number }
  | { kind: "item"; itemUid: number; x: number; y: number };

/** What the inspector shows: one of the viewed player's units, or a fighter. */
export type Selection =
  | { kind: "unit"; uid: number }
  | { kind: "fighter"; fighterId: number };

/** Connects one match to the interface. The scene drives time; React listens. */
export class Session {
  readonly game: Game;
  viewing = 0;
  selection: Selection | null = null;
  drag: Drag | null = null;
  hoveredUnit: Spot | null = null;
  artMissing = false;
  private arenas: ArenaTracker;
  problem: string | null = null;
  private listeners = new Set<() => void>();
  private revision = 0;
  private seen = "";

  constructor(seed?: number) {
    this.game = new Game(seed);
    this.arenas = new ArenaTracker(this.game.players.length);
  }

  get me(): Player {
    return this.game.players[0];
  }

  get viewed(): Player {
    return this.game.players[this.viewing];
  }

  get atHome(): boolean {
    return this.viewing === 0;
  }

  arenaOf(playerId: number): ArenaId {
    return this.arenas.ids[playerId];
  }

  /** Where the viewed player is right now. Fights happen at the home side. */
  get arena(): ArenaId {
    const { game, viewing } = this;
    if (game.phase === "carousel") return "kazimierz";
    const fighting = game.phase === "combat" || game.phase === "aftermath";
    return this.arenaOf((fighting ? game.matchOf(viewing)?.match.home : null) ?? viewing);
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  snapshot = () => this.revision;

  notify = () => {
    this.revision++;
    for (const listener of this.listeners) listener();
  };

  /** Redraws the interface when the match changed or the clock moved visibly. */
  poll(): void {
    const { game } = this;
    const boards = game.players.map(({ board }) => board.flatMap((unit) => (unit ? [unit.id] : [])));
    if (this.arenas.update(boards, game.boardOpen, performance.now() / 1000)) this.seen = "";
    // While a fight is open in the inspector its numbers change constantly.
    const rate = this.selection && game.phase === "combat" ? 8 : 4;
    const now = `${game.version}:${game.phase}:${Math.ceil(game.timeLeft * rate)}`;
    if (now === this.seen) return;
    this.seen = now;
    this.notify();
  }

  view(playerId: number): void {
    if (this.viewing === playerId) return;
    this.viewing = playerId;
    this.selection = null;
    this.notify();
  }

  select(selection: Selection | null): void {
    this.selection = selection;
    this.notify();
  }

  fail(message: string): void {
    this.problem = message;
    this.notify();
  }

  hover(spot: Spot | null): void {
    this.hoveredUnit = spot;
  }

  // ---- Dragging. A press only becomes a visible drag once it moves. --------

  private pressed: Drag | null = null;

  startDrag(drag: Drag, visible: boolean): void {
    this.pressed = drag;
    if (visible) this.showDrag();
  }

  showDrag(): void {
    this.drag = this.pressed;
    this.notify();
  }

  /** The scene reads the position every frame, so this does not redraw the interface. */
  moveDrag(x: number, y: number): void {
    if (this.drag) this.drag = { ...this.drag, x, y };
  }

  drop(target: Spot | "sell" | null): void {
    const { drag } = this;
    this.drag = null;
    this.pressed = null;
    if (drag && target)
      this.act((game, me) => {
        if (drag.kind === "item") return target !== "sell" && game.equip(me, drag.itemUid, target);
        return target === "sell" ? game.sell(me, drag.spot) : game.move(me, drag.spot, target);
      });
    else this.notify();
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

  sellHovered(): void {
    const spot = this.hoveredUnit;
    if (!spot || !this.atHome) return;
    this.hoveredUnit = null;
    this.act((game, me) => game.sell(me, spot));
  }
}
