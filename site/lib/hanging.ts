import { highlight } from "./query";

// A line too long for its box wraps under its own start, two characters
// in, as a formatter would indent it, never back at the left edge.
// A long path breaks before a dot: with nowhere to break but its indent, it
// left an empty line above itself, then was cut inside a word (23/12).
const wordBreaks = (html: string) =>
  html
    .replace(/(\w{3,})\.(?=\w{3,})(?![^<]*>)/g, "$1<wbr>.")
    // The same dot in code, where it has a colour: PlatformFamily.PlayStation.
    .replace(/(\w{3,})(<span class="t-p">\.<\/span>)(?=\w{3,}|<span class="t-f">)/g, "$1<wbr>$2")
    // The one name wider than a phone's line: rating_content_descriptions.
    .replace(/(\w{12,}_)(?=\w{10,})(?![^<]*>)/g, "$1<wbr>")
    // A quoted name keeps its comma, and goes to the next line whole while it fits there.
    .replace(
      /<span class="t-s">.*?<\/span>(<span class="t-p">[,)\];]+<\/span>)*/g,
      '<span class="cs">$&</span>',
    );

/** Code as escaped, coloured HTML, one block per line. */
export function hanging(code: string) {
  return code
    .split("\n")
    .map((l) => {
      const n = (l.match(/^ */)?.[0].length ?? 0) + 2;
      return `<span class="cl" style="padding-left:${n}ch;text-indent:-${n}ch">${wordBreaks(highlight(l)) || " "}\n</span>`;
    })
    .join("");
}

/** The same for one call in a bubble, where its options go to the next line whole: { format: "webp" }). */
export const callHtml = (code: string) =>
  code
    .split(/ (?=\{ )/)
    .map((part, i) => (i ? ` <span class="cs">${highlight(part)}</span>` : wordBreaks(highlight(part))))
    .join("");
