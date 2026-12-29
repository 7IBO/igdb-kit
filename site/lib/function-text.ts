// The text of a page of functions, for the page itself and for its Markdown.
import { code, list, split, told } from "../../packages/igdb-kit/scripts/functions/tsdoc";
import { BOTH_WAYS, type Pair, type Reading } from "./both-ways";
import { escaped, folded, sentence } from "./details";
import { callable, type Entry, keyOf, type Member, summary, topicModules } from "./functions";
import { groupOf, topicOf } from "./topics";
import { exported } from "./written";

const plainType = (t: string) =>
  t.length <= 60 && !/^[A-Z](\[\])?$|=>|[A-Z]\w* &|^\w+Path|extends|^\{/.test(t);
/** Only the types that say something in a call: not `game: G & Requires<…>`. */
const KNOWN = /^(number|string|boolean|Locale|Date|"|\(|DateInput|EndpointName|ImageSize)/;

/** What can be left out ends in "?", or shows what it is then, as TypeScript writes it: limit = 10. */
const asked = (m: Pick<Member, "name" | "optional" | "byDefault">, type = "") =>
  m.byDefault ? `${m.name}${type} = ${m.byDefault}` : `${m.name}${m.optional ? "?" : ""}${type}`;

/** The call as a reader types it: releaseDate(game, { platform?, fallback = true }). */
function signature(e: Entry, typed = true) {
  if (!callable(e)) return e.name;
  const args = e.params.map((p) => {
    const name = `${p.rest ? "..." : ""}${p.name}`;
    if (p.from) return `(${p.from.join(", ")}) => ${name}`;
    const keys = p.members?.filter((m) => !m.other);
    if (keys && keys.length <= 6) return `{ ${keys.map((m) => asked(m)).join(", ")} }`;
    const type = typed && !p.members && plainType(p.type) && KNOWN.test(p.type) ? `: ${p.type}` : "";
    return asked({ ...p, name }, type);
  });
  return `${e.name}(${args.join(", ")})`;
}
const cell = (t: string) => t.replace(/\s*\n\s*/g, " ").replace(/\|/g, "\\|");

/** A row of options, of keys or of operators: a name, its type, what it is when left out, what it is. */
type Row = { name: string; type: string; byDefault?: string | undefined; doc: string };
/** What most callers set of a long list of options. The others are folded under them. */
export const MAIN: Record<string, string[]> = {
  createIGDB: [
    "clientId",
    "clientSecret",
    "proxyUrl",
    "cache",
    "cacheTtlMs",
    "hooks",
    "tokenStore",
    "limiter",
    "labels",
  ],
};
/**
 * The page has a line for each: the name over its type, and its text beside
 * them, under them on a phone, where the three columns of a table say "Type"
 * and "What it is" on every row. Copy page keeps the table.
 */
type Writer = {
  call: (text: string) => string;
  /** The function's first example, and under it what its row says both ways. */
  example: (block: string, name: string) => string;
  anchor: (id: string) => string;
  /** The first `open` rows, or all of them: a click shows the others. `named` when two lists follow each other. */
  rows: (head: string, of: Row[], open?: number, named?: boolean) => string;
  /** What few readers need, one line until a click. `text` opens it where nothing folds. */
  fold: (title: string, blocks: string[], text?: string) => string;
  /** The functions few readers need, under one heading, at the end of the page. */
  last: (of: { e: Entry; blocks: string[] }[], main: string | undefined) => string;
};
const nameOf = (e: Entry) => `${e.name}${callable(e) ? "()" : ""}`;
const fromOf = (module: string) => `From ${code(module)}.`;
const PAGE: Writer = {
  call: (t) => `<p class="call"><code>${escaped(t)}</code></p>`,
  // The block draws it in its own frame: it is told whose.
  example: (block, name) => (BOTH_WAYS.has(name) ? block.replace("```ts", `$& ${name}`) : block),
  anchor: (id) => `<span id="${id}"></span>`,
  rows: (head, of, open = of.length, named = false) => {
    const said = (rows: Row[]) =>
      `<dl class="opts" aria-label="${head}">\n${rows
        .map(
          (r) =>
            `<div><dt>${nameHtml(r)}${r.type ? ` <span class="ty">${typeHtml(r.type)}</span>` : ""}</dt><dd>\n\n${r.doc}\n\n</dd></div>`,
        )
        .join("\n")}\n</dl>`;
    const rest = of.slice(open);
    const list = rest.length
      ? `${said(of.slice(0, open))}\n\n${folded(`${rest.length} more options`, said(rest))}`
      : said(of);
    return named ? `<p class="opts-of"><code>${head}</code></p>\n\n${list}` : list;
  },
  fold: (title, blocks) => folded(title, blocks.join("\n\n")),
  // A line each: its first sentence, and the rest behind it when there is more to say.
  last: (of, main) => {
    const [from, ...others] = new Set(of.map(({ e }) => e.from));
    // The module they all come from is said once, over the lines.
    const shared = from && from !== main && !others.length ? fromOf(from) : "";
    const lines = of.map(({ e, blocks: all }) => {
      const { lead } = told(e.doc);
      const blocks = all.filter((b) => b !== shared);
      const rest = blocks.filter((b) => b !== lead);
      if (!rest.length) return `<li id="${e.name}">${sentence(`${code(nameOf(e))}: ${lead}`)}</li>`;
      // A sentence that the line cuts at its colon is said whole behind it.
      const more = summary(e) === lead ? rest : blocks;
      return `<li>${folded(`${code(nameOf(e))}: ${summary(e)}`, more.join("\n\n"), { id: e.name })}</li>`;
    });
    return `## Rarely needed\n\n${shared}\n\n<ul class="log">\n${lines.join("\n")}\n</ul>`;
  },
};
const TEXT: Writer = {
  call: (t) => `\`\`\`ts\n${t}\n\`\`\``,
  example: (block, name) => {
    const both = BOTH_WAYS.get(name);
    if (!both) return block;
    const line = ({ code: of, as, gives, note }: Reading) =>
      `| ${[`${code(of)}${as ? ` ${as}` : ""}`, gives, note].map(cell).join(" | ")} |`;
    return `${block}\n\n| ${cell(both.of)} | Gives | |\n|---|---|---|\n${line(both.field)}\n${line(both.call)}`;
  },
  anchor: () => "",
  rows: (head, of) => {
    const typed = of.some((r) => r.type);
    const set = of.some((r) => r.byDefault);
    const coded = (t = "") => t && code(cell(t));
    const line = (r: Row) =>
      `| ${[coded(r.name), ...(typed ? [coded(r.type)] : []), ...(set ? [coded(r.byDefault)] : []), cell(r.doc)].join(" | ")} |`;
    const heads = [head, ...(typed ? ["Type"] : []), ...(set ? ["Default"] : []), ""];
    return `| ${heads.join(" | ")}|\n|${"---|".repeat(heads.length)}\n${of.map(line).join("\n")}`;
  },
  fold: (_, blocks, text) => [text, ...blocks].filter(Boolean).join("\n\n"),
  last: (of) => of.map(({ e, blocks }) => `## ${nameOf(e)}\n\n${blocks.join("\n\n")}`).join("\n\n"),
};
/** The name of an option, and what it is when it is left out: limit = 10. */
const nameHtml = ({ name, byDefault }: Row) =>
  byDefault
    ? `<code>${escaped(name.replace(/\?$/, ""))} <span class="by">= ${escaped(byDefault)}</span></code>`
    : `<code>${escaped(name)}</code>`;
/** A union goes to the next line between two of its types, and "}" never alone. */
const typeHtml = (t: string) =>
  t
    .replace(/ \}/g, "\u00a0}")
    .replace(/\}\[\]/g, "}\u2060[]")
    .split(/ (?=\| )/)
    .map((x) => `<span>${escaped(x)}</span>`)
    .join(" ");
