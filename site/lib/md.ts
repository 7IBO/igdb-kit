import { Marked, type Token, type Tokens } from "marked";
import { BOTH_WAYS, type Pair } from "./both-ways";
import { breaks, inCode } from "./breaks";
import { annotate, codeBlock, highlighter, inked, writtenBlock } from "./code-block";
import { figure } from "./covers";
import { demoFor } from "./demos";
import { EXAMPLES } from "./examples.gen";
import { asPage, topicText } from "./function-text";
import { functionPages, listed } from "./functions";
import { type Guide, guidePath, guideText, slugOf, taught } from "./guides";
import type { Older, OlderPage } from "./older";
import { allEndpoints } from "./schema";
import { isFile, SITE } from "./site";
import { holdTogether, type Written, writtenWith } from "./ways";
import { constants } from "./written";

const GH = "https://github.com/7IBO/igdb-kit/blob/main/packages/igdb-kit/docs/";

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

type Code = Extract<Token, { type: "codespan" }> & {
  /** Keeps no link. */
  plain?: boolean;
  /** Opens its definition: its link stands, whatever the part named before. */
  defined?: boolean;
  /** Stands under "Table": one word is an endpoint there, not a field. */
  table?: boolean;
  /** The whole cell of a table. */
  alone?: boolean;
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
/** Alone in its cell, `.where((g) => g.rating.gt(80))` is a name too, as `.limit(50)` in the next one. */
const CELL = /^\.(\w+)\(\(\w+\) =&gt; [^()]*\([^()]*\)\)$/;

/** Codes that follow each other and write one need several ways: one block, under tabs. */
type Codes = Tokens.Code & { ways?: Written[] };
function underTabs(tokens: Token[]) {
  const out: Token[] = [];
  let ways: Written[] | undefined;
  for (const token of tokens) {
    const own = token.type === "code" ? writtenWith(token.text, token.lang) : undefined;
    if (own && ways) ways.push(own);
    else {
      if (token.type !== "space") ways = own && [own];
      out.push(own ? ({ ...token, ways } as Codes) : token);
    }
  }
  for (const { ways } of out as Codes[]) if (ways) holdTogether(ways);
  return out;
}

/** A call's name in its code, with its brackets when nothing stands between them. */
const nameIn = (name: string) =>
  new RegExp(`${[...name].join("(?:<wbr>)?").replace(".", "\\.")}(?:\\(\\))?(?=[(<])`);

/** `limit = 10` in a coloured call. */
const SET =
  /(?:<span class="t-v">\w+<\/span> )?<span class="t-k">=<\/span> <span class="t-\w">[^<]*<\/span>/g;

const textOf = (html: string) => html.replace(/<[^>]+>/g, "");
/** The characters that a reader sees: an apostrophe, written `&#39;`, is one. */
const lengthOf = (html: string) => textOf(html).replace(/&#?\w+;/g, "&").length;

type Rendering = {
  /** The page's address: its text sends nobody to the part they are reading. */
  at?: string;
  /** Where each function is told: in the docs of an earlier version, on its own pages. */
  pages?: Map<string, string>;
  /** Headings that name a function keep its capitals in their address. */
  names?: boolean;
  /** The demo that runs an example. */
  example?: (code: string) => string | undefined;
  /** What stands under an example, by the name after the language of its code. */
  pairs?: ReadonlyMap<string, Pair>;
  /** Links the endpoints named by one word too: `platforms` is a field or an option in most texts. */
  endpoints?: boolean;
};

/** Markdown to HTML, code highlighted at build, links to other guides kept inside the site. */
export async function render(
  md: string,
  {
    at = "",
    pages: own,
    names = false,
    example = demoFor,
    pairs = BOTH_WAYS,
    endpoints = false,
  }: Rendering = {},
) {
  const h = await highlighter();
  const pages = own ?? (await functionPages());
  const enums = await enumTables();
  let inLink = false;
  // A name leads to its page once in each part, where it comes first: linked
  // each time, a paragraph has up to 38 links.
  let led = new Set<string>();
  const once = (href: string, code: string, call?: string) => {
    if (inLink || led.has(href)) return code;
    led.add(href);
    const link = (text: string) => `<a class="fn" href="${href}">${text}</a>`;
    // `developedBy("Ubisoft")` opens the page of developedBy(), whose example is another studio:
    // the link is on the name, not on what this text gives it.
    return call ? code.replace(nameIn(call), link) : link(code);
  };
  const marked = new Marked({
    hooks: { processAllTokens: underTabs },
    walkTokens(token) {
      if (token.type === "table") {
        for (const row of token.rows)
          row.forEach((c: Tokens.TableCell, at: number) => {
            plainLists(c.tokens);
            const head = token.header[at]?.text;
            for (const t of c.tokens as Code[]) {
              if (head === "Endpoint") t.table = true;
              t.alone = c.tokens.length === 1;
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
      html({ text }) {
        return figure(text.trim()) ?? text;
      },
      code({ text, lang = "", ways }: Codes) {
        if (ways) return writtenBlock(h, ways);
        const [language, name = ""] = lang.split(" ");
        return codeBlock(h, text, language, example, pairs.get(name));
      },
      codespan({ text: raw, plain, defined, table: named, alone }: Code) {
        // Inline code is text: <img src> or QueryOf<"x"> must show, not render.
        const text = raw
          .replace(/&(?![#\w]+;)/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;");
        const shown = inCode(text);
        if (plain) return shown;
        // releaseDate(…), .withCount(), igdb.batch(…), g.mainGames(): its page.
        const call = (CALL.exec(text) ?? ((alone && CELL.exec(text)) || []))[1] ?? "";
        const page = (text.startsWith("g.") && pages.get(`g.${call}`)) || pages.get(call);
        if (page && defined) {
          led.add(page);
          return `<a data-def class="fn" href="${page}">${shown}</a>`;
        }
        if (page) return once(page, shown, call);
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
        const oneWord = endpoints && text !== "search";
        if (allEndpoints.includes(text) && (oneWord || named || text.includes("_")))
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
        if (/^https?:\/\//.test(url) || isFile(url))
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
  // The library's name stays whole on its line, in a text and in an import, and so does IGDB's own client's.
  // Another package's breaks after its scope alone, where a screen reader hears no space.
  html = html
    .replace(
      /(?<=>[^<]*)(?<![\w/@])igdb-(?:kit|api-node)(?![\w/-])(?=[^<]*<(?!\/code))/g,
      '<span class="nb">$&</span>',
    )
    .replace(
      /(?<=>[^<]*)(?<![\w/])(@[\w-]+\/)([\w-]+)(?=[^<]*<(?!\/code))/g,
      '<span class="nb">$1</span><wbr aria-hidden="true"><span class="nb">$2</span>',
    )
    .replace(/<span class="t-s">(?=\s*"igdb-kit[\w/-]*"<)/g, '<span class="t-s nb">');
  // A signature takes the colours of the examples under it. Alone it is no
  // TypeScript: read as a function's first line, its names and types are told apart.
  html = html.replace(/(<p class="call"><code>)([^<]*)(?=<\/code>)/g, (_, open: string, call: string) => {
    const said = call.replace(/&lt;/g, "<").replace(/&amp;/g, "&");
    const [line = ""] = inked(h, `function ${said}`, "ts");
    // What an option is when it is left out stays beside its name: limit = 10.
    const whole = line.replace(SET, (set) => (lengthOf(set) < 30 ? `<span class="nb">${set}</span>` : set));
    return open + whole.replace(/^<span[^>]*>function<\/span>(<span[^>]*>)? /, "$1");
  });
  // A list item that opens on a function in bold is its definition: the
  // signature on a line of its own, the text under it, an anchor to link to.
  // "**`developedBy()` and `publishedBy()`**" defines both, anchored on the first.
  html = html.replace(
    /<li><strong>(<a data-def class="fn" href="[^"]*\/functions\/[^"]*#(\w+)">(?:(?!<\/strong>)[\s\S])*)<\/strong>/g,
    (_, head: string, name: string) => `<li class="def" id="fn-${name}"><span class="sig">${head}</span>`,
  );
  // A wide table scrolls inside its own box, never the page.
  // On a phone each row stacks, every cell beside its column's name. With two
  // columns the name says nothing more: "Use" comes back twelve times in a page.
  return html.replace(/<table>[\s\S]*?<\/table>/g, (t) => {
    const heads = [...t.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/g)].map(([, head]) => textOf(head));
    if (heads.length < 3) return `<div class="tw">${t}</div>`;
    // Beside its column's name, a stacked cell holds 15 characters on the narrowest phone.
    const narrow = t.replace(
      /<code class="nb">([\w.]{16,30})<\/code>/g,
      (_, name: string) => `<code class="nb">${breaks(name).join("<wbr>")}</code>`,
    );
    const rows = narrow.replace(/<tr>([\s\S]*?)<\/tr>/g, (row) => {
      let i = 0;
      return row.replace(/<td([^>]*)>([\s\S]*?)<\/td>/g, (_, a: string, cell: string) => {
        // The name of a row holds on one line, or its last word stands alone under it.
        const name = i === 0 && lengthOf(cell) < 21 ? ' class="nb"' : "";
        return `<td${a}${name} data-label="${heads[i++] ?? ""}">${cell}</td>`;
      });
    });
    const label = Math.max(...heads.slice(1).map(lengthOf));
    // Two ways to write one thing are read side by side, each whole on its line.
    const pair = heads[0] === "Apicalypse" ? " pair" : "";
    // Figures under names: short, they stay a table on a phone, where they are compared at a glance.
    const cells = [...t.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g)];
    const figures = heads[0] === "" && cells.every(([, cell = ""]) => lengthOf(cell) < 17) ? " fig" : "";
    return `<div class="tw${pair}${figures}" style="--label:${label}ch">${rows}</div>`;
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

/** The guides on the raw API name its endpoints, never a field of the same name. */
const ON_ENDPOINTS = ["raw-api", "apicalypse"];
export const guide = async (slug: string) =>
  render(await guideText(slug), { at: guidePath(slug), endpoints: ON_ENDPOINTS.includes(slug) });

/** A page of an earlier version, as it was. Nothing runs in it: the answer would be the latest library's. */
export async function olderText({ base, names, pages }: Older, { path, text: md }: OlderPage) {
  const functions = path.includes("/functions/");
  const { text, pairs } = functions ? asPage(md) : { text: md, pairs: undefined };
  const html = await render(text, {
    at: path,
    pages: names,
    names: functions,
    example: () => undefined,
    pairs,
    endpoints: ON_ENDPOINTS.some((slug) => path.endsWith(`/${slug}`)),
  });
  // Over a code, the renderer says where to get a token: that version's docs do too.
  return html.replace(/ href="(\/[^"#]+)/g, (link, to) =>
    pages.has(base + to) ? ` href="${base}${to}` : link,
  );
}

/** One sentence of Markdown, for a line of a list. */
export const inline = async (md: string, pages?: Map<string, string>) =>
  (await render(md, { pages })).replace(/^<p>|<\/p>\s*$/g, "");

/** The guides by what they help to do, each with what it holds. */
export const guideGroups = (
  of: { label: string; guides: Pick<Guide, "path" | "title" | "lead">[] }[],
  names?: Map<string, string>,
) =>
  Promise.all(
    of.map(async (g) => ({
      id: slugOf(g.label),
      title: g.label,
      lines: await Promise.all(
        g.guides.map(async (x) => ({
          href: x.path,
          title: x.title,
          // After a colon in llms.txt, a sentence of its own here.
          html: (await inline(x.lead, names)).replace(/^[a-z]/, (c) => c.toUpperCase()),
        })),
      ),
    })),
  );

type Told = {
  path: string;
  title: string;
  entries: { id: string; title: string; code: boolean; text: string }[];
};
/** Every function, by topic, each with its first sentence. */
export const functionGroups = (of: Told[], names?: Map<string, string>) =>
  Promise.all(
    of.map(async (t) => ({
      id: t.path.split("/").pop() ?? "",
      title: t.title,
      href: t.path,
      lines: await Promise.all(
        t.entries.map(async (e) => ({
          href: `${t.path}#${e.id}`,
          title: e.title,
          code: e.code,
          html: await inline(e.text, names),
        })),
      ),
    })),
  );
