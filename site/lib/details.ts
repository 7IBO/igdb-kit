import { inCode } from "./breaks";

// A line that opens on its details, in the HTML a page's Markdown may hold.
// It is written apart from the blocks around it, so that what it opens on is
// still read as Markdown.

export const escaped = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");
/** A sentence with its names in code, and nothing else of Markdown: a line one clicks holds no link. */
export const sentence = (t: string) => escaped(t).replace(/`([^`]+)`/g, (_, code: string) => inCode(code));
export const folded = (title: string, inside: string, { mark = "", id = "" } = {}) =>
  `<details class="fold"${id && ` id="${id}"`}><summary><span>${sentence(title)}${mark}</span></summary>\n\n${inside}\n\n</details>`;
