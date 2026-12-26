// What the search holds, written at build. The pages and their sections go
// with every page; the rest (every method named in the guides, every field of
// every table and the name it had before, every value of an enum with its
// abbreviation, each section with its words) is a file loaded the first time
// the search opens.
import { operators, topicEntries } from "@/lib/functions";
import { type Guide, guides, guideText, slugOf } from "@/lib/guides";
import { allEndpoints, fields, replaced, title } from "@/lib/schema";
import type { Item } from "@/lib/search";
import { allTopics } from "@/lib/topics";
import { enums } from "./enums";
import type { Older } from "./older";

/** The guides, and their sections. */
const guidePages = (of: Guide[]): Item[] => [
  ...of.map((x) => ({
    title: x.title,
    name: x.slug,
    href: x.path,
    kind: x.slug === "getting-started" ? "Start" : "Guide",
  })),
  ...of.flatMap((x) =>
    // A guide ends on where to go next: links to the others, which the search has.
    x.heads
      .filter((h) => h.title !== "Next")
      .map((h) => ({
        title: h.title,
        href: `${x.path}#${h.id}`,
        kind: "Section",
        in: x.title,
      })),
  ),
];
const everyFunction = (base = "") => ({
  title: "All functions",
  name: "functions helpers methods",
  href: `${base}/functions`,
  kind: "Start",
});
/** The pages that the latest docs alone have. */
const others = (): Item[] => [
  { title: "All endpoints", name: "api reference", href: "/reference", kind: "Start" },
  { title: "Changelog", name: "versions releases breaking changes", href: "/changelog", kind: "Start" },
  { title: "openapi.json", name: "openapi swagger specification", href: "/openapi.json", kind: "Start" },
  { title: "Legal notice", name: "contact license", href: "/legal", kind: "About" },
  { title: "Privacy", name: "gdpr personal data cookies", href: "/privacy", kind: "About" },
  { title: "Enums", name: "enums constants values ids", href: "/reference/enums", kind: "Endpoint" },
  ...allEndpoints.map((e) => ({
    title: title(e),
    name: e,
    href: `/reference/${e}`,
    kind: "Endpoint",
  })),
];

/** The pages, and the sections of the guides. */
export const pages = async (): Promise<Item[]> => [
  ...guidePages(await guides()),
  everyFunction(),
  ...others(),
];

