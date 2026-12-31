/**
 * A run for sprites that have no walking clip. The legs of a battle sprite follow a target at each
 * ankle, so moving the two targets takes steps, whichever way the unit faces. A sprite without them glides.
 */
const RUN = {
  /** Seconds for a step with each foot. */
  cycle: 0.36,
  /** In the sprite's own units, where an operator is about 400 tall. */
  stride: 48,
  lift: 34,
  /** How far apart the feet land, against how they stand. */
  gather: 0.35,
  dip: 12,
  lean: 6,
};

type Bone = { x: number; y: number; rotation: number; data: { name: string } };

/**
 * Moves the pose `amount` of the way, 0 to 1, into the run at `time`. Call it between applying the clip and
 * working out the bones, then call what it returns once drawn: a clip may not move these bones back itself.
 */
export function takeStep(skeleton: { bones: Bone[] }, time: number, amount: number): (() => void) | null {
  const find = (name: RegExp) => skeleton.bones.find((bone) => name.test(bone.data.name));
  const feet = [find(/^IK_[BF]_L_Leg$/), find(/^IK_[BF]_R_Leg$/)];
  const hip = find(/^[BF]_Hip$/);
  const [left, right] = feet;
  if (!left || !right || amount <= 0) return null;
  const before = [left, right, hip].flatMap((bone) => (bone ? [{ bone, x: bone.x, y: bone.y, rotation: bone.rotation }] : []));
  const middle = (left.x + right.x) / 2;
  const ground = Math.min(left.y, right.y);
  const phase = (time / RUN.cycle) * Math.PI * 2;
  for (const [bone, angle] of [[left, phase], [right, phase + Math.PI]] as const) {
    // Forward through the air, back along the ground, so one foot is always down.
    const x = middle + (bone.x - middle) * RUN.gather - Math.cos(angle) * RUN.stride;
    const y = ground + Math.max(0, Math.sin(angle)) * RUN.lift;
    bone.x += (x - bone.x) * amount;
    bone.y += (y - bone.y) * amount;
  }
  if (hip) {
    hip.y -= RUN.dip * amount;
    hip.rotation -= RUN.lean * amount;
  }
  return () => {
    for (const { bone, x, y, rotation } of before) Object.assign(bone, { x, y, rotation });
  };
}
