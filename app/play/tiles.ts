// The tiles of modules, cores and charged modules: a symbol on a glitching screen, blue for Mark I, purple for
// Mark II, gold for Mark III and dark for a core. Everything is drawn here, without pictures.
import { chargedWith, component, CORE, isCore, moduleOf, tierOf, type Item } from "../../lib/game/items.ts";

/** Tier 0 is the core. */
export type Face = { symbol: string; tier: 0 | 1 | 2 | 3; charged: boolean };

/** Null for emblems and for what traits lend, which have pictures. */
export function faceOf(parts: Item["parts"]): Face | null {
  if (isCore({ parts })) return { symbol: CORE, tier: 0, charged: false };
  const inside = chargedWith({ parts });
  if (inside) return { symbol: inside, tier: 1, charged: true };
  const tier = tierOf({ parts });
  return tier && { symbol: moduleOf({ parts })?.id ?? parts[0], tier, charged: false };
}

// ---- Symbols ----------------------------------------------------------------------

/**
 * One layer of a symbol, in a box of 100. It first clears `gap` around itself, which leaves thin cuts between
 * layers. With a gap of -1 it only cuts its own shape out. Then where it goes, its scale, degrees turned, and
 * whether it is mirrored.
 */
export type Layer = [path: string, gap?: number, x?: number, y?: number, scale?: number, turn?: number, mirrored?: 0 | 1];

