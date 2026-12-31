import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { readLooks } from "@/lib/cards";
import Open from "./open";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Card colors", other: { "darkreader-lock": "true" } };

export default async function LooksPage({ searchParams }: { searchParams: Promise<{ trait?: string | string[] }> }) {
  if (process.env.NODE_ENV !== "development") notFound();
  const { trait } = await searchParams;
  return <Open file={await readLooks()} at={String(trait)} />;
}
