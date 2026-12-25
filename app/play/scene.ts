// Draws the board. Three stacked canvases: the floor, the sprites and the bars.
import type { Cue, Fight, Fighter, Side } from "@/lib/game/combat";
import { unitStats } from "@/lib/game/combat";
import type { CarouselOption, Orb, OwnedUnit, Spot } from "@/lib/game/game";
import { COLS, HALF_ROWS, hexAt, ROWS, type Hex } from "@/lib/game/hex";
import { component, type Item } from "@/lib/game/items";
import { BENCH_SIZE } from "@/lib/game/rules";
import { UNIT_BY_ID, unitDef } from "@/lib/game/set";
import { COLOR, COST_COLOR, ORB_COLOR } from "./palette";
import type { Session } from "./session";
import { SpriteRenderer, STANDARD_HEIGHT, type SpriteModel } from "./spine";

const ROW_STEP = 0.6;
const BENCH_ROW = 8.75;
const FAR_SCALE = 0.86;
const BENCH_GAP = 0.86;
const FONT = '"Avenir Next Condensed", "Arial Narrow", "Roboto Condensed", Arial, sans-serif';

type Point = { x: number; y: number };
type View = "battle" | "base";
/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
type Puppet = { model: SpriteModel; skeleton: any; state: any };

type Actor = {
  key: string;
  sprite: string;
  color: string;
  enemy: boolean;
  star: number;
  /** Board position: X in tiles from the centre, Y in rows. */
  at: Point;
  walk: { from: Point; to: Point; start: number; time: number } | null;
  facing: 1 | -1;
  puppets: Partial<Record<View, Puppet>>;
  clip: string;
  walkingUntil: number;
  stunnedUntil: number;
  diedAt: number | null;
  alpha: number;
  items: Item[];
  bars: { hp: number; maxHp: number; shield: number; mana: number; maxMana: number } | null;
  spot: Spot | null;
  fighterId: number | null;
  uid: number;
  option: CarouselOption | null;
  seen: boolean;
};

type Popup = { at: Point; lift: number; text: string; color: string; size: number; born: number };

export class Scene {
  private renderer: SpriteRenderer;
  private ground: CanvasRenderingContext2D;
  private overlay: CanvasRenderingContext2D;
  private width = 0;
  private height = 0;
  private ratio = 1;
  private tile = 90;
  private centerX = 0;
  private top = 0;
  private now = 0;
  private last = 0;
  private frame = 0;
  private actors = new Map<string, Actor>();
  private popups: Popup[] = [];
  private stageKey = "";
  private fight: Fight | null = null;
  private cursor = 0;
  private side: Side = 0;
  private resize: ResizeObserver;
  private closed = false;
  private portraitQueue: string[] = [];

  constructor(
    private session: Session,
    private host: HTMLElement,
    canvases: { ground: HTMLCanvasElement; units: HTMLCanvasElement; overlay: HTMLCanvasElement },
  ) {
    this.ground = canvases.ground.getContext("2d")!;
    this.overlay = canvases.overlay.getContext("2d")!;
    this.renderer = new SpriteRenderer(canvases.units);
    this.resize = new ResizeObserver(() => this.layout());
    this.resize.observe(host);
    this.layout();
    this.renderer
      .start()
      .then((found) => {
        if (this.closed) return;
        session.spritesMissing = !found;
        session.notify();
      })
      .catch((error: Error) => {
        if (this.closed) return;
        session.fail(error.message);
      });
    this.frame = requestAnimationFrame(this.loop);
  }

  dispose(): void {
    this.closed = true;
    cancelAnimationFrame(this.frame);
    this.resize.disconnect();
    this.renderer.dispose();
  }

  // ---- Layout -------------------------------------------------------------

  private layout(): void {
    const { width, height } = this.host.getBoundingClientRect();
    if (!width || !height) return;
    this.width = width;
    this.height = height;
    this.ratio = Math.min(2, window.devicePixelRatio || 1);
    for (const canvas of [this.ground.canvas, this.renderer.canvas, this.overlay.canvas]) {
      canvas.width = Math.round(width * this.ratio);
      canvas.height = Math.round(height * this.ratio);
    }
    const top = 72;
    const bottom = 196;
    const rows = BENCH_ROW * ROW_STEP + 1.5;
    this.tile = Math.max(40, Math.min((height - top - bottom) / rows, (width - 480) / 7.7));
    this.centerX = width / 2;
    const used = rows * this.tile;
    this.top = top + Math.max(0, (height - top - bottom - used) / 2) + this.tile * 1.1;
  }

