// What igdb-kit exports, as scripts/functions.ts reads it from its source, and
// where each function is described on the site.
import { slugOf } from "./guides";
import { allTopics, groupOf, type Topic } from "./topics";
import { code, flat, list, told } from "./tsdoc";
import { exported } from "./written";

export type Member = {
  name: string;
  optional: boolean;
  type: string;
  doc: string;
  deprecated?: string;
  /** What it can be, when its type is a name for many words: ParentRelation. */
  values?: string[];
  /** The functions it takes, such as those of `hooks`, each with what it is called with. */
  calls?: Member[];
};
export type Param = {
  name: string;
  optional: boolean;
  rest: boolean;
  type: string;
  members?: Member[];
  values?: string[];
};
/** One thing igdb-kit exports or a query offers, as scripts/functions.ts reads it from the source. */
export type Entry = {
  name: string;
  kind: "function" | "method" | "class" | "const";
  /** The module it is imported from. */
  from: string;
  /** The class or the type that holds a method: Query, IGDBClient. */
  of?: string;
  file: string;
  doc: string;
  deprecated?: string;
  params: Param[];
  /** What it gives, its keys written out when they are few. */
  returns: string;
  /** The same by its type's name: GameRelease | null. */
  returnsName?: string;
  awaited?: boolean;
  /** What the value it gives holds, when it is an object of igdb-kit. */
  gives?: Member[];
  givesName?: string;
  values?: string[];
  /** The fields a …Fields() function gives to select(). */
  fields?: string[];
  extends?: string;
};

export const keyOf = (e: Entry) => (e.of ? `${e.of}.${e.name}` : e.name);
const idOf = (item: string) =>
  item.endsWith(".*") ? groupOf(item).toLowerCase().replace(/ /g, "-") : (item.split(".").at(-1) ?? item);
export const callable = (e?: Entry) => e?.kind === "function" || e?.kind === "method";

/** functions.md holds every page of functions, one under each title, then the enums: where a link to a part of it leads here. */
export function listed(part = "") {
  const topic = allTopics.find((t) => slugOf(t.title) === part);
  return topic ? `/functions/${topic.slug}` : part === "enums" ? "/reference/enums" : "/functions";
}

/** Where each function and method is described: `releaseDate` → /functions/releases#releaseDate. */
export async function functionPages() {
  const all = await exported();
  const out = new Map<string, string>();
  const put = (name: string, href: string) => {
    if (!out.has(name)) out.set(name, href);
  };
  for (const t of allTopics)
    for (const item of t.items)
      for (const one of item.split(" ")) {
        const href = `/functions/${t.slug}#${idOf(one)}`;
        if (one.endsWith(".*")) for (const e of all.filter((x) => `${x.of}.*` === one)) put(e.name, href);
        // get(), list() and delete() say nothing alone: igdb.webhooks.get().
        else put(one.replace(/^Webhooks\./, "webhooks.").replace(/^[A-Z]\w*\./, ""), href);
      }
  return out;
}

/** The operators of a condition, each told in the table of its kind: gte() under Numbers. */
export async function operators() {
  const all = await exported();
  const pages = await functionPages();
  const names = new Map<string, { title: string; href: string; in: string; text: string }>();
  for (const t of allTopics)
    for (const item of t.items.filter((i) => i.endsWith(".*")))
      for (const e of all.filter((x) => `${x.of}.*` === item))
        if (!names.has(e.name))
          names.set(e.name, {
            title: `${e.name}()`,
            href: pages.get(e.name) ?? `/functions/${t.slug}`,
            in: t.title,
            text: flat(e.doc),
          });
  return names;
}

/** The module most of a topic comes from, and what comes from another. A method is not imported. */
export async function topicModules(topic: Topic) {
  const byKey = new Map((await exported()).map((e) => [keyOf(e), e]));
  const modules = new Map<string, string[]>();
  for (const item of topic.items) {
    const e = byKey.get(item.split(" ")[0] ?? item);
    if (e && e.kind !== "method")
      modules.set(e.from, [...(modules.get(e.from) ?? []), code(`${e.name}${callable(e) ? "()" : ""}`)]);
  }
  const [[main] = [""], ...rest] = [...modules].toSorted(([, a], [, b]) => b.length - a.length);
  const others = rest.map(([module, names]) => `${list(names)} from ${code(module)}`);
  return { main, others: others.length ? `but ${list(others)}` : "" };
}

/** The page's sections, for its menu and the list of every function. */
export async function topicEntries(topic: Topic) {
  const all = await exported();
  return topic.items.map((item) => {
    const [main = item, ...fields] = item.split(" ");
    const e = main.endsWith(".*") ? undefined : all.find((x) => keyOf(x) === main);
    const names = main.endsWith(".*") ? all.filter((x) => `${x.of}.*` === main).map((x) => x.name) : [];
    return {
      id: idOf(main),
      title: e ? `${e.name}${callable(e) ? "()" : ""}` : groupOf(main),
      text: e ? summary(e) : [...new Set(names)].map((n) => `\`${n}()\``).join(", "),
      code: Boolean(e),
      ...(fields.length ? { fields } : {}),
    };
  });
}

/**
 * The first sentence of a function's comment, for the list of them all: what
 * a colon opens, an example or a list, stays on its page. A colon inside code
 * or parentheses opens nothing.
 */
export const summary = (e: Entry) =>
  told(e.doc).lead.replace(/^((?:`[^`]*`|\((?:`[^`]*`|[^()`])*\)|[^`(:])*):( .*)?$/, "$1.");
