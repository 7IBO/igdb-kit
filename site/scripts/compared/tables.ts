// The tables of the page "igdb-kit, fetch and the other clients", from
// data/compared.json. lib/compared.test.ts holds the page to them.
import { type Written, writtenWith } from "../../lib/ways.ts";

export type Need = { need: string; ways: Written[]; rows: string[][] };
/** The needs of the page by their headings: how each is written, and the table under it. */
export const needsOf = (md: string): Need[] =>
  md.split(/^## /m).flatMap((part) => {
    const ways = [...part.matchAll(/^```(\w+)\n([\s\S]*?)^```$/gm)].flatMap(
      ([, lang, text = ""]) => writtenWith(text, lang) ?? [],
    );
    return ways.length ? [{ need: part.split("\n", 1)[0] ?? "", ways, rows: rowsOf(part) }] : [];
  });

/** The first table of a text: its head, then its rows. */
const TABLE = /^(\|.*\|\n\|[-| ]+\|\n)((?:\|.*\|\n?)*)/m;
/** Its cells, its head first. */
export const rowsOf = (md: string) =>
  (TABLE.exec(md)?.[0] ?? "")
    .trim()
    .split("\n")
    .filter((_, i) => i !== 1)
    .map((line) =>
      line
        .split("|")
        .slice(1, -1)
        .map((cell) => cell.trim()),
    );

/** The least and the most of several runs. */
export type Range = [least: number, most: number];
/** How many of all of them. */
export type Share = [had: number, of: number];
/** How many names give their game first, and the others with the game that comes first, none in an empty list. */
export type Typed = { first: Share; missed: Record<string, string | null> };
/** What a code sent and gave, once run. */
export type Measured = {
  requests?: Range;
  refused?: Range;
  covers?: Range;
  /** How long the twenty covers took, or one search, in the middle one of the runs. */
  ms?: number;
  /** What the code adds to the time that IGDB takes over its one request, in ms. */
  adds?: number;
  /** The ids of IGDB's tables that the code writes as numbers. */
  ids?: number;
  /** The requests of a first call, of the same call again, and of two at once. */
  calls?: [number, number, number];
  /** Of the twenty covers, those that did not come in the middle run, by the ids of their pictures. */
  missing?: string[];
  /** The short names typed in a search box. */
  short?: Typed;
  /** The whole names. */
  whole?: Typed;
  /** Of all the steps of the short ones, those whose list holds the game. */
  listed?: Share;
  /** The first game listed at each step of one of them. No name where the list is empty. */
  drawn?: { typed: string; name?: string; cover?: string }[];
  /** The games listed for the texts that the page names, and the requests that each took. */
  apart?: Record<string, { requests: number; names: string[] }>;
};
/** What data/compared.json keeps of a package. */
export type Tried = {
  mark: string;
  version: string;
  /** Unknown for a version that npm does not have yet. */
  released?: string;
  /** The mistakes that the editor underlines, by their place. */
  underlined: number[];
  /** In KB. */
  weight: number;
  requests: Range;
  covers: Range;
  ms: number;
};
export type Ran = {
  on: string;
  /** How many times each code asked for the twenty covers. */
  times: number;
  twenty: string[];
  /** What is typed to find each of the twenty: a short name, letter by letter. */
  typed: string[];
  needs: Record<string, { codes: string[]; runs: Record<string, Measured> }>;
  packages: Record<string, Tried>;
  /**
   * What igdb-kit adds to a page before its first query, in KB: the client of `igdb-kit`, that of
   * `igdb-kit/browser`, `imageUrl()` alone, and `igdb-kit/game` whole.
   */
  loads: { client: number; browser: number; imageUrl: number; game: number };
};

