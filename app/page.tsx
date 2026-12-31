import type { Metadata } from "next";
import Play from "./play/play";

// Every colour in the match has a job, so Dark Reader must not repaint it.
export const metadata: Metadata = { other: { "darkreader-lock": "true" } };

export default function Home() {
  return <Play />;
}
