import { icons, iconImage } from "@/lib/trait-icons";
import { LOCAL, missing, refuse } from "@/lib/local-only";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Every icon a trait could have, or the picture of one. */
export async function GET(request: Request) {
  if (!LOCAL) return missing();
  const query = new URL(request.url).searchParams;
  const [from, source] = [query.get("from"), query.get("source")];
  try {
    if (!from || !source) return Response.json(await icons());
    const bytes = await iconImage(from, source);
    if (!bytes) return missing();
    return new Response(new Uint8Array(bytes), {
      headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=31536000, immutable" },
    });
  } catch (error) {
    console.error("Trait icon:", error);
    return refuse((error as Error).message, 502);
  }
}