  private depth(y: number): number {
    return FAR_SCALE + (1 - FAR_SCALE) * Math.min(1, Math.max(-0.1, y / (ROWS - 1)));
  }

  private project({ x, y }: Point): Point {
    return {
      x: this.centerX + x * this.tile * this.depth(y),
      y: this.top + y * this.tile * ROW_STEP,
    };
  }

  /** Tile centre as seen by the viewer, whose own half is always at the bottom. */
  private place(hex: Hex): Point {
    const x = hex.col + (hex.row & 1 ? 0.5 : 0) - (COLS - 0.5) / 2;
    return this.side === 0 ? { x, y: hex.row } : { x: -x, y: ROWS - 1 - hex.row };
  }

  private benchPlace(index: number): Point {
    return { x: (index - (BENCH_SIZE - 1) / 2) * BENCH_GAP, y: BENCH_ROW };
  }

  private spotPlace(spot: Spot): Point {
    if (spot.area === "bench") return this.benchPlace(spot.index);
    const { col, row } = hexAt(spot.index);
    const x = col + (row & 1 ? 0.5 : 0) - (COLS - 0.5) / 2;
    return { x, y: HALF_ROWS + row };
  }

  // ---- Pointer ------------------------------------------------------------

  /** The viewer's own tile or bench slot under a point. */
  spotAt(x: number, y: number): Spot | null {
    let best: Spot | null = null;
    let nearest = this.tile * 0.56;
    const consider = (spot: Spot) => {
      const at = this.project(this.spotPlace(spot));
      const gap = Math.hypot(at.x - x, (at.y - y) / 0.72);
      if (gap < nearest) {
        nearest = gap;
        best = spot;
      }
    };
    for (let index = 0; index < COLS * HALF_ROWS; index++) consider({ area: "board", index });
    for (let index = 0; index < BENCH_SIZE; index++) consider({ area: "bench", index });
    return best;
  }

  private actorAt(x: number, y: number): Actor | null {
    const front = [...this.actors.values()]
      .filter((actor) => actor.diedAt === null)
      .sort((a, b) => b.at.y - a.at.y);
    for (const actor of front) {
      const at = this.project(actor.at);
      const size = this.tile * this.depth(actor.at.y);
      if (Math.abs(x - at.x) < size * 0.4 && y < at.y + size * 0.22 && y > at.y - size * 1.05)
        return actor;
    }
    return null;
  }

  /** The unit under a point, or on the tile under it. */
  unitAt(x: number, y: number): { spot: Spot | null; uid: number; fighterId: number | null } | null {
    const actor = this.actorAt(x, y);
    if (actor && !actor.option) return actor;
    const spot = this.spotAt(x, y);
    if (!spot) return null;
    for (const other of this.actors.values())
      if (other.spot?.area === spot.area && other.spot.index === spot.index) return other;
    return null;
  }

  orbAt(x: number, y: number): Orb | null {
    if (!this.session.atHome) return null;
    return (
      this.session.me.orbs.find((orb) => {
        const at = this.project(this.place(orb.hex));
        return Math.hypot(at.x - x, at.y - this.tile * 0.2 - y) < this.tile * 0.36;
      }) ?? null
    );
  }

  optionAt(x: number, y: number): CarouselOption | null {
    return this.actorAt(x, y)?.option ?? null;
  }

  popAtOrb(orb: Orb): void {
    const { loot } = orb;
    const text =
      loot.kind === "gold"
        ? `+${loot.gold} gold`
        : loot.kind === "unit"
          ? unitDef(loot.id).name
          : component(loot.id).name;
    const color = loot.kind === "gold" ? COLOR.gold : COLOR.text;
    this.popups.push({ at: this.place(orb.hex), lift: 0.3, text, color, size: 18, born: this.now });
  }

  // ---- Loop ---------------------------------------------------------------

  private loop = (time: number) => {
    if (this.closed) return;
    this.frame = requestAnimationFrame(this.loop);
    const delta = this.last ? Math.min(0.1, (time - this.last) / 1000) : 0;
    this.last = time;
    this.now += delta;
    this.session.game.tick(delta);
    this.session.poll();
    this.sync();
    this.makePortrait();
    this.drawGround();
    this.drawUnits(delta);
    this.drawOverlay();
  };

