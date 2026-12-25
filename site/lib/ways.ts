// The ways to write one request, set as tabs over an example: igdb-kit's, fetch and Apicalypse.
import record from "../data/by-hand.json";
import { BY_HAND } from "./by-hand";
import { fetchCode, sentCode } from "./code";

/** What scripts/by-hand.ts keeps of an example, once run on IGDB with igdb-kit and without it. */
export type Kept = {
  /** The example it was run for: lib/by-hand.test.ts asks for another run when its code changes. */
  key: string;
  /** What igdb-kit gives, when it is the answer to one request: its rows, the first of them, or a count. */
  gives?: "list" | "first" | "count";
  /**
   * The requests of the code without igdb-kit, as Apicalypse shows them: an
   * empty list where it shows none, no list where a few lines cannot give the
   * answer.
   */
  sent?: { path: string; body: string }[];
  /** igdb-kit sends others, or gives its answer in another shape: under its tabs, Try it runs this code. */
  apart?: true;
};
export const KEPT = record as Record<string, Kept>;

export type Way = {
  id: "fetch" | "apicalypse";
  name: string;
  code: string;
  /** Said under the code. */
  note?: string;
  /** Where the request goes, over its body. */
  to?: string;
};

/** The same answer without igdb-kit. */
export function waysOf(demo = ""): Way[] {
  const { sent, gives = "list" } = KEPT[demo] ?? {};
  if (!sent) return [];
  const { code, note } = BY_HAND[demo] ?? {};
  const [first, second] = sent;
  const fetched =
    code ??
    (first && fetchCode({ endpoint: first.path.replace(/\/count$/, ""), returns: gives }, first.body));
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
          } as const,
        ]
      : []),
  ];
}

/** The example of cache(). */
export const CACHED = "fn-Query.cache";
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