/** The words of a guide's Markdown, its code as written: `total_rating`, `a > 80`, `*"zelda"*`. */
const plain = (md: string) =>
  md
    .replace(/```[\s\S]*?```/g, " ")
    // The place of a list or a figure.
    .replace(/<!--.*?-->/g, " ")
    // The line of dashes under a table's headers says nothing.
    .replace(/^\|[\s|:-]+\|$/gm, " ")
    .replace(/^(#+|>|-|\d+\.) /gm, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\*\*/g, "")
    // The lines of a table go, a bar to read is written `\|`.
    .replace(/(?<!\\)\|/g, " ")
    .replace(/\\\|/g, "|")
    .replace(/`/g, "")
    .replace(/\s+/g, " ")
    .trim();

type Topic = {
  path: string;
  title: string;
  entries: { id: string; title: string; text: string }[];
  /** releaseDateFields(): told under its function. */
  helpers: string[];
};
type Operator = { title: string; href: string; in: string; text: string };

/** Each function, on its own page; an operator, in the table of its kind, which a guide need not name. */
const functionItems = (topics: Topic[], operators: Operator[]): Item[] => [
  ...topics.flatMap((t) => [
    ...t.helpers.map((f) => ({ title: `${f}()`, href: `${t.path}#${f}`, kind: "Function", in: t.title })),
    ...t.entries.map((e) => ({
      title: e.title,
      href: `${t.path}#${e.id}`,
      kind: "Function",
      in: t.title,
      also: e.text.replace(/`/g, ""),
    })),
  ]),
  ...operators.map((o) => ({
    title: o.title,
    href: o.href,
    kind: "Function",
    in: o.in,
    also: o.text.replace(/`/g, ""),
  })),
];

/**
 * The words of the guides, part by part, then the functions. A function's own
 * page is where a search for it goes: what the guides name and igdb-kit does
 * not export keeps its first mention.
 */
function told(of: { title: string; path: string; text: string }[], functions: Item[]): Item[] {
  const out: Item[] = [];
  const methods = new Map<string, Item>();
  // In the order of the menu, so a method's first mention is the one that
  // teaches it (where() in Queries, not in Conventions).
  for (const g of of) {
    // Each section, cut at its second-level heading, with its plain words.
    for (const part of g.text.split(/^(?=## )/m)) {
      const head = /^## (.+)$/m.exec(part)?.[1]?.replace(/`/g, "").trim();
      if (head === "Next") continue;
      const href = head ? `${g.path}#${slugOf(head)}` : g.path;
      out.push({ title: head ?? g.title, href, kind: "Text", in: g.title, also: plain(part).slice(0, 4000) });
      // A method the section names (`.withCount()`, `named(`): its first
      // mention is where the search sends.
      for (const [, name = ""] of part.matchAll(/`\.?(\w+)\(/g))
        if (!methods.has(name)) methods.set(name, { title: `${name}()`, href, kind: "Method", in: g.title });
    }
  }
  for (const f of functions) methods.delete(f.title.replace("()", ""));
  return [...out, ...functions, ...methods.values()];
}

/** Every field of every table, the name it had before, and the enums. */
async function reference(): Promise<Item[]> {
  return [
    ...allEndpoints.flatMap((e) =>
      fields(e).map((f) => ({
        title: `${e}.${f.name}`,
        href: `/reference/${e}#field-${f.name}`,
        kind: "Field",
        also: f.description,
      })),
    ),
    // The names IGDB replaced still fill old answers and old code: each leads to the one it has now.
    ...replaced.map(([e, old, now]) => ({
      title: `${e}.${old}`,
      href: now ? `/reference/${e}#field-${now}` : "/guides/raw-api#replaced-fields",
      kind: "Field",
      in: now ? `now ${now}` : "removed by IGDB",
    })),
    ...(await values()),
  ];
}

export async function entries(): Promise<Item[]> {
  const texts = (await guides()).map(async (g) => ({ ...g, text: await guideText(g.slug) }));
  const topics = allTopics.map(async (t) => ({
    path: `/functions/${t.slug}`,
    title: t.title,
    entries: await topicEntries(t),
    helpers: t.items.flatMap((i) => i.split(" ").slice(1)),
  }));
  const functions = functionItems(await Promise.all(topics), [...(await operators()).values()]);
  return [...told(await Promise.all(texts), functions), ...(await reference())];
}

/** All that the search of an earlier version holds: its own guides and functions, and IGDB's tables. */
export async function olderEntries(v: Older): Promise<Item[]> {
  const own = v.guides.flatMap((g) => g.guides);
  const texts = own.map((g) => ({ ...g, text: v.pages.get(g.path)?.text ?? "" }));
  const functions = functionItems(
    v.functions.flatMap((g) => g.topics),
    v.operators,
  );
  return [
    ...guidePages(own),
    everyFunction(v.base),
    ...others(),
    ...told(texts, functions),
    ...(await reference()),
  ];
}

const letters = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** The enums and their values, the ones people meet most first: two of them have a Europe. */
async function values(): Promise<Item[]> {
  const onGames = (used: string[]) => Number(used[0]?.startsWith("games."));
  const all = [...(await enums())].sort(
    (a, b) => onGames(b.used) - onGames(a.used) || b.used.length - a.used.length,
  );
  return all.flatMap((e) => {
    const href = `/reference/${e.table}`;
    const first = e.first.flatMap((id) => e.values.find((v) => v.id === id) ?? []);
    return [
      {
        title: e.name,
        name: `${e.table} ids`,
        href: `${href}#enum`,
        kind: "Enum",
        in: `${e.table} · ${e.values.length} ${e.values.length > 1 ? "values" : "value"}`,
      },
      ...[...first, ...e.values.filter((v) => !first.includes(v))].map((v) => {
        const also = [...new Set([v.label, v.abbreviation, v.by])].filter((x) => x !== undefined);
        // Its other names are shown where igdb-kit's does not say them already: PS5, not Twitch.
        const told = also.filter((x) => !letters(`${e.name}${v.key}`).includes(letters(x)));
        return {
          title: `${e.name}.${v.key}`,
          href: `${href}#${v.key}`,
          kind: "Enum",
          in: [...told, e.table].join(" · "),
          also: also.join(" "),
          id: v.id,
        };
      }),
    ];
  });
}