  /** Makes the actors on screen match the game. */
  private sync(): void {
    const { game, viewed, me } = this.session;
    const open = game.phase === "combat" || game.phase === "aftermath";
    const seat = open ? game.matchOf(viewed.id) : null;
    this.side = seat?.side ?? 0;
    const fight = seat?.match.fight ?? null;
    const stageKey = `${viewed.id}`;
    if (stageKey !== this.stageKey) {
      this.stageKey = stageKey;
      this.actors.clear();
      this.popups = [];
    }
    for (const actor of this.actors.values()) actor.seen = false;
    for (const id of me.shop) if (id) this.requestPortrait(id);

    if (game.phase === "carousel") this.syncCarousel();
    else if (fight) {
      const joined = fight !== this.fight;
      if (joined) this.cursor = fight.time < 0.3 ? 0 : fight.cues.length;
      for (const fighter of fight.fighters) this.syncFighter(fight, fighter);
      for (; this.cursor < fight.cues.length; this.cursor++) this.play(fight, fight.cues[this.cursor]);
    } else viewed.board.forEach((unit, index) => unit && this.syncUnit(unit, { area: "board", index }));
    this.fight = fight;
    viewed.bench.forEach((unit, index) => unit && this.syncUnit(unit, { area: "bench", index }));

    for (const [key, actor] of this.actors) if (!actor.seen) this.actors.delete(key);
  }

  private actor(key: string, sprite: string, at: Point, enemy: boolean): Actor {
    let actor = this.actors.get(key);
    if (!actor || actor.sprite !== sprite) {
      const def = UNIT_BY_ID.get(sprite);
      actor = {
        key,
        sprite,
        color: def ? COST_COLOR[def.cost] : COLOR.enemy,
        enemy,
        star: 1,
        at,
        walk: null,
        facing: enemy ? -1 : 1,
        puppets: {},
        clip: "",
        walkingUntil: 0,
        stunnedUntil: 0,
        diedAt: null,
        alpha: 1,
        items: [],
        bars: null,
        spot: null,
        fighterId: null,
        uid: 0,
        option: null,
        seen: true,
      };
      this.actors.set(key, actor);
    }
    actor.seen = true;
    return actor;
  }

  private syncUnit(unit: OwnedUnit, spot: Spot): void {
    const at = this.spotPlace(spot);
    const actor = this.actor(`unit:${unit.uid}`, unit.id, at, false);
    actor.at = at;
    actor.walk = null;
    actor.spot = spot;
    actor.star = unit.star;
    actor.items = unit.items;
    actor.uid = unit.uid;
    actor.alpha = 1;
    actor.diedAt = null;
    actor.stunnedUntil = 0;
    if (actor.fighterId !== null) {
      actor.facing = 1;
      actor.clip = "";
    }
    actor.fighterId = null;
    actor.bars = null;
    if (spot.area === "board") {
      const { hp, mana, maxMana } = unitStats(unit.id, unit.star, unit.items);
      actor.bars = { hp, maxHp: hp, shield: 0, mana, maxMana };
    }
  }

  private syncFighter(fight: Fight, fighter: Fighter): void {
    const mine = fighter.side === this.side;
    const key = mine ? `unit:${fighter.uid}` : `enemy:${fighter.id}`;
    const known = this.actors.has(key);
    if (!fighter.alive && !known) return;
    const at = this.place(fighter.hex);
    const actor = this.actor(key, fighter.npc ? `npc-${fighter.defId}` : fighter.defId, at, !mine);
    if (!known) actor.at = at;
    actor.fighterId = fighter.id;
    actor.uid = fighter.uid;
    actor.spot = null;
    actor.star = fighter.npc ? 1 : fighter.star;
    actor.items = fighter.items;
    const { hp, maxHp, shield, mana, maxMana } = fighter;
    actor.bars = { hp, maxHp, shield, mana, maxMana };
    if (fighter.alive && fight.result) this.setClip(actor, "idle");
    if (actor.walk) {
      const { from, to, start, time } = actor.walk;
      const part = Math.min(1, (this.now - start) / time);
      actor.at = { x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part };
      if (part >= 1) actor.walk = null;
    }
    if (actor.diedAt !== null) {
      const gone = this.now - actor.diedAt;
      actor.alpha = Math.max(0, 1 - Math.max(0, gone - 0.7) / 0.5);
      actor.seen = actor.alpha > 0;
    }
  }

