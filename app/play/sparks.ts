// Bits of light and matter for sudden things: loot that breaks open, items that hit their slot, gold that strikes.
// All of it starts at full strength and wears off, as in games, instead of easing in.

export type Point = { x: number; y: number };

const TAU = Math.PI * 2;
export const between = (from: number, to: number): number => from + Math.random() * (to - from);
const oneOf = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];

type Shape = "shard" | "spark" | "star" | "dust" | "nova" | "frame";
type Bit = Point & {
  shape: Shape;
  color: string;
  vx: number;
  vy: number;
  /** The share of its speed that a second takes, and what pulls it down. */
  drag: number;
  fall: number;
  size: number;
  turn: number;
  spin: number;
  age: number;
  life: number;
  /** Uneven outlines, so that no two look the same. */
  rough: number[];
};

/** Light that stays where something has passed, and breaks up there. */
export class Ribbon {
  private points: (Point & { age: number; rough: number; vx: number; vy: number })[] = [];
  constructor(readonly width: number, readonly color: string, readonly life = 0.26) {}

  lay({ x, y }: Point): void {
    const loose = this.width * 5;
    this.points.push({ x, y, age: 0, rough: between(0.35, 1.3), vx: between(-loose, loose), vy: between(-loose, loose) });
  }

  update(delta: number): void {
    for (const point of this.points) {
      point.age += delta;
      point.x += point.vx * delta;
      point.y += point.vy * delta;
    }
    this.points = this.points.filter(({ age }) => age < this.life);
  }

  get gone(): boolean {
    return !this.points.length;
  }

  draw(context: CanvasRenderingContext2D): void {
    const { points, width, life } = this;
    for (const [color, share, alpha] of [[this.color, 1, 0.55], ["#ffffff", 0.36, 0.9]] as const) {
      context.fillStyle = color;
      for (let index = 1; index < points.length; index++) {
        const [a, b] = [points[index - 1], points[index]];
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        // Its thinnest parts give way first, which leaves pieces.
        if (length < 0.01 || b.age / life > b.rough * 0.8) continue;
        const [nx, ny] = [-(b.y - a.y) / length, (b.x - a.x) / length];
        const half = (point: typeof a) => width * share * point.rough * (1 - point.age / life) ** 1.5;
        const [p, q] = [half(a), half(b)];
        context.globalAlpha = alpha * (1 - b.age / life);
        context.beginPath();
        context.moveTo(a.x + nx * p, a.y + ny * p);
        context.lineTo(b.x + nx * q, b.y + ny * q);
        context.lineTo(b.x - nx * q, b.y - ny * q);
        context.lineTo(a.x - nx * p, a.y - ny * p);
        context.fill();
      }
    }
  }
}

export class Sparks {
  /** Pixels that sizes and speeds count in: a tile of the board, or a slot of the interface. */
  unit = 48;
  private bits: Bit[] = [];
  private ribbons: Ribbon[] = [];
  private clock = 0;

  get busy(): boolean {
    return this.bits.length > 0 || this.ribbons.length > 0;
  }

  clear(): void {
    this.bits = [];
    this.ribbons = [];
  }

  private add(shape: Shape, { x, y }: Point, color: string, life: number, more: Partial<Bit> = {}): void {
    this.bits.push({ shape, x, y, color, life, vx: 0, vy: 0, drag: 0, fall: 0, size: 1, turn: 0, spin: 0, age: 0, rough: [], ...more });
  }

  private thrown(speed: number, heading: number, spread: number): { vx: number; vy: number } {
    const angle = heading + between(-spread, spread);
    // Most are slow and a few are fast.
    const fast = this.unit * speed * (0.25 + 0.75 * Math.random() ** 1.6);
    return { vx: Math.cos(angle) * fast, vy: Math.sin(angle) * fast };
  }

  /** Solid pieces that fly off, tumble and fall. */
  shards(at: Point, count: number, size: number, colors: readonly string[], speed: number): void {
    for (let index = 0; index < count; index++) {
      const { vx, vy } = this.thrown(speed, -Math.PI / 2, Math.PI);
      this.add("shard", at, oneOf(colors), between(0.28, 0.6), {
        vx, vy: vy - this.unit * speed * 0.3, drag: 2.2, fall: this.unit * 16, size: this.unit * size * between(0.4, 1),
        turn: between(0, TAU), spin: between(-14, 14), rough: Array.from({ length: 4 }, () => between(0.45, 1)),
      });
    }
  }

