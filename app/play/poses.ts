// How heavy things move: they are thrown, hang and drop, hit the floor at full speed and shudder there. Nothing eases to
// a stop. Each move says where a piece is in relation to its place, for any time since it began. Seconds and tiles.

/** `wide` and `tall` stretch it from its foot, and `drop` does so from its top. */
export type Pose = { x: number; y: number; turn: number; wide: number; tall: number; drop: number; /** How far it is only a white shape. */ white: number };
export const REST: Pose = { x: 0, y: 0, turn: 0, wide: 1, tall: 1, drop: 1, white: 0 };

/** `hits` is when it strikes something. */
export type Move = { hits: number; pose: (age: number) => Partial<Pose> };

const TAU = Math.PI * 2;
/** Seconds that something which was hit is only white, and between two of its hard steps. */
export const WHITE = 0.045;
export const BEAT = 0.034;

/** The value for the step that a time falls in, and the last one from then on. */
export const stepped = (age: number, values: readonly number[], beat = BEAT): number => values[Math.min(values.length - 1, Math.max(0, Math.floor(age / beat)))];

/** Up and down again, as anything thrown does. */
const hop = (age: number, high: number, time: number): number => (age <= 0 || age >= time ? 0 : (4 * high * age * (time - age)) / time ** 2);

const flash = (age: number): number => (age < WHITE ? 1 : 0);

/** How something settles after it has hit. */
type Settling = (age: number) => Partial<Pose>;

/** Driven in, it stays where it is and quivers. */
export const stuck = (far = 0.1): Settling => (age) => ({ turn: far * Math.exp(-age * 8) * Math.sin(age * TAU * 21), white: flash(age) });

/** Metal bounces twice, turning a little each time. */
export const clank = (high = 0.1, tilt = 0.16): Settling => {
  const [first, second] = [0.15 + high * 0.5, 0.09];
  return (age) => ({
    y: hop(age, high, first) + hop(age - first, high * 0.22, second),
    turn: age < first ? tilt * Math.sin((age / first) * Math.PI) : age < first + second ? -tilt * 0.35 * Math.sin(((age - first) / second) * Math.PI) : 0,
    white: flash(age),
  });
};

/** Too heavy to bounce. It is pressed flat for a moment. */
export const thud: Settling = (age) => ({ tall: stepped(age, [0.86, 0.93, 1.03, 1]), wide: stepped(age, [1.1, 1.05, 0.98, 1]), white: flash(age) });

/** Down from above, faster and faster. */
export const fall = (high: number, time: number, settling: Settling): Move => ({
  hits: time,
  pose: (age) => (age < time ? { y: high * (1 - (age / time) ** 2), tall: 1.16, wide: 0.92 } : settling(age - time)),
});

/** Out of the floor in one blow, too far at first. */
export const punch: Move = { hits: 0, pose: (age) => ({ tall: stepped(age, [1.42, 1.18, 0.9, 1.05, 1]), wide: stepped(age, [0.72, 0.88, 1.1, 0.98, 1]), white: flash(age) }) };

/** Knocked out of shape on the spot. */
export const slam: Move = { hits: 0, pose: (age) => thud(age) };

/** Cloth that hangs from its top and snaps open. */
export const unfurl: Move = { hits: 0, pose: (age) => ({ drop: stepped(age, [0.3, 0.72, 1.16, 0.94, 1.05, 1]), turn: stepped(age, [0, 0.05, -0.07, 0.04, -0.02, 0]), white: flash(age) }) };

/** Thrown from somewhere else, `spins` times round. */
export const toss = (from: { x: number; y: number }, high: number, time: number, spins: number, settling: Settling = clank()): Move => ({
  hits: time,
  pose(age) {
    if (age >= time) return settling(age - time);
    const left = 1 - age / time;
    return { x: from.x * left, y: from.y * left + hop(age, high, time), turn: spins * TAU * left };
  },
});

/** Knocked up, it hangs for a moment and is then yanked down, as loot is into its slot. */
export const LEAP = { up: 0.11, hangs: 0.13, down: 0.12 };
export const leap = (from: { x: number; y: number }, high: number, settling: Settling = thud): Move => {
  const { up, hangs, down } = LEAP;
  const hits = up + hangs + down;
  return {
    hits,
    pose(age) {
      if (age >= hits) return settling(age - hits);
      const thrown = 1 - (1 - Math.min(1, age / up)) ** 3;
      const pulled = Math.max(0, (age - up - hangs) / down) ** 2.4;
      const near = 1 - pulled;
      return {
        x: from.x * (1 - thrown) * near,
        y: (from.y + (high - from.y) * thrown) * near,
        // It trembles while it hangs.
        turn: stepped(age % (BEAT * 4), [0.05, -0.04, 0.02, -0.05]) * near,
        white: flash(age),
      };
    },
  };
};

/** Shakes harder and harder for a time, then keeps dead still. */
export const shudder = (time: number): Move => ({
  hits: time,
  pose(age) {
    if (age >= time) return {};
    const hard = (age / time) ** 1.5;
    const beat = Math.floor(age / 0.025);
    return { x: Math.sin(beat * 12.9) * 0.03 * hard, turn: Math.sin(beat * 78.2) * 0.07 * hard };
  },
});

/** How the whole thing is knocked about after a blow, in tiles, for a blow of 1. It ends within a sixth of a second. */
export const jolted = (age: number): number => (age < 0 ? 0 : stepped(age, [0.055, -0.036, 0.022, -0.012, 0], 0.03));

/** What is restless kicks two or three times in a row and then waits, never for equally long. Zero is stillness. */
export function kicking(now: number, seed: number): { turn: number; y: number; kick: number } {
  const every = 1.9;
  const round = Math.floor(now / every);
  const chance = (salt: number) => {
    const value = Math.sin((round + seed * 17) * 127.1 + salt * 311.7) * 43758.5453;
    return value - Math.floor(value);
  };
  const age = now - round * every - chance(1) * 0.9;
  const kicks = 2 + Math.floor(chance(2) * 2);
  const beat = 0.13;
  const index = Math.floor(age / beat);
  if (age < 0 || index >= kicks) return { turn: 0, y: 0, kick: 0 };
  const side = (index + (chance(3) > 0.5 ? 1 : 0)) % 2 ? 1 : -1;
  const hard = 0.6 + chance(4 + index) * 0.6;
  const since = age - index * beat;
  return { turn: side * hard * stepped(since, [0.07, 0.035, -0.02, 0]), y: hop(since, 0.045 * hard, 0.1), kick: round * 10 + index + 1 };
}
