// A function of igdb-kit as read.ts finds it in the source, and the line that
// says it in functions.md and in the lists of the docs site.
import { groupOf, type Topic } from "./topics";
import { code, list, told } from "./tsdoc";

export type Member = {
  name: string;
  optional: boolean;
  type: string;
  doc: string;
  /** What it is when it is left out, as code: 10, "asc". A behaviour is said in `doc`. */
  byDefault?: string | undefined;
  deprecated?: string | undefined;
  /** Only in another form of the object than its first: `proxyUrl`, beside `clientId`. */
  other?: boolean | undefined;
  /** What it can be, when its type is a name for many words: ParentRelation. */
  values?: string[] | undefined;
  /** The functions it takes, such as those of `hooks`, each with what it is called with. */
  calls?: Member[] | undefined;
};
export type Param = {
  name: string;
  optional: boolean;
  rest: boolean;
  type: string;
  /** What it is when it is left out: sort(field, direction = "asc"). */
  byDefault?: string | undefined;
  /** The parameters of the function that builds it, when it is a text or such a function: where((fields) => condition). */
  from?: string[] | undefined;
  members?: Member[] | undefined;
  values?: string[] | undefined;
};
/** One thing igdb-kit exports or a query offers, as read.ts finds it in the source. */
export type Entry = {
  name: string;
  kind: "function" | "method" | "class" | "const";
  /** The module it is imported from. */
  from: string;
  /**
   * The class or the type that holds a method: Query, IGDBClient. The module, for a function that takes
   * the name of another one: igdb-kit/browser.
   */
  of?: string | undefined;
  file: string;
  doc: string;
  deprecated?: string | undefined;
  params: Param[];
  /** What it gives, its keys written out when they are few. */
  returns: string;
  /** The same by its type's name: GameRelease | null. */
  returnsName?: string | undefined;
  awaited?: boolean | undefined;
  /** What the value it gives holds, when it is an object of igdb-kit. */
  gives?: Member[] | undefined;
  givesName?: string | undefined;
  values?: string[] | undefined;
  /** The fields a …Fields() function gives to select(). */
  fields?: string[] | undefined;
  extends?: string | undefined;
};

export const keyOf = (e: Entry) => (e.of ? `${e.of}.${e.name}` : e.name);
export const callable = (e?: Entry) => e?.kind === "function" || e?.kind === "method";
/** The anchor of an item of a topic on its page. */
export const idOf = (item: string) =>
  item.endsWith(".*") ? groupOf(item).toLowerCase().replace(/ /g, "-") : (item.split(".").at(-1) ?? item);

/**
 * The module most of a topic comes from, and what comes from another. A method is not imported, and the
 * functions few readers need do not choose the module: their page opens on the others.
 */
export function topicModules(topic: Topic, all: Entry[]) {
  const byKey = new Map(all.map((e) => [keyOf(e), e]));
  const modules = new Map<string, { names: string[]; common: number }>();
  for (const item of topic.items) {
    const e = byKey.get(item.split(" ")[0] ?? item);
    if (!e || e.kind === "method") continue;
    const of = modules.get(e.from) ?? { names: [], common: 0 };
    of.names.push(code(`${e.name}${callable(e) ? "()" : ""}`));
    if (!topic.rare?.includes(item)) of.common++;
    modules.set(e.from, of);
  }
  const [[main] = [""], ...rest] = [...modules].sort(([, a], [, b]) => b.common - a.common);
  const others = rest.map(([module, { names }]) => `${list(names)} from ${code(module)}`);
  return { main, others: others.length ? `but ${list(others)}` : "" };
}

/** A line for each item of a topic. One for a whole class names its methods, without those that are gone. */
export function topicEntries(topic: Topic, all: Entry[]) {
  return topic.items.map((item) => {
    const [main = item, ...fields] = item.split(" ");
    const e = main.endsWith(".*") ? undefined : all.find((x) => keyOf(x) === main);
    const names = all.filter((x) => `${x.of}.*` === main && !x.deprecated).map((x) => x.name);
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
