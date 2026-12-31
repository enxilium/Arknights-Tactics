// Which location a player fights in, and how each location is lit and floored.
import { emblemOf } from "./game/items.ts";
import { countTraits, type Fielded } from "./game/traits.ts";

export type ArenaId =
  | "rhodes" | "chernobog" | "kazdel" | "laterano" | "sui" | "lungmen" | "aegir" | "kjerag" | "kazimierz" | "garden";
export type FloorKind = "deck" | "asphalt" | "slabs" | "marble" | "stone" | "ice";
export type AirKind = "dust" | "ash" | "embers" | "motes" | "petals" | "rain" | "bubbles" | "snow" | "confetti";

export type Arena = {
  name: string;
  /** The faction trait that brings a player here. None for a place that a fight turns into. */
  trait: string | null;
  backdrop: string;
  /** Where the ground begins in the backdrop, as a fraction of its height. */
  horizon: number;
  /** The logo on its floor. */
  emblem: string;
  floor: FloorKind;
  air: AirKind;
  /** Floor colour, seam colour and the light that catches edges. */
  ground: string;
  seam: string;
  light: string;
  /** Colour of the darkness around the edges. */
  shade: string;
};

const arena = (
  name: string, trait: string | null, backdrop: string, horizon: number, emblem: string,
  floor: FloorKind, air: AirKind, ground: string, seam: string, light: string, shade: string,
): Arena => ({ name, trait, backdrop, horizon, emblem, floor, air, ground, seam, light, shade });

export const ARENAS: Record<ArenaId, Arena> = {
  rhodes: arena("Rhodes Island", "rhodes", "49_g14_rhodesdeck_d", 0.6, "logo_rhodes", "deck", "dust", "#59636d", "#2f373f", "#d9ecf7", "#101b26"),
  chernobog: arena("Chernobog", "ursus", "bg_cher_1", 0.67, "logo_ursus", "asphalt", "ash", "#45454c", "#26262b", "#d8cfc8", "#111013"),
  kazdel: arena("Kazdel", "kazdel", "49_g5_furnaceplatform", 0.66, "logo_babel", "slabs", "embers", "#46393a", "#1f1718", "#ff9a6b", "#120b0c"),
  laterano: arena("Laterano", "laterano", "61_g1_nurserytemplesquare", 0.52, "logo_Laterano", "marble", "motes", "#a9b2c1", "#707c90", "#ffffff", "#1c2b45"),
  sui: arena("Sui palace", "sui", "58_g7_forbiddencity", 0.41, "logo_sui", "stone", "petals", "#3f434f", "#1f222b", "#ffc98a", "#0b0c13"),
  garden: arena("Sui's Garden of Grotesqueries", null, "70_g7_suilingcore", 0.56, "logo_sui", "stone", "petals", "#5b2f33", "#2a1216", "#ffd9b0", "#14070a"),
  lungmen: arena("Lungmen", "yan", "bg_lungmen_n", 0.62, "logo_yan", "slabs", "rain", "#3b3f58", "#1c1e30", "#b5a2ff", "#0c0b1c"),
  aegir: arena("Aegir", "abyssal", "51_g1_beaconsquare", 0.66, "logo_abyssal", "stone", "bubbles", "#35525a", "#172b31", "#9ff0df", "#05161a"),
  kjerag: arena("Kjerag", "karlan", "45_g10_iceonlake", 0.38, "logo_karlan", "ice", "snow", "#5d7f98", "#38566d", "#f2fbff", "#0c1a27"),
  kazimierz: arena("Kazimierz", "kazimierz", "bg_arena_1", 0.52, "logo_kazimierz", "deck", "confetti", "#476069", "#22343a", "#ffe9a8", "#07181c"),
};

export const ARENA_IDS = Object.keys(ARENAS) as ArenaId[];
/** The arena of each faction trait. */
export const ARENA_BY_TRAIT = new Map(ARENA_IDS.flatMap((id) => (ARENAS[id].trait ? [[ARENAS[id].trait, id] as const] : [])));

/**
 * The home of the strongest active faction. A tie keeps the current arena, so
 * the scenery does not jump between equals.
 */
export function chooseArena(units: Iterable<Fielded>, current: ArenaId): ArenaId {
  const active = countTraits(units).filter(({ def, tier }) => tier > 0 && ARENA_BY_TRAIT.has(def.id));
  if (!active.length) return "rhodes";
  const [{ tier, count }] = active;
  const best = active.filter((entry) => entry.tier === tier && entry.count === count);
  const kept = best.find(({ def }) => ARENA_BY_TRAIT.get(def.id) === current);
  return ARENA_BY_TRAIT.get((kept ?? best[0]).def.id)!;
}

/** Seconds a board must stay unchanged before its owner moves. */
const SETTLE = 0.8;

/**
 * Follows every player's arena. Boards are watched while they are open, and
 * settle at once when a fight begins. Arenas never change during a fight.
 */
export class ArenaTracker {
  readonly ids: ArenaId[];
  private boards: string[];
  private changed: number[];
  private wasOpen = false;

  constructor(players: number) {
    this.ids = Array(players).fill("rhodes");
    this.boards = Array(players).fill("");
    this.changed = Array(players).fill(-Infinity);
  }

  /** Returns whether anyone moved. */
  update(boards: Fielded[][], open: boolean, now: number): boolean {
    const closing = this.wasOpen && !open;
    this.wasOpen = open;
    if (!open && !closing) return false;
    let moved = false;
    boards.forEach((units, player) => {
      const board = units.map((unit) => (typeof unit === "string" ? unit : [unit.id, unit.star, ...(unit.items ?? []).flatMap((item) => emblemOf(item) ?? [])].join("/"))).sort().join();
      if (board !== this.boards[player]) {
        this.boards[player] = board;
        this.changed[player] = now;
      }
      if (!closing && now - this.changed[player] < SETTLE) return;
      const next = chooseArena(units, this.ids[player]);
      if (next === this.ids[player]) return;
      this.ids[player] = next;
      moved = true;
    });
    return moved;
  }
}
