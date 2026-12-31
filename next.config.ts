import type { NextConfig } from "next";

/** Set by `npm run site`, which builds the game as plain files for hosting. */
const site = process.env.BUILD === "site";

const config: NextConfig = site
  ? { output: "export" }
  : {
      // Pages and routes that end in .local are tools for this computer. The site is built without them.
      pageExtensions: ["local.tsx", "local.ts", "tsx", "ts"],
      // An invitation such as /BCDF opens the front page, which joins that lobby. Codes have no vowels, so no page is
      // named like one. On the site, every address without a file opens the front page.
      rewrites: () => [{ source: "/:code([b-df-hj-np-tv-xzB-DF-HJ-NP-TV-XZ]{4})", destination: "/" }],
    };

export default config;
