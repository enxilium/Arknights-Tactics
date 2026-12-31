// Everything that can be on someone in a fight, put there by hand, to look at each on the board without
// a team that causes it. The fight stands still meanwhile.
import type { Fight, Fighter } from "../../lib/game/combat.ts";
import type { Mods } from "../../lib/game/skills/kit.ts";
import type { Stir } from "../../lib/game/status.ts";

/** Seconds between two showings of what only flares up. */
export const REPEAT = 2.5;
/** Seconds that whatever is put on someone is said to last. */
const LASTS = 4;

export type Pose = {
  id: string;
  label: string;
  /** Puts it on someone. Called over and over; `fresh` is true at first and then every REPEAT seconds. */
  put(fight: Fight, one: Fighter, fresh: boolean): void;
  /** Takes it off again. */
  lift(fight: Fight, one: Fighter): void;
};

const buff = (id: string, label: string, mods: Mods): Pose => ({
  id, label,
  put: (_, one) => void one.buffs.set(`pose-${id}`, { mods, left: LASTS, health: 0 }),
  lift: (_, one) => void one.buffs.delete(`pose-${id}`),
});
/** Something that helps, which has to go away for a moment to be seen to come again. */
const boost = (id: string, label: string, mods: Mods): Pose => {
  const { put, lift } = buff(id, label, mods);
  let since = 0;
  return {
    id, label, lift,
    put(fight, one, fresh) {
      since = fresh ? 0 : since + 1;
      if (since) put(fight, one, fresh);
      else lift(fight, one);
    },
  };
};
const stir = (id: string, label: string, what: Stir): Pose => ({
  id, label,
  put(fight, one, fresh) {
    if (!fresh) return;
    const by = fight.fighters.find((other) => other.side === one.side && other !== one);
    fight.cues.push({ kind: "stir", target: one.id, what, ...(by ? { by: by.id } : {}) });
  },
  lift: () => {},
});
const despot = (level: number, label: string, more: number, burns: boolean, reaved: number): Pose => ({
  id: `despot${level}`, label,
  put(fight, one) {
    if (one.marked?.level !== level) {
      one.marked = { level, more };
      one.reaved = one.maxSp ? reaved : 0;
      fight.cues.push({ kind: "mark", target: one.id, on: true, level });
    }
    if (burns) one.scorched = LASTS;
  },
  lift(fight, one) {
    one.marked = null;
    one.reaved = one.scorched = 0;
    fight.cues.push({ kind: "mark", target: one.id, on: false, level: 0 });
  },
});
const frozen = (id: string, label: string, status: "stun" | "frozen"): Pose => ({
  id, label,
  put(fight, one, fresh) {
    one.stunned = LASTS;
    if (fresh) fight.cues.push({ kind: "status", target: one.id, status, time: REPEAT + 0.5 });
  },
  lift(fight, one) {
    one.stunned = 0;
    fight.cues.push({ kind: "status", target: one.id, status, time: 0 });
  },
});
const empathy = (id: string, label: string, grown: number, heroic: boolean): Pose => ({
  id, label,
  put(fight, one, fresh) {
    one.empathy = { grown, heroic };
    if (fresh && grown === 1) fight.cues.push({ kind: "stir", target: one.id, what: heroic ? "heroic" : "kindled" });
  },
  lift: (_, one) => void (one.empathy = null),
});
const boon = (id: string, label: string, what: "amp" | "guard"): Pose => ({
  id, label,
  put: (fight, one) => void fight.boons[one.side].add(what),
  lift: (fight, one) => void fight.boons[one.side].delete(what),
});

export const POSES: { title: string; poses: Pose[] }[] = [
  {
    title: "Ursus",
    poses: [despot(1, "3 units", 0.15, false, 0), despot(2, "5 units", 0.25, true, 0), despot(3, "7 units", 0.4, true, 0.3), despot(4, "10 units", 1, true, 0.5)],
  },
  {
    title: "Debuffs",
    poses: [
      { id: "burn", label: "Burn", put: (_, one) => void (one.scorched = LASTS), lift: (_, one) => void (one.scorched = 0) },
      frozen("stun", "Stun", "stun"), frozen("frozen", "Frozen", "frozen"),
      buff("slow", "Slow", { speed: -0.3 }), buff("armor", "Armor cut", { thinArmor: 0.35 }), buff("resist", "Resistance cut", { thinResist: 0.35 }),
      buff("weak", "Weakened", { atk: -0.3 }), buff("fragile", "Arts damage taken", { artsTaken: 0.25 }), buff("wound", "Healing cut", { cut: 0.33 }), buff("disarmed", "Disarmed", { disarmed: true }),
    ],
  },
  {
    title: "Buffs",
    poses: [
      boost("might", "Attack", { atk: 0.3 }), boost("guard", "Defence", { less: 0.2 }), boost("haste", "Attack speed", { speed: 0.4 }),
      { id: "shield", label: "Shield", put: (fight, one, fresh) => void (fresh && fight.cues.push({ kind: "shield", target: one.id, amount: 200 })), lift: () => {} },
      buff("undying", "Cannot fall", { undying: true }), boon("amp", "Team: Damage Amp", "amp"), boon("wall", "Team: Durability", "guard"),
    ],
  },
  {
    title: "Traits",
    poses: [
      stir("shielded", "Tactician, front", "shielded"), stir("armed", "Tactician, back", "armed"), stir("aided", "Supporter", "aided"), stir("finished", "Supporter execute", "finished"),
      stir("inherits", "Sui heir", "inherits"), empathy("empathy", "Laterano, half", 0.5, false), empathy("kindled", "Laterano, full", 1, false), empathy("heroic", "Laterano, doubled", 1, true),
    ],
  },
];

export const POSE_BY_ID: ReadonlyMap<string, Pose> = new Map(POSES.flatMap(({ poses }) => poses.map((pose) => [pose.id, pose])));

/** Reads the poses of an address: those of one unit are joined by dots, and units by commas. */
export const readPoses = (text: string | null): string[][] =>
  (text ?? "").split(",").map((part) => part.split(".").filter((id) => POSE_BY_ID.has(id)));

/** The same, written. Empty if nobody has any. */
export const writePoses = (list: readonly (readonly string[])[]): string => list.map((ids) => ids.join(".")).join(",").replace(/,+$/, "");
