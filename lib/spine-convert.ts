type Json = Record<string, unknown>;

/**
 * Turns decoded Spine 3.5 or 3.6 data into the 3.8 JSON layout, in place, so a
 * single runtime can draw every sprite. Three things differ: skins become a
 * list, curve control points become four fields, and a linear curve must be
 * left out, because 3.8 reads the word "linear" as a number and gets NaN.
 */
export function toSpine38(data: Json): Json {
  data.skeleton = { ...(data.skeleton as Json), spine: "3.8.99" };
  const skins = data.skins;
  if (skins && !Array.isArray(skins))
    data.skins = Object.entries(skins).map(([name, attachments]) => ({ name, attachments }));
  fixCurves(data.animations);
  return data;
}

function fixCurves(value: unknown): void {
  if (!value || typeof value !== "object" || ArrayBuffer.isView(value)) return;
  if (Array.isArray(value)) {
    if (typeof value[0] === "object") value.forEach(fixCurves);
    return;
  }
  const frame = value as Json;
  if (frame.curve === "linear") delete frame.curve;
  else if (Array.isArray(frame.curve)) [frame.curve, frame.c2, frame.c3, frame.c4] = frame.curve;
  for (const child of Object.values(frame)) fixCurves(child);
}

/** A few sprites name their only skin instead of marking it as the default. */
export function skinToWear<Skin>(data: { defaultSkin: Skin | null; skins: Skin[] }): Skin | null {
  return data.defaultSkin ?? data.skins[0] ?? null;
}

/** `hidden` clips take the unit off screen, leaving room for an effect. */
export type ClipInfo = { name: string; duration: number; hits: number[]; hidden?: boolean };
export type ClipSet = {
  idle: string | null;
  move: string | null;
  attack: string | null;
  skill: string | null;
  die: string | null;
  /** How it arrives on the board. The game's enemies have none. */
  deploy: string | null;
};

const first = (names: string[], patterns: RegExp[]): string | null => {
  for (const pattern of patterns) {
    const found = names.find((name) => pattern.test(name));
    if (found) return found;
  }
  return null;
};

/**
 * Some rigs make one bone copy another and add a little scale. The runtime adds
 * the same amount however small the sprite is drawn, so at board size that part
 * grows many times over. This shrinks the amount along with the sprite.
 */
/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
export function fitCopiedScale(spine: any): void {
  const copy = spine.TransformConstraint.prototype;
  for (const method of ["applyAbsoluteWorld", "applyRelativeWorld"]) {
    const plain = copy[method];
    copy[method] = function () {
      const { data, target } = this;
      const { offsetScaleX, offsetScaleY } = data;
      const size = Math.abs(target.skeleton.scaleY);
      data.offsetScaleX = offsetScaleX * size;
      data.offsetScaleY = offsetScaleY * size;
      plain.call(this);
      data.offsetScaleX = offsetScaleX;
      data.offsetScaleY = offsetScaleY;
    };
  }
}

/** Whether a unit is off screen halfway through a clip. */
/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
export function hidesUnit(spine: any, data: any, name: string, duration: number): boolean {
  const skeleton = new spine.Skeleton(data);
  skeleton.setSkin(skinToWear(data));
  skeleton.setToSetupPose();
  const state = new spine.AnimationState(new spine.AnimationStateData(data));
  state.setAnimation(0, name, false).trackTime = duration / 2;
  state.apply(skeleton);
  const shown = skeleton.slots.filter((slot: { getAttachment(): unknown }) => slot.getAttachment());
  return shown.length <= 3;
}

/** How far a hidden part must sit from its place to count as parked, in skeleton units. */
const PARKED = 100;
/** How far a part may swing outside the way between two poses. A unit is about 420 tall. */
const SWING = 240;

/** A clip at one moment, in seconds. */
export type Moment = { name: string; time: number };

/**
 * Whether one clip can blend into another over `mix` seconds. Two things spoil a blend.
 * Some rigs hold two copies of the body and keep the one not in use far off to the side,
 * so a clip that swaps them would show the new one sliding in. And between poses that are
 * far apart, a weapon can whip round the wrong way. Such clips look better cut.
 */
