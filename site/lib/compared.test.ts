// The pages "igdb-kit, fetch and the other clients" and "TypeScript" say what
// was run: `bun scripts/compared.ts` runs it again and prints their tables.
import { expect, test } from "bun:test";
import record from "../data/compared.json";
import { PACKAGES } from "../scripts/compared/packages.ts";
import { figures, linesOf, type Measured, needsOf, packageRow, rowsOf } from "../scripts/compared/tables.ts";
import { guideText } from "./guides";

const [compared, typescript] = await Promise.all([guideText("compared"), guideText("typescript")]);
const needs = needsOf(compared);
const { thirteen, packages } = record;

test("the codes of the page are those that ran", () => {
  const ran = Object.entries(record.needs).map(([need, { codes }]) => [need, codes]);
  expect(needs.map(({ need, ways }) => [need, ways.map(({ code }) => code)])).toEqual(ran);
});

test("the table under each need holds what its codes sent and gave", () => {
  const runs = record.needs as unknown as Record<string, { runs: Record<string, Measured> }>;
  for (const need of needs) expect(need.rows).toEqual(figures(need, runs[need.need]?.runs ?? {}));
});

test("the lines of a cache by hand are counted", () => {
  const [kit, fetch] = needs.at(-1)?.ways.map(({ code }) => linesOf(code)) ?? [];
  expect(kit).toBe(1);
  expect(compared).toContain(`One line with igdb-kit, ${fetch} with \`fetch\`.`);
});

test("the other packages stand at the version that ran, the most mistakes underlined first", () => {
  const [, table = ""] = compared.split("\n## The other packages\n");
  const rows = Object.entries(packages)
    .toSorted(([, a], [, b]) => b.underlined.length - a.underlined.length)
    .map(([name, ran]) => packageRow(name, ran));
  expect(rowsOf(table).slice(1)).toEqual(rows);
  expect(Object.keys(packages)).toEqual(Object.keys(PACKAGES));
});

test("both pages say the day it was", () => {
  const day = new Date(record.on).toLocaleDateString("en-GB", { dateStyle: "long" });
  for (const page of [compared, typescript]) expect(page).toContain(` on ${day}.`);
});

test("each of the thirteen mistakes gets what its row says", () => {
  const rows = rowsOf(typescript.split("\n## Thirteen mistakes\n")[1] ?? "").slice(1);
  expect(rows).toHaveLength(thirteen.length);
  const quoted = (cell: string) => [...cell.matchAll(/`([^`]+)`/g)].map(([, code = ""]) => code);
  for (const [i, [write = "", editor = "", sent = ""]] of rows.entries()) {
    const ran = thirteen[i] as (typeof thirteen)[number];
    const [code = ""] = quoted(write);
    // game.summary is game!.summary in what ran: the first row of a list can be missing.
    expect((PACKAGES["igdb-kit"]?.mistakes[i] ?? "").replace("!", "")).toContain(code);
    expect([code, editor.startsWith("Nothing. igdb-kit stops it")]).toEqual([code, ran.editor === null]);
    if (ran.editor === null)
      expect([ran.requests, ran.says]).toEqual([0, expect.stringContaining(quoted(editor)[0] ?? "")]);
    else for (const words of quoted(editor).filter((w) => /\s/.test(w))) expect(ran.editor).toContain(words);
    expect([code, sent.startsWith("Refused: ")]).toEqual([code, !ran.igdb.startsWith("200 ")]);
    if (sent.startsWith("Refused: ")) expect(ran.igdb).toContain(quoted(sent)[0] ?? "");
    const numbers = [...sent.matchAll(/\b\d[\d,]*\b/g)].map(([n]) => n.replaceAll(",", ""));
    for (const n of numbers.filter((n) => n !== "5")) expect(`${ran.igdb} ${ran.meant}`).toContain(n);
  }
});

test("the page counts them right", () => {
  const words = [
    "none",
    "one",
    "two",
    "three",
    "four",
    "five",
    "six",
    "seven",
    "eight",
    "nine",
    "ten",
    "eleven",
  ];
  const underlined = thirteen.filter((m) => m.editor).length;
  const silent = thirteen.filter((m) => m.igdb.startsWith("200 ")).length;
  expect(underlined).toBe(packages["igdb-kit"].underlined.length);
  expect(typescript).toContain(`The editor underlines ${words[underlined]} of them`);
  expect(typescript).toContain(`${words[silent]} get an answer without an error`);
});

test("a wrong field in JavaScript: igdb-kit says which before it asks, igdb-api-node after", () => {
  const [field, , replaced] = thirteen;
  expect([field?.requests, replaced?.requests, record.misspelled.requests]).toEqual([0, 0, 1]);
  for (const said of [field?.says, record.misspelled.says])
    expect(compared).toContain(`\`${said?.replace(/: .*/, "")}\``);
  expect(record.misspelled.why).toBe("Invalid field name: 'naem'");
  expect(typescript).toContain(`// ${replaced?.says}\n`);
});
