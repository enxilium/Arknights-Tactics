"use client";

import dynamic from "next/dynamic";

// Unsaved picks are kept in the browser, so there is nothing to render on the server.
export default dynamic(() => import("./looks"), { ssr: false });