/** R, what was selected, says nothing to a reader: the text beside it does. */
const plain = (type: string) =>
  /^[A-Z]$|^[A-Z] & /.test(type)
    ? ""
    : type
        .replace(/^[A-Z]\[\]$|^\[[A-Z], [A-Z]\]$/, "array")
        .replace(/^[A-Z](?= \| null$)/, "object")
        .replace(/<[A-Z]>/g, "");

const rowOf = (m: Member): Row => ({
  name: `${m.name}${m.optional || m.other ? "?" : ""}`,
  type: plain(m.type),
  byDefault: m.byDefault,
  doc: [m.doc.split("\n\n```")[0], m.values && `${oneOf(m.values)}.`].filter(Boolean).join(" "),
});
/** An option as a page says it: with another default, the same text is another option. */
const saidOf = (m: Member) => m.doc && `${m.doc}\n${m.byDefault ?? ""}`;
const oneOf = (values: string[]) => `One of ${values.map((v) => code(`"${v}"`)).join(", ")}`;

/** What a call gives, in words when its type is a class a reader never names. */
const GIVES: Record<string, string> = {
  "Expanded[]": "the rows, each id under `key` replaced by its row.",
  RelatedGames:
    "`parent`, as `parentGame()` gives it, and a list for each relation: `dlcs`, `expansions`, `standalone_expansions`, `remakes`, `remasters`, `expanded_games`, `ports`, `forks` and `bundles`.",
  "R | null": "the row, or `null`.",
  R: "the row.",
  "R[]": "the rows, as selected.",
  "Map<number, R[]>": "a `Map` from each id to its rows.",
  "Map<string, R>": "a `Map` from each id found to its game.",
  "AsyncGenerator<R>": "the rows one by one, for `for await`.",
  "AsyncGenerator<R[]>": "the rows a page at a time, for `for await`.",
};
const SILENT = new Set([
  "this",
  "QueryOf",
  "Condition",
  "View",
  "Selection",
  "void",
  "T",
  "",
  "BestImageFields",
  "ItemOf | null",
  "IGDBClient",
  "BatchResult",
]);