  private syncCarousel(): void {
    const { options } = this.session.game.carousel!;
    options.forEach((option, index) => {
      if (option.takenBy !== null) return;
      const angle = (index / options.length) * Math.PI * 2 + this.now * 0.22;
      const at = { x: Math.cos(angle) * 2.7, y: 3.4 + Math.sin(angle) * 2.7 };
      const actor = this.actor(`option:${option.uid}`, option.unitId, at, false);
      actor.at = at;
      actor.option = option;
      actor.items = [{ uid: 0, parts: [option.component] }];
      actor.facing = Math.sin(angle) > 0 ? -1 : 1;
      actor.walkingUntil = this.now + 0.2;
    });
  }

  private play(fight: Fight, cue: Cue): void {
    const actorOf = (id: number) => {
      const fighter = fight.fighters[id];
      return this.actors.get(fighter.side === this.side ? `unit:${fighter.uid}` : `enemy:${id}`);
    };
    const actor = actorOf("id" in cue ? cue.id : cue.target);
    if (!actor) return;
    const face = (x: number) => {
      if (Math.abs(x - actor.at.x) > 0.1) actor.facing = x > actor.at.x ? 1 : -1;
    };
    switch (cue.kind) {
      case "move": {
        const to = this.place(cue.to);
        face(to.x);
        actor.walk = { from: { ...actor.at }, to, start: this.now, time: cue.time };
        actor.walkingUntil = this.now + cue.time + 0.09;
        break;
      }
      case "attack":
      case "cast": {
        const target = actorOf(cue.target);
        if (target) face(target.at.x);
        this.strike(actor, cue.kind === "cast" ? "skill" : "attack", cue.windup);
        break;
      }
      case "hit": {
        if (cue.amount < 1) break;
        const color =
          cue.type === "heal" ? COLOR.health : cue.type === "arts" ? COLOR.arts : cue.crit ? COLOR.gold : COLOR.text;
        this.popups.push({
          at: { x: actor.at.x + (Math.random() - 0.5) * 0.4, y: actor.at.y },
          lift: 0.75,
          text: cue.type === "heal" ? `+${cue.amount}` : String(cue.amount),
          color,
          size: Math.min(26, 13 + Math.sqrt(cue.amount) * 0.42 + (cue.crit ? 3 : 0)),
          born: this.now,
        });
        break;
      }
      case "status":
        actor.stunnedUntil = this.now + cue.time;
        this.setClip(actor, "idle");
        break;
      case "death":
        actor.diedAt = this.now;
        actor.walkingUntil = 0;
        this.setClip(actor, "die");
        break;
    }
  }

  // ---- Animation ----------------------------------------------------------

  private puppet(actor: Actor, view: View): Puppet | null {
    const ready = actor.puppets[view];
    if (ready) return ready;
    const model = this.renderer.model(actor.sprite, view);
    if (!model) return null;
    const puppet = { model, ...this.renderer.instance(model) };
    const start = (view === "base" && model.clips.move) || model.clips.idle;
    if (start) {
      const entry = puppet.state.setAnimation(0, start, true);
      // Copies of a unit should not breathe in step.
      entry.trackTime = Math.random() * entry.animationEnd;
    }
    actor.puppets[view] = puppet;
    return puppet;
  }

  private setClip(actor: Actor, kind: "idle" | "move" | "die"): void {
    if (actor.clip === kind) return;
    const puppet = this.puppet(actor, "battle");
    if (!puppet) return;
    const name = puppet.model.clips[kind];
    if (name) puppet.state.setAnimation(0, name, kind !== "die");
    actor.clip = kind;
  }

  /** Plays an attack so that its hit frame lands when the damage does. */
  private strike(actor: Actor, kind: "attack" | "skill", windup: number): void {
    const puppet = this.puppet(actor, "battle");
    const name = puppet?.model.clips[kind];
    if (!puppet || !name) return;
    const info = puppet.model.info.get(name)!;
    const hit = info.hits[0] ?? Math.min(0.4, info.duration * 0.4);
    const rate = Math.min(2.5, Math.max(0.8, hit / windup));
    const entry = puppet.state.setAnimation(0, name, false);
    entry.timeScale = rate;
    entry.trackTime = Math.max(0, hit - windup * rate);
    if (puppet.model.clips.idle) puppet.state.addAnimation(0, puppet.model.clips.idle, true, 0);
    actor.clip = kind;
  }

