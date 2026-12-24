/**
 * The pieces of a name written as one word, so that a narrow column breaks it
 * where a reader would: after an underscore, a slash, the bracket of a call or
 * a comma, before a dot, and between the words of a camelCase name. Without
 * these the browser cuts release_dates or 121 anywhere. A letter alone, the g
 * of g.collections, keeps its field, or it stays behind at the end of a line.
 */
export const breaks = (name: string) =>
  name.split(/(?<=[_/,]|\w\()(?=[^_/(,)])|(?<=\w\w)(?=\.\w)|(?<=[a-z0-9])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])/);

/**
 * A name or a call in code, as a page writes it. Up to 30 characters, a word
 * goes to the next line whole; above, it breaks between its parts. A bracket
 * stays with the word beside it, so that no line begins with `})`. The text
 * comes escaped.
 */
export const inCode = (text: string) => {
  const words = text.match(/(?:[{[] )?\S+(?: [}\]]\S*)?/g) ?? [];
  if (words.length === 1 && text.length <= 30) return `<code class="nb">${text}</code>`;
  // Where a browser would break by itself: a space, a hyphen, a slash.
  const whole = (w: string) => (/[ /-]/.test(w) && w.length <= 30 ? `<span class="nb">${w}</span>` : w);
  const shown = words.map((w) => (w.length > 30 ? breaks(w).map(whole).join("<wbr>") : whole(w)));
  return `<code>${shown.join(" ")}</code>`;
};
