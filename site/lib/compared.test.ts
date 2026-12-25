// The pages "igdb-kit, fetch and the other clients" and "TypeScript" say what
// was run: `bun scripts/compared.ts` runs it again and prints their tables.
import { expect, test } from "bun:test";
import record from "../data/compared.json";
import { MISTAKES, markOf, PACKAGES } from "../scripts/compared/packages.ts";
import {
  dayOf,
  figures,
  linesOf,
  needsOf,
  packageRows,
  type Ran,
  rowsOf,
} from "../scripts/compared/tables.ts";
import { codeErrors } from "../scripts/guide-app.ts";
import { guideText } from "./guides";
import { writtenWith } from "./ways";

const [compared, typescript] = await Promise.all([guideText("compared"), guideText("typescript")]);
const needs = needsOf(compared);
const { thirteen } = record;
const ran = record as unknown as Ran;

test("the codes of the page are those that ran", () => {
  const codes = Object.entries(ran.needs).map(([need, { codes }]) => [need, codes]);
  expect(needs.map(({ need, ways }) => [need, ways.map(({ code }) => code)])).toEqual(codes);
});

test("the table under each need holds what its codes sent and gave", () => {
  for (const need of needs) expect(need.rows).toEqual(figures(need, ran.needs[need.need]?.runs ?? {}));
});

test("the first need takes the same time each way", () => {
  const [first] = Object.values(ran.needs);
  const ms = Object.values(first?.runs ?? {}).map((one) => one.ms ?? 0);
  // Nobody sees a tenth of a second.
  expect([ms.length, Math.max(...ms) - Math.min(...ms) < 100]).toEqual([3, true]);
});

test("the lines of a cache by hand are counted", () => {
  const [kit = "", fetch = ""] = needs.at(-1)?.ways.map(({ code }) => code) ?? [];
  const [asks = ""] = /^async function ask[\s\S]*?^}$/m.exec(fetch) ?? [];
  expect(linesOf(kit)).toBe(1);
  expect(compared).toContain(
    `One line with igdb-kit. With \`fetch\`, ${linesOf(fetch)}, of which ${linesOf(fetch) - linesOf(asks)} for the cache`,
  );
});

test("the other packages stand as they ran, at their version", () => {
  const [, table = ""] = compared.split("\n## The other packages\n");
  expect(rowsOf(table).slice(1)).toEqual(packageRows(ran.packages));
  const marks = Object.entries(PACKAGES).map(([name, uses]) => [name, markOf(uses), uses.version]);
  expect(Object.entries(ran.packages).map(([name, { mark, version }]) => [name, mark, version])).toEqual(
    marks,
  );
  expect(record.mistakes).toBe(markOf(MISTAKES));
  expect(compared).toContain(`- **To load**: ${ran.packages["igdb-kit"]?.weight} KB compressed`);
  // "The two slowest keep to IGDB's four requests a second."
  const slow = Object.values(ran.packages).filter(({ ms }) => ms > 3_900);
  expect(slow.map(({ requests, covers }) => [requests, ...covers])).toEqual([
    [20, 20, 20],
    [20, 20, 20],
  ]);
});

test("both pages say the day it was", () => {
  for (const page of [compared, typescript]) expect(page).toContain(` on ${dayOf(ran)}.`);
});

test("a code by hand compiles in a server of Node.js too, where an answer is unknown", () => {
  const codes = [compared, typescript].flatMap((page) =>
    [...page.matchAll(/^```ts\n([\s\S]*?)^```$/gm)].flatMap(([, text = ""]) => writtenWith(text)?.code ?? []),
  );
  const open = `import { and, createIGDB, GameType, Genre, Platform } from "igdb-kit";
const igdb = createIGDB({ clientId: "", clientSecret: "" });
const ids: number[] = [];
export { and, GameType, Genre, ids, igdb, Platform };\n`;
  const files = new Map(codes.map((code, i) => [`${i}.ts`, open + code]));
  expect(files.size).toBe(8);
  for (const browser of [true, false]) expect(codeErrors(files, { browser })).toEqual([]);
});

test("each of the thirteen mistakes gets what its row says", () => {
  const rows = rowsOf(typescript.split("\n## Thirteen mistakes\n")[1] ?? "").slice(1);
  expect(rows).toHaveLength(thirteen.length);
  const quoted = (cell: string) => [...cell.matchAll(/`([^`]+)`/g)].map(([, code = ""]) => code);
  for (const [i, [write = "", editor = "", sent = ""]] of rows.entries()) {
    const ran = thirteen[i] as (typeof thirteen)[number];
    const [code = ""] = quoted(write);
    expect(PACKAGES["igdb-kit"]?.mistakes[i]).toContain(code);
    expect([code, editor.startsWith("Nothing")]).toEqual([code, ran.editor === null]);
    if (editor.startsWith("Nothing, and it leaves")) expect([ran.requests, ran.says]).toEqual([1, null]);
    else if (ran.editor === null)
      expect([ran.requests, ran.says]).toEqual([0, expect.stringContaining(quoted(editor)[0] ?? "")]);
    else for (const words of quoted(editor).filter((w) => /\s/.test(w))) expect(ran.editor).toContain(words);
    expect([code, sent.startsWith("Refused: ")]).toEqual([code, !ran.igdb.startsWith("200 ")]);
    if (sent.startsWith("Refused: ")) expect(ran.igdb).toContain(quoted(sent)[0] ?? "");
    const numbers = [...sent.replace("PlayStation 5", "").matchAll(/\b\d[\d,]*\b/g)].map(([n]) => n);
    const counts = [ran.igdb, ran.meant].map((said) => Number(/"count":(\d+)/.exec(said ?? "")?.[1]));
    for (const n of numbers) expect(counts).toContain(Number(n.replaceAll(",", "")));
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
  const count = (of: (one: (typeof thirteen)[number]) => boolean) => words[thirteen.filter(of).length];
  const stopped = count((m) => !m.editor && !m.requests);
  expect(typescript).toContain(
    `The editor underlines ${count((m) => !!m.editor)} of them, and igdb-kit stops ${stopped} more`,
  );
  expect(typescript).toContain(`${count((m) => m.igdb.startsWith("200 "))} get an answer without an error`);
  // In JavaScript: IGDB refuses the first, and answers the two others.
  const left = thirteen.filter((m) => m.requests);
  expect(left.map((m) => [m.what, m.igdb.startsWith("200 ")])).toEqual([
    ["a number written as a text", false],
    ["the wrong operator on a list", true],
    ["a wrong id", true],
  ]);
  expect(typescript).toContain("Three of the thirteen still leave: a number written as a text, which IGDB");
});

test("a wrong field in JavaScript: igdb-kit says which before it asks, igdb-api-node after", () => {
  const [field, , replaced] = thirteen;
  expect([field?.requests, replaced?.requests, record.misspelled.requests]).toEqual([0, 0, 1]);
  for (const said of [field?.says, record.misspelled.says])
    expect(compared).toContain(`\`${said?.replace(/: .*/, "")}\``);
  expect(record.misspelled.why).toBe("Invalid field name: 'naem'");
  expect(typescript).toContain(`// ${replaced?.says}\n`);
});
