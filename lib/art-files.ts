// Every official image the interface and arenas use, and where it comes from.
import { ARENA_IDS, ARENAS } from "./arenas.ts";
import { CLASS_BY_ROLE, iconFile, TRAIT_ICON, type ArtKind } from "./art.ts";
import { ALL_UNITS, NPCS, TRAITS } from "./game/set.ts";
import type { Crop } from "./png.ts";
import portraits from "./portraits.json" with { type: "json" };
import type { Repository } from "./repository.ts";
import type { Pick } from "./splashes.ts";

export type ArtFile = { file: string; from: Repository; source: string; crop?: Crop };

/** The painting on each unit's card. /debug/splashes changes these. */
const PORTRAITS = portraits as unknown as Record<string, Pick>;

/** In seat order. The first seat is the person playing. */
const PLAYER_ICON = [
  "002_amiya", "003_kalts", "4065_judge", "197_poca", "264_f12yin", "017_huang", "102_texas", "362_saga",
];

const file = (kind: ArtKind, id: string | number, from: Repository, source: string): ArtFile => ({
  file: `${kind}/${id}.png`,
  from,
  source: `${source}.png`,
});

export const ART: ArtFile[] = [
  ...ARENA_IDS.flatMap((id) => [
    file("arena", id, "fexli", `avgs/bg/${ARENAS[id].backdrop}`),
    file("emblem", id, "fexli", `camplogo/${ARENAS[id].emblem}`),
  ]),
  ...ALL_UNITS.flatMap(({ id }) => (PORTRAITS[id] ? [{ ...file("portrait", id, "fexli", PORTRAITS[id].source), crop: PORTRAITS[id].crop }] : [])),
  ...NPCS.map(({ id, asset }) => file("npc", id, "fexli", `enemy/enemy_${asset}`)),
  ...PLAYER_ICON.map((asset, seat) => file("player", seat, "fexli", `avatar/ASSISTANT/char_${asset}`)),
  ...Object.entries(TRAIT_ICON).map(([id, [from, source]]) => file("trait", id, from, source)),
  ...new Map(TRAITS.flatMap(({ icon }) => (icon ? [[iconFile(icon), file("trait", iconFile(icon), icon.from, icon.source)] as const] : []))).values(),
  ...Object.values(CLASS_BY_ROLE).map((name) => file("class", name, "aceship", `classes/class_${name}`)),
  // Semi-Synthetic Solvent, which players know as the item remover.
  file("material", "solvent", "aceship", "items/MTL_SL_SS"),
  file("ui", "experience", "aceship", "items/EXP_PLAYER"),
];
