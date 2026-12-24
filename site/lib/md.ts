import { Marked, type Token, type Tokens } from "marked";
import { createHighlighter } from "shiki";
import { breaks, inCode } from "./breaks";
import { DEMOS, demoFor } from "./demos";
import { EXAMPLES } from "./examples.gen";
import { topicText } from "./function-text";
import { functionPages, listed } from "./functions";
import { guidePath, guideText, slugOf, taught } from "./guides";
import { allEndpoints } from "./schema";
import { SITE } from "./site";
import { constants } from "./written";

const GH = "https://github.com/7IBO/igdb-kit/blob/main/packages/igdb-kit/docs/";

let hl: ReturnType<typeof createHighlighter> | null = null;
/** What the box of a code block calls its language. Any other one is plain text. */
const LANGS: Record<string, string> = {
  ts: "TypeScript",
  tsx: "TypeScript",
  js: "JavaScript",
  sh: "Shell",
  json: "JSON",
  sql: "SQL",
  python: "Python",
};
const highlighter = () =>
  (hl ??= createHighlighter({ themes: ["github-dark-default"], langs: Object.keys(LANGS) }));

/** A page of functions, from the comments of igdb-kit's code. */
export async function functionTopic(slug: string) {
  const page = await topicText(slug, true, await taught());
  // Their examples run too, each its own: a demo of the guides would answer another call.
  const runs = new Map(
    Object.entries(EXAMPLES).map(([key, e]) => [annotate(e.code.trim()).code, `fn-${key}`]),
  );
  return render(page, { at: `/functions/${slug}`, names: true, example: (code) => runs.get(code.trim()) });
}

/** The enums by name, with their table and their values, so that `Platform.PlayStation5` in a text opens on its value. */
type Named = { table: string; keys: Set<string> };
let enumIndex: Promise<Map<string, Named>> | null = null;
const enumTables = () =>
  (enumIndex ??= constants().then(
    (all) =>
      new Map(
        Object.entries(all).map(([table, c]) => [c.name, { table, keys: new Set(Object.values(c.keys)) }]),
      ),
  ));

type CodeNote = { line: number; text: string; above: boolean };

/**
 * A comment leaves the code and is set beside it in the text's own face:
 * at the end of its line when there is room, else under it, never in a
 * bubble: nine of them to open, one by one, to learn what nine lines return.
 * The code still copies as it runs, without them.
 */