  /** Hot streaks, towards `heading` or everywhere. */
  sparks(at: Point, count: number, speed: number, colors: readonly string[], heading = 0, spread = Math.PI): void {
    for (let index = 0; index < count; index++)
      this.add("spark", at, oneOf(colors), between(0.12, 0.42), { ...this.thrown(speed, heading, spread), drag: 5, fall: this.unit * 7, size: this.unit * between(0.02, 0.045) });
  }

  /** Points of light that are left hanging and blink out. */
  stars(at: Point, count: number, apart: number, color: string): void {
    for (let index = 0; index < count; index++)
      this.add("star", { x: at.x + between(-apart, apart) * this.unit, y: at.y + between(-apart, apart) * this.unit }, color, between(0.18, 0.55), {
        size: this.unit * between(0.05, 0.13), vy: this.unit * between(0.1, 0.5), turn: between(0, TAU),
      });
  }

  /** A jagged flash. Its spikes thin out instead of fading. */
  nova(at: Point, radius: number, color: string): void {
    const spikes = 9 + Math.floor(Math.random() * 4);
    this.add("nova", at, color, 0.13, { size: this.unit * radius, turn: between(0, TAU), rough: Array.from({ length: spikes }, () => between(0.35, 1)) });
  }

  /** Ragged glowing dust that stays for a while, flat on the floor or as a cloud. */
  dust(at: Point, count: number, size: number, color: string, flat = 1): void {
    for (let index = 0; index < count; index++) {
      const angle = between(0, TAU);
      const out = between(0.2, 1.4) * this.unit * size;
      this.add("dust", at, color, between(0.35, 0.75), { vx: Math.cos(angle) * out, vy: Math.sin(angle) * out * flat, drag: 4, size: this.unit * size * between(0.3, 0.7), turn: flat });
    }
  }

  /** The outline of a slot, knocked outwards. */
  frame(at: Point, half: number, color: string): void {
    this.add("frame", at, color, 0.2, { size: this.unit * half });
  }

  ribbon(width: number, color: string, life?: number): Ribbon {
    const ribbon = new Ribbon(this.unit * width, color, life);
    this.ribbons.push(ribbon);
    return ribbon;
  }

  update(delta: number): void {
    this.clock += delta;
    for (const bit of this.bits) {
      bit.age += delta;
      const kept = Math.exp(-bit.drag * delta);
      bit.vx *= kept;
      bit.vy = bit.vy * kept + bit.fall * delta;
      bit.x += bit.vx * delta;
      bit.y += bit.vy * delta;
      bit.turn += bit.spin * delta;
    }
    this.bits = this.bits.filter(({ age, life }) => age < life);
    for (const ribbon of this.ribbons) ribbon.update(delta);
  }

  draw(context: CanvasRenderingContext2D): void {
    context.save();
    context.globalCompositeOperation = "lighter";
    for (const ribbon of this.ribbons) ribbon.draw(context);
    // One that is still being laid gets its next point before the next frame.
    this.ribbons = this.ribbons.filter((ribbon) => !ribbon.gone);
    for (const bit of this.bits) {
      context.globalAlpha = 1;
      context.globalCompositeOperation = bit.shape === "shard" ? "source-over" : "lighter";
      this.paint(context, bit);
    }
    context.restore();
  }