/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
export function canBlend(spine: any, data: any, from: Moment, to: Moment, mix: number): boolean {
  const skeleton = new spine.Skeleton(data);
  const skin = skinToWear(data);
  if (skin) skeleton.setSkin(skin);
  /** The corners of each part on show. */
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
  const parts = (state: any): (Float32Array | null)[] => {
    state.apply(skeleton);
    skeleton.updateWorldTransform();
    /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
    return skeleton.slots.map((slot: any) => {
      const part = slot.getAttachment();
      if (!part || slot.color.a <= 0.1) return null;
      const mesh = part.worldVerticesLength;
      if (!mesh && !part.offset) return null;
      const corners = new Float32Array(mesh || 8);
      if (mesh) part.computeWorldVertices(slot, 0, mesh, corners, 0, 2);
      else part.computeWorldVertices(slot.bone, corners, 0, 2);
      return corners;
    });
  };
  const alone = ({ name, time }: Moment) => {
    skeleton.setToSetupPose();
    const state = new spine.AnimationState(new spine.AnimationStateData(data));
    state.setAnimation(0, name, false).trackTime = time;
    return parts(state);
  };
  const states = new spine.AnimationStateData(data);
  states.defaultMix = mix;
  const start = alone(from);
  for (const share of [0.25, 0.5, 0.75]) {
    const goal = alone({ name: to.name, time: to.time + share * mix });
    skeleton.setToSetupPose();
    const state = new spine.AnimationState(states);
    state.setAnimation(0, from.name, false).trackTime = from.time;
    state.apply(skeleton);
    state.setAnimation(0, to.name, false).trackTime = to.time;
    state.apply(skeleton);
    state.update(share * mix);
    let [shown, parked] = [0, 0];
    for (const [index, now] of parts(state).entries()) {
      const [was, end] = [start[index], goal[index]];
      if (!now || !end || end.length !== now.length) continue;
      shown++;
      if (!was) {
        if (furthest(now, end, end) > PARKED) parked++;
      } else if (was.length === now.length && furthest(now, was, end) > SWING) return false;
    }
    if (parked > shown / 4) return false;
  }
  return true;
}

/** How far the corners of a part get from the straight way between two places. */
function furthest(now: Float32Array, from: Float32Array, to: Float32Array): number {
  let most = 0;
  for (let index = 0; index < now.length; index += 2) {
    const [x, y] = [to[index] - from[index], to[index + 1] - from[index + 1]];
    const [aside, up] = [now[index] - from[index], now[index + 1] - from[index + 1]];
    const length = x * x + y * y;
    const along = length ? Math.max(0, Math.min(1, (aside * x + up * y) / length)) : 0;
    most = Math.max(most, Math.hypot(aside - along * x, up - along * y));
  }
  return most;
}

/** Finds the clips a unit needs. Names vary by operator, so this goes by pattern, unless told the attack. */
export function chooseClips(clips: ClipInfo[], wanted?: string): ClipSet {
  let names = clips.map((clip) => clip.name);
  // Some units keep a second form whose clips share a prefix. Use the form that can attack.
  if (names.includes("2_Attack") && !names.includes("Attack"))
    names = names.filter((name) => name.startsWith("2_"));
  // Bosses letter theirs, and begin in the first. One that comes back has no clip for falling in it, but slumps first.
  const bosses = names.includes("A_Attack") && !names.includes("Attack");
  const slump = bosses ? names.find((name) => name === "Revive_Begin") : undefined;
  if (bosses) names = names.filter((name) => name.startsWith("A_"));
  const hits = new Set(clips.filter((clip) => clip.hits.length).map((clip) => clip.name));
  const form = "^(?:2_|A_)?";
  const at = (body: string) => new RegExp(`${form}${body}$`);
  const attack =
    names.find((name) => name === wanted) ??
    first(names, [at("Attack"), at("Attack_Loop"), at("Attack_?1"), at("Attack_A"), at("Attack_1_A"), at("Combat")]) ??
    first(names.filter((name) => hits.has(name) && !/Down|End/.test(name)), [/^Skill/]) ??
    first(names, [at("Skill")]);
  const hidden = new Set(clips.filter((clip) => clip.hidden).map((clip) => clip.name));
  const skill = first(
    names.filter((name) => !hidden.has(name) && !/Down|Begin|End|Idle|Start|Awake|Sleep|Change|Cambat|Combat/.test(name)),
    [/^(?:2_)?Skill.*3.*(?:Attack|Loop)/, /^(?:2_)?Skill.*3/, /^(?:2_)?Skill.*2/, /^(?:2_)?Skill/],
  );
  return {
    idle: first(names, [at("Idle"), at("Idle_?1"), at("Relax"), at("Default")]),
    move: first(names, [at("Move"), at("Move_Loop"), at("Move_?1"), at("Run_Loop")]),
    attack,
    skill: skill && hits.has(skill) ? skill : attack,
    die: first(names, [at("Die"), at("Die_Begin")]) ?? slump ?? null,
    deploy: first(names, [at("Start")]),
  };
}
