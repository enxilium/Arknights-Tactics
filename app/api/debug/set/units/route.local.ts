import { addUnit } from "@/lib/add-unit";
import { candidates, faceOf } from "@/lib/catalog";
import { charactersWithEffects, effectKey } from "@/lib/effects/game-files";
import { fromHere, LOCAL, missing, refuse } from "@/lib/local-only";
import { storePainting } from "@/lib/splashes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Everyone who could join the set, or the face of one. */
export async function GET(request: Request) {
  if (!LOCAL) return missing();
  const asset = new URL(request.url).searchParams.get("face");
  try {
    if (asset) {
      const source = await faceOf(asset);
      if (!source) return missing();
      return new Response(new Uint8Array(await storePainting(source)), {
        headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=31536000, immutable" },
      });
    }
    const [everyone, effects] = await Promise.all([candidates(), charactersWithEffects()]);
    return Response.json(everyone.map((one) => ({ ...one, effects: effects.has(effectKey(one.asset)) })));
  } catch (error) {
    console.error("Units to add:", error);
    return refuse((error as Error).message, 502);
  }
}

/** Downloads one and answers with the unit it makes. The set file is not changed. */
export async function POST(request: Request) {
  if (!LOCAL) return missing();
  if (!fromHere(request)) return refuse("Units can only be added from this app.", 403);
  const { asset, taken, traits } = (await request.json().catch(() => null)) ?? {};
  const words = (value: unknown): value is string[] => Array.isArray(value) && value.every((one) => typeof one === "string");
  if (typeof asset !== "string" || !words(taken) || !words(traits)) return refuse("That is not a unit that can be added.");
  try {
    return Response.json(await addUnit(asset, new Set(taken), traits));
  } catch (error) {
    console.error("Unit not added:", error);
    return refuse(`It could not be added. ${(error as Error).message}`, 502);
  }
}
