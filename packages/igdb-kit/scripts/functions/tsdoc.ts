// A comment of igdb-kit's source, cut into what a page shows of it.

export const code = (t: string) => `\`${t}\``;
export const list = (names: string[]) =>
  names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

/**
 * A comment in the order a reader needs it: what it does, an example, then the
 * rest, where another example stays after the sentence that opens it.
 */
export function told(doc: string) {
  const [example] = doc.match(/```[\s\S]*?```/) ?? [];
  const parts = (example ? doc.replace(example, "\n\n") : doc).split(/(```[\s\S]*?```)|\n\s*\n/);
  const [head = "", ...rest] = parts.map((x) => (x ?? "").trim()).filter(Boolean);
  const lead = first(head);
  const more = [flat(head).slice(lead.length).trim(), ...rest].filter(Boolean);
  return { lead, blocks: example ? [example] : [], more };
}
/** The text a reader meets after the example, in words: past it, a click shows the rest. */
const NOTES = 60;
const wordsIn = (t: string) => (t.startsWith("```") ? 0 : t.split(/\s+/).filter(Boolean).length);
export function split(more: string[]) {
  let said = 0;
  let at = more.findIndex((x, i) => {
    said += wordsIn(x);
    return i > 0 && said > NOTES;
  });
  if (at < 0) at = more.length;
  // A few words more are not worth a click, and an example or a list stays with the sentence that opens it.
  if (more.slice(at).reduce((n, x) => n + wordsIn(x), 0) < 25) at = more.length;
  const next = more[at];
  if (next && (next.startsWith("```") || more[at - 1]?.endsWith(":"))) at--;
  return { notes: more.slice(0, at), rest: more.slice(at) };
}
export const flat = (t: string) => t.replace(/\s+/g, " ").trim();
/** The first sentence: a period inside code, or after "e.g", does not end it. */
const first = (paragraph: string) =>
  /^((?:`[^`]*`|\([^)]*\)|[^`])*?[.!?])(?= [A-Z`"]|$)/.exec(flat(paragraph))?.[1] ?? flat(paragraph);
