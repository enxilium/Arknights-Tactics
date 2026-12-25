import { Barlow, Barlow_Condensed } from "next/font/google";

const wide = Barlow({ subsets: ["latin"], weight: ["600", "700", "800"], variable: "--wide" });
const narrow = Barlow_Condensed({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--narrow" });

/** Class names that make both type families available to play.css. */
export const typeClass = `${wide.variable} ${narrow.variable}`;
