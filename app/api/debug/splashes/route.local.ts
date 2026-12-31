import { finishCard } from "@/lib/cards";
import { fromHere, LOCAL, missing, refuse } from "@/lib/local-only";
import { inTurn } from "@/lib/repository";
import { checkPick, painting, savePick } from "@/lib/splashes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const source = new URL(request.url).searchParams.get("source");
  if (!LOCAL || !source) return missing();
  try {
    const bytes = await painting(source);
    if (!bytes) return missing();
    // The repository is pinned to a commit, so a painting never changes.
    return new Response(new Uint8Array(bytes), {
      headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=31536000, immutable" },
    });
  } catch (error) {
    console.error("Painting download failed:", error);
    return new Response("The painting could not be downloaded.", { status: 502 });
  }
}

export async function POST(request: Request) {
  if (!LOCAL) return missing();
  if (!fromHere(request)) return refuse("Splashes can only be changed from this app.", 403);
  const body = await request.json().catch(() => null);
  const checked = await checkPick(body?.id, body?.source, body?.crop);
  if (!checked) return refuse("That frame does not fit this painting.");
  try {
    await savePick(checked.id, checked.pick);
    // The card is as painted now, so it needs its colours again.
    await inTurn(() => finishCard(checked.id)).catch((error) => console.error("Card not recoloured:", error));
    return Response.json(checked.pick);
  } catch (error) {
    console.error("Splash not saved:", error);
    return refuse("The splash could not be saved. Try again.", 500);
  }
}
