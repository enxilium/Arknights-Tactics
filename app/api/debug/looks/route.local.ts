import { readLooks, saveChosen, sheetOf } from "@/lib/cards";
import { UNIT_BY_ID } from "@/lib/game/set";
import { fromHere, LOCAL, missing, refuse } from "@/lib/local-only";
import { anatomyOf, isLook, PAINTED, type Chosen } from "@/lib/looks";
import { encodePng } from "@/lib/unity/texture";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** A unit's card before any recolouring, or its figure in white on black. */
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const id = query.get("unit") ?? "";
  if (!LOCAL || !UNIT_BY_ID.has(id)) return missing();
  try {
    const { card, mask } = await sheetOf(id);
    const rgba = query.has("figure") ? Uint8Array.from({ length: mask.length * 4 }, (_, at) => (at % 4 === 3 ? 255 : mask[at >> 2])) : new Uint8Array(card.rgba);
    return new Response(new Uint8Array(encodePng(card.width, card.height, rgba)), { headers: { "Content-Type": "image/png", "Cache-Control": "no-cache" } });
  } catch (error) {
    console.error(`Card of ${id}:`, error);
    return new Response((error as Error).message, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!LOCAL) return missing();
  if (!fromHere(request)) return refuse("Looks can only be changed from this app.", 403);
  const body = await request.json().catch(() => null);
  const looks = await readLooks();
  const changes: Record<string, Chosen | null> = {};
  for (const [id, one] of Object.entries((body?.chosen ?? {}) as Record<string, Chosen | null>)) {
    const unit = UNIT_BY_ID.get(id);
    if (!unit) return refuse("That unit is not in the set.");
    if (!one) {
      changes[id] = null;
      continue;
    }
    const known = one.from === PAINTED || unit.traits.some((trait) => looks.directions[trait]?.some((direction) => direction.id === one.from));
    if (!known || !isLook(one.look, anatomyOf(looks, id))) return refuse(`${unit.name} cannot have that look.`);
    changes[id] = { from: one.from, look: one.look };
  }
  try {
    await saveChosen(changes);
    return Response.json({ saved: Object.keys(changes) });
  } catch (error) {
    console.error("Looks not saved:", error);
    return refuse("The cards could not be saved. Try again.", 500);
  }
}
