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
/** What a code sent and gave, once run. */
export type Measured = {
  requests?: Range;
  refused?: Range;
  covers?: Range;
  ms?: number;
  /** What the code adds to the time that IGDB takes over its one request, in ms. */
  adds?: number;
  /** The requests of a first call, of the same call again, and of two at once. */
  calls?: [number, number, number];
  /** Of the twenty covers, those that did not come in the middle run, by the ids of their pictures. */
  missing?: string[];
};
/** What data/compared.json keeps of a package. */
export type Tried = {
  mark: string;
  version: string;
  released: string;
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
  needs: Record<string, { codes: string[]; runs: Record<string, Measured> }>;
  packages: Record<string, Tried>;
};

const range = ([least, most]: Range) => (least === most ? `${least}` : `${least} to ${most}`);
const sent = (n: number) => (n ? `${n} request${n > 1 ? "s" : ""}` : "none");
/** The lines of a code, the empty ones left out. */
export const linesOf = (code: string) => code.split("\n").filter((line) => line.trim()).length;
/** The ids a code writes as numbers, in a list. */
const ids = (code: string) =>
  [...code.matchAll(/= \(([\d,]+)\)/g)].flatMap(([, list = ""]) => list.split(",")).length;

/** The table under a need, as its codes and their runs say it: a line for each way. */
export function figures({ ways }: Need, runs: Record<string, Measured>): string[][] {
  const looked = ways.some(({ code }) => ids(code));
  const lines = ways.map(({ name, code }) => {
    const { requests, refused, covers, calls = [] } = runs[name] ?? {};
    return {
      "": `**${name}**`,
      ...(requests && { Requests: range(requests) }),
      ...(refused && { Refused: range(refused) }),
      ...(covers && { Covers: range(covers) }),
      ...Object.fromEntries(calls.map((n, i) => [["First call", "Second call", "Two at once"][i], sent(n)])),
      ...(looked ? { "Ids to look up": `${ids(code)}` } : {}),
    };
  });
  return [Object.keys(lines[0] ?? {}), ...lines.map((line) => Object.values(line))];
}

/** The packages of npm, as the comparison page's last table says them, the most mistakes underlined first. */
export const packageRows = (packages: Ran["packages"]) =>
  Object.entries(packages)
    .toSorted(([, a], [, b]) => b.underlined.length - a.underlined.length)
    .map(([name, { version, released, underlined, covers, requests, ms, weight }]) => {
      const month = new Date(released).toLocaleDateString("en-US", {
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      });
      return [
        name === "igdb-kit" ? name : `[${name}](https://www.npmjs.com/package/${name})`,
        // A month and its year stay on one line, as a number and its unit.
        `${version}, ${month.replace(" ", "\u00a0")}`,
        `${underlined.length} of 13`,
        `${range(covers)}, with ${range(requests)} requests in ${(ms / 1_000).toFixed(1)}\u00a0s`,
        `${weight}\u00a0KB`,
      ];
    });

/** The day of the run, as both pages write it. */
export const dayOf = ({ on }: Pick<Ran, "on">) =>
  new Date(on).toLocaleDateString("en-GB", { dateStyle: "long", timeZone: "UTC" });

/** A page with the day of the run, and its tables of figures. */
export function written(md: string, ran: Ran) {
  const needs = new Map(needsOf(md).map((need) => [need.need, need]));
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
      const need = needs.get(title);
      if (need) return table(part, figures(need, ran.needs[title]?.runs ?? {}).slice(1));
      return title === "The other packages" ? table(part, packageRows(ran.packages)) : part;
    })
    .join("");
}