  private paint(context: CanvasRenderingContext2D, bit: Bit): void {
    const { shape, x, y, size, color, turn, rough } = bit;
    const part = bit.age / bit.life;
    context.fillStyle = context.strokeStyle = color;
    context.beginPath();
    if (shape === "shard") {
      const left = size * (1 - part ** 3);
      // It catches the light as it tumbles.
      const facing = Math.cos(turn * 1.7);
      rough.forEach((far, index) => {
        const angle = turn + (index / rough.length) * TAU;
        context.lineTo(x + Math.cos(angle) * left * far, y + Math.sin(angle) * left * far * (0.4 + 0.6 * Math.abs(facing)));
      });
      context.fill();
      if (facing > 0.75) {
        context.fillStyle = "#ffffffb0";
        context.fill();
      }
    } else if (shape === "spark") {
      context.lineCap = "round";
      context.lineWidth = size * (1 - part * 0.7);
      context.moveTo(x, y);
      context.lineTo(x - bit.vx * 0.032, y - bit.vy * 0.032);
      context.globalAlpha = Math.random() < 0.2 ? 0.35 : 1;
      context.stroke();
      context.strokeStyle = "#ffffff";
      context.lineWidth *= 0.45;
      context.stroke();
    } else if (shape === "star") {
      const far = size * Math.abs(Math.sin(turn + part * 9)) * (1 - part * 0.6);
      for (let index = 0; index < 8; index++) {
        const angle = (index / 8) * TAU;
        const reach = index % 2 ? far * 0.22 : far;
        context.lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach);
      }
      context.fill();
    } else if (shape === "nova") {
      // It lights up what is round it.
      const far = size * 1.5;
      const glow = context.createRadialGradient(x, y, 0, x, y, far);
      glow.addColorStop(0, color);
      glow.addColorStop(0.35, `${color}70`);
      glow.addColorStop(1, `${color}00`);
      context.fillStyle = glow;
      context.globalAlpha = (1 - part) ** 2;
      context.fillRect(x - far, y - far, far * 2, far * 2);
      context.globalAlpha = 1;
      context.fillStyle = color;
      const inner = size * 0.42 * (1 - part) ** 2;
      const outer = size * (0.8 + 0.35 * part);
      rough.forEach((far, index) => {
        const angle = turn + (index / rough.length) * TAU;
        const gap = angle + TAU / rough.length / 2;
        context.lineTo(x + Math.cos(angle) * outer * far, y + Math.sin(angle) * outer * far);
        context.lineTo(x + Math.cos(gap) * inner, y + Math.sin(gap) * inner);
      });
      context.closePath();
      if (part < 0.3) context.fillStyle = "#ffffff";
      context.fill();
    } else if (shape === "frame") {
      const half = size * (1 + 0.9 * (1 - (1 - part) ** 3));
      const corner = half * 0.42;
      context.lineWidth = Math.max(0.5, this.unit * 0.07 * (1 - part));
      if (part < 0.35) context.strokeStyle = "#ffffff";
      // Corners only, so that it opens up as it goes.
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        context.moveTo(x + sx * half, y + sy * (half - corner));
        context.lineTo(x + sx * half, y + sy * half);
        context.lineTo(x + sx * (half - corner), y + sy * half);
      }
      context.stroke();
    } else {
      const radius = size * (0.6 + 0.9 * Math.sqrt(part));
      context.translate(x, y);
      context.scale(1, turn);
      const cloud = context.createRadialGradient(0, 0, 0, 0, 0, radius);
      cloud.addColorStop(0, `${color}66`);
      cloud.addColorStop(0.5, `${color}2e`);
      cloud.addColorStop(1, `${color}00`);
      context.fillStyle = cloud;
      context.globalAlpha = (1 - part) ** 1.5;
      context.fillRect(-radius, -radius, radius * 2, radius * 2);
      context.scale(1, 1 / turn);
      context.translate(-x, -y);
    }
  }

  /** A light that is never still: a white splinter that changes shape all the time. */
  crackle(context: CanvasRenderingContext2D, { x, y }: Point, radius: number, color: string): void {
    // A new shape 30 times a second.
    const beat = Math.floor(this.clock * 30);
    const chance = (salt: number) => {
      const value = Math.sin(beat * 127.1 + salt * 311.7) * 43758.5453;
      return value - Math.floor(value);
    };
    context.save();
    context.globalCompositeOperation = "lighter";
    const reach = radius * (1.7 + chance(1) * 0.7);
    const halo = context.createRadialGradient(x, y, 0, x, y, reach);
    halo.addColorStop(0, `${color}d0`);
    halo.addColorStop(0.45, `${color}50`);
    halo.addColorStop(1, `${color}00`);
    context.fillStyle = halo;
    context.fillRect(x - reach, y - reach, reach * 2, reach * 2);
    // A splinter with uneven points, turned another way each time.
    const lean = chance(2) * TAU;
    const points = 5;
    context.fillStyle = "#ffffff";
    context.beginPath();
    for (let point = 0; point < points; point++) {
      const angle = lean + ((point + (chance(point + 3) - 0.5) * 0.6) / points) * TAU;
      const far = radius * (0.45 + chance(point + 9) ** 2 * 1.05);
      const gap = lean + ((point + 0.5) / points) * TAU;
      context.lineTo(x + Math.cos(angle) * far, y + Math.sin(angle) * far);
      context.lineTo(x + Math.cos(gap) * radius * 0.26, y + Math.sin(gap) * radius * 0.26);
    }
    context.fill();
    context.restore();
  }
}
