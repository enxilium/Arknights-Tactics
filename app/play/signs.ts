// What a trait shows on its units as it becomes active, or reaches its next breakpoint. Each one draws what
// the trait is about: Ursus rakes its claws, Yan throws coins and Laterano gets its halos.

/** Seconds a sign lasts. */
export const SIGN = 1.3;
/** The floor is seen at a slant. */
export const FLAT = 0.62;

const TAU = Math.PI * 2;
const INK = "#15131a";
type Spot = readonly [x: number, y: number];

/** How far `t` is on its way from one moment to another, 0 to 1. */
const part = (t: number, from: number, to: number) => Math.max(0, Math.min(1, (t - from) / (to - from)));
const settle = (t: number) => 1 - (1 - t) ** 3;
/** Comes up quickly and goes slowly. */
const swell = (t: number, up = 0.15, down = 0.6) => Math.min(part(t, 0, up), 1 - part(t, down, 1));
/** A number from 0 to 1 that is always the same for one seed. */
const chance = (seed: number) => {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
};
const count = (length: number) => Array.from({ length }, (_, index) => index);

/** Draws around one unit. Its feet are at zero, up is negative, and a tile is 1 wide. */
class Pen {
  private readonly context: CanvasRenderingContext2D;
  readonly color: string;
  readonly light: string;

  constructor(context: CanvasRenderingContext2D, color: string, light: string) {
    this.context = context;
    this.color = color;
    this.light = light;
  }

  /** Runs `draw` with everything in it moved, turned and faded. */
  within(alpha: number, draw: () => void, [x, y]: Spot = [0, 0], turn = 0, scale = 1): void {
    if (alpha <= 0) return;
    const { context } = this;
    context.save();
    context.translate(x, y);
    context.rotate(turn);
    context.scale(scale, scale);
    context.globalAlpha *= Math.min(1, alpha);
    draw();
    context.restore();
  }

  private trace(points: readonly Spot[], closed: boolean): void {
    this.context.beginPath();
    for (const [x, y] of points) this.context.lineTo(x, y);
    if (closed) this.context.closePath();
  }

  /** A bright line in a wide glow. */
  private glow(width: number, color: string, core: string): void {
    const { context } = this;
    context.lineJoin = context.lineCap = "round";
    context.strokeStyle = color;
    for (const [wide, alpha] of [[3.6, 0.22], [2, 0.5]]) this.within(alpha, () => ((context.lineWidth = width * wide), context.stroke()));
    context.strokeStyle = core;
    context.lineWidth = width;
    context.stroke();
  }

  line(points: readonly Spot[], width: number, closed = false, core = this.light): void {
    this.trace(points, closed);
    this.glow(width, this.color, core);
  }

  arc([x, y]: Spot, radius: number, width: number, from = 0, to = TAU, squash = 1): void {
    if (radius <= 0) return;
    this.context.beginPath();
    this.context.ellipse(x, y, radius, radius * squash, 0, from, to);
    this.glow(width, this.color, this.light);
  }

  shape(points: readonly Spot[], color = this.color): void {
    this.trace(points, true);
    this.context.fillStyle = color;
    this.context.fill();
  }

  dot([x, y]: Spot, radius: number, color = this.light, across = radius): void {
    if (radius <= 0 || across <= 0) return;
    this.context.beginPath();
    this.context.ellipse(x, y, across, radius, 0, 0, TAU);
    this.context.fillStyle = color;
    this.context.fill();
  }