/** What the page has said already, so that it says it once. */
type Said = {
  gives: Map<string, string>;
  values: Map<string, string>;
  options: { of: string; has: Map<string, string> }[];
  /** The options of execute(), which most methods take too. */
  common: Map<string, string>;
};

function section(
  e: Entry,
  helpers: Entry[],
  said: Said,
  from: string | undefined,
  view: Writer,
  guide?: Taught,
) {
  const { gives: shown, options: seen } = said;
  const { lead, blocks, more } = told(e.doc);
  const call = signature(e);
  const out: string[] = [];
  if (e.from !== from && e.kind !== "method") out.push(fromOf(e.from));
  // first() under "first()" says nothing more.
  if (callable(e) && e.params.length) out.push(view.call(call));
  const { notes, rest: rare } = split(more);
  out.push(lead, ...blocks.map((b) => view.example(b, e.name)), ...notes);
  for (const p of e.params) {
    if (p.values) {
      const key = p.values.join();
      const before = said.values.get(key);
      if (before) out.push(`${code(p.name)} takes the same values as in ${code(`${before}()`)}.`);
      // Said by the text of the function already, with more on each.
      else if (!p.values.every((v) => e.doc.includes(`\`${v}\``)))
        out.push(`${code(p.name)} is one of ${p.values.map((v) => code(`"${v}"`)).join(", ")}.`);
      if (!before) said.values.set(key, e.name);
    }
    if (!p.members?.length) continue;
    const several = e.params.filter((x) => x.members?.length).length > 1;
    // releasesByPlatform() takes the options of releaseDate(): said, not repeated.
    const from = seen.find((x) => p.members?.every((m) => m.doc && x.has.get(m.name) === saidOf(m)));
    if (from && p.members.length > 1) {
      const names = p.members.map((m) => code(m.name));
      out.push(`${list(names)} are those of ${code(`${from.of}()`)}.`);
    } else {
      seen.push({ of: e.name, has: new Map(p.members.map((m) => [m.name, saidOf(m)])) });
      // signal, priority and batch come back under ten methods, 94 words each time.
      const shared = p.members.filter((m) => e.name !== "execute" && said.common.get(m.name) === saidOf(m));
      const own = p.members.filter((m) => !shared.includes(m));
      const main = MAIN[e.name];
      const place = (m: Member) => (main?.includes(m.name) ? main.indexOf(m.name) : 99);
      if (main) own.sort((a, b) => place(a) - place(b));
      if (own.length) out.push(view.rows(several ? p.name : "Option", own.map(rowOf), main?.length, several));
      if (shared.length)
        out.push(
          `${list(shared.map((m) => code(m.name)))} ${shared.length > 1 ? "are those" : "is that"} of ${code("execute()")}.`,
        );
      for (const m of own)
        if (m.calls)
          out.push(
            view.fold(
              `The functions of ${code(m.name)}`,
              [view.rows("Function", m.calls.map(rowOf))],
              `The functions of ${code(m.name)}, each with what it is called with:`,
            ),
          );
    }
  }
  for (const f of helpers) {
    // The list says what the first sentence would: which fields.
    const { lead: which, more: rest } = told(f.doc);
    const list = f.fields?.map(code).join(", ");
    out.push(
      `${view.anchor(f.name)}**Select its fields** with ${code(`...${signature(f)}`)}${list ? `: ${list}.` : `. ${which}`}`,
      ...rest,
    );
  }
  const given = e.returnsName ?? "";
  if (GIVES[given]) out.push(`**Returns** ${GIVES[given]}`);
  else if (callable(e) && !SILENT.has(given)) {
    const name = e.givesName ?? "";
    const before = shown.get(name);
    if (before) out.push(`**Returns** ${code(given)}, the same as ${code(`${before}()`)}.`);
    else if (e.gives?.length) {
      shown.set(name, e.name);
      const what = { "": "an object", "[]": "an array of objects" }[given] ?? code(given);
      out.push(`**Returns** ${what}:`, view.rows("Key", e.gives.map(rowOf)));
    } else out.push(`**Returns** ${code(e.returns)}.${e.values ? ` ${oneOf(e.values)}.` : ""}`);
  }
  const own = e.kind === "class" ? e.gives?.filter((m) => m.name !== "name") : undefined;
  if (own?.length) out.push(view.rows("Property", own.map(rowOf)));
  if (rare.length) out.push(view.fold(`More about ${code(nameOf(e))}`, rare));
  if (guide) out.push(`In the guides: [${guide.title}](${guide.href}).`);
  return out.filter(Boolean);
}

