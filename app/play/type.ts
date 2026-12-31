import { Montserrat, Oswald, Roboto_Condensed } from "next/font/google";

// The same three voices as the game: Oswald names things, a wide light face
// counts them, and a plain condensed face explains them.
const name = Oswald({ subsets: ["latin"], variable: "--name" });
const figure = Montserrat({ subsets: ["latin"], variable: "--figure" });
const text = Roboto_Condensed({ subsets: ["latin"], variable: "--text" });

/** Class names that make the type families available to play.css. */
export const typeClass = `${name.variable} ${figure.variable} ${text.variable}`;
