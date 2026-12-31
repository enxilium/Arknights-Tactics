// A unit stars up: its copies stream into it, and then it is struck by light in the metal of its new stars.
import { METAL } from "./palette";
import type { Point } from "./sparks";

/** Seconds from the copies' leaving until they strike, and from then until the last of it is gone, by the new star. */
export const GATHER = 0.24;
const LAST: Record<number, number> = { 2: 1.05, 3: 1.5 };
/** How long the unit stays a white shape, and how long it takes to settle after it has swelled. */
const WHITE = { whole: 0.06, fades: 0.26 };
const SWELL = { time: 0.42, more: 0.24 };

export const lastOf = (star: number): number => LAST[star] ?? LAST[2];

/** How white the unit is, from 0 to 1. `age` counts from the strike, also below. */
export const whiteness = (age: number): number => (age < 0 ? 0 : 1 - Math.min(1, Math.max(0, age - WHITE.whole) / WHITE.fades));

/** How much larger than usual the unit is. It springs back past its size once. */
export function swelling(age: number, star: number): number {
  const part = age / SWELL.time;
  if (part < 0 || part >= 1) return 1;
  return 1 + SWELL.more * (star > 2 ? 1.35 : 1) * (1 - part) ** 2 * Math.cos(part * Math.PI * 1.5);
}

/** Rings on the floor, knocked outwards. `size` is a tile there, and `flat` how much the floor is seen from the side. */
export function drawRings(context: CanvasRenderingContext2D, { x, y }: Point, size: number, flat: number, star: number, age: number): void {
  const [light] = METAL[star];
  context.save();
  context.translate(x, y);
  context.scale(1, flat);
  context.globalCompositeOperation = "lighter";
  const glowing = Math.max(0, 1 - age / (lastOf(star) * 0.8));
  const pool = context.createRadialGradient(0, 0, 0, 0, 0, size * 0.85);
  pool.addColorStop(0, light);
  pool.addColorStop(1, `${light}00`);
  context.globalAlpha = 0.6 * glowing;
  context.fillStyle = pool;
  context.fillRect(-size, -size, size * 2, size * 2);
  context.strokeStyle = light;
  for (let ring = 0; ring < star - 1; ring++) {
    const part = (age - ring * 0.13) / 0.5;
    if (part <= 0 || part >= 1) continue;
    context.globalAlpha = 1 - part;
    context.lineWidth = size * 0.11 * (1 - part);
    context.beginPath();
    context.arc(0, 0, size * (0.3 + (0.62 + 0.2 * ring) * (1 - (1 - part) ** 3)), 0, Math.PI * 2);
    context.stroke();
  }
  context.restore();
}

/** Light that shoots up from the floor round the unit and thins out. It is see-through, so the unit stays in sight. */
export function drawPillar(context: CanvasRenderingContext2D, { x, y }: Point, size: number, star: number, age: number): void {
  const time = star > 2 ? 0.75 : 0.45;
  if (age >= time) return;
  const [light] = METAL[star];
  const up = Math.min(1, age / 0.06);
  const thin = (1 - age / time) ** 1.6;
  const [high, half] = [size * (star > 2 ? 3.4 : 2.2) * up, size * (star > 2 ? 0.46 : 0.38) * (0.25 + 0.75 * thin)];
  const blade = context.createLinearGradient(0, y, 0, y - high);
  blade.addColorStop(0, light);
  blade.addColorStop(0.45, `${light}90`);
  blade.addColorStop(1, `${light}00`);
  context.save();
  context.globalCompositeOperation = "lighter";
  context.fillStyle = blade;
  for (const [share, alpha] of [[1, 0.45], [0.45, 0.4]] as const) {
    context.globalAlpha = alpha * thin;
    context.beginPath();
    context.moveTo(x - half * share, y);
    context.lineTo(x - half * share * 0.7, y - high);
    context.lineTo(x + half * share * 0.7, y - high);
    context.lineTo(x + half * share, y);
    context.ellipse(x, y, half * share, half * share * 0.4, 0, 0, Math.PI);
    context.fill();
  }
  context.restore();
}

function starPath(context: CanvasRenderingContext2D, reach: number): void {
  context.beginPath();
  for (let point = 0; point < 10; point++) {
    const [far, angle] = [point % 2 ? reach * 0.44 : reach, (point * Math.PI) / 5];
    context.lineTo(Math.sin(angle) * far, -Math.cos(angle) * far);
  }
  context.closePath();
}

/** The new stars, stamped over the unit's head one after another. They stay a moment and then sink into its emblem. */
export function drawStars(context: CanvasRenderingContext2D, { x, y }: Point, size: number, star: number, age: number): void {
  const [light, shade] = METAL[star];
  const reach = size * (star > 2 ? 0.21 : 0.18);
  const leaving = Math.max(0, (age - (lastOf(star) - 0.2)) / 0.2);
  if (leaving >= 1) return;
  for (let index = 0; index < star; index++) {
    const since = age - 0.05 - index * 0.08;
    if (since < 0) continue;
    // Each comes in large and is stamped down.
    const stamped = Math.min(1, since / 0.1);
    const across = index - (star - 1) / 2;
    context.save();
    context.translate(x + across * reach * 2.05 * (1 - leaving), y - reach * (1.5 - Math.abs(across) * 0.35) + leaving * reach * 1.6);
    const scale = (1 + 1.5 * (1 - stamped) ** 2) * (1 - 0.7 * leaving);
    context.scale(scale, scale);
    context.rotate(across * 0.16);
    context.globalAlpha = Math.min(1, since / 0.04) * (1 - leaving);
    starPath(context, reach);
    context.lineJoin = "round";
    context.lineWidth = reach * 0.42;
    context.strokeStyle = "#0d0f12";
    context.stroke();
    const metal = context.createLinearGradient(0, -reach, 0, reach);
    metal.addColorStop(0, "#ffffff");
    metal.addColorStop(0.5, light);
    metal.addColorStop(1, shade);
    context.fillStyle = metal;
    context.fill();
    // White hot as it lands.
    context.globalAlpha *= Math.max(0, 1 - since / 0.22);
    context.fillStyle = "#ffffff";
    context.fill();
    context.restore();
  }
}