/** A ring this wide, or a whole disc for 0. */
const ring = (radius: number, wide: number, x = 50, y = 50): string => {
  const circle = (r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
  return circle(radius) + (wide ? circle(radius - wide) : "");
};
/** A shape of this scale in the middle. */
const mid = (path: string, gap: number, scale: number, y = 0): Layer => [path, gap, 50 - 50 * scale, 50 - 50 * scale + y, scale];

const SWORD = "M66 9L87 8L87 30L54 63.5L65 76L63.5 77H40.5L20 56V32.5L32.5 43ZM20.5 67.5L30 76.5L13 93L12 76Z";
const FLAME = "M55 9L56 32.3L77 53V72L57 92L55.6 67.7L35 47V28.1ZM30 50.5L31.5 61.5L42 72V82.3L32 92L31.3 80.2L20.8 68V59.5Z";
const ONE_FLAME = "M46 6L47 32L72 56V74L48 96L47 72L24 50V28Z";
const HANDS = "M47 31H55V55.5H31V48H47Z";
const HEX = "M38.3 18H60.5L87 64.4L74.5 82.5H24L11.5 64.4Z";
const TRIANGLE = "M21.5 20H79.5L86.5 32L58.5 80.5H42.5L14.5 32Z";
const TRIANGLE_HOLE = "M31 32H71L51 68.5Z";
const STAR = "M49.5 15L60 26H74.7V41L85.5 51.6L74.7 62V77H60L49.5 88L39 77H24.3V62L13.5 51.6L24.3 41V26H39Z";
const STAR_HOLE = "M39 26.5V40.5H24.8L34.5 51.6L24.8 62.5H39V76.5L49.5 66.5L60 76.5V62.5H74.2L64.5 51.6L74.2 40.5H60V26.5L49.5 36.5Z";
const BOLT = "M41 16.5V48L75.4 16.5V49.5H93L59.3 84V52L25 84V50.5H7.5Z";
const CROSS = "M36.8 16.5H60V40H84V63H61L37.5 40V63H14V40H36.8ZM36.8 63.5H60V86.5H36.8Z";
const PLUS = "M37 14H63V37H86V63H63V86H37V63H14V37H37Z";
const BLAZE = "M50 0L53 26L86 54V76L62 100H38L14 76V52L33 32L36 48L44 40V14Z";
const CRACK = "M58 34L33 67H47L41 92L67 58H53Z";
const BIG_PLUS = "M30 6H70V30H94V70H70V94H30V70H6V30H30Z";
const CREST = "M50 2L92 18V52L50 98L8 52V18Z";
const SPREAD = "M50 0L64 14L50 28L36 14ZM86 36L100 50L86 64L72 50ZM14 36L28 50L14 64L0 50ZM50 72L64 86L50 100L36 86ZM15 12H31V28H15ZM69 12H85V28H69ZM15 72H31V88H15ZM69 72H85V88H69Z";
/** What armor and resistance give their Mark II, large enough to cut another shape out of. */
const BODY: Layer = [HEX, 0, -9, -12, 1.2];
const FACE: Layer = [TRIANGLE, 0, -11, -8, 1.22];

/** By module, Mark I and the core. */
export const SYMBOLS: Record<string, Layer[]> = {
  attack: [[SWORD]],
  arts: [[FLAME, 0, -3, -3, 1.07]],
  sp: [[ring(34.5, 8.5), 0, -9, -9, 1.18], [HANDS, 0, -9, -9, 1.18]],
  armor: [[HEX + ring(16, 6, 49, 53), 0, -9, -10, 1.2]],
  resist: [[TRIANGLE + TRIANGLE_HOLE, 0, -10, -8, 1.18]],
  crit: [[STAR + STAR_HOLE, 0, -9, -10.5, 1.19]],
  speed: [[BOLT]],
  health: [[CROSS, 0, -8, -10, 1.17]],
  "tempo-drive": [[ring(42, 9)], [SWORD, 6, 5, 3, 0.98]],
  "precision-lens": [[STAR + STAR_HOLE, 0, -9, -10.5, 1.19], [ONE_FLAME, 6, 21, 18, 0.62]],
  "blight-injector": [["M30 6H70V30H94V70H70V94H30V70H6V30H30Z"], [ONE_FLAME, -1, 20.7, 19, 0.61]],
  "bastion-frame": [[HEX, 0, -7, -9, 1.17], [TRIANGLE, -1, 17, 22, 0.62], [TRIANGLE, 0, 26.5, 30, 0.44]],
  "spine-plating": [[HEX + ring(16, 7, 49, 53), 0, 15, 18, 0.7], ["M50 4L60 24H40ZM4 88L14 66L27 86ZM96 88L86 66L73 86ZM8 42L31 32L20 51ZM92 42L69 32L80 51Z"]],
  "runaway-coil": [[BLAZE], [CRACK, -1]],
  "twin-blades": [[SWORD, 0, 0, 0, 1, 0, 1], [SWORD, 6]],
  "loop-capacitor": [[ring(44, 9)], ["M50 -4L70 10L50 24ZM50 104L30 90L50 76Z", 5], [ring(25, 0)], [HANDS, -1, 13, 13, 0.78]],
  "crown-furnace": [[ONE_FLAME, 0, -10, 18, 0.58, 0, 1], [ONE_FLAME, 0, -10, 18, 0.58], [ONE_FLAME, 5, 8.7, -6, 0.86], ["M12 80H88L78 97H22Z", 0]],
  "killing-edge": [["M50 0L64 14L50 28L36 14ZM86 36L100 50L86 64L72 50ZM14 36L28 50L14 64L0 50ZM50 72L64 86L50 100L36 86ZM15 12H31V28H15ZM69 72H85V88H69Z"], [SWORD, 6, 1, 0, 1]],
  "slow-burner": [[ring(43, 8)], [FLAME, 6, 7, 7, 0.86]],
  "null-mantle": [[TRIANGLE + TRIANGLE_HOLE, 0, -10, -6, 1.2], ["M50 28L64 28L50 54L36 28Z", 0], ["M22 76L34 96H66L78 76H66L60 86H40L34 76Z", 5]],
  "siege-breaker": [mid(SWORD, 0, 0.96), ["M6 34L36 4L44 12L14 42ZM22 6L30 -2L38 6L30 14ZM58 90L88 60L96 68L66 98ZM64 104L72 96L80 104L72 112Z", 5]],
  "blood-circuit": [[BLAZE], mid(SWORD, -1, 0.56, 13)],
  "phase-plate": [BODY, mid(SWORD, -1, 0.62, 1)],
  "siphon-guard": [[TRIANGLE + TRIANGLE_HOLE, 0, -14, -10, 1.28], mid(SWORD, 6, 0.8, -6)],
  "last-stand-rig": [[BIG_PLUS], mid(SWORD, -1, 0.74)],
  "cinder-rounds": [[BOLT, 0, 8, -14, 0.84], [BOLT, 6, 8, 28, 0.84]],
  "rupture-relay": [[ring(45, 8)], mid(BOLT, 6, 0.96)],
  "momentum-rig": [BODY, mid(CRACK, -1, 0.86, -8)],
  "split-barrel": [FACE, mid(CRACK, -1, 0.68, -20)],
  afterburner: [[BIG_PLUS], mid(CRACK, -1, 0.92, -11)],
  "armor-piercer": [[SPREAD], mid(BOLT, 6, 0.72)],
  "ablative-shell": [BODY, mid(ONE_FLAME, -1, 0.58, 1)],
  "ion-emitter": [FACE, mid(ONE_FLAME, -1, 0.5, -10)],
  "opening-guard": [BODY, [ring(23, 0, 50, 52), -1], mid(HANDS, 0, 0.95, 7)],
  "tide-relay": [[ring(47, 9)], mid(TRIANGLE, 0, 0.72, 3)],
  "lifeline-pump": [[ring(47, 9)], mid(PLUS, 0, 0.66)],
  "coin-toss": [[SPREAD], [ring(24, 0)], mid(HANDS, -1, 0.9, 5)],
  "slag-heart": [BODY, mid(PLUS, -1, 0.52, 2)],
  "impact-damper": [BODY, mid(STAR, -1, 0.58, 2), mid(STAR, 0, 0.26, 1)],
  "dampening-field": [FACE, mid(PLUS, -1, 0.46, -13)],
  "clear-signal": [[SPREAD], mid(TRIANGLE, 5, 0.6, 1)],
  "heavy-chassis": [[BIG_PLUS], mid(BIG_PLUS, -1, 0.7), mid(BIG_PLUS, 0, 0.42)],
  "breaker-arm": [[SPREAD], mid(BIG_PLUS, 5, 0.46)],
  skimmer: [mid(STAR, 0, 1.32, -2), mid(STAR, -1, 0.92, -1), mid(STAR, 0, 0.62, -1), ["M50 34L56 44L66 50L56 56L50 66L44 56L34 50L44 44Z", -1]],
  /** A module that is still to be drawn. */
  any: [["M25 8H75V54H59V64H42V39H59V23H42V35H25ZM42 74H59V91H42Z"]],
  [CORE]: [[ring(48, 7)], ["M43 -4H57V14H43ZM43 86H57V104H43ZM-4 43H14V57H-4ZM86 43H104V57H86Z", -1], mid(HEX, 0, 0.78, 0), ["M50 34L64 50L50 66L36 50Z", -1]],
  "deadeye-array": [[ring(40, 8)], ["M44 -2H56V26H44ZM44 74H56V100H44ZM-2 44H26V56H-2ZM74 44H102V56H74Z", 5], mid(STAR, 0, 0.42, -1), ["M50 43L57 50L50 57L43 50Z", -1]],
  "binary-engine": [["M45 -4V104L10 70V30Z"], ["M55 -4V104L90 70V30Z"], mid(BOLT, 6, 0.74)],
  "hunger-engine": [["M4 2H96V30L82 56L68 32L50 52L32 32L18 56L4 30Z"], ["M8 98H92V80L76 60L64 78L50 66L36 78L24 60L8 80Z"]],
  "blitz-harness": [["M50 -6L94 34V56L50 18L6 56V34Z"], ["M50 28L94 68V90L50 52L6 90V68Z", 0], ["M50 62L64 76V92L50 106L36 92V76Z", 4]],
  "undying-oath": [[ring(47, 7)], ["M50 -6L61 8V38H84V53H61V88L50 104L39 88V53H16V38H39V8Z", 6]],
  "guillotine-frame": [["M4 -2H20V94H4ZM80 -2H96V94H80ZM20 -2H80V11H20Z"], ["M26 18H74V42L26 67Z"], ["M26 76H74V94H26Z"]],
  "aegis-broadcast": [[CREST, 0, -6, -5, 1.12], mid(CREST, -1, 0.88), mid(CREST, 0, 0.68), mid(ONE_FLAME, -1, 0.4, -2)],
  "prism-cannon": [["M50 -4L92 64H8ZM50 18L28 52H72Z"], ["M50 28L64 48H36Z", 0], ["M18 72H34L14 104H-4ZM42 72H58V104H42ZM66 72H82L104 104H86Z"]],
  "plague-vector": [[ONE_FLAME, 0, 18, -15, 0.67], [ONE_FLAME, 0, 18, -15, 0.67, 120], [ONE_FLAME, 0, 18, -15, 0.67, 240], [ring(17, 0), 5], [ring(8, 0), -1]],
  "ghost-signal": [["M50 -4L92 26V72L74 102L62 84H38L26 102L8 72V26Z"], ["M20 42L44 54V66L24 60ZM80 42L56 54V66L76 60Z", -1]],
  "command-relay": [mid(STAR, 0, 0.78, -21), mid(STAR_HOLE, -1, 0.78, -21), ["M4 52L50 80L96 52V70L50 98L4 70Z", 4], ["M4 4L16 -2V44L4 38ZM96 4L84 -2V44L96 38Z"]],
  "final-aria": [["M14 30L30 4L36 16L24 38ZM86 30L70 4L64 16L76 38Z"], [ONE_FLAME, 5, -19, 8, 0.8], [ONE_FLAME, 5, -19, 8, 0.8, 0, 1], ["M50 -4L61 10V64L50 80L39 64V10Z", 5], ["M50 82L59 91L50 100L41 91Z", 0]],
  "citadel-protocol": [["M50 2L92 18V52L50 98L8 52V18Z"], ["M50 14L81 26V48L50 82L19 48V26Z", -1], [HEX, 0, 24, 22, 0.52], [TRIANGLE + TRIANGLE_HOLE, -1, 36.5, 36, 0.27]],
  "meltdown-reactor": [[ring(50, 8)], ["M42 -4H58V14H42ZM42 86H58V104H42ZM-4 42H14V58H-4ZM86 42H104V58H86Z", -1], [BLAZE, 0, 16, 15, 0.68], [CRACK, -1, 14, 12, 0.72]],
};

// ---- Painting ---------------------------------------------------------------------

type Tones = { deep: string; mid: string; low: string; line: string; pale: string; left: string; right: string };
/** Three tones of the screen from top to bottom, its lines, the foot of the symbol, and the symbol's ghosts. */
const TIER: Record<Face["tier"], Tones> = {
  0: { deep: "#0d0f13", mid: "#343a45", low: "#ff9d1f", line: "#ffd27a", pale: "#ffe2a6", left: "#ff1f3d", right: "#1c6fd6" },
  1: { deep: "#030c26", mid: "#0a3cb0", low: "#2fb0ff", line: "#7fdcff", pale: "#c4efff", left: "#ff2f6a", right: "#1330ff" },
  2: { deep: "#10032b", mid: "#5a14c4", low: "#d25bff", line: "#e3b0ff", pale: "#ecd2ff", left: "#ff2f7a", right: "#2f3bff" },
  3: { deep: "#1c0700", mid: "#a84400", low: "#ffb41f", line: "#ffe08a", pale: "#fff0bd", left: "#ff1f3d", right: "#0b5fb0" },
};
const SHEEN = ["#ff5a7a00", "#ff5a7a", "#ff9a60", "#ffc890", "#d08aff", "#c07aff00"];
/** How strong the ghosts, the grain, the specks on the symbol and the lines of the screen are. */
const GHOST = 0.022;
const GRAIN = 0.3;
const SPECKS = 0.38;
const SCAN = 0.34;
/** How much of a tile its symbol takes. */
const ROOM = 0.84;
/** Milliseconds from one frame to the next. */
const FRAME = 80;
/** From this width on, one to three marks at the foot show the tier. */
const MARKED = 40;
/** How many tiles of one size are kept. */
const KEPT = 160;

/** The light an item gives off on its way. */
export function glowOf(parts: Item["parts"]): string {
  const face = faceOf(parts);
  return face ? TIER[face.charged ? 3 : face.tier].low : component(parts[0]).hue;
}

type Layers = { ground: HTMLCanvasElement; left: HTMLCanvasElement; right: HTMLCanvasElement; symbol: HTMLCanvasElement; dirt: HTMLCanvasElement };

const sheet = (size: number): [HTMLCanvasElement, CanvasRenderingContext2D] => {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  return [canvas, canvas.getContext("2d")!];
};

function drawSymbol(id: string, size: number): HTMLCanvasElement {
  const [canvas, context] = sheet(size);
  const unit = (size * ROOM) / 100;
  const edge = (size * (1 - ROOM)) / 2;
  for (const [path, gap = 0, x = 0, y = 0, scale = 1, turn = 0, mirrored = 0] of SYMBOLS[id]) {
    context.setTransform(unit, 0, 0, unit, edge, edge);
    context.translate(50, 50);
    context.rotate((turn * Math.PI) / 180);
    context.scale(mirrored ? -1 : 1, 1);
    context.translate(x - 50, y - 50);
    context.scale(scale, scale);
    const shape = new Path2D(path);
    if (gap) {
      context.globalCompositeOperation = "destination-out";
      context.fill(shape, gap < 0 ? "evenodd" : "nonzero");
      if (gap > 0) {
        context.lineWidth = (2 * gap) / scale;
        context.miterLimit = 3;
        context.stroke(shape);
      }
    }
    if (gap < 0) continue;
    context.globalCompositeOperation = "source-over";
    context.fillStyle = "#ffffff";
    context.fill(shape, "evenodd");
  }
  return canvas;
}

function tinted(symbol: HTMLCanvasElement, top: string, foot = top): HTMLCanvasElement {
  const [canvas, context] = sheet(symbol.width);
  context.drawImage(symbol, 0, 0);
  context.globalCompositeOperation = "source-in";
  const fill = context.createLinearGradient(0, 0, 0, symbol.width);
  fill.addColorStop(0, top);
  fill.addColorStop(1, foot);
  context.fillStyle = fill;
  context.fillRect(0, 0, symbol.width, symbol.width);
  return canvas;
}

function drawGround(size: number, { deep, mid: middle, low, line }: Tones): HTMLCanvasElement {
  const [canvas, context] = sheet(size);
  const screen = context.createLinearGradient(0, 0, 0, size);
  screen.addColorStop(0, deep);
  screen.addColorStop(0.62, middle);
  screen.addColorStop(1, low);
  context.fillStyle = screen;
  context.fillRect(0, 0, size, size);
  const thin = Math.max(1, size * 0.012);
  context.fillStyle = line;
  context.shadowColor = low;
  context.shadowBlur = size * 0.05;
  for (const [x, y, wide, tall, alpha] of [[0.1, 0, 0, 1, 0.55], [0, 0.23, 1, 0, 0.32], [0.9, 0, 0, 0.24, 0.4], [0.9, 0.6, 0, 0.4, 0.55], [0.9, 0.85, 0.1, 0, 0.5]]) {
    context.globalAlpha = alpha;
    context.fillRect(Math.round(x * size), Math.round(y * size), wide * size || thin, tall * size || thin);
  }
  return canvas;
}

/** Everything that does not move, once for each size. */
const made = new Map<string, Layers>();
function layersOf({ symbol, tier }: Face, size: number): Layers {
  const key = `${symbol} ${size}`;
  const known = made.get(key);
  if (known) return known;
  const tones = TIER[tier];
  const shape = drawSymbol(symbol, size);
  const layers = {
    ground: drawGround(size, tones), left: tinted(shape, tones.left), right: tinted(shape, tones.right),
    symbol: tinted(shape, "#ffffff", tones.pale), dirt: tinted(shape, tones.mid),
  };
  if (made.size >= KEPT) made.delete(made.keys().next().value!);
  made.set(key, layers);
  return layers;
}

/** Four frames of television snow, which every tile uses. */
let snow: HTMLCanvasElement[] | null = null;
const snowfall = () =>
  (snow ??= [0, 1, 2, 3].map(() => {
    const [canvas, context] = sheet(128);
    const grain = context.createImageData(128, 128);
    for (let at = 0; at < grain.data.length; at += 4) {
      grain.data.fill(255, at, at + 3);
      grain.data[at + 3] = Math.random() ** 3 * 255;
    }
    context.putImageData(grain, 0, 0);
    return canvas;
  }));

let scratch: ReturnType<typeof sheet> | null = null;

/** Fills a square canvas. Without a frame the tile stands still. `wide` is its width on the screen, if that is not `size`. */
export function paintFace(context: CanvasRenderingContext2D, face: Face, size: number, frame: number | null, wide = size): void {
  const tones = TIER[face.tier];
  const { ground, left, right, symbol, dirt } = layersOf(face, size);
  const now = frame ?? 0;
  const time = now * FRAME;
  const gold = face.tier === 3;
  context.globalCompositeOperation = "source-over";
  context.globalAlpha = 1;
  context.drawImage(ground, 0, 0);

  const grain = snowfall()[now % 4];
  const [driftX, driftY] = [(now * 29) % 40, (now * 17) % 40];
  const room = Math.max(128, size * 0.9) + 80;
  const step = Math.max(1, Math.round(size / 64));
  context.fillStyle = tones.deep;
  context.globalAlpha = SCAN * (gold ? 0.7 : 1);
  for (let y = 0; y < size; y += step * 2) context.fillRect(0, y, size, step);
  context.globalCompositeOperation = "overlay";
  context.globalAlpha = GRAIN;
  context.drawImage(grain, -driftX, -driftY, room, room);
  if (gold) {
    // Light of all colours passes over it. On one that stands still, it stays in the middle.
    const at = (frame === null ? 0.5 : ((time / 4200) % 1.6) - 0.3) * size * 1.6;
    const sheen = context.createLinearGradient(at - size * 0.5, 0, at, size * 0.5);
    SHEEN.forEach((color, index) => sheen.addColorStop(index / (SHEEN.length - 1), color));
    context.globalCompositeOperation = "color-dodge";
    context.globalAlpha = 0.38;
    context.fillStyle = sheen;
    context.fillRect(0, 0, size, size);
  }

  const shift = Math.max(1, GHOST * size);
  context.globalCompositeOperation = "source-over";
  context.globalAlpha = 0.95;
  context.drawImage(left, -shift, 0);
  context.drawImage(right, shift, 0);
  context.globalAlpha = 1;
  context.drawImage(symbol, 0, 0);
  if (size >= MARKED) {
    // Snow on the symbol itself, cut out of a copy.
    if (scratch?.[0].width !== size) scratch = sheet(size);
    const [copy, on] = scratch;
    on.globalCompositeOperation = "copy";
    on.drawImage(dirt, 0, 0);
    on.globalCompositeOperation = "destination-in";
    on.drawImage(grain, -driftY, -driftX, room, room);
    context.globalAlpha = SPECKS;
    context.drawImage(copy, 0, 0);
    context.globalAlpha = 1;
  }
  if (frame !== null) {
    // A soft band rolls down, as on an old screen. Now and then a strip slips sideways.
    const at = (((time / 3400) % 1.5) - 0.25) * size;
    const band = context.createLinearGradient(0, at - size * 0.12, 0, at + size * 0.12);
    band.addColorStop(0, "#ffffff00");
    band.addColorStop(0.5, "#ffffff38");
    band.addColorStop(1, "#ffffff00");
    context.fillStyle = band;
    context.fillRect(0, 0, size, size);
    if (now % 38 < 2)
      for (const [index, side] of [1, -1].entries()) {
        const y = Math.floor((((now * 47 + index * 39) % 100) / 100) * size * 0.8);
        const tall = Math.ceil(size * 0.07);
        context.drawImage(context.canvas, 0, y, size, tall, Math.round(size * 0.05) * side, y, size, tall);
      }
  }

  const line = Math.max(1, Math.round(size * 0.016));
  if (face.charged) {
    // The gold of the core holds the blue of the module.
    const frameWide = Math.max(2, Math.round(size / 16));
    context.strokeStyle = TIER[3].low;
    context.lineWidth = frameWide;
    context.strokeRect(frameWide / 2, frameWide / 2, size - frameWide, size - frameWide);
  } else {
    context.strokeStyle = tones.line;
    context.globalAlpha = 0.75;
    context.lineWidth = line;
    context.strokeRect(line / 2, line / 2, size - line, size - line);
    context.globalAlpha = 1;
  }
  if (wide < MARKED || !face.tier) return;
  const [long, tall, gap] = [size * 0.1, Math.max(2, Math.round(size * 0.035)), size * 0.035];
  const whole = face.tier * long + (face.tier - 1) * gap;
  context.fillStyle = tones.deep;
  context.fillRect(size / 2 - whole / 2 - gap, size - tall - line, whole + 2 * gap, tall + line);
  context.fillStyle = "#ffffff";
  for (let index = 0; index < face.tier; index++)
    context.fillRect(Math.round(size / 2 - whole / 2 + index * (long + gap)), size - tall, Math.round(long), tall);
}

// ---- On the page --------------------------------------------------------------------

type Shown = { face: Face; offset: number; seen: boolean };
const shown = new Map<HTMLCanvasElement, Shown>();
let clock: ReturnType<typeof setInterval> | undefined;
let frame = 0;
let calm: MediaQueryList | null = null;
let watcher: IntersectionObserver | null = null;
let ruler: ResizeObserver | null = null;

function repaint(canvas: HTMLCanvasElement, { face, offset }: Shown): void {
  const wide = canvas.clientWidth;
  if (!wide) return;
  const size = Math.round(wide * Math.min(3, window.devicePixelRatio || 1));
  if (canvas.width !== size) canvas.width = canvas.height = size;
  paintFace(canvas.getContext("2d")!, face, size, calm?.matches ? null : frame + offset, wide);
}

/** Runs only while a tile is in view that may move. */
function wind(): void {
  const wanted = !document.hidden && !calm?.matches && [...shown.values()].some(({ seen }) => seen);
  if (wanted === (clock !== undefined)) return;
  clearInterval(clock);
  clock = wanted
    ? setInterval(() => {
        frame++;
        for (const [canvas, one] of shown) if (one.seen) repaint(canvas, one);
      }, FRAME)
    : undefined;
}

/** Keeps a tile painted for as long as it is on the page. Returns how to stop. */
export function showFace(canvas: HTMLCanvasElement, face: Face): () => void {
  if (!watcher) {
    calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    calm.addEventListener("change", () => {
      for (const [one, state] of shown) repaint(one, state);
      wind();
    });
    document.addEventListener("visibilitychange", wind);
    watcher = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        const one = shown.get(target as HTMLCanvasElement);
        if (one) one.seen = isIntersecting;
      }
      wind();
    });
    ruler = new ResizeObserver((entries) => {
      for (const { target } of entries) {
        const one = shown.get(target as HTMLCanvasElement);
        if (one) repaint(target as HTMLCanvasElement, one);
      }
    });
  }
  // Each starts at a place of its own, so that they do not all flicker together.
  const one: Shown = { face, offset: Math.floor(Math.random() * 1000), seen: false };
  shown.set(canvas, one);
  repaint(canvas, one);
  watcher.observe(canvas);
  ruler!.observe(canvas);
  return () => {
    shown.delete(canvas);
    watcher!.unobserve(canvas);
    ruler!.unobserve(canvas);
    wind();
  };
}
