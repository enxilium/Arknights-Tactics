import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { readSet } from "@/lib/set-file";
import { readPicks, readSplashes } from "@/lib/splashes";
import Open from "./open";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Set editor", other: { "darkreader-lock": "true" } };

export default async function SetPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (process.env.NODE_ENV !== "development") notFound();
  const { tab, unit, trait } = await searchParams;
  const [file, splashes, picks] = await Promise.all([readSet(), readSplashes(), readPicks()]);
  return <Open file={file} splashes={splashes} picks={picks} at={{ tab: String(tab), unit: String(unit), trait: String(trait) }} />;
}
