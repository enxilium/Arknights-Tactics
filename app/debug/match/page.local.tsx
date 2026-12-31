import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Local from "../../play/local";

export const metadata: Metadata = { title: "Local match", other: { "darkreader-lock": "true" } };

/** A match in this browser alone, with the debug tools. */
export default function MatchPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <Local />;
}