  /** Light that is strongest in its middle. */
  haze([x, y]: Spot, radius: number, color = this.color): void {
    if (radius <= 0) return;
    const { context } = this;
    const light = context.createRadialGradient(x, y, 0, x, y, radius);
    light.addColorStop(0, color);
    light.addColorStop(1, `${color}00`);
    context.fillStyle = light;
    context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  /** Light that falls from the first height to the second, where it is `wide` to each side. */
  beam(top: number, foot: number, narrow: number, wide: number): void {
    const { context } = this;
    const light = context.createLinearGradient(0, top, 0, foot);
    light.addColorStop(0, `${this.color}00`);
    light.addColorStop(0.35, `${this.color}88`);
    light.addColorStop(1, `${this.color}44`);
    this.trace([[-narrow, top], [narrow, top], [wide, foot], [-wide, foot]], true);
    context.fillStyle = light;
    context.fill();
  }

  /** A cut that is thickest in its middle, drawn up to `reach` of its way. */
  cut([x, y]: Spot, [endX, endY]: Spot, bend: number, width: number, reach: number): void {
    if (reach <= 0) return;
    const [alongX, alongY] = [endX - x, endY - y];
    const side = (thick: number) =>
      count(13).map((step): Spot => {
        const at = (step / 12) * reach;
        const off = Math.sin(Math.PI * at) * bend + Math.sin((Math.PI * step) / 12) * thick;
        return [x + alongX * at - alongY * off, y + alongY * at + alongX * off];
      });
    this.within(0.35, () => this.shape([...side(-width * 1.7), ...side(width * 1.7).reverse()]));
    this.shape([...side(-width), ...side(width).reverse()]);
    this.shape([...side(-width * 0.4), ...side(width * 0.4).reverse()], this.light);
  }

  plus([x, y]: Spot, size: number): void {
    this.line([[x - size, y], [x + size, y]], size * 0.55);
    this.line([[x, y - size], [x, y + size]], size * 0.55);
  }

  /** A star of four points. */
  star([x, y]: Spot, size: number): void {
    this.haze([x, y], size * 1.6);
    this.shape(count(8).map((corner): Spot => {
      const [angle, reach] = [(corner * TAU) / 8, corner % 2 ? size * 0.2 : size];
      return [x + Math.cos(angle) * reach, y + Math.sin(angle) * reach];
    }), this.light);
  }
}

/** Draws a moment of a sign, `t` from 0 to 1. */
type Draw = (pen: Pen, t: number) => void;
export type Sign = { color: string; light: string; /** Behind the unit, on the floor. */ floor?: Draw; /** In front of it. */ air?: Draw };

/** A trait without a sign of its own gets a plain ring of light. */
const PLAIN: Sign = {
  color: "#ffffff", light: "#ffffff",
  floor: (pen, t) => pen.within(1 - t, () => pen.arc([0, 0], 0.2 + settle(t) * 0.5, 0.03)),
};

export const SIGNS: Record<string, Sign> = {
  /** Dethroning: a bear's claws. */
  ursus: {
    color: "#ff4a2e", light: "#ffe3d6",
    air: (pen, t) => pen.within(1 - part(t, 0.45, 0.8), () => {
      for (const claw of count(3)) {
        const start = 0.06 + claw * 0.05;
        pen.cut([-0.02 + claw * 0.22, -1.14 + claw * 0.06], [-0.6 + claw * 0.22, -0.16 + claw * 0.06], -0.12, 0.05, settle(part(t, start, start + 0.18)));
      }
    }),
  },
  /** The Soul Furnace: fire takes hold around the feet. */
  kazdel: {
    color: "#ff6a1a", light: "#ffe08a",
    floor: (pen, t) => pen.within(swell(t) * 0.7, () => pen.haze([0, 0], 0.62)),
    air: (pen, t) => {
      for (const flame of count(9)) {
        const angle = (flame / 9) * TAU;
        const [x, y] = [Math.cos(angle) * 0.4, Math.sin(angle) * 0.18];
        const life = part(t, chance(flame) * 0.25, 0.6 + chance(flame + 9) * 0.35);
        const tall = Math.sin(Math.PI * life) * (0.45 + chance(flame + 20) * 0.35);
        const sway = Math.sin(t * 22 + flame * 2) * 0.05;
        /** Round at the foot, and drawn out to a tip that licks to one side. */
        const tongue = (wide: number, high: number): Spot[] => {
          const edge = (side: number) => count(9).map((step): Spot => {
            const up = step / 8;
            return [x + side * wide * Math.sin(Math.PI * Math.sqrt(up)) + sway * up * up * 2, y - high * up];
          });
          return [...edge(-1), ...edge(1).reverse()];
        };
        pen.within(0.85, () => (pen.shape(tongue(0.1, tall)), pen.shape(tongue(0.05, tall * 0.55), pen.light)));
      }
      for (const ember of count(8)) {
        const life = part(t, 0.1 + chance(ember) * 0.3, 0.7 + chance(ember + 3) * 0.3);
        pen.within(swell(life), () => pen.dot([(chance(ember + 5) - 0.5) * 0.9 + Math.sin(life * 6 + ember) * 0.06, -life * 1.3], 0.022));
      }
    },
  },
  /** Under One Roof: a house closes around the unit. */
  rhodes: {
    color: "#4fb4e8", light: "#eafaff",
    air: (pen, t) => pen.within(1 - part(t, 0.65, 1), () => {
      const roof = settle(part(t, 0, 0.3));
      pen.within(roof, () => pen.line([[-0.56, -0.98], [0, -1.34], [0.56, -0.98]], 0.035), [0, (1 - roof) * -0.4]);
      const wall = settle(part(t, 0.22, 0.5));
      if (wall > 0) for (const side of [-0.46, 0.46]) pen.line([[side, -0.92], [side, -0.92 + wall * 0.92]], 0.022);
      const sill = settle(part(t, 0.42, 0.6));
      if (sill > 0) pen.line([[-0.46 * sill, 0], [0.46 * sill, 0]], 0.022);
    }),
  },
  /** Painted, as the Sui are: one stroke of the brush goes round. */
  sui: {
    color: "#e8a23c", light: "#ffe9bf",
    air: (pen, t) => pen.within(1 - part(t, 0.6, 1), () => {
      const drawn = settle(part(t, 0.02, 0.45));
      const steps = Math.ceil(44 * drawn);
      const point = (step: number, reach: number): Spot => {
        const angle = -2.2 + (step / 44) * TAU * 0.92;
        return [Math.cos(angle) * reach, -0.52 + Math.sin(angle) * reach];
      };
      const thick = (step: number) => 0.012 + Math.sin(Math.PI * Math.min(1, step / 40 + 0.08)) * 0.055;
      if (steps < 2) return;
      const band = (grow: number) => [...count(steps + 1).map((step) => point(step, 0.56 + thick(step) * grow)), ...count(steps + 1).map((step) => point(step, 0.56 - thick(step) * grow)).reverse()];
      pen.shape(band(1.5));
      pen.shape(band(1), INK);
      for (const drop of count(7)) {
        const [angle, reach] = [chance(drop) * TAU, 0.66 + chance(drop + 4) * 0.16];
        if (drawn > chance(drop + 9)) pen.dot([Math.cos(angle) * reach, -0.52 + Math.sin(angle) * reach], 0.012 + chance(drop + 2) * 0.022, INK);
      }
    }),
  },
  /** A halo over the head and wings of light. */
  laterano: {
    color: "#ffd96b", light: "#fffdf0",
    air: (pen, t) => pen.within(swell(t, 0.12, 0.65), () => {
      const open = settle(part(t, 0.05, 0.4));
      for (const side of [-1, 1])
        for (const blade of count(4)) {
          const angle = -0.75 + blade * 0.36;
          const [near, far] = [0.3, 0.3 + open * (0.44 - blade * 0.05)];
          const at = (reach: number): Spot => [side * Math.cos(angle) * reach, -0.66 + Math.sin(angle) * reach];
          pen.line([at(near), at(far)], 0.034);
        }
      pen.arc([0, -1.2 - open * 0.06], 0.24 * open, 0.03, 0, TAU, 0.34);
    }),
  },
  /** Lungmen dollars, thrown in the air. */
  yan: {
    color: "#e2a11f", light: "#ffeb9c",
    air: (pen, t) => {
      for (const coin of count(8)) {
        const life = part(t, coin * 0.03, 0.72 + coin * 0.03);
        const x = (coin / 7 - 0.5) * 1.05 * (0.35 + life * 0.75);
        const y = -0.3 - 4 * (0.75 + chance(coin) * 0.35) * life * (1 - life) + life * 0.25;
        const facing = Math.abs(Math.cos(life * 9 + coin));
        pen.within(swell(life, 0.08, 0.8), () => {
          pen.dot([0, 0], 0.085, pen.color, 0.085 * Math.max(0.15, facing));
          pen.dot([0, 0], 0.066, pen.light, 0.066 * Math.max(0.1, facing));
          const hole = 0.024 * facing;
          pen.shape([[-hole, -0.024], [hole, -0.024], [hole, 0.024], [-hole, 0.024]], pen.color);
        }, [x, y]);
      }
    },
  },
  /** The arena's lights find a champion. */
  kazimierz: {
    color: "#ffd98a", light: "#ffffff",
    floor: (pen, t) => pen.within(swell(t, 0.1, 0.7), () => pen.dot([0, 0], 0.5 * settle(part(t, 0, 0.25)), `${pen.color}66`)),
    air: (pen, t) => {
      const open = settle(part(t, 0, 0.25));
      pen.within(swell(t, 0.1, 0.7), () => pen.beam(-2.4, 0, 0.1, 0.5 * open));
      for (const paper of count(12)) {
        const life = part(t, 0.1 + chance(paper) * 0.25, 0.8 + chance(paper + 1) * 0.2);
        const [x, y] = [(chance(paper + 5) - 0.5) * 0.95 + Math.sin(life * 7 + paper) * 0.05, -1.55 + life * 1.45];
        const tall = 0.035 * Math.abs(Math.cos(life * 11 + paper));
        pen.within(swell(life, 0.1, 0.8), () => pen.shape([[-0.026, -tall], [0.026, -tall], [0.026, tall], [-0.026, tall]], ["#ffffff", "#ffc933", "#f2622e"][paper % 3]), [x, y], paper);
      }
    },
  },
  /** The wolf's jaws snap shut. */
  siracusa: {
    color: "#d3183c", light: "#ffd5dc",
    air: (pen, t) => pen.within(swell(t, 0.08, 0.55), () => {
      const shut = part(t, 0.1, 0.26) ** 2;
      const recoil = Math.sin(part(t, 0.26, 0.42) * Math.PI) * 0.05;
      // The lower teeth close between the upper ones.
      for (const [side, away, teeth] of [[1, -1.36, [-0.44, -0.22, 0, 0.22, 0.44]], [-1, 0.2, [-0.33, -0.11, 0.11, 0.33]]] as const) {
        const gum = (x: number) => away + side * (shut * 0.5 - recoil + (0.3 - x * x) * 0.3 - 0.09);
        const long = (x: number) => (Math.abs(Math.abs(x) - 0.22) < 0.12 ? 0.36 : 0.24) * side;
        pen.shape([...count(9).map((step): Spot => [-0.54 + step * 0.135, gum(-0.54 + step * 0.135)]), ...count(9).map((step): Spot => [0.5 - step * 0.125, gum(0.5 - step * 0.125) - side * 0.07])]);
        for (const x of teeth) pen.shape([[x - 0.095, gum(x - 0.095)], [x + 0.095, gum(x + 0.095)], [x, gum(x) + long(x)]], pen.light);
      }
    }),
  },
  /** The sea comes up around the hunters. */
  abyssal: {
    color: "#1fb5b0", light: "#c9fff6",
    floor: (pen, t) => {
      for (const ring of count(3)) {
        const life = part(t, ring * 0.14, 0.6 + ring * 0.18);
        pen.within(life < 1 ? 1 - life : 0, () => pen.arc([0, 0], 0.15 + life * 0.6, 0.025));
      }
    },
    air: (pen, t) => {
      const level = -1.05 * Math.sin(Math.PI * part(t, 0, 0.85));
      const crest = count(17).map((step): Spot => {
        const x = -0.46 + (step / 16) * 0.92;
        return [x, level + Math.sin(x * 11 + t * 16) * 0.05];
      });
      pen.within(swell(t, 0.1, 0.65) * 0.45, () => pen.shape([...crest, ...count(9).map((step): Spot => [Math.cos((step / 8) * Math.PI) * 0.46, Math.sin((step / 8) * Math.PI) * 0.16])]));
      pen.within(swell(t, 0.1, 0.65), () => pen.line(crest, 0.02));
      for (const bubble of count(8)) {
        const life = part(t, 0.1 + chance(bubble) * 0.35, 0.75 + chance(bubble + 1) * 0.25);
        pen.within(swell(life, 0.1, 0.8), () => pen.arc([(chance(bubble + 7) - 0.5) * 0.85 + Math.sin(life * 8 + bubble) * 0.04, -life * 1.2], 0.02 + chance(bubble + 2) * 0.035, 0.01));
      }
    },
  },
  /** The halves of a helmet slam shut, and light runs along its visor. */
  blacksteel: {
    color: "#e2a714", light: "#fff3c4",
    floor: (pen, t) => pen.within(swell(t, 0.3, 0.7), () => {
      // The stripes of a warning tape.
      for (const step of count(24)) {
        const [from, to] = [(step / 24) * TAU, ((step + 0.55) / 24) * TAU];
        const reach = 0.34 + 0.24 * settle(part(t, 0.28, 0.6));
        const at = (angle: number, radius: number): Spot => [Math.cos(angle) * radius, Math.sin(angle) * radius * FLAT];
        pen.shape([at(from, reach), at(to, reach), at(to + 0.1, reach + 0.09), at(from + 0.1, reach + 0.09)], step % 2 ? INK : pen.color);
      }
    }),
    air: (pen, t) => {
      const shut = settle(part(t, 0, 0.3)) ** 3;
      const apart = (1 - shut) * 0.55;
      const kick = Math.sin(Math.PI * part(t, 0.3, 0.42)) * 0.025;
      pen.within(swell(t, 0.12, 0.75), () => {
        for (const side of [-1, 1]) {
          const plate = (points: Spot[]): Spot[] => points.map(([x, y]) => [side * (x + apart + kick), y]);
          // Both begin and end on the seam, which stays dark, so the shut halves are one helmet.
          const dome = plate([[0, -0.37], [0.16, -0.34], [0.27, -0.23], [0.3, -0.07], [0, 0]]);
          const jaw = plate([[0, 0.08], [0.28, 0.02], [0.25, 0.16], [0.1, 0.33], [0, 0.33]]);
          for (const half of [dome, jaw]) {
            pen.shape(half, INK);
            pen.line(half, 0.014);
          }
          for (const vent of [0.16, 0.22]) pen.line(plate([[0.05, vent], [0.15, vent - 0.03]]), 0.01, false, pen.color);
        }
        const lit = settle(part(t, 0.3, 0.55));
        if (lit > 0) pen.line([[-0.29 * lit, 0.04 - 0.065 * lit], [0, 0.04], [0.29 * lit, 0.04 - 0.065 * lit]], 0.03);
      }, [0, -0.62]);
      // Sparks fly from the seam as it shuts.
      for (const spark of count(12)) {
        const life = part(t, 0.29, 0.5 + chance(spark) * 0.22);
        const angle = -Math.PI / 2 + (chance(spark + 5) - 0.5) * 2.6;
        const far = 0.12 + life * (0.35 + chance(spark + 9) * 0.3);
        if (life > 0) pen.within(1 - life, () => pen.line([[0, 0], [0.07 * (1 - life), 0]], 0.013), [Math.cos(angle) * far, -0.62 + Math.sin(angle) * far + life ** 2 * 0.3], angle);
      }
    },
  },
  /** An ice crystal that grows, and breaks into silver shards. */
  karlan: {
    color: "#7cc8f2", light: "#ffffff",
    air: (pen, t) => {
      const grown = settle(part(t, 0, 0.4));
      const broken = settle(part(t, 0.5, 1));
      pen.within(1 - part(t, 0.5, 0.65), () => {
        for (const arm of count(6))
          pen.within(1, () => {
            pen.line([[0, 0], [0.56 * grown, 0]], 0.022);
            for (const [at, long] of [[0.24, 0.13], [0.4, 0.1]])
              if (grown > at + 0.2) for (const side of [-1, 1]) pen.line([[at, 0], [at + long * 0.7, side * long]], 0.016);
          }, [0, -0.55], (arm * TAU) / 6 + 0.26 + t * 0.4);
      });
      if (broken > 0)
        for (const shard of count(12)) {
          const angle = (shard / 12) * TAU + 0.2;
          const reach = 0.3 + broken * (0.35 + chance(shard) * 0.25);
          const long = 0.05 + chance(shard + 3) * 0.05;
          pen.within(1 - part(t, 0.7, 1), () => pen.shape([[-long, 0], [0, -0.025], [long, 0], [0, 0.025]], pen.light), [Math.cos(angle) * reach, -0.55 + Math.sin(angle) * reach + broken ** 2 * 0.15], angle);
        }
    },
  },

  /** The first to arrive plant the flag. */
  vanguard: {
    color: "#f0902c", light: "#fff0d2",
    floor: (pen, t) => {
      const life = part(t, 0.18, 0.55);
      pen.within(life > 0 ? 1 - life : 0, () => pen.arc([0.4, 0], 0.08 + life * 0.35, 0.025));
    },
    air: (pen, t) => pen.within(swell(t, 0.05, 0.7), () => {
      const open = settle(part(t, 0.2, 0.45));
      pen.line([[0.4, 0.02], [0.4, -1.3]], 0.026);
      const edge = (y: number) => count(9).map((step): Spot => [0.4 - (step / 8) * 0.62 * open, y + Math.sin(step * 0.8 - t * 14) * 0.035 * (step / 8)]);
      const [top, foot] = [edge(-1.27), edge(-0.9)];
      if (open > 0) {
        pen.shape([...top, [0.4 - 0.48 * open, -1.08], ...foot.reverse()]);
        pen.line(top, 0.012);
      }
    }, [0, (1 - part(t, 0, 0.18) ** 2) * -0.9]),
  },
  /** A shield is raised, and light runs over it. */
  protector: {
    color: "#3f93ec", light: "#e6f4ff",
    air: (pen, t) => {
      const up = settle(part(t, 0, 0.25));
      const rim: Spot[] = [[0, -0.46], [0.36, -0.34], [0.34, 0.06], [0.2, 0.3], [0, 0.46], [-0.2, 0.3], [-0.34, 0.06], [-0.36, -0.34]];
      pen.within(swell(t, 0.1, 0.65), () => {
        pen.within(0.35, () => pen.shape(rim));
        pen.line(rim, 0.03, true);
        pen.line([[0, -0.34], [0, 0.32]], 0.014);
        const sheen = -0.36 + part(t, 0.3, 0.6) * 0.72;
        if (Math.abs(sheen) < 0.3) pen.within(0.8, () => pen.shape([[sheen - 0.02, -0.3], [sheen + 0.08, -0.3], [sheen - 0.02, 0.2], [sheen - 0.12, 0.2]], pen.light));
      }, [0, -0.5], 0, 1.35 - up * 0.35);
    },
  },
  /** A blow that cracks the floor and throws up stones. */
  brawler: {
    color: "#d9743a", light: "#ffe7cf",
    floor: (pen, t) => {
      const split = settle(part(t, 0.04, 0.22));
      pen.within(1 - part(t, 0.55, 1), () => {
        for (const crack of count(7)) {
          const angle = (crack / 7) * TAU + 0.3;
          const at = (reach: number, off: number): Spot => [Math.cos(angle + off) * reach * split, Math.sin(angle + off) * reach * split];
          pen.line([at(0.12, 0), at(0.34, 0.16 * (crack % 2 ? 1 : -1)), at(0.52, -0.05), at(0.72 + chance(crack) * 0.12, 0.1)], 0.022);
        }
      });
      pen.within(1 - part(t, 0.04, 0.4), () => pen.arc([0, 0], 0.2 + settle(part(t, 0.04, 0.4)) * 0.6, 0.05));
    },
    air: (pen, t) => {
      for (const stone of count(9)) {
        const life = part(t, 0.05, 0.6 + chance(stone) * 0.2);
        const angle = (stone / 9) * TAU;
        const size = 0.03 + chance(stone + 1) * 0.035;
        const at: Spot = [Math.cos(angle) * (0.35 + life * 0.25), Math.sin(angle) * 0.2 - 3 * (0.6 + chance(stone + 2) * 0.5) * life * (1 - life)];
        pen.within(life < 1 ? 1 : 0, () => pen.shape([[-size, -size * 0.4], [0, -size], [size, -size * 0.2], [size * 0.6, size * 0.8], [-size * 0.7, size * 0.7]], stone % 2 ? "#8b8078" : "#5c534e"), at, life * 7 + stone);
      }
    },
  },
  /** Sights close in and lock. */
  marksman: {
    color: "#e0b400", light: "#fffbd6",
    air: (pen, t) => {
      const close = settle(part(t, 0, 0.4));
      const reach = 0.95 - close * 0.58;
      const lock = part(t, 0.4, 0.5);
      pen.within(swell(t, 0.1, 0.68), () => {
        for (const side of count(4)) {
          const angle = (side * TAU) / 4;
          pen.arc([0, 0], reach, 0.022, angle + 0.22, angle + TAU / 4 - 0.22);
          const at = (far: number): Spot => [Math.cos(angle) * far, Math.sin(angle) * far];
          pen.line([at(reach * 0.72), at(reach * 1.3)], 0.022);
        }
        if (lock > 0) pen.dot([0, 0], 0.045 * (2 - lock));
      }, [0, -0.5], (1 - close) * 1.2);
    },
  },
  /** Two cuts, since they strike twice. */
  swordmaster: {
    color: "#8fc6ff", light: "#ffffff",
    air: (pen, t) => {
      for (const [start, from, to, bend] of [[0.04, [-0.6, -1.02], [0.6, -0.12], 0.12], [0.24, [0.6, -1.02], [-0.6, -0.12], -0.12]] as const)
        pen.within(1 - part(t, start + 0.3, start + 0.55), () => pen.cut(from, to, bend, 0.05, settle(part(t, start, start + 0.13))));
    },
  },
  /** Smoke covers the unit, and only its eyes are seen. */
  ambusher: {
    color: "#6d55b8", light: "#f1e9ff",
    air: (pen, t) => {
      for (const puff of count(13)) {
        const life = part(t, chance(puff) * 0.14, 0.75 + chance(puff + 1) * 0.25);
        const at: Spot = [(((puff * 3) % 13) / 12 - 0.5) * 0.66 * (0.7 + life * 0.6), -0.08 - (((puff * 8) % 13) / 12) * 0.85 - life * 0.2];
        pen.within(swell(life, 0.2, 0.4) * 0.8, () => pen.haze(at, 0.2 + settle(life) * 0.2, puff % 3 ? "#241c3d" : pen.color));
      }
      const open = Math.sin(Math.PI * part(t, 0.22, 0.62));
      if (open > 0) for (const side of [-1, 1]) pen.shape([[side * 0.04, -0.76], [side * 0.17, -0.76 - 0.07 * open], [side * 0.15, -0.73]], pen.light);
    },
  },
  /** An explosion as wide as their skills'. */
  bombardier: {
    color: "#ff5a14", light: "#fff1b0",
    floor: (pen, t) => {
      const wide = settle(part(t, 0.08, 0.4));
      pen.within(1 - part(t, 0.35, 0.8), () => pen.arc([0, 0], 0.15 + wide * 0.8, 0.045));
    },
    air: (pen, t) => {
      const grown = settle(part(t, 0.06, 0.35));
      pen.within(1 - part(t, 0.22, 0.55), () => {
        pen.haze([0, -0.4], 0.75 * grown);
        pen.haze([0, -0.4], 0.42 * grown, pen.light);
      });
      for (const spark of count(12)) {
        const angle = (spark / 12) * TAU + chance(spark);
        const [near, far] = [grown * (0.35 + chance(spark + 2) * 0.2), grown * (0.6 + chance(spark + 2) * 0.35)];
        const at = (reach: number): Spot => [Math.cos(angle) * reach, -0.4 + Math.sin(angle) * reach * 0.8];
        if (grown > 0) pen.within(1 - part(t, 0.3, 0.6), () => pen.line([at(near), at(far)], 0.02));
      }
    },
  },
  /** A circle of magic, with a star that turns. */
  caster: {
    color: "#8f4dff", light: "#efe2ff",
    floor: (pen, t) => {
      const drawn = settle(part(t, 0, 0.4));
      pen.within(swell(t, 0.1, 0.7), () => {
        pen.arc([0, 0], 0.72, 0.022, -1.57, -1.57 + drawn * TAU);
        pen.arc([0, 0], 0.62, 0.012, -1.57, -1.57 - drawn * TAU + TAU);
        for (const half of [0, 1])
          pen.within(drawn, () => pen.line(count(3).map((corner): Spot => [Math.cos((corner * TAU) / 3) * 0.62, Math.sin((corner * TAU) / 3) * 0.62]), 0.016, true), [0, 0], half * Math.PI + t * 1.6);
      });
    },
    air: (pen, t) => {
      for (const mote of count(10)) {
        const life = part(t, 0.15 + chance(mote) * 0.3, 0.75 + chance(mote + 1) * 0.25);
        const angle = (mote / 10) * TAU;
        pen.within(swell(life), () => (pen.haze([0, 0], 0.07), pen.dot([0, 0], 0.018)), [Math.cos(angle) * 0.58, Math.sin(angle) * 0.36 - life * 0.9]);
      }
    },
  },
  /** SP winds up around the unit. */
  ritualist: {
    color: "#83b81a", light: "#f0ffc4",
    air: (pen, t) => {
      for (const strand of [0, Math.PI])
        for (const bead of count(16)) {
          const life = part(t, bead * 0.018, 0.62 + bead * 0.018);
          const angle = strand + life * 9 - bead * 0.05;
          const near = Math.sin(angle);
          pen.within(swell(life, 0.1, 0.75) * (0.55 + near * 0.45) * (1 - bead / 20), () => (pen.haze([0, 0], 0.09), pen.dot([0, 0], 0.03 * (1 - bead / 22))),
            [Math.cos(angle) * 0.44 * (1 - life * 0.35), near * 0.12 + 0.05 - life * 1.3]);
        }
    },
  },
  /** Gifts of light for the others. */
  supporter: {
    color: "#ff5fae", light: "#fff0f8",
    air: (pen, t) => {
      for (const gift of count(7)) {
        const life = part(t, gift * 0.07, 0.5 + gift * 0.07);
        const angle = gift * 2.4;
        pen.within(1, () => pen.star([0, 0], Math.sin(Math.PI * life) * (0.13 + chance(gift) * 0.09)), [Math.cos(angle) * 0.46, -0.58 + Math.sin(angle) * 0.44], life * 0.6);
      }
    },
  },
  /** The plan: a place is marked out and looked over. */
  tactician: {
    color: "#1fbf86", light: "#dcfff0",
    floor: (pen, t) => {
      const near = 1.25 - settle(part(t, 0, 0.3)) * 0.65;
      pen.within(swell(t, 0.1, 0.7), () => {
        for (const x of [-1, 1]) for (const y of [-1, 1]) pen.line([[x * near, y * near * 0.6], [x * near, y * near], [x * near * 0.6, y * near]], 0.034);
        for (const at of [-0.3, 0, 0.3]) pen.within(0.35, () => (pen.line([[at, -0.6], [at, 0.6]], 0.008), pen.line([[-0.6, at], [0.6, at]], 0.008)));
      });
    },
    air: (pen, t) => {
      const scan = part(t, 0.25, 0.65);
      const y = -1.2 * (1 - scan);
      if (scan > 0 && scan < 1) {
        pen.within(0.25, () => pen.shape([[-0.44, y], [0.44, y], [0.44, y - 0.24], [-0.44, y - 0.24]]));
        pen.line([[-0.44, y], [0.44, y]], 0.022);
      }
    },
  },
  /** The field comes up. */
  farmer: {
    color: "#5da32a", light: "#d9f58a",
    air: (pen, t) => {
      for (const sprout of count(9)) {
        const angle = (sprout / 9) * TAU + 0.35;
        const grown = settle(part(t, 0.04 + sprout * 0.03, 0.4 + sprout * 0.03));
        const tall = grown * (0.24 + chance(sprout) * 0.14);
        const sway = Math.sin(t * 9 + sprout) * 0.03 * grown;
        pen.within(1 - part(t, 0.7, 1), () => {
          if (!grown) return;
          pen.line([[0, 0], [sway, -tall]], 0.016);
          for (const side of [-1, 1]) pen.shape([[sway, -tall * 0.75], [sway + side * 0.06 * grown, -tall * 1.15], [sway + side * 0.14 * grown, -tall * 1.2], [sway + side * 0.09 * grown, -tall * 0.85]], side > 0 ? pen.light : "#a9dc4e");
        }, [Math.cos(angle) * 0.46, Math.sin(angle) * 0.24]);
      }
    },
  },
  /** Notes rise from a stave that turns around him. */
  echoes: {
    color: "#a951d0", light: "#fdeaff",
    air: (pen, t) => {
      pen.within(swell(t, 0.12, 0.6), () => {
        for (const line of count(3)) {
          const drawn = settle(part(t, line * 0.04, 0.45 + line * 0.04));
          pen.line(count(17).map((step): Spot => {
            const x = -0.62 + (step / 16) * 1.24 * drawn;
            return [x, -0.5 + line * 0.085 + Math.sin(x * 5 + t * 5) * 0.09];
          }), 0.01);
        }
      });
      for (const note of count(5)) {
        const life = part(t, 0.16 + note * 0.09, 0.62 + note * 0.09);
        const x = (note - 2) * 0.24;
        pen.within(swell(life, 0.2, 0.65), () => {
          pen.dot([0, 0], 0.045, pen.light, 0.062);
          pen.line([[0.052, -0.01], [0.052, -0.23]], 0.015);
          pen.line([[0.052, -0.23], [0.13, -0.16], [0.115, -0.09]], 0.015);
        }, [x, -0.42 + Math.sin(x * 5 + t * 5) * 0.09 - life * 0.5], Math.sin(t * 7 + note) * 0.18);
      }
    },
  },
  /** A heart beats, and the wounded are healed. */
  medic: {
    color: "#17b56e", light: "#e2fff0",
    air: (pen, t) => {
      const beat: Spot[] = [[-0.62, 0], [-0.26, 0], [-0.17, -0.12], [-0.08, 0.1], [0.02, -0.38], [0.13, 0.26], [0.2, 0], [0.3, -0.08], [0.38, 0], [0.62, 0]];
      const reach = -0.62 + part(t, 0.04, 0.45) * 1.24;
      const shown = beat.filter(([x]) => x <= reach);
      const next = beat[shown.length];
      const last = shown.at(-1);
      if (next && last) shown.push([reach, last[1] + ((next[1] - last[1]) * (reach - last[0])) / (next[0] - last[0])]);
      pen.within(1 - part(t, 0.5, 0.8), () => pen.line(shown, 0.026), [0, -0.52]);
      for (const cross of count(5)) {
        const life = part(t, 0.3 + cross * 0.06, 0.8 + cross * 0.05);
        pen.within(swell(life), () => pen.plus([0, 0], 0.055), [(cross - 2) * 0.22, -0.5 - chance(cross) * 0.3 - life * 0.45]);
      }
    },
  },
  /** The crown, with a light for each of her three forms. */
  civilight: {
    color: "#3f66e8", light: "#dfe9ff",
    air: (pen, t) => pen.within(swell(t, 0.1, 0.72), () => {
      const drawn = settle(part(t, 0.05, 0.4));
      const crown: Spot[] = [[-0.3, 0], [-0.38, -0.3], [-0.16, -0.14], [0, -0.42], [0.16, -0.14], [0.38, -0.3], [0.3, 0]];
      pen.within(drawn * 0.85, () => pen.shape(crown, INK));
      pen.within(drawn, () => pen.line(crown, 0.024, true));
      for (const [gem, [x, y]] of [crown[1], crown[3], crown[5]].entries()) pen.star([x, y - 0.03], 0.13 * Math.sin(Math.PI * part(t, 0.3 + gem * 0.1, 0.75 + gem * 0.1)));
    }, [0, -1.02 - (1 - settle(part(t, 0, 0.4))) * 0.25]),
  },
  /** The air rushes past. */
  swiftstriker: {
    color: "#19b8d8", light: "#e6fdff",
    air: (pen, t) => {
      for (const gust of count(14)) {
        const life = part(t, chance(gust) * 0.45, 0.28 + chance(gust) * 0.55);
        const y = -0.06 - (gust / 13) * 1.08;
        const long = 0.25 + chance(gust + 4) * 0.35;
        const head = -0.75 + life * 1.5;
        pen.within(Math.sin(Math.PI * life), () => pen.line([[head - long, y], [head, y]], 0.014 + chance(gust + 2) * 0.012));
      }
    },
  },
  /** A compass turns on the floor until its needle has found the way. */
  pathfinder: {
    color: "#c98a3a", light: "#fff3dc",
    floor: (pen, t) => pen.within(swell(t, 0.1, 0.65), () => {
      const open = settle(part(t, 0, 0.3));
      pen.arc([0, 0], 0.68 * open, 0.026);
      for (const mark of count(8)) {
        const angle = (mark / 8) * TAU;
        const at = (reach: number): Spot => [Math.cos(angle) * reach * open, Math.sin(angle) * reach * open];
        pen.line([at(mark % 2 ? 0.58 : 0.5), at(0.68)], 0.02);
      }
      pen.within(1, () => {
        pen.shape([[0, -0.46 * open], [0.11, 0], [-0.11, 0]], pen.light);
        pen.shape([[0, 0.46 * open], [0.11, 0], [-0.11, 0]]);
      }, [0, 0], (1 - settle(part(t, 0.05, 0.6))) * 7);
    }),
  },
  /** An uprising: torches are lit all around. */
  movement: {
    color: "#f2331f", light: "#ffd9a8",
    air: (pen, t) => {
      for (const torch of count(5)) {
        const x = (torch - 2) * 0.27;
        const lit = part(t, 0.03 + Math.abs(torch - 2) * 0.09, 0.2 + Math.abs(torch - 2) * 0.09);
        const top = -0.86 - (torch % 2 ? 0 : 0.16);
        pen.within(1 - part(t, 0.62, 0.95), () => {
          pen.line([[x, top + 0.5], [x, top + 0.5 - 0.42 * settle(lit)]], 0.022, false, INK);
          if (lit < 1) return;
          const sway = Math.sin(t * 26 + torch * 2) * 0.05;
          /** A flame: round below, and drawn out to a tip that sways. */
          const flame = (wide: number, high: number): Spot[] => count(21).map((step) => {
            const turn = (step / 20) * TAU;
            const up = (1 - Math.cos(turn)) / 2;
            return [x + Math.sin(turn) * wide * (1 - up) ** 0.7 * 1.5 + sway * up * up, top + 0.07 - up * high];
          });
          pen.haze([x, top - 0.02], 0.24, "#ff7a2e");
          pen.shape(flame(0.095, 0.36));
          pen.shape(flame(0.05, 0.2), pen.light);
        });
      }
    },
  },
  /** The light goes out behind him, and one blade of it is left. */
  tenebrous: {
    color: "#c9a227", light: "#fff6cf",
    floor: (pen, t) => pen.within(swell(t, 0.12, 0.6) * 0.9, () => pen.haze([0, 0], 0.85, "#0d0b14")),
    air: (pen, t) => {
      pen.within(1 - part(t, 0.55, 0.9), () => {
        const drawn = settle(part(t, 0.05, 0.3));
        pen.arc([0, -0.66], 0.46, 0.026, -Math.PI / 2, -Math.PI / 2 + TAU * drawn);
      });
      pen.within(1 - part(t, 0.5, 0.85), () => pen.cut([0, -1.34], [0, 0.02], 0, 0.06, settle(part(t, 0.28, 0.42))));
    },
  },
  /** Something from the deep reaches up around the unit. */
  seaborn: {
    color: "#2f6fd6", light: "#c8f3ff",
    floor: (pen, t) => pen.within(swell(t, 0.15, 0.6) * 0.8, () => pen.haze([0, 0], 0.7, "#0c2350")),
    air: (pen, t) => {
      for (const arm of count(6)) {
        const side = arm % 2 ? 1 : -1;
        const root = 0.18 + Math.floor(arm / 2) * 0.17;
        const reach = settle(part(t, arm * 0.03, 0.4 + arm * 0.03)) * (1 - part(t, 0.68, 0.98));
        if (reach <= 0) continue;
        const long = (0.95 - Math.floor(arm / 2) * 0.2) * reach;
        /** Thick at the root, and curled outwards at its tip. */
        const along = (up: number, off: number): Spot => [side * (root + Math.sin(up * 3 + t * 5 + arm) * 0.07 * up + up ** 3 * 0.16) + off * (1 - up) * 0.055, -up * long + up ** 6 * 0.1];
        const edge = (off: number) => count(15).map((step) => along(step / 14, off));
        pen.shape([...edge(-1.5), ...edge(1.5).reverse()], pen.light);
        pen.shape([...edge(-1), ...edge(1).reverse()], "#17407f");
        for (const sucker of count(5)) pen.dot(along(0.12 + sucker * 0.17, side * -0.35), 0.02 * (1 - sucker * 0.14), pen.light);
      }
    },
  },
  /** Two links close around each other, and splinters of the crystal rise from where they meet. */
  command: {
    color: "#4fe08c", light: "#eafff0",
    floor: (pen, t) => {
      const apart = 0.62 - settle(part(t, 0, 0.32)) * 0.34;
      pen.within(swell(t, 0.1, 0.65), () => {
        for (const side of [-1, 1]) {
          const x = side * apart;
          pen.line([[x - 0.46, 0], [x, -0.46], [x + 0.46, 0], [x, 0.46]], 0.034, true);
        }
      });
    },
    air: (pen, t) => {
      for (const splinter of count(7)) {
        const life = part(t, 0.24 + chance(splinter) * 0.12, 0.7 + chance(splinter + 1) * 0.28);
        const [x, long] = [(splinter - 3) * 0.13, 0.13 + chance(splinter + 2) * 0.13];
        pen.within(swell(life, 0.15, 0.55), () => {
          pen.haze([0, 0], 0.13);
          pen.shape([[0, -long], [0.035, 0], [0, long * 0.5], [-0.035, 0]], pen.light);
        }, [x, -0.1 - settle(life) * (0.75 + chance(splinter + 3) * 0.45)], x * 0.7);
      }
    },
  },
  /** The lines of a board, and one stone after another. */
  boardmaster: {
    color: "#b98a4a", light: "#fff4df",
    floor: (pen, t) => pen.within(1 - part(t, 0.62, 0.95), () => {
      const drawn = settle(part(t, 0, 0.28));
      for (const line of count(5)) {
        const at = (line - 2) * 0.27;
        pen.line([[-0.68 * drawn, at], [0.68 * drawn, at]], 0.014);
        pen.line([[at, -0.68 * drawn], [at, 0.68 * drawn]], 0.014);
      }
      for (const [stone, [x, y]] of ([[-0.54, 0.27], [0.54, -0.27], [-0.27, 0.54], [0.27, 0.54], [0.54, 0.27]] as const).entries()) {
        const laid = part(t, 0.22 + stone * 0.07, 0.29 + stone * 0.07);
        pen.within(laid, () => {
          pen.dot([x, y], 0.125, stone % 2 ? "#f7f1e4" : INK);
          pen.dot([x - 0.04, y - 0.045], 0.025, stone % 2 ? "#ffffff" : "#77717f");
        }, [0, 0], 0, 1);
      }
    }),
  },
};

/** By what the trait does, which a new name does not change. */
export const signOf = ({ id, code }: { id: string; code?: string }): Sign => SIGNS[id] ?? SIGNS[code ?? ""] ?? PLAIN;

/** Draws one side of a sign at a unit's feet, `size` pixels to a tile and `age` seconds old. */
export function drawSign(context: CanvasRenderingContext2D, sign: Sign, side: "floor" | "air", at: { x: number; y: number }, size: number, age: number): void {
  const draw = sign[side];
  const t = age / SIGN;
  if (!draw || t < 0 || t >= 1) return;
  context.save();
  context.translate(at.x, at.y);
  context.scale(size, side === "floor" ? size * FLAT : size);
  draw(new Pen(context, sign.color, sign.light), t);
  context.restore();
}

/** The traits that are at a higher breakpoint than before, and which one. */
export const risen = (before: ReadonlyMap<string, number>, now: readonly { def: { id: string }; tier: number }[]): string[] =>
  now.filter(({ def, tier }) => tier > (before.get(def.id) ?? 0)).map(({ def }) => def.id);
