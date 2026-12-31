import { redirect } from "next/navigation";

/** Splashes are a tab of the set editor. */
export default async function SplashesPage({ searchParams }: { searchParams: Promise<{ unit?: string | string[] }> }) {
  const { unit } = await searchParams;
  redirect(`/debug/set?tab=splashes${typeof unit === "string" ? `&unit=${encodeURIComponent(unit)}` : ""}`);
}
