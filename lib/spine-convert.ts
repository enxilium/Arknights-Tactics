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
};

const first = (names: string[], patterns: RegExp[]): string | null => {
  for (const pattern of patterns) {
    const found = names.find((name) => pattern.test(name));
    if (found) return found;
  }
  return null;
};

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

/** Finds the clips a unit needs. Names vary by operator, so this goes by pattern. */
export function chooseClips(clips: ClipInfo[]): ClipSet {
  let names = clips.map((clip) => clip.name);
  // Some units keep a second form whose clips share a prefix. Use the form that can attack.
  if (names.includes("2_Attack") && !names.includes("Attack"))
    names = names.filter((name) => name.startsWith("2_"));
  const hits = new Set(clips.filter((clip) => clip.hits.length).map((clip) => clip.name));
  const form = "^(?:2_)?";
  const at = (body: string) => new RegExp(`${form}${body}$`);
  const attack =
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
    die: first(names, [at("Die"), at("Die_Begin")]),
  };
}
