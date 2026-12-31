import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Arknights Tactics",
  description: "A local workspace for an Arknights auto battler.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // Extensions such as Dark Reader add attributes here before React loads.
    <html lang="en" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