/** Where a guide teaches a function, by the function's name; a guide or its section, by its address. */
export type Taught = { title: string; href: string };
export async function topicText(slug: string, forPage: boolean, taught = new Map<string, Taught>()) {
  const topic = topicOf(slug);
  if (!topic) throw new Error(`No topic ${slug}`);
  const all = await exported();
  const byKey = new Map(all.map((e) => [keyOf(e), e]));
  const get = (key: string) => {
    const e = byKey.get(key);
    if (!e) throw new Error(`${slug} names ${key}, which igdb-kit does not have`);
    return e;
  };
  const view = forPage ? PAGE : TEXT;
  const rare = new Set(topic.rare);
  const open = topic.items.filter((i) => !rare.has(i));
  const { main: from, others } = await topicModules(topic);
  const imported = from && ` Imported from ${code(from)}${others && `, ${others}`}.`;
  const runs = get("Executable.execute").params.flatMap((p) => p.members ?? []);
  const said: Said = {
    gives: new Map(),
    values: new Map(),
    options: [],
    common: new Map(runs.map((m) => [m.name, saidOf(m)])),
  };
  const parts = open.map((item) => {
    const [main = item, ...fields] = item.split(" ");
    if (main.endsWith(".*")) {
      const list = all.filter((e) => `${e.of}.*` === main && !e.deprecated);
      const rows = list.map((e) => ({ name: signature(e, false), type: "", doc: e.doc }));
      return `## ${groupOf(main)}\n\n${view.rows("Operator", rows)}`;
    }
    const e = get(main);
    return `## ${nameOf(e)}\n\n${section(e, fields.map(get), said, from, view, taught.get(e.name)).join("\n\n")}`;
  });
  if (topic.rare) {
    // Already behind a click: nothing more folds in it.
    const opened = { ...view, fold: TEXT.fold };
    const last = topic.rare.map(get);
    parts.push(
      view.last(
        last.map((e) => ({ e, blocks: section(e, [], said, from, opened, taught.get(e.name)) })),
        from,
      ),
    );
  }
  const read = topic.read.flatMap((at) => taught.get(`/guides/${at}`) ?? []);
  const guides = read.length ? `\n\nIn the guides: ${list(read.map((g) => `[${g.title}](${g.href})`))}.` : "";
  return `# ${topic.title}\n\n${topic.lead}${imported}${guides}\n\n${parts.join("\n\n")}\n`;
}

