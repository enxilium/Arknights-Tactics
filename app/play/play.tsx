"use client";

import dynamic from "next/dynamic";

// Who this browser is and the match itself are only known there, so there is nothing to render on the server.
const Online = dynamic(() => import("./online"), { ssr: false });

export default function Play() {
  return <Online />;
}
