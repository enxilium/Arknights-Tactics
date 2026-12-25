// Draws the board. Three stacked canvases: the floor, the sprites and the bars.
import type { Cue, Fight, Fighter, Side } from "@/lib/game/combat";
import { unitStats } from "@/lib/game/combat";
import type { CarouselOption, Orb, OwnedUnit, Spot } from "@/lib/game/game";
import { artUrl } from "@/lib/art";
import { COLS, HALF_ROWS, hexAt, ROWS, type Hex } from "@/lib/game/hex";
import { component, type Item } from "@/lib/game/items";
import { BENCH_SIZE } from "@/lib/game/rules";
import { UNIT_BY_ID, unitDef } from "@/lib/game/set";
import { BENCH_ROW, Camera, type Point } from "./camera";
import { COLOR, COST_COLOR, ORB_COLOR } from "./palette";
import { Pictures } from "./pictures";
import type { Session } from "./session";
import { SpriteRenderer, STANDARD_HEIGHT, type SpriteModel, type View } from "./spine";
import { BENCH_GAP, Stage } from "./stage";

/** Seconds a unit takes to turn round. */
const TURN = 0.26;

/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
type Puppet = { model: SpriteModel; skeleton: any; state: any; clip: string };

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
  /** The side being shown, and the turn towards another one. */
  view: "battle" | "back";
  turn: { to: "battle" | "back"; start: number } | null;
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
  private camera = new Camera();
  private pictures = new Pictures();
  private stage = new Stage(this.camera, this.pictures);
  private font: string;
  private ratio = 1;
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

  constructor(
    private session: Session,
    private host: HTMLElement,
    canvases: { ground: HTMLCanvasElement; units: HTMLCanvasElement; overlay: HTMLCanvasElement },
  ) {
    this.ground = canvases.ground.getContext("2d")!;
    this.overlay = canvases.overlay.getContext("2d")!;
    this.renderer = new SpriteRenderer(canvases.units);
    this.font = getComputedStyle(host).fontFamily;
    this.resize = new ResizeObserver(() => this.layout());
    this.resize.observe(host);
    this.layout();
    this.renderer
      .start()
      .then((found) => {
        if (this.closed) return;
        session.artMissing = !found;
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
    this.ratio = Math.min(2, window.devicePixelRatio || 1);
    for (const canvas of [this.ground.canvas, this.renderer.canvas, this.overlay.canvas]) {
      canvas.width = Math.round(width * this.ratio);
      canvas.height = Math.round(height * this.ratio);
    }
    this.camera.layout(width, height);
    this.stage.resize();
  }

  private get tile(): number {
    return this.camera.tile;
  }

  private depth(row: number): number {
    return this.camera.depth(row);
  }

  private project(point: Point): Point {
    return this.camera.project(point);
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
    this.drawGround();
    this.drawUnits(delta);
    this.drawOverlay();
  };

  /** Makes the actors on screen match the game. */
  private sync(): void {
    const { game, viewed } = this.session;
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

    if (game.phase === "carousel") this.syncCarousel();
    else if (fight) {
      const joined = fight !== this.fight;
      if (joined) this.cursor = fight.time < 0.3 ? 0 : fight.cues.length;
      for (const fighter of fight.fighters) this.syncFighter(fight, fighter);
      for (; this.cursor < fight.cues.length; this.cursor++) this.play(fight, fight.cues[this.cursor]);
    } else
      viewed.board.forEach((unit, index) => {
        if (!unit) return;
        this.syncUnit(unit, { area: "board", index });
        // Ready before the fight, when everyone turns round.
        this.renderer.model(unit.id, "back");
      });
    this.fight = fight;
    this.stage.show(this.session.arena, this.now);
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
        view: "battle",
        turn: null,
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
      for (const puppet of Object.values(actor.puppets)) puppet.clip = "";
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
    if (fighter.alive && fight.result) {
      const puppet = this.pose(actor);
      if (puppet) this.setClip(puppet, "idle");
    }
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
          cue.type === "heal" ? COLOR.heal : cue.type === "arts" ? COLOR.arts : cue.crit ? COLOR.gold : COLOR.text;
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
      case "status": {
        actor.stunnedUntil = this.now + cue.time;
        const puppet = this.pose(actor);
        if (puppet) this.setClip(puppet, "idle");
        break;
      }
      case "death": {
        actor.diedAt = this.now;
        actor.walkingUntil = 0;
        // Only the front view has a falling clip.
        actor.view = "battle";
        actor.turn = null;
        const puppet = this.puppet(actor, "battle");
        if (puppet) this.setClip(puppet, "die");
        break;
      }
    }
  }

  // ---- Animation ----------------------------------------------------------

  private puppet(actor: Actor, view: View): Puppet | null {
    const ready = actor.puppets[view];
    if (ready) return ready;
    const model = this.renderer.model(actor.sprite, view);
    if (!model) return null;
    const puppet: Puppet = { model, ...this.renderer.instance(model), clip: "" };
    const start = (view === "base" && model.clips.move) || model.clips.idle;
    if (start) {
      const entry = puppet.state.setAnimation(0, start, true);
      // Copies of a unit should not breathe in step.
      entry.trackTime = Math.random() * entry.animationEnd;
    }
    actor.puppets[view] = puppet;
    return puppet;
  }

  /** The side a unit should be showing. */
  private wantedView(actor: Actor): "battle" | "back" {
    const fighting = actor.fighterId !== null && !actor.enemy && actor.diedAt === null && !this.fight?.result;
    return fighting && this.renderer.model(actor.sprite, "back") ? "back" : "battle";
  }

  /** The puppet that acts now, which is the one being turned to. */
  private pose(actor: Actor): Puppet | null {
    return this.puppet(actor, actor.turn?.to ?? actor.view) ?? this.puppet(actor, "battle");
  }

  /** Moves a turn along. Returns the width of the unit, which closes and opens again. */
  private turning(actor: Actor): number {
    const wanted = this.wantedView(actor);
    if (!actor.turn) {
      if (wanted === actor.view) return 1;
      actor.turn = { to: wanted, start: this.now };
    } else if (actor.turn.to !== wanted) actor.turn = { to: wanted, start: this.now };
    const part = (this.now - actor.turn.start) / TURN;
    if (part >= 0.5) actor.view = actor.turn.to;
    if (part >= 1) actor.turn = null;
    return part >= 1 ? 1 : Math.max(0.06, Math.abs(Math.cos(part * Math.PI)));
  }

  private setClip(puppet: Puppet, kind: "idle" | "move" | "die"): void {
    if (puppet.clip === kind) return;
    const name = puppet.model.clips[kind];
    if (name) puppet.state.setAnimation(0, name, kind !== "die");
    puppet.clip = kind;
  }

  /** Plays an attack so that its hit frame lands when the damage does. */
  private strike(actor: Actor, kind: "attack" | "skill", windup: number): void {
    const puppet = this.pose(actor);
    const name = puppet?.model.clips[kind];
    if (!puppet || !name) return;
    const info = puppet.model.info.get(name)!;
    const hit = info.hits[0] ?? Math.min(0.4, info.duration * 0.4);
    const rate = Math.min(2.5, Math.max(0.8, hit / windup));
    const entry = puppet.state.setAnimation(0, name, false);
    entry.timeScale = rate;
    entry.trackTime = Math.max(0, hit - windup * rate);
    if (puppet.model.clips.idle) puppet.state.addAnimation(0, puppet.model.clips.idle, true, 0);
    puppet.clip = kind;
  }

  private drawUnits(delta: number): void {
    if (!this.renderer.begin(this.camera.width, this.camera.height)) return;
    const drag = this.session.drag;
    const order = [...this.actors.values()].sort((a, b) => a.at.y - b.at.y);
    for (const actor of order) {
      const front = this.puppet(actor, "battle");
      if (!front) continue;
      const width = this.turning(actor);
      let shown = this.puppet(actor, actor.view) ?? front;
      const walking = actor.walkingUntil > this.now && actor.diedAt === null;
      if (walking && actor.option && !front.model.clips.move) shown = this.puppet(actor, "base") ?? front;
      const steps = walking && shown.model.clips.move;
      if (steps) this.setClip(shown, "move");
      else if (shown.clip === "move" || shown.clip === "") this.setClip(shown, "idle");
      const { skeleton, state } = shown;
      if (actor.stunnedUntil <= this.now || actor.diedAt !== null) state.update(delta);
      state.apply(skeleton);
      const held = drag?.kind === "unit" && this.sameSpot(actor.spot, drag.spot);
      const at = held ? { x: drag.x, y: drag.y + this.tile * 0.4 } : this.project(actor.at);
      const scale = this.unitScale(actor);
      // Fighters have no walk seen from behind, so they cross a tile in one low leap.
      const leap = actor.walk && !steps
        ? Math.sin(Math.PI * Math.min(1, (this.now - actor.walk.start) / actor.walk.time)) : 0;
      skeleton.x = at.x;
      skeleton.y = this.camera.height - at.y + leap * this.tile * 0.14;
      skeleton.scaleX = scale * actor.facing * width * (1 - leap * 0.05);
      skeleton.scaleY = scale * (1 + leap * 0.06);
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

  // ---- Floor --------------------------------------------------------------

  private hexPath(context: CanvasRenderingContext2D, at: Point, size: number): void {
    const corners: [number, number][] = [
      [-0.5, 1 / 3], [-0.5, -1 / 3], [0, -2 / 3], [0.5, -1 / 3], [0.5, 1 / 3], [0, 2 / 3],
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
    const { ground: context, session, camera } = this;
    const { game } = session;
    context.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    context.clearRect(0, 0, camera.width, camera.height);
    this.stage.draw(context, this.ratio, this.now);
    if (game.phase === "carousel") this.drawRing(context);
    else this.drawTiles(context);
    this.drawBenchTargets(context);
    for (const actor of this.actors.values()) {
      const at = this.project(actor.at);
      const size = this.tile * this.depth(actor.at.y);
      context.globalAlpha = actor.alpha * 0.55;
      context.fillStyle = COLOR.ink;
      context.beginPath();
      context.ellipse(at.x, at.y, size * 0.33, size * 0.13, 0, 0, Math.PI * 2);
      context.fill();
      if (actor.fighterId !== null) {
        context.globalAlpha = actor.alpha * 0.8;
        context.strokeStyle = actor.enemy ? COLOR.enemy : COLOR.health;
        context.lineWidth = 1.5;
        context.stroke();
      }
      if (!this.isSelected(actor)) continue;
      context.globalAlpha = 1;
      if (actor.spot?.area === "bench") this.stage.benchSlot(context, actor.spot.index);
      else this.hexPath(context, actor.at, 0.94);
      context.strokeStyle = COLOR.act;
      context.lineWidth = 3;
      context.stroke();
    }
    context.globalAlpha = 1;
  }

  /** Tiles stand out while planning and step back during a fight. */
  private drawTiles(context: CanvasRenderingContext2D): void {
    const { drag, game } = this.session;
    const { light } = this.stage.arena;
    const planning = game.phase === "planning";
    const target = drag ? this.spotAt(drag.x, drag.y) : null;
    for (let row = 0; row < ROWS; row++)
      for (let col = 0; col < COLS; col++) {
        const own = row >= HALF_ROWS;
        this.hexPath(context, { x: col + (row & 1 ? 0.5 : 0) - (COLS - 0.5) / 2, y: row }, 0.93);
        context.globalAlpha = planning ? (own ? 0.16 : 0.2) : 0.1;
        context.fillStyle = own ? light : COLOR.ink;
        context.fill();
        context.globalAlpha = planning ? (own ? 0.75 : 0.3) : 0.2;
        context.strokeStyle = light;
        context.lineWidth = own && planning ? 1.5 : 1;
        context.stroke();
        if (!drag || !own || !planning) continue;
        const over = target?.area === "board" && target.index === (row - HALF_ROWS) * COLS + col;
        context.globalAlpha = over ? 0.6 : 0.16;
        context.fillStyle = COLOR.act;
        context.fill();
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

  private drawRing(context: CanvasRenderingContext2D): void {
    const { light, shade } = this.stage.arena;
    context.lineWidth = 2;
    for (const [radius, alpha] of [[3.25, 0.5], [2.15, 0]] as const) {
      context.beginPath();
      for (let step = 0; step <= 64; step++) {
        const angle = (step / 64) * Math.PI * 2;
        const at = this.project({ x: Math.cos(angle) * radius, y: 3.4 + Math.sin(angle) * radius });
        if (step) context.lineTo(at.x, at.y);
        else context.moveTo(at.x, at.y);
      }
      context.globalAlpha = alpha;
      context.fillStyle = shade;
      context.fill();
      context.globalAlpha = 0.85;
      context.strokeStyle = light;
      context.stroke();
    }
    context.globalAlpha = 1;
  }

  private drawBenchTargets(context: CanvasRenderingContext2D): void {
    const { drag } = this.session;
    if (!drag) return;
    const target = this.spotAt(drag.x, drag.y);
    context.fillStyle = COLOR.act;
    for (let index = 0; index < BENCH_SIZE; index++) {
      this.stage.benchSlot(context, index);
      context.globalAlpha = target?.area === "bench" && target.index === index ? 0.6 : 0.16;
      context.fill();
    }
    context.globalAlpha = 1;
  }

  // ---- Bars, loot and numbers ---------------------------------------------

  private drawOverlay(): void {
    const { overlay: context, session } = this;
    context.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    context.clearRect(0, 0, this.camera.width, this.camera.height);
    this.stage.drawAir(context, this.now);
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
    context.fillStyle = COLOR.ink;
    context.font = `700 ${size * 0.26}px ${this.font}`;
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
      context.fillStyle = COLOR.ink;
      context.fillRect(left - 1.5, y - 1.5, width + 3, tall + thin + (thin ? 4 : 3));
      const total = Math.max(maxHp, hp + shield);
      const filled = (hp / total) * width;
      context.fillStyle = actor.enemy ? COLOR.enemy : COLOR.health;
      context.fillRect(left, y, filled, tall);
      context.fillStyle = COLOR.text;
      context.fillRect(left + filled, y, (shield / total) * width, tall);
      context.fillStyle = COLOR.ink;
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
    context.strokeStyle = COLOR.ink;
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

  /** One material, or both halves of a finished item in a gold rim. */
  private drawItem(context: CanvasRenderingContext2D, x: number, y: number, radius: number, item: Item): void {
    const finished = item.parts.length === 2;
    context.save();
    context.translate(x, y);
    context.fillStyle = finished ? COLOR.gold : COLOR.ink;
    context.beginPath();
    context.arc(0, 0, radius + 1.5, 0, Math.PI * 2);
    context.fill();
    item.parts.forEach((id, index) => {
      const { image, state } = this.pictures.get(artUrl("item", id));
      context.save();
      context.beginPath();
      if (finished) context.arc(0, 0, radius, Math.PI * (index ? -0.25 : 0.75), Math.PI * (index ? 0.75 : 1.75));
      else context.arc(0, 0, radius, 0, Math.PI * 2);
      context.clip();
      context.fillStyle = component(id).hue;
      context.fillRect(-radius, -radius, radius * 2, radius * 2);
      if (state === "ready") context.drawImage(image, -radius, -radius, radius * 2, radius * 2);
      context.restore();
    });
    context.restore();
  }

  /** Loot is an originium crystal whose faces catch the light as it turns. */
  private drawOrb(context: CanvasRenderingContext2D, orb: Orb): void {
    const at = this.project(this.place(orb.hex));
    const size = this.tile * 0.2;
    const [light, mid, dark] = ORB_COLOR[orb.tier];
    const y = at.y - size * 1.5 + Math.sin(this.now * 2.4 + orb.uid) * size * 0.16;
    const turn = Math.sin(this.now * 0.9 + orb.uid) * 0.32;
    context.save();
    context.globalAlpha = 0.5;
    context.fillStyle = COLOR.ink;
    context.beginPath();
    context.ellipse(at.x, at.y, size * 0.8, size * 0.28, 0, 0, Math.PI * 2);
    context.fill();
    const glow = context.createRadialGradient(at.x, y, size * 0.4, at.x, y, size * 2.3);
    glow.addColorStop(0, mid);
    glow.addColorStop(1, "transparent");
    context.globalAlpha = 0.45 + Math.sin(this.now * 3 + orb.uid) * 0.1;
    context.fillStyle = glow;
    context.fillRect(at.x - size * 2.3, y - size * 2.3, size * 4.6, size * 4.6);
    context.globalAlpha = 1;
    context.translate(at.x, y);
    const face = (color: string, points: [number, number][]) => {
      context.fillStyle = color;
      context.beginPath();
      for (const [px, py] of points) context.lineTo(px * size, py * size);
      context.closePath();
      context.fill();
    };
    const left = -0.3 + turn;
    const right = 0.36 + turn;
    face(mid, [[0, -1.35], [-0.72, -0.45], [-0.72, 0.4], [0, 1.3], [left, 0.55], [left, -0.6]]);
    face(light, [[0, -1.35], [left, -0.6], [left, 0.55], [0, 1.3], [right, 0.55], [right, -0.6]]);
    face(dark, [[0, -1.35], [right, -0.6], [right, 0.55], [0, 1.3], [0.72, 0.4], [0.72, -0.45]]);
    context.strokeStyle = light;
    context.lineWidth = 1;
    context.stroke();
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
      context.font = `700 ${popup.size}px ${this.font}`;
      context.lineWidth = 3.5;
      context.strokeStyle = COLOR.ink;
      context.strokeText(popup.text, at.x, y);
      context.fillStyle = popup.color;
      context.fillText(popup.text, at.x, y);
    }
    context.globalAlpha = 1;
  }
}
