// Geist, from the geist package's files. Its own export swaps the fonts in
// when they arrive: on a slow phone the lines wrap again and the page moves
// under the reader (CLS 0.12 on Queries, for 0.1 at most). "optional"
// keeps the system font for that first page, and Geist from the next one,
// once it is in the browser's cache.
import localFont from "next/font/local";

export const sans = localFont({
  src: "../node_modules/geist/dist/fonts/geist-sans/Geist-Variable.woff2",
  variable: "--font-geist-sans",
  weight: "100 900",
  display: "optional",
  // Android and Linux have no Arial, the font Next.js falls back on: without these, they show their serif.
  fallback: ["system-ui", "sans-serif"],
});

export const mono = localFont({
  src: "../node_modules/geist/dist/fonts/geist-mono/GeistMono-Variable.woff2",
  variable: "--font-geist-mono",
  weight: "100 900",
  display: "optional",
  adjustFontFallback: false,
  fallback: ["ui-monospace", "SFMono-Regular", "Roboto Mono", "Menlo", "Liberation Mono", "monospace"],
});
