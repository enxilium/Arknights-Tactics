"use client";

import dynamic from "next/dynamic";

// The arena needs WebGL and the teams are in the address, so there is nothing to render on the server.
const Playground = dynamic(() => import("./playground"), { ssr: false });

export default function Local() {
  return <Playground />;
}
