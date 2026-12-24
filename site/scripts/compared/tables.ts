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

/** The first table of a text, its head first. */
export const rowsOf = (md: string) =>
  (/^\|.*\|\n\|[-| ]+\|\n(?:\|.*\|\n?)+/m.exec(md)?.[0] ?? "")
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
  requests?: number;
  refused?: Range;
  covers?: Range;
  /** The requests of a first call, of the same call again, and of two at once. */
  calls?: [number, number, number];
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
      ...(requests === undefined ? {} : { Requests: `${requests}` }),
      ...(refused && { Refused: range(refused) }),
      ...(covers && { Covers: range(covers) }),
      ...Object.fromEntries(calls.map((n, i) => [["First call", "Second call", "Two at once"][i], sent(n)])),
      ...(looked ? { "Ids to look up": `${ids(code)}` } : {}),
    };
  });
  return [Object.keys(lines[0] ?? {}), ...lines.map((line) => Object.values(line))];
}

/** A package of npm, as the comparison page's last table says it. */
export function packageRow(
  name: string,
  ran: { version: string; released: string; underlined: number[]; covers: number[]; ms: number },
) {
  const month = new Date(ran.released).toLocaleDateString("en-US", { month: "short", year: "numeric" });
  return [
    name === "igdb-kit" ? name : `[${name}](https://www.npmjs.com/package/${name})`,
    `${ran.version}, ${month}`,
    `${ran.underlined.length} of 13`,
    // The number and its unit stay on one line.
    `${range(ran.covers as Range)}, in ${(ran.ms / 1_000).toFixed(1)}\u00a0s`,
  ];
}
