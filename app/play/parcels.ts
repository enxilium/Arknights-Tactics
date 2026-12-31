// Draws items on their way to the item bench, in front of the interface, and what it does to a slot when one hits it.
import type { Item } from "@/lib/game/items";
import { along, lands, outOf, type Way } from "./flight";
import type { Pictures } from "./pictures";
import { middleOf } from "./place";
import type { Parcel, Session } from "./session";
import { between, Sparks, type Point, type Ribbon } from "./sparks";
import { glowOf } from "./tiles";

/** Seconds that an item is only a white shape after it has burst out. */
const WHITE = 0.05;
/** Milliseconds that a slot stays white, and that it then takes to cool. */
const SLOT = { white: 45, cool: 900 };
/** The chosen card burns away from the bottom, in milliseconds after the choice. play.css has the same times. */
const BURN = { from: 400, time: 200 };

type Flying = Way & { item: Item; colors: string[]; since: number; tilt: number; ribbon: Ribbon | null; out: Point; shed: number };
type Burning = { box: DOMRect; since: number; color: string };

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export class ParcelLayer {
  private sparks = new Sparks();
  private flying: Flying[] = [];
  private burning: Burning | null = null;
  private known = new Set<number>();
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private frame = 0;
  private last = 0;
  private game: Element;

  constructor(private canvas: HTMLCanvasElement, private pictures: Pictures, private session: Session) {
    this.game = canvas.closest(".game")!;
  }

  close(): void {
    cancelAnimationFrame(this.frame);
    for (const timer of this.timers) clearTimeout(timer);
  }

  private later(run: () => void, wait: number): void {
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      run();
    }, wait);
    this.timers.add(timer);
  }

  private wake(): void {
    if (this.frame) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.loop);
  }

  // ---- What happens -----------------------------------------------------------

  /** Starts those that are new. */
  send(parcels: readonly Parcel[]): void {
    for (const parcel of parcels) {
      if (this.known.has(parcel.id)) continue;
      this.known.add(parcel.id);
      this.launch(parcel);
    }
  }

  private launch({ id, item, from: source, pause, turn, of }: Parcel): void {
    const { game, session, sparks } = this;
    const goal = game.querySelector(`[data-item="${item.uid}"] .tile`);
    // While someone else is watched, the projector is theirs.
    const socket = "socket" in source && session.atHome ? this.socket(source.socket) : null;
    const from = "socket" in source ? socket && middleOf(socket) : source;
    if (!goal || !from || calm()) return this.later(() => session.receive(id), 0);
    sparks.unit = goal.getBoundingClientRect().width;
    const to = middleOf(goal);
    const colors = [glowOf(item.parts)];
    const out = outOf(from, to, turn, of, sparks.unit * 1.25);
    // Ready by the time it is seen.
    this.pictures.object(item);
    this.later(() => {
      this.flying.push({ item, colors, from, to, out, turn, since: performance.now(), tilt: between(-0.7, 0.7), ribbon: null, shed: 0 });
      if (turn === 0 && socket) this.strike(socket, colors[0]);
      sparks.sparks(from, 5, 9, ["#ffffff", ...colors], Math.atan2(out.y - from.y, out.x - from.x), 0.9);
      this.wake();
    }, pause);
    // The clock lands it, not the drawing: its slot stays empty until then, so that must not depend on frames, which stop in
    // a tab that is hidden.
    this.later(() => this.land(id, goal, Math.atan2(to.y - out.y, to.x - out.x), to, colors), pause + lands(turn) * 1000);
    this.wake();
  }

  private land(id: number, goal: Element, heading: number, at: Point, colors: string[]): void {
    // Its trail reaches the slot, however far it was in the last frame.
    this.flying.find(({ to }) => to === at)?.ribbon?.lay(at);
    this.flying = this.flying.filter(({ to }) => to !== at);
    this.session.receive(id);
    const { sparks } = this;
    sparks.nova(at, 1.15, colors[0]);
    sparks.frame(at, 0.5, colors[0]);
    // They come back off the slot.
    sparks.sparks(at, 12, 13, ["#ffffff", ...colors], heading + Math.PI, 1.1);
    sparks.shards(at, 5, 0.1, colors, 4);
    goal.animate(
      [
        { filter: "brightness(0) invert(1)", outline: "3px solid #ffffff", easing: "steps(1, end)" },
        { filter: "brightness(2.2)", outline: "3px solid #ffffff", offset: SLOT.white / (SLOT.white + SLOT.cool), easing: "cubic-bezier(0, 0.6, 0.3, 1)" },
        { filter: "brightness(1)", outline: "3px solid #ffffff00" },
      ],
      SLOT.white + SLOT.cool,
    );
    // The whole rail takes the blow, in a few hard steps.
    const push = (far: number) => ({ translate: `${Math.cos(heading) * far}px ${Math.sin(heading) * far}px`, easing: "steps(1, end)" });
    goal.closest(".items")?.animate([push(5), push(-3), push(2), push(-1), push(0)], 150);
    this.wake();
  }

  /** The player's own augment at a place in their row. */
  private socket(index: number): Element | null {
    return this.game.querySelector(`.holder[data-side="own"] li:nth-child(${index + 1})`);
  }

  private strike(socket: Element, color: string): void {
    const { sparks } = this;
    sparks.unit = socket.getBoundingClientRect().width;
    sparks.nova(middleOf(socket), 1.3, color);
    sparks.frame(middleOf(socket), 0.5, color);
    socket.animate([{ filter: "brightness(0) invert(1)", easing: "steps(1)" }, { filter: "brightness(2)", offset: 0.15 }, { filter: "none" }], 380);
    this.wake();
  }

  /** An augment was chosen, whose card is still there. `place` is where in the row it goes once the card has burnt. */
  choose(card: Element, place: number): void {
    if (calm()) return;
    const { sparks } = this;
    const color = getComputedStyle(card).getPropertyValue("--tier").trim();
    const at = middleOf(card.querySelector(".well")!);
    sparks.unit = 48;
    sparks.nova(at, 3.4, color);
    sparks.shards(at, 16, 0.2, [color, "#ffffff", color], 9);
    sparks.sparks(at, 22, 20, ["#ffffff", color]);
    sparks.stars(at, 8, 2, color);
    this.later(() => {
      const socket = this.session.atHome ? this.socket(place) : null;
      if (socket) this.strike(socket, color);
    }, BURN.from + BURN.time);
    this.burning = { box: card.querySelector(".take")!.getBoundingClientRect(), since: performance.now(), color };
    this.wake();
  }

  // ---- Drawing ------------------------------------------------------------------

  private loop = (): void => {
    const now = performance.now();
    const delta = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    const { canvas, sparks } = this;
    const [width, height, sharp] = [this.game.clientWidth, this.game.clientHeight, window.devicePixelRatio];
    if (canvas.width !== Math.round(width * sharp) || canvas.height !== Math.round(height * sharp))
      [canvas.width, canvas.height] = [Math.round(width * sharp), Math.round(height * sharp)];
    const context = canvas.getContext("2d")!;
    context.setTransform(sharp, 0, 0, sharp, 0, 0);
    context.clearRect(0, 0, width, height);
    this.burn(now);
    sparks.update(delta);
    for (const one of this.flying) this.move(one, (now - one.since) / 1000, delta);
    sparks.draw(context);
    for (const one of this.flying) this.drawItem(context, one, (now - one.since) / 1000);
    const going = this.flying.length > 0 || this.burning !== null || sparks.busy;
    this.frame = going ? requestAnimationFrame(this.loop) : 0;
  };

  /** Embers along the edge of the card as it goes. */
  private burn(now: number): void {
    if (!this.burning) return;
    const { box, since, color } = this.burning;
    const part = (now - since - BURN.from) / BURN.time;
    if (part >= 1) this.burning = null;
    if (part < 0 || part >= 1) return;
    const frame = this.game.getBoundingClientRect();
    for (let count = 0; count < 5; count++) {
      const across = Math.random();
      const at = { x: box.left - frame.left + box.width * across, y: box.top - frame.top + box.height * (1 - part ** 1.6 - (across - 0.5) * 0.12) };
      this.sparks.sparks(at, 1, 7, ["#ffffff", color], -Math.PI / 2, 0.8);
      if (count < 2) this.sparks.shards(at, 1, 0.12, [color], 3);
    }
  }

  private move(one: Flying, time: number, delta: number): void {
    const { sparks } = this;
    const { x, y, pulled } = along(one, time);
    if (!pulled) return;
    one.ribbon ??= sparks.ribbon(0.15, one.colors[0], 0.15);
    one.ribbon.lay({ x, y });
    // It sheds more the faster it goes.
    one.shed += delta * 120 * pulled;
    for (; one.shed > 1; one.shed--) {
      if (Math.random() < 0.5) sparks.stars({ x, y }, 1, 0.25, one.colors[0]);
      else sparks.sparks({ x, y }, 1, 4, ["#ffffff", ...one.colors]);
    }
  }

  private drawItem(context: CanvasRenderingContext2D, one: Flying, time: number): void {
    const art = this.pictures.object(one.item);
    if (!art) return;
    const { x, y, pulled } = along(one, time);
    const size = this.sparks.unit * 1.15;
    const heading = Math.atan2(one.to.y - one.out.y, one.to.x - one.out.x);
    const fast = pulled ** 2;
    context.save();
    context.translate(x, y);
    // Speed draws it out along its way.
    context.rotate(heading);
    context.scale(1 + 0.45 * fast, 1 - 0.22 * fast);
    context.rotate(-heading + one.tilt * (1 - pulled));
    context.globalCompositeOperation = "lighter";
    const glow = context.createRadialGradient(0, 0, 0, 0, 0, size * between(0.85, 1));
    glow.addColorStop(0, `${one.colors[0]}b0`);
    glow.addColorStop(1, `${one.colors[0]}00`);
    context.fillStyle = glow;
    context.fillRect(-size, -size, size * 2, size * 2);
    context.globalCompositeOperation = "source-over";
    context.drawImage(time < WHITE ? art.white : art.image, -size / 2, -size / 2, size, size);
    context.restore();
  }
}