/** The cells of a table's line, a bar in one written `\\|`. */
const cells = (line: string) =>
  line
    .slice(1, -1)
    .split(/(?<!\\)\|/)
    .map((c) => c.trim().replace(/\\\|/g, "|"));
const bare = (code: string) => code.replace(/^`|`$/g, "");
/** A line of the table under an example: "`first_release_date` as a date", what it gives, and why. */
const readingOf = (line: string) => {
  const [first = "", gives = "", note = ""] = cells(line);
  const [, of = "", as] = /^`([^`]+)`(?: (.+))?$/.exec(first) ?? [];
  return { code: of, as, gives, note };
};

/**
 * A page of functions kept as Markdown, drawn as today's: the call under a
 * name, the lists of options and of keys, and under an example what its row
 * says both ways. `pairs` holds those, by the name its code is given.
 */
export function asPage(md: string) {
  const pairs = new Map<string, Pair>();
  const text = md
    .replace(
      /^(## .+\n\n(?:From `.+`\.\n\n)?)```ts\n(.+)\n```$/gm,
      (_, head: string, call: string) => head + PAGE.call(call),
    )
    .replace(
      /^\| ([A-Za-z]+) \|( Type \|)?( Default \|)? \|\n\|[|-]+\|\n((?:\|.*\|\n?)+)/gm,
      (_, head, typed, set, lines) => {
        const rows = lines.trim().split("\n").map(cells);
        const of = rows.map(([name = "", ...rest]: string[]) => ({
          name: bare(name),
          type: typed ? bare(rest[0] ?? "") : "",
          byDefault: set ? bare(rest[typed ? 1 : 0] ?? "") : undefined,
          doc: rest.at(-1) ?? "",
        }));
        // Two lists under one function are each called by what they are passed as.
        return `${PAGE.rows(head, of, of.length, /^[a-z]/.test(head))}\n`;
      },
    )
    .replace(
      /^```ts\n((?:(?!```)[\s\S])+)\n```\n\n\| (.+) \| Gives \| \|\n\|[|-]+\|\n(.+)\n(.+)$/gm,
      (_, example: string, of: string, field: string, call: string) => {
        const name = `pair-${pairs.size}`;
        pairs.set(name, { of, field: readingOf(field), call: readingOf(call) });
        return `\`\`\`ts ${name}\n${example}\n\`\`\``;
      },
    )
    .replace(
      /^\*\*Select its fields\*\* with `\.\.\.(\w+)/gm,
      (line, name: string) => PAGE.anchor(name) + line,
    );
  return { text, pairs };
}
