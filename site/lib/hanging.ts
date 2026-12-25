import { type InkLang, ink } from "./ink";

// A line too long for its box wraps under its own start, two characters
// in, as a formatter would indent it, never back at the left edge.
// A long path breaks before a dot: with nowhere to break but its indent, it
// leaves an empty line above itself, then is cut inside a word.
const wordBreaks = (html: string) =>
  html
    .replace(/(\w{3,})\.(?=\w{3,}|<span class="t-[fn]">)(?![^<]*>)/g, "$1<wbr>.")
    // The one name wider than a phone's line: rating_content_descriptions.
    .replace(/(\w{12,}_)(?=\w{10,})(?![^<]*>)/g, "$1<wbr>")
    // A quoted name keeps its comma, and goes to the next line whole while it fits there.
    .replace(/<span class="t-s">(["'])(?:(?!<\/span>).)*\1<\/span>[,)\];]*/g, '<span class="cs">$&</span>');

/** Code as escaped, coloured HTML, one block per line. */
export function hanging(code: string, lang: InkLang) {
  return code
    .split("\n")
    .map((l) => {
      const n = (l.match(/^ */)?.[0].length ?? 0) + 2;
      return `<span class="line" style="--in:${n}ch">${wordBreaks(ink(l, lang)) || " "}\n</span>`;
    })
    .join("");
}

/** The same for one call in a bubble, where its options go to the next line whole: { format: "webp" }). */
export const callHtml = (code: string) =>
  code
    .split(/ (?=\{ )/)
    .map((part, i) => (i ? ` <span class="cs">${ink(part, "ts")}</span>` : wordBreaks(ink(part, "ts"))))
    .join("");
