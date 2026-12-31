import type { SpriteSource } from "@/lib/game/set";
import { isId } from "@/lib/game/check-set";
import { fromHere, LOCAL, missing, refuse } from "@/lib/local-only";
import { readSet, saveSet } from "@/lib/set-file";
import { factsOf } from "@/lib/unit-facts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The set file as it is now, or what is known about the unit in the query. */
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  if (LOCAL && !query.size) return Response.json(await readSet());
  const [id, source, asset] = ["unit", "source", "asset"].map((key) => query.get(key));
  if (!LOCAL || !isId(id) || !source || !asset) return missing();
  return Response.json(await factsOf({ id, sprite: { source: source as SpriteSource, asset } }));
}

export async function POST(request: Request) {
  if (!LOCAL) return missing();
  if (!fromHere(request)) return refuse("The set can only be changed from this app.", 403);
  const body = await request.json().catch(() => null);
  try {
    const result = await saveSet(body?.base, body?.set);
    if ("problems" in result) return Response.json({ error: result.problems[0].text, problems: result.problems }, { status: 400 });
    if ("changed" in result) return Response.json({ error: "The set file was changed outside this page.", file: await readSet() }, { status: 409 });
    return Response.json(result);
  } catch (error) {
    console.error("Set not saved:", error);
    return refuse("The set could not be saved. Try again.", 500);
  }
}