  private drawUnits(delta: number): void {
    if (!this.renderer.begin(this.width, this.height)) return;
    const drag = this.session.drag;
    const order = [...this.actors.values()].sort((a, b) => a.at.y - b.at.y);
    for (const actor of order) {
      const walking = actor.walkingUntil > this.now && actor.diedAt === null;
      const battle = this.puppet(actor, "battle");
      if (!battle) continue;
      let shown = battle;
      if (walking) {
        if (battle.model.clips.move) this.setClip(actor, "move");
        else shown = this.puppet(actor, "base") ?? battle;
      } else if (actor.clip === "move" || actor.clip === "") this.setClip(actor, "idle");
      const { skeleton, state } = shown;
      if (actor.stunnedUntil <= this.now || actor.diedAt !== null) state.update(delta);
      state.apply(skeleton);
      const held = drag?.kind === "unit" && this.sameSpot(actor.spot, drag.spot);
      const at = held ? { x: drag.x, y: drag.y + this.tile * 0.4 } : this.project(actor.at);
      const scale = this.unitScale(actor);
      skeleton.x = at.x;
      skeleton.y = this.height - at.y;
      skeleton.scaleX = scale * actor.facing;
      skeleton.scaleY = scale;
      skeleton.color.a = actor.alpha;
      skeleton.updateWorldTransform();
      this.renderer.draw(skeleton);
    }
    this.renderer.end();
  }

  private sameSpot(a: Spot | null, b: Spot | null): boolean {
    return a !== null && b !== null && a.area === b.area && a.index === b.index;
  }

  private unitScale(actor: Actor): number {
    const star = [1, 1, 1.08, 1.18][actor.star];
    return ((this.tile * 1.12) / STANDARD_HEIGHT) * this.depth(actor.at.y) * star;
  }

  /** Pixels from a unit's feet to just above its head. */
  private headroom(actor: Actor): number {
    const height = actor.puppets.battle?.model.height ?? STANDARD_HEIGHT;
    return Math.min(640, Math.max(260, Math.min(height, height > 900 ? STANDARD_HEIGHT : height))) *
      this.unitScale(actor);
  }

  // ---- Portraits ----------------------------------------------------------

  /** Asks for the portrait of a unit shown in the interface. */
  requestPortrait(id: string): void {
    if (!this.session.portraits.has(id) && !this.portraitQueue.includes(id)) this.portraitQueue.push(id);
  }

  /** Draws one waiting portrait on the unit canvas, before the real frame covers it. */
  private makePortrait(): void {
    const ready = this.portraitQueue.findIndex((id) => {
      if (this.renderer.failed(id)) return false;
      return this.renderer.model(id, "battle") !== null;
    });
    if (ready < 0) return;
    const [id] = this.portraitQueue.splice(ready, 1);
    const model = this.renderer.model(id, "battle")!;
    const pixels = 224;
    const size = pixels / this.ratio;
    if (this.renderer.canvas.width < pixels || this.renderer.canvas.height < pixels) return;
    this.renderer.begin(this.width, this.height);
    const { skeleton, state } = this.renderer.instance(model);
    if (model.clips.idle) state.setAnimation(0, model.clips.idle, true);
    state.update(0.1);
    state.apply(skeleton);
    const scale = size / 360;
    skeleton.x = size / 2;
    skeleton.y = this.height - size - scale * 60;
    skeleton.scaleX = skeleton.scaleY = scale;
    skeleton.updateWorldTransform();
    this.renderer.draw(skeleton);
    this.renderer.end();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = pixels;
    canvas.getContext("2d")!.drawImage(this.renderer.canvas, 0, 0, pixels, pixels, 0, 0, pixels, pixels);
    this.session.portraits.set(id, canvas.toDataURL());
    this.session.notify();
  }

  // ---- Floor --------------------------------------------------------------

  private hexPath(context: CanvasRenderingContext2D, at: Point, size: number): void {
    const corners: [number, number][] = [
      [0, -2 / 3], [0.5, -1 / 3], [0.5, 1 / 3], [0, 2 / 3], [-0.5, 1 / 3], [-0.5, -1 / 3],
    ];
    context.beginPath();
    corners.forEach(([x, y], index) => {
      const point = this.project({ x: at.x + x * size, y: at.y + y * size });
      if (index) context.lineTo(point.x, point.y);
      else context.moveTo(point.x, point.y);
    });
    context.closePath();
  }