/** A figure stays on the line of its unit. */
const seconds = (ms: number, digits: number) => `${(ms / 1_000).toFixed(digits)}\u00a0s`;
const range = ([least, most]: Range) => (least === most ? `${least}` : `${least} to ${most}`);
const sent = (n: number) => (n ? `${n} request${n > 1 ? "s" : ""}` : "none");
/** 100% is every one of them. */
const percent = ([had, of]: Share) => `${had < of ? Math.min(99, Math.round((100 * had) / of)) : 100}%`;
/** The lines of a code, the empty ones left out. */
export const linesOf = (code: string) => code.split("\n").filter((line) => line.trim()).length;
/** The ids a code writes as numbers, in a list: whoever writes it looks them up in IGDB's tables. */
export const idsOf = (code: string) =>
  [...code.matchAll(/= \(([\d,]+)\)/g)].flatMap(([, list = ""]) => list.split(",")).length;

/** The table under a need: a line for each way that ran, with what was counted. */
export function figures(runs: Record<string, Measured> = {}): string[][] {
  const lines = Object.entries(runs).map(([name, ran]) => {
    const { requests, refused, covers, calls = [], short, listed, ms = 0, ids } = ran;
    return {
      "": `**${name}**`,
      // Those of a search box, and the whole names it is given, are the same each way: the page says them in words.
      ...(requests && !listed && { Requests: range(requests) }),
      ...(refused && { Refused: range(refused) }),
      ...(covers && { Covers: range(covers) }),
      ...Object.fromEntries(calls.map((n, i) => [["First call", "Second call", "Two at once"][i], sent(n)])),
      ...(short && { "First, once typed": short.first.join(" of ") }),
      ...(listed && { "In the list, at each letter": percent(listed), "One search": seconds(ms, 2) }),
      ...(ids !== undefined && { "Ids to look up": `${ids}` }),
    };
  });
  return [Object.keys(lines[0] ?? {}), ...lines.map((line) => Object.values(line))];
}

const MONTH = { month: "short", year: "numeric", timeZone: "UTC" } as const;
/** The packages of npm, as the comparison page's last table says them, the most mistakes underlined first. */
export const packageRows = (packages: Ran["packages"]) =>
  Object.entries(packages)
    .toSorted(([, a], [, b]) => b.underlined.length - a.underlined.length)
    .map(([name, { version, released, underlined, covers, requests, ms, weight }]) => {
      const month = released && new Date(released).toLocaleDateString("en-US", MONTH);
      return [
        name === "igdb-kit" ? name : `[${name}](https://www.npmjs.com/package/${name})`,
        // A month and its year stay on one line, as a number and its unit.
        [version, month?.replace(" ", "\u00a0")].filter(Boolean).join(", "),
        `${underlined.length} of 13`,
        `${range(covers)}, with ${range(requests)} request${requests[1] > 1 ? "s" : ""} in ${seconds(ms, 1)}`,
        `${weight}\u00a0KB`,
      ];
    });

/** The day of the run, as both pages write it. */
export const dayOf = ({ on }: Pick<Ran, "on">) =>
  new Date(on).toLocaleDateString("en-GB", { dateStyle: "long", timeZone: "UTC" });

/** A page with the day of the run, and its tables of figures. */
export function written(md: string, ran: Ran) {
  const needs = new Set(needsOf(md).map(({ need }) => need));
  const table = (part: string, rows: string[][]) =>
    part.replace(TABLE, (_, head: string) => {
      const line = (cells: string[]) => `|${cells.map((c) => (c ? ` ${c} ` : " ")).join("|")}|\n`;
      return [head, ...rows.map(line)].join("");
    });
  return md
    .replace(/ on \d+ \w+ \d{4}\./, ` on ${dayOf(ran)}.`)
    .split(/^(?=## )/m)
    .map((part) => {
      const title = /^## (.*)/.exec(part)?.[1] ?? "";
      if (needs.has(title)) return table(part, figures(ran.needs[title]?.runs).slice(1));
      return title === "The other packages" ? table(part, packageRows(ran.packages)) : part;
    })
    .join("");
}
