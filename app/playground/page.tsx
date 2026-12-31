import type { Metadata } from "next";
import Local from "./local";

export const metadata: Metadata = { title: "Playground · Arknights Tactics", other: { "darkreader-lock": "true" } };

/** Two teams made by hand, and the fights between them, for testing the balance. */
export default function PlaygroundPage() {
  return <Local />;
}