function annotate(code: string) {
  const notes: CodeNote[] = [];
  const out: string[] = [];
  let pending: string[] = [];
  for (const raw of code.split("\n")) {
    const own = /^\s*\/\/\s?(.*)$/.exec(raw);
    if (own) {
      // A comment that reads as a value ({ … }, [ … ], "…", 42, null) is the
      // result of the line above it; any other one explains the next line.
      const text = own[1] as string;
      const prev = notes.at(-1);
      // { locale: "fr-CA",  goes on under itself: its next line is still the value.
      const open = !pending.length && prev?.line === out.length - 1 && !prev.above && isOpen(prev.text);
      if (open) prev.text += ` ${text.trim()}`;
      else if (out.length && !pending.length && VALUE.test(text)) {
        if (prev?.line === out.length - 1 && !prev.above) prev.text += ` ${text}`;
        else notes.push({ line: out.length - 1, text, above: false });
      } else pending.push(text);
      continue;
    }
    const tail = /^(.*?[^:\s].*?)\s+\/\/\s(.+)$/.exec(raw);
    const code = tail?.[1] ?? "";
    const real = tail !== null && (code.match(/["'`]/g) ?? []).length % 2 === 0;
    if (pending.length) notes.push({ line: out.length, text: pending.join(" "), above: true });
    pending = [];
    if (real) notes.push({ line: out.length, text: tail[2] as string, above: false });
    out.push(real ? code.replace(/\s+$/, "") : raw);
  }
  if (pending.length && out.length)
    notes.push({ line: out.length - 1, text: pending.join(" "), above: false });
  return { code: out.join("\n"), notes };
}
const isOpen = (t: string) =>
  /^\s*[{[]/.test(t) && (t.match(/[{[]/g) ?? []).length > (t.match(/[}\]]/g) ?? []).length;
/** A note that is a value, and reads as code. */
const VALUE = /^\s*([{["'`\d-]|null\b|undefined\b|true\b|false\b|=>|→)/;
const noteHtml = (n: CodeNote, before: string) => {
  const value = /^\s*(?:[{["'`]|-?\d+$|null$|true$|false$)/.test(n.text);
  // The last bracket of a value stays with it: alone on its line, it closed nothing the eye could see.
  const text = esc(value ? n.text.replace(/ (?=[}\]])/g, "\u00a0") : n.text).replace(
    /`([^`]+)`/g,
    "<code>$1</code>",
  );
  // The // is there for who reads the page without its styles, an assistant or a reader mode.
  return `<span class="cn${value ? " cn-v" : ""}"><span class="cn-s">${before}// </span>${text}</span>`;
};
// On a phone a long line goes on under itself, two characters in, and a call
// breaks before a dot, or "norma" ends one line and "lly" begins the next.
// A long name in a long call, findByExternalIds(ExternalGameSource, goes to the
// next line whole: kept together, the two leave an empty line, then are cut in
// a word.
const indentOf = (line = "") => (/^ */.exec(line)?.[0].length ?? 0) + 2;
const atDots = (html: string) =>
  html
    .replace(
      />([^<"'`]*)</g,
      (_, t: string) =>
        `>${t.replace(/(?<=\w\w|[)\]])\.(?=[A-Za-z_]|$)/g, "<wbr>.").replace(/^\./, "<wbr>.")}<`,
    )
    .replace(/(\w{8,})(?:<\/span><span[^>]*>)?\((?=(\w+))/g, (call, name: string, first: string) =>
      name.length + first.length > 28 ? `${call}<wbr>` : call,
    );
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

type Code = Extract<Token, { type: "codespan" }> & {
  /** Keeps no link. */
  plain?: boolean;
  /** Opens its definition: its link stands, whatever the part named before. */
  defined?: boolean;
  /** Stands under "Table": one word is an endpoint there, not a field. */
  table?: boolean;
};
/**
 * Four names in a row or more are a list to read, not places to go: they keep
 * no link, or a sentence that names 23 tables is a wall of blue.
 */
function plainLists(of: Token[]) {
  let run: Code[] = [];
  const end = () => {
    if (run.length > 3) for (const c of run) c.plain = true;
    run = [];
  };
  for (const t of of) {
    if (t.type === "codespan") run.push(t as Code);
    else if (!/^,?\s*(?:and|or)?\s*$/.test(t.raw)) end();
  }
  end();
}
/** One call and nothing around it: `releaseDate(game, { locale })`. A line of code that calls three is no name. */
const CALL = /^(?:\.|g\.|igdb\.(?:(?!webhooks)\w+\.)?)?((?:webhooks\.)?\w+)\([^()]*\)$/;

/** A block that opens on the path of its file (`// lib/igdb.ts`) shows it over the code, and copies without it. */
const FILE = /^(?:\/\/|#) ((?:[\w@.[\]()-]+\/)*[\w@.[\]-]*\.(?:tsx?|m?js|json|py|local))\n([\s\S]*)$/;

type Rendering = {
  /** The page's address: its text sends nobody to the part they are reading. */
  at?: string;
  /** Headings that name a function keep its capitals in their address. */
  names?: boolean;
  /** The demo that runs an example. */
  example?: (code: string) => string | undefined;
  /** Links the endpoints named by one word too: `platforms` is a field or an option in most texts. */
  endpoints?: boolean;
};

/** Markdown to HTML, code highlighted at build, links to other guides kept inside the site. */
export async function render(
  md: string,
  { at = "", names = false, example = demoFor, endpoints = false }: Rendering = {},
) {
  const h = await highlighter();
  const pages = await functionPages();
  const enums = await enumTables();
  let inLink = false;
  // A name leads to its page once in each part, where it comes first: linked
  // each time, a paragraph has up to 38 links.
  let led = new Set<string>();
  const once = (href: string, code: string) => {
    if (inLink || led.has(href)) return code;
    led.add(href);
    return `<a class="fn" href="${href}">${code}</a>`;
  };
  const marked = new Marked({
    walkTokens(token) {
      if (token.type === "table") {
        for (const row of token.rows)
          row.forEach((c: Tokens.TableCell, at: number) => {
            plainLists(c.tokens);
            const head = token.header[at]?.text;
            for (const t of c.tokens as Code[]) {
              if (head === "Endpoint") t.table = true;
              // The code of another library, or of the raw API: its `.where()` is not igdb-kit's.
              if (head === "Before" || head === "Apicalypse") t.plain = true;
            }
          });
        // The head of a column says what it holds, and leads nowhere.
        for (const c of token.header) for (const t of c.tokens) (t as Code).plain = true;
      } else if ("tokens" in token && token.tokens) plainLists(token.tokens);
      // An item that opens on a name in bold is its definition, wherever the part named it before.
      if (token.type === "list_item") {
        const [first] = (token.tokens?.[0] as Tokens.Text | undefined)?.tokens ?? [];
        if (first?.type === "strong") for (const c of first.tokens ?? []) (c as Code).defined = true;
      }
    },
    renderer: {
      code({ text, lang }) {
        const l = lang && LANGS[lang] ? lang : "text";
        const [, file, inFile] = FILE.exec(text) ?? [];
        const own = inFile ?? text;
        const { code, notes } = ["ts", "js", "tsx"].includes(l) ? annotate(own) : { code: own, notes: [] };
        const lines = code.split("\n");
        let html = h.codeToHtml(code, { lang: l, theme: "github-dark-default" });
        // An address goes on from where it starts: whole on the next line, it left an empty one before it.
        html = html.replace(
          /<span style="([^"]*)">(?=\s*["']?https?:\/\/[^\s<]*<\/span>)/g,
          '<span class="cu" style="$1">',
        );
        let i = -1;
        html = html.replace(/<span class="line">([\s\S]*?)<\/span>(?:\n|(?=<\/code>))/g, (_, inner) => {
          i++;
          const mine = notes.filter((x) => x.line === i);
          // A line of its own, over the code and at its indent.
          const up = mine
            .filter((x) => x.above)
            .map(
              (x) =>
                `<span class="line cn-up" style="--in:${indentOf(lines[i]) - 2}ch">${noteHtml(x, " ".repeat(indentOf(lines[i]) - 2))}\n</span>`,
            );
          const beside = mine.filter((x) => !x.above).map((x) => noteHtml(x, " "));
          // Each line ends on a real line break: without one, a page read as text gives the code on a single line.
          return `${up.join("")}<span class="line" style="--in:${l === "text" ? 0 : indentOf(lines[i])}ch">${atDots(inner) || " "}${beside.join("")}\n</span>`;
        });
        // An example the docs can run gets Try it, and a place for its answer.
        const demo = example(code);
        const run = demo ? `<button type="button" class="cb-run" data-run="${demo}">Try it</button>` : "";
        const part = demo ? DEMOS[demo]?.part : undefined;
        const out = demo
          ? `<div class="cb-out" data-out="${demo}"${part ? ` data-part="${part}"` : ""}></div>`
          : "";
        return `<div class="codeblock" data-code="${esc(code)}"><div class="cb-head">${file ? `<span class="cb-file">${file}</span>` : `<span>${LANGS[l] ?? "Text"}</span>`}<span class="cb-tools">${run}<button type="button" class="cb-copy" aria-label="Copy the code">Copy</button></span></div>${html}${out}</div>`;
      },
      codespan({ text: raw, plain, defined, table: named }: Code) {
        // Inline code is text: <img src> or QueryOf<"x"> must show, not render.
        const text = raw
          .replace(/&(?![#\w]+;)/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;");
        const shown = inCode(text);
        if (plain) return shown;
        // releaseDate(…), .withCount(), igdb.batch(…), g.mainGames(): its page.
        const page = pages.get(CALL.exec(text)?.[1] ?? "");
        if (page && defined) {
          led.add(page);
          return `<a data-def class="fn" href="${page}">${shown}</a>`;
        }
        if (page) return once(page, shown);
        const [, name = "", key] = /^([A-Z]\w+)(?:\.(\w+))?$/.exec(text) ?? [];
        const own = enums.get(name);
        // A text can name a value to say that it does not exist: `Platform.PS5`.
        if (own && (!key || own.keys.has(key)))
          return once(`/reference/${own.table}#${key ?? "enum"}`, shown);
        // An error or a constant named alone, as `QueryError`, has its page too.
        const alike = /^[A-Z]\w+$/.test(text) ? pages.get(text) : undefined;
        if (alike) return once(alike, shown);
        // An endpoint named alone, as `release_dates`, opens its reference.
        // One word is more often the field or the option of that name: the
        // option `regions`, where Europe is 1, opened the table where it is 4.
        // And `search` is a part of a query before it is a table.
        const alone = endpoints && text !== "search";
        if (allEndpoints.includes(text) && (alone || named || text.includes("_")))
          return once(`/reference/${text}`, shown);
        return shown;
      },
      link({ href, tokens }) {
        inLink = true;
        const text = this.parser.parseInline(tokens);
        inLink = false;
        // The guides give the site's own address where GitHub has no such page.
        let url = href.startsWith(SITE) ? href.slice(SITE.length) || "/" : href.replace(/^\.\.\//, "/");
        const m =
          /^(?:\.\/)?([a-z-]+)\.md(#.*)?$/.exec(href) ??
          (href.startsWith(GH) ? /([a-z-]+)\.md(#.*)?$/.exec(href) : null);
        if (m) url = `${guidePath(m[1] as string)}${m[2] ?? ""}`;
        // The package's list of functions is several pages here.
        if (/^\/functions\.md(#|$)/.test(url)) url = listed(url.split("#")[1]);
        led.add(url);
        // A link that leaves the site, or opens a file of text, says so with an arrow and opens apart.
        if (/^https?:\/\/|^\/[^#]*\.\w+$/.test(url))
          return `<a class="ext" href="${url}" target="_blank" rel="noreferrer">${text}<span class="sr"> (opens in a new tab)</span></a>`;
        // A name of code alone looks like the links set on such names.
        const code = tokens.length === 1 && tokens[0]?.type === "codespan";
        return `<a href="${url}"${code ? ' class="fn"' : ""}>${text}</a>`;
      },
      heading({ tokens, text, depth }) {
        const plain = text
          .replace(/<span class="date">.*?<\/span>/, "")
          .replace(/<[^>]+>/g, "")
          .trim();
        // A version keeps its dots, as on npm and GitHub: #v0.5.0, not #050.
        // A function keeps its capitals on the pages of functions.
        const fn = names && /^(\w+)\(\)$|^([A-Z]\w*[A-Z_]\w*|[a-z]\w*)$/.exec(plain);
        const id = /^\d+\.\d+\.\d+$/.test(plain) ? `v${plain}` : fn ? (fn[1] ?? fn[2]) : slugOf(plain);
        led = new Set([`${at}#${id}`]);
        // The page's own title takes none: the page Companies holds the function companies().
        const anchor = depth === 1 ? "" : ` id="${id}"`;
        return `<h${depth}${anchor}${fn ? ' class="mono"' : ""}>${this.parser.parseInline(tokens)}</h${depth}>`;
      },
    },
  });
  let html = await marked.parse(md);
  // The library's name stays whole on its line, in a text and in an import.
  html = html
    .replace(/(?<=>[^<]*)(?<![\w/@])igdb-kit(?![\w/-])(?=[^<]*<(?!\/code))/g, '<span class="nb">$&</span>')
    .replace(/<span style="([^"]*)">(?=\s*"igdb-kit[\w/-]*"<)/g, '<span class="nb" style="$1">');
  // A signature takes the colours of the examples under it. Alone it is no
  // TypeScript: read as a function's first line, its names and types are told apart.
  html = html.replace(/(<p class="call"><code>)([^<]*)(?=<\/code>)/g, (_, open: string, call: string) => {
    const said = call.replace(/&lt;/g, "<").replace(/&amp;/g, "&");
    const line = h.codeToHtml(`function ${said}`, { lang: "ts", theme: "github-dark-default" });
    const inner = /<span class="line">([\s\S]*)<\/span><\/code>/.exec(line)?.[1] ?? call;
    return open + inner.replace(/^<span[^>]*>function<\/span>(<span[^>]*>) /, "$1");
  });
  // A list item that opens on a function in bold is its definition: the
  // signature on a line of its own, the text under it, an anchor to link to.
  // "**`developedBy()` and `publishedBy()`**" defines both, anchored on the first.
  html = html.replace(
    /<li><strong>(<a data-def class="fn" href="\/functions\/[^"]*#(\w+)">(?:(?!<\/strong>)[\s\S])*)<\/strong>/g,
    (_, head: string, name: string) => `<li class="def" id="fn-${name}"><span class="sig">${head}</span>`,
  );
  // A wide table scrolls inside its own box, never the page.
  // On a phone each row stacks, every cell beside its column's name. With two
  // columns the name says nothing more: "Use" comes back twelve times in a page.
  return html.replace(/<table>[\s\S]*?<\/table>/g, (t) => {
    const heads = [...t.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((m) => m[1].replace(/<[^>]+>/g, ""));
    if (heads.length < 3) return `<div class="tw">${t}</div>`;
    // Beside its column's name, a stacked cell holds 15 characters on the narrowest phone.
    const narrow = t.replace(
      /<code class="nb">([\w.]{16,30})<\/code>/g,
      (_, name: string) => `<code class="nb">${breaks(name).join("<wbr>")}</code>`,
    );
    const rows = narrow.replace(/<tr>([\s\S]*?)<\/tr>/g, (row) => {
      let i = 0;
      return row.replace(/<td([^>]*)>/g, (_, a) => `<td${a} data-label="${heads[i++] ?? ""}">`);
    });
    const label = Math.max(...heads.slice(1).map((h) => h.length));
    return `<div class="tw" style="--label:${label}ch">${rows}</div>`;
  });
}

/** The sections of a guide, for "On this page": its second-level headings. */
export function sections(html: string) {
  return [...html.matchAll(/<h2 id="([^"]*)"[^>]*>(.*?)<\/h2>/g)].map((m) => ({
    id: m[1],
    title: m[2]
      .replace(/<span class="date">.*?<\/span>/, "")
      .replace(/<[^>]+>/g, "")
      .trim(),
  }));
}

export const guide = async (slug: string) =>
  render(await guideText(slug), { at: guidePath(slug), endpoints: slug === "raw-api" });

/** One sentence of Markdown, for a line of a list. */
export const inline = async (md: string) => (await render(md)).replace(/^<p>|<\/p>\s*$/g, "");
