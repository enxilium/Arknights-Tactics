"use client";

import dynamic from "next/dynamic";

// The match needs WebGL and a random seed, so there is nothing to render on the server.
const Table = dynamic(() => import("./table"), { ssr: false });

export default function Local() {
  return <Table />;
}