  private drawGround(): void {
    const { ground: context, session } = this;
    const { game, drag } = session;
    context.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    context.clearRect(0, 0, this.width, this.height);
    this.drawPlatform(context);
    if (game.phase === "carousel") this.drawRing(context);
    else {
      const planning = game.phase === "planning";
      const target = drag ? this.spotAt(drag.x, drag.y) : null;
      for (let row = 0; row < ROWS; row++)
        for (let col = 0; col < COLS; col++) {
          const at = { x: col + (row & 1 ? 0.5 : 0) - (COLS - 0.5) / 2, y: row };
          const own = row >= HALF_ROWS;
          this.hexPath(context, at, 0.94);
          context.fillStyle = own ? COLOR.tileOwn : COLOR.tileFar;
          context.fill();
          context.strokeStyle = own ? COLOR.tileOwnLine : COLOR.tileFarLine;
          context.lineWidth = 1.25;
          context.stroke();
          if (!drag || !own || !planning) continue;
          const over = target?.area === "board" && target.index === (row - HALF_ROWS) * COLS + col;
          context.fillStyle = over ? COLOR.dropOver : COLOR.drop;
          context.fill();
        }
    }
    this.drawBench(context);
    for (const actor of this.actors.values()) {
      const at = this.project(actor.at);
      const size = this.tile * this.depth(actor.at.y);
      context.globalAlpha = actor.alpha * 0.5;
      context.fillStyle = COLOR.shadow;
      context.beginPath();
      context.ellipse(at.x, at.y, size * 0.33, size * 0.12, 0, 0, Math.PI * 2);
      context.fill();
      if (this.isSelected(actor)) {
        context.globalAlpha = 1;
        context.strokeStyle = COLOR.accent;
        context.lineWidth = 2.5;
        context.stroke();
      }
    }
    context.globalAlpha = 1;
  }

  private isSelected(actor: Actor): boolean {
    const { selection } = this.session;
    if (!selection) return false;
    return selection.kind === "unit"
      ? actor.uid === selection.uid && !actor.enemy
      : actor.fighterId === selection.fighterId;
  }

  private drawPlatform(context: CanvasRenderingContext2D): void {
    const corners = [
      { x: -4.25, y: -1 },
      { x: 4.25, y: -1 },
      { x: 4.25, y: 7.75 },
      { x: -4.25, y: 7.75 },
    ].map((point) => this.project(point));
    const lip = this.tile * 0.16;
    context.fillStyle = COLOR.platformEdge;
    context.beginPath();
    context.moveTo(corners[3].x, corners[3].y);
    context.lineTo(corners[2].x, corners[2].y);
    context.lineTo(corners[2].x - lip * 0.5, corners[2].y + lip);
    context.lineTo(corners[3].x + lip * 0.5, corners[3].y + lip);
    context.fill();
    const fill = context.createLinearGradient(0, corners[0].y, 0, corners[3].y);
    fill.addColorStop(0, COLOR.platformFar);
    fill.addColorStop(1, COLOR.platformNear);
    context.fillStyle = fill;
    context.beginPath();
    corners.forEach((point, index) =>
      index ? context.lineTo(point.x, point.y) : context.moveTo(point.x, point.y),
    );
    context.closePath();
    context.fill();
  }

  private drawRing(context: CanvasRenderingContext2D): void {
    for (const [radius, color] of [[3.2, COLOR.tileOwn], [2.2, COLOR.platformFar]] as const) {
      context.beginPath();
      for (let step = 0; step <= 48; step++) {
        const angle = (step / 48) * Math.PI * 2;
        const at = this.project({ x: Math.cos(angle) * radius, y: 3.4 + Math.sin(angle) * radius });
        if (step) context.lineTo(at.x, at.y);
        else context.moveTo(at.x, at.y);
      }
      context.fillStyle = color;
      context.fill();
      context.strokeStyle = COLOR.tileOwnLine;
      context.lineWidth = 1.5;
      context.stroke();
    }
  }

