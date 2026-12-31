// Watches how well the computer keeps up, and says what to give up when it does not.

/** Frames that are judged together. */
const WINDOW = 45;
/** Frames further apart than this are a pause and not a pace, in milliseconds. */
const PAUSE = 250;
/** Slower than 50 frames a second is behind. */
const BEHIND = 20;
/** Work in a frame that a processor has no room for, and with which it has room again. */
const BUSY = 11;
const EASY = 6;
/** Shares of the full resolution. */
const STEPS = [1, 0.75, 0.5];
/** Judgements in a row that count as steady, which is about 20 seconds. */
const STEADY = 27;

const middle = (list: number[]) => [...list].sort((a, b) => a - b)[list.length >> 1];

export class Pace {
  /** The share of the full resolution to draw at. */
  get sharp(): number {
    return STEPS[this.step];
  }
  /** Whether the processor has too much to do. */
  heavy = false;

  private step = 0;
  /** The sharpest step still worth trying. */
  private best = 0;
  private intervals: number[] = [];
  private works: number[] = [];
  private slow = 0;
  private steady = 0;
  /** How long frames took before the last step down, until it is known whether that helped. */
  private before: number | null = null;
  /** Drawing less does not help here. */
  private settled = false;

  /** Takes the time since the last frame and the work done in it, in milliseconds. */
  note(interval: number, work: number): void {
    if (interval > PAUSE) return;
    this.intervals.push(interval);
    this.works.push(work);
    if (this.intervals.length < WINDOW) return;
    this.judge(middle(this.intervals), middle(this.works));
    this.intervals = [];
    this.works = [];
  }

  private judge(interval: number, work: number): void {
    if (work > BUSY) this.heavy = true;
    else if (work < EASY) this.heavy = false;
    if (this.settled) return;

    if (this.before !== null) {
      const helped = interval < this.before * 0.9;
      this.before = null;
      if (!helped) {
        this.step--;
        this.settled = true;
        return;
      }
    }
    // Long frames with little work in them mean that the graphics chip is what takes so long.
    if (interval > BEHIND && work < interval * 0.6) {
      this.steady = 0;
      if (++this.slow < 2 || this.step === STEPS.length - 1) return;
      this.slow = 0;
      this.before = interval;
      this.step++;
      // It was tried again and was too much again.
      if (this.retried === this.step - 1) this.best = this.step;
      return;
    }
    this.slow = 0;
    if (this.step <= this.best || ++this.steady < STEADY) return;
    this.steady = 0;
    this.step--;
    this.retried = this.step;
  }

  /** The step last gone back up to. */
  private retried: number | null = null;
}
