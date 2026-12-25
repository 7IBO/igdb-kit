// The colours of a code that the page writes while its form changes: GitHub's
// dark theme, which the codes written ahead have from shiki. Its grammars weigh
// more than the page they would come with. A test holds the two to the same.

export type InkLang = "ts" | "sh" | "apicalypse";

const esc = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** A text in the colour of its class (styles/block.css); plain text has none. */
export const span = (cls: string, text: string) =>
  cls ? `<span class="${cls}">${esc(text)}</span>` : esc(text);

/** What each language colours, by class: a comment, a string, a word of the language, a value, a function, a parameter. */
const INKS: Record<InkLang, RegExp> = {
  ts: /(?<c>\/\/.*)|(?<s>"(?:[^"\\]|\\.)*"|`(?:[^`\\]|\\.)*`)|(?<k>(?<![.\w])(?:async|await|const|from|if|import|new|return|throw|type)(?![\w(])|\.{3}|=>|\?\?|[=!-])|(?<n>(?<=const [{[]? ?)\w+|\b[A-Z][A-Z\d_]*\b|\b\d+(?:\.\d+)?\b|\b(?:true|false|null)\b)|(?<v>(?<=\()\w+(?=\) =>))|(?<f>\w+(?=\())/g,
  sh: /(?<c>^#.*)|(?<s>"(?:[^"\\]|\\.)*"|'[^']*'|https?:\/\/\S+)|(?<n>(?<=\s)-\w+)|(?<k>\\(?:'|$))|(?<v>^curl\b)/gm,
  apicalypse:
    /(?<c>\/\/.*)|(?<s>"(?:[^"\\]|\\.)*")|(?<k>(?<![\w.])(?:fields|exclude(?= \w)|where|sort|limit|offset|search(?= ")|query(?= [\w/]+ "))(?![\w.(])|(?<=\bsort [\w.]+ )(?:asc|desc)\b|[=!<>~&|*]+)|(?<n>(?<![\w.])-?\d+(?:\.\d+)?\b|\b(?:null|true|false)\b)/g,
};
/** What a string holds that is not its text: a variable of the shell, an expression of a template. */
const HELD = { ts: /(\$\{[^}]*\})/, sh: /(\$\w+)/ };

/** A code as escaped, coloured HTML. */
export function ink(code: string, lang: InkLang): string {
  const inString = (text: string) =>
    lang === "apicalypse" || /^['h]/.test(text) || (lang === "ts" && text[0] !== "`")
      ? span("t-s", text)
      : text
          .split(HELD[lang])
          .map((part, i) =>
            i % 2 === 0
              ? part && span("t-s", part)
              : lang === "sh"
                ? esc(part)
                : span("t-s", "${") + ink(part.slice(2, -1), "ts") + span("t-s", "}"),
          )
          .join("");
  let out = "";
  let last = 0;
  for (const m of code.matchAll(INKS[lang])) {
    const [cls = ""] = Object.entries(m.groups ?? {}).find(([, text]) => text !== undefined) ?? [];
    out += esc(code.slice(last, m.index));
    out += cls === "s" ? inString(m[0]) : span(`t-${cls}`, m[0]);
    last = m.index + m[0].length;
  }
  return out + esc(code.slice(last));
}