  private drawBench(context: CanvasRenderingContext2D): void {
    const { drag } = this.session;
    const target = drag ? this.spotAt(drag.x, drag.y) : null;
    for (let index = 0; index < BENCH_SIZE; index++) {
      const at = this.project(this.benchPlace(index));
      const width = this.tile * BENCH_GAP * 0.92;
      const height = this.tile * 0.4;
      context.beginPath();
      context.roundRect(at.x - width / 2, at.y - height * 0.55, width, height, 4);
      context.fillStyle = COLOR.bench;
      context.fill();
      if (drag) {
        context.fillStyle =
          target?.area === "bench" && target.index === index ? COLOR.dropOver : COLOR.drop;
        context.fill();
      }
      context.strokeStyle = COLOR.benchLine;
      context.lineWidth = 1.25;
      context.stroke();
    }
  }

  // ---- Bars, loot and numbers ---------------------------------------------

  private drawOverlay(): void {
    const { overlay: context, session } = this;
    context.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    context.clearRect(0, 0, this.width, this.height);
    context.textAlign = "center";
    context.textBaseline = "middle";
    const order = [...this.actors.values()].sort((a, b) => a.at.y - b.at.y);
    for (const actor of order) {
      if (!actor.puppets.battle) this.drawToken(context, actor);
      if (actor.diedAt === null) this.drawBars(context, actor);
    }
    if (session.atHome && session.game.phase !== "carousel")
      for (const orb of session.me.orbs) this.drawOrb(context, orb);
    this.drawPopups(context);
    const { drag } = session;
    const held = drag?.kind === "item" && session.me.items.find((item) => item.uid === drag.itemUid);
    if (drag && held) this.drawItem(context, drag.x, drag.y, this.tile * 0.16, held);
  }

