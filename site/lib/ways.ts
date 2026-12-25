// The ways to write one request, set as tabs over an example: igdb-kit's, fetch and Apicalypse.
import record from "../data/by-hand.json";
import { BY_HAND } from "./by-hand";
import { fetchCode, readable, sentCode } from "./code";

/** What scripts/by-hand.ts keeps of an example, once run on IGDB with igdb-kit and without it. */
export type Kept = {
  /** The example it was run for: lib/by-hand.test.ts asks for another run when its code changes. */
  key: string;
  /** What igdb-kit gives, when it is the answer to one request: its rows, the first of them, or a count. */
  gives?: "list" | "first" | "count";
  /**
   * The requests as Apicalypse shows them: those of the code without igdb-kit,
   * or igdb-kit's own. An empty list where they are right for a day only, none
   * where igdb-kit is alone.
   */
  sent?: { path: string; body: string }[];
  /**
   * They are igdb-kit's own, and how it sends them: a few lines cannot give
   * its answer, and there is no tab "fetch".
   */
  own?: "one by one" | "in fewer requests" | "in one request";
  /** igdb-kit sends others, or gives its answer in another shape: under its tabs, Try it runs this code. */
  apart?: true;
};
export const KEPT = record as Record<string, Kept>;

const DAY = "its requests hold the ids of the games of the day";
/** The examples shown with igdb-kit alone, and why. Any other has a tab at least beside it. */
export const ALONE: Record<string, string> = {
  awaited: DAY,
  weighted: DAY,
  releases: DAY,
  "fn-GamesQuery.releases": DAY,
  "fn-GamesQuery.weightedPopular": DAY,
  "fn-Executable.toApicalypse": "it sends nothing, and gives the request itself",
};

/** A request as Apicalypse shows it: a clause a line, or as its code writes it when it holds several queries. */
export const written = (path: string, body: string) =>
  path === "multiquery"
    ? body.replace(/^ {4}/gm, "").trim()
    : readable(firstPage(body.replace(/\s+/g, " ").trim()));
/** igdb-kit reads a list on from the last id it has. The first time that is -1, which every row is above. */
const firstPage = (body: string) =>
  body.replace("where id > -1; ", "").replace(/where \((.*)\) & \(id > -1\);/, "where $1;");

/**
 * The requests of a run in the order of the code over them: some leave
 * together, and igdb-kit groups them in an order of its own.
 */
export function asShown<T extends { path: string; body: string }>(demo: string, ran: T[]): T[] {
  const { sent = [] } = KEPT[demo] ?? {};
  // One can hold the ids of the answer before it, which IGDB may have changed since.
  const alike = (body: string) => body.replace(/\d+(?:,\d+)*/g, "7");
  const placeOf = ({ path, body }: T) => {
    const text = written(path, body);
    const place = (is: (shown: string) => boolean) => sent.findIndex((s) => s.path === path && is(s.body));
    const same = place((shown) => shown === text);
    if (same >= 0) return same;
    const near = place((shown) => alike(shown) === alike(text));
    return near >= 0 ? near : sent.length;
  };
  return [...ran].sort((a, b) => placeOf(a) - placeOf(b));
}

export type Way = {
  id: "fetch" | "apicalypse";
  name: string;
  code: string;
  /** Said under the code. */
  note?: string;
  /** Where the request goes, over its body. */
  to?: string;
};

/** What igdb-kit does more with its own requests, which are all that Apicalypse shows. */
function unread(demo: string, sent: number, own: Kept["own"]) {
  if (sent > 1)
    return `IGDB answers each one apart. igdb-kit ${own === "one by one" ? "" : `sends the ${sent} ${own} and `}joins their rows`;
  const [, name] = /^fn-(?:\w+\.)?(\w+)/.exec(demo) ?? [];
  return `IGDB gives its rows as they are. ${name ? `${name}()` : "igdb-kit"} reads them for you`;
}

/** The same request without igdb-kit. */
export function waysOf(demo = ""): Way[] {
  const { sent, gives = "list", own } = KEPT[demo] ?? {};
  if (!sent) return [];
  const { code, note } = BY_HAND[demo] ?? {};
  const [first, second] = sent;
  const fetched = own
    ? undefined
    : (code ??
      (first && fetchCode({ endpoint: first.path.replace(/\/count$/, ""), returns: gives }, first.body)));
  return [
    ...(fetched ? [{ id: "fetch", name: "fetch", code: fetched, note } as const] : []),
    ...(first
      ? [
          {
            id: "apicalypse",
            name: "Apicalypse",
            ...(second
              ? { code: sentCode("apicalypse", sent) }
              : { code: first.body, to: `POST /${first.path}` }),
            note: own && unread(demo, sent.length, own),
          } as const,
        ]
      : []),
  ];
}

/** The examples of cache(). */
export const CACHED = ["fn-Query.cache", "keep"];
/**
 * What a cache is for: the same call again, and two at once. Its proof is not
 * IGDB's answer, the same each time. Held to igdb-kit and to the code by hand
 * by a test.
 */
export const TWICE = ["1 request", "no request, under 1 ms", "1 request, shared by both"];

/** A code of a guide, and what it is written with. */
export type Written = { name: string; lang: string; code: string };

const WITH = /^\/\/ With ([\w-]+)\n([\s\S]+)$/;
/**
 * A block of a guide that opens on "// With fetch". GitHub and the Markdown
 * show such blocks one after the other; the site sets them under tabs, and
 * they copy without that line.
 */
export function writtenWith(text: string, lang = "ts"): Written | undefined {
  const [, name, code] = WITH.exec(text.trim()) ?? [];
  return name && code ? { name, lang, code } : undefined;
}

/** The names that a guide's tabs have a style for, the one shown first at their head. */
const TABS = ["igdb-kit", "fetch", "igdb-api-node"];
/** A group that the tabs would show empty or twice stops the build: the page itself says nothing. */
export function holdTogether(ways: Written[]) {
  const names = ways.map(({ name }) => name);
  if (names[0] !== TABS[0] || names[1] === undefined || new Set(names).size < names.length)
    throw new Error(`Tabs open on igdb-kit, then have each other way once: ${names.join(", ")}`);
  const unknown = names.find((name) => !TABS.includes(name));
  if (unknown) throw new Error(`No tab is named ${unknown}`);
}
