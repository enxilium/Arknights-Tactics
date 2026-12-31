// When things happen inside an animation. The set file holds each clip's length and
// hits, so fights can follow the animation without ever opening a sprite.

export type Clip = {
  name: string;
  /** Seconds, as drawn. */
  duration: number;
  hits: number[];
};
/** The clips a skill plays, in this order. */
export type SkillClips = {
  /** Once, as the skill begins. */
  open?: Clip;
  /** Repeats while the skill is held. */
  hold?: Clip;
  /** Once, and the skill strikes on its hits. */
  strike?: Clip;
  /** These replace the usual clips during a stance. */
  attack?: Clip;
  idle?: Clip;
};
/** One clip to play. `from` skips its beginning, in seconds as drawn. */
export type Step = { clip: string; at: number; from: number; rate: number; loop: boolean; /** Whether blows land during it. */ strikes?: true };

const LONGEST = { open: 1.2, lead: 0.5, blows: 1.7, tail: 0.35 };
/** The least time a strike takes. */
const SHORTEST = 0.7;
/** For skills without a clip of their own. */
export const PLAIN: Clip = { name: "", duration: 0.9, hits: [0.45] };

const firstHit = ({ hits, duration }: Clip) => hits[0] ?? Math.min(0.4, duration * 0.4);
const round = (value: number) => Math.round(value * 1000) / 1000;

/** How an opening fits: hurried a little, and cut short if it is still too long. */
export function openTiming(clip: Clip): { time: number; rate: number } {
  const rate = clip.duration > 0.4 ? Math.min(2, clip.duration / 0.4) : 1;
  return { time: round(Math.min(LONGEST.open, clip.duration / rate)), rate: round(rate) };
}

/** Exactly `count` hits: the clip's own, and more at a steady pace if it has too few. */
function hitsOf(clip: Clip, count: number): number[] {
  const hits = clip.hits.length ? clip.hits.slice(0, count) : [firstHit(clip)];
  while (hits.length < count) hits.push(hits.at(-1)! + 0.15);
  return hits;
}

/** How a strike fits. `beats` are the seconds from its start to each hit. */
export function strikeTiming(clip: Clip, count: number): { from: number; rate: number; beats: number[]; time: number } {
  const hits = hitsOf(clip, count);
  const [first] = hits;
  const last = hits.at(-1)!;
  const rate = Math.max(1, Math.min(2.5, (last - first) / LONGEST.blows));
  const lead = Math.min(LONGEST.lead, first / rate);
  const beats = hits.map((hit) => round(lead + (hit - first) / rate));
  const tail = Math.min(LONGEST.tail, Math.max(0, clip.duration - last) / rate);
  return { from: round(first - lead * rate), rate: round(rate), beats, time: round(Math.max(SHORTEST, beats.at(-1)! + tail)) };
}

/** How one attack of a stance fits a wind-up. Its other hits keep their spacing. */
export function attackTiming(clip: Clip, windup: number, count: number): { from: number; rate: number; beats: number[] } {
  const hits = hitsOf(clip, count);
  const [first] = hits;
  const rate = Math.min(2.5, Math.max(0.8, first / windup));
  return { from: round(Math.max(0, first - windup * rate)), rate: round(rate), beats: hits.map((hit) => round(windup + (hit - first) / rate)) };
}