  /** Stands in for a sprite that is loading or was never downloaded. */
  private drawToken(context: CanvasRenderingContext2D, actor: Actor): void {
    const at = this.project(actor.at);
    const size = this.tile * this.depth(actor.at.y);
    context.globalAlpha = actor.alpha;
    context.fillStyle = actor.color;
    context.beginPath();
    context.arc(at.x, at.y - size * 0.36, size * 0.28, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = COLOR.shadow;
    context.font = `700 ${size * 0.26}px ${FONT}`;
    const name = UNIT_BY_ID.get(actor.sprite)?.name ?? actor.sprite.replace("npc-", "");
    context.fillText(name.slice(0, 2).toUpperCase(), at.x, at.y - size * 0.35);
    context.globalAlpha = 1;
  }

  private drawBars(context: CanvasRenderingContext2D, actor: Actor): void {
    const { drag } = this.session;
    const held = drag?.kind === "unit" && this.sameSpot(actor.spot, drag.spot);
    if (held) return;
    const at = this.project(actor.at);
    const size = this.tile * this.depth(actor.at.y);
    const width = size * 0.7;
    const left = at.x - width / 2;
    let y = at.y - this.headroom(actor) - 10;
    if (actor.bars) {
      const { hp, maxHp, shield, mana, maxMana } = actor.bars;
      const tall = Math.max(5, size * 0.07);
      const thin = maxMana ? Math.max(3, size * 0.035) : 0;
      context.fillStyle = COLOR.barBack;
      context.fillRect(left - 1.5, y - 1.5, width + 3, tall + thin + (thin ? 4 : 3));
      const total = Math.max(maxHp, hp + shield);
      const filled = (hp / total) * width;
      context.fillStyle = actor.enemy ? COLOR.enemy : COLOR.health;
      context.fillRect(left, y, filled, tall);
      context.fillStyle = COLOR.text;
      context.fillRect(left + filled, y, (shield / total) * width, tall);
      context.fillStyle = COLOR.barBack;
      for (let mark = 300; mark < total; mark += 300)
        context.fillRect(left + (mark / total) * width - 0.5, y, 1, tall);
      if (thin) {
        const stunned = actor.stunnedUntil > this.now;
        context.fillStyle = stunned ? COLOR.gold : COLOR.mana;
        context.fillRect(left, y + tall + 1, stunned ? width : (mana / maxMana) * width, thin);
      }
      y -= 7;
    }
    if (actor.star > 1) this.drawStars(context, at.x, y, actor.star, size);
    const below = at.y + size * 0.1;
    actor.items.forEach((item, index) =>
      this.drawItem(context, at.x + (index - (actor.items.length - 1) / 2) * size * 0.2, below, size * 0.085, item),
    );
  }

  private drawStars(context: CanvasRenderingContext2D, x: number, y: number, count: number, size: number): void {
    const radius = size * 0.07;
    context.fillStyle = count === 3 ? COLOR.gold : COLOR.star;
    context.strokeStyle = COLOR.barBack;
    context.lineWidth = 2;
    for (let star = 0; star < count; star++) {
      const at = x + (star - (count - 1) / 2) * radius * 2.2;
      context.beginPath();
      for (let point = 0; point < 10; point++) {
        const reach = point % 2 ? radius * 0.45 : radius;
        const angle = (point / 10) * Math.PI * 2 - Math.PI / 2;
        context.lineTo(at + Math.cos(angle) * reach, y - radius * 0.6 + Math.sin(angle) * reach);
      }
      context.closePath();
      context.stroke();
      context.fill();
    }
  }

  private drawItem(context: CanvasRenderingContext2D, x: number, y: number, radius: number, item: Item): void {
    const [a, b = a] = item.parts.map((id) => component(id).hue);
    context.save();
    context.translate(x, y);
    context.rotate(Math.PI / 4);
    context.fillStyle = COLOR.barBack;
    context.fillRect(-radius - 1.5, -radius - 1.5, radius * 2 + 3, radius * 2 + 3);
    context.fillStyle = a;
    context.fillRect(-radius, -radius, radius * 2, radius * 2);
    context.fillStyle = b;
    context.beginPath();
    context.moveTo(radius, -radius);
    context.lineTo(radius, radius);
    context.lineTo(-radius, radius);
    context.fill();
    context.restore();
  }

  private drawOrb(context: CanvasRenderingContext2D, orb: Orb): void {
    const at = this.project(this.place(orb.hex));
    const radius = this.tile * 0.2;
    const [light, mid, dark] = ORB_COLOR[orb.tier];
    const bob = Math.sin(this.now * 2.4 + orb.uid) * radius * 0.16;
    const y = at.y - radius * 1.15 + bob;
    context.save();
    context.globalAlpha = 0.45;
    context.fillStyle = COLOR.shadow;
    context.beginPath();
    context.ellipse(at.x, at.y, radius * 0.8, radius * 0.26, 0, 0, Math.PI * 2);
    context.fill();
    context.globalAlpha = 0.5 + Math.sin(this.now * 3 + orb.uid) * 0.12;
    const glow = context.createRadialGradient(at.x, y, radius * 0.6, at.x, y, radius * 2);
    glow.addColorStop(0, mid);
    glow.addColorStop(1, "transparent");
    context.fillStyle = glow;
    context.fillRect(at.x - radius * 2, y - radius * 2, radius * 4, radius * 4);
    context.globalAlpha = 1;
    const body = context.createRadialGradient(
      at.x - radius * 0.35, y - radius * 0.4, radius * 0.08, at.x, y, radius,
    );
    body.addColorStop(0, light);
    body.addColorStop(0.45, mid);
    body.addColorStop(1, dark);
    context.fillStyle = body;
    context.beginPath();
    context.arc(at.x, y, radius, 0, Math.PI * 2);
    context.fill();
    // Two rings turning inside the sphere.
    context.strokeStyle = light;
    context.lineWidth = Math.max(1, radius * 0.07);
    for (const phase of [0, Math.PI / 2]) {
      const turn = Math.cos(this.now * 1.3 + phase);
      context.globalAlpha = 0.35 + 0.35 * Math.abs(turn);
      context.beginPath();
      context.ellipse(at.x, y, radius * 0.72, Math.max(0.5, radius * 0.72 * Math.abs(turn)), 0.5, 0, Math.PI * 2);
      context.stroke();
    }
    context.restore();
  }

  private drawPopups(context: CanvasRenderingContext2D): void {
    this.popups = this.popups.filter((popup) => this.now - popup.born < 0.9);
    context.lineJoin = "round";
    for (const popup of this.popups) {
      const age = (this.now - popup.born) / 0.9;
      const at = this.project(popup.at);
      const y = at.y - this.tile * (popup.lift + age * 0.42);
      context.globalAlpha = age < 0.6 ? 1 : 1 - (age - 0.6) / 0.4;
      context.font = `700 ${popup.size}px ${FONT}`;
      context.lineWidth = 3.5;
      context.strokeStyle = COLOR.barBack;
      context.strokeText(popup.text, at.x, y);
      context.fillStyle = popup.color;
      context.fillText(popup.text, at.x, y);
    }
    context.globalAlpha = 1;
  }
}
