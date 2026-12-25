// The pages "igdb-kit, fetch and the other clients" and "TypeScript" say what
// was run: `bun scripts/compared.ts` runs it again and writes their tables.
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
import { COVERS, covers } from "./covers";
import { guideText } from "./guides";
import { writtenWith } from "./ways";

const [compared, typescript] = await Promise.all([guideText("compared"), guideText("typescript")]);
const needs = needsOf(compared);
const { thirteen } = record;
const ran = record as unknown as Ran;
const WORDS = "none one two three four five six seven eight nine ten eleven".split(" ");
const Words = (n: number) => WORDS[n]?.replace(/^./, (first) => first.toUpperCase());

test("the codes of the page are those that ran", () => {
  const codes = Object.entries(ran.needs).map(([need, { codes }]) => [need, codes]);
  expect(needs.map(({ need, ways }) => [need, ways.map(({ code }) => code)])).toEqual(codes);
});

test("the table under each need holds what its codes sent and gave", () => {
  for (const need of needs) expect(need.rows).toEqual(figures(need, ran.needs[need.need]?.runs ?? {}));
  expect(compared).toContain(`Each code ran ${WORDS[ran.times]} times.`);
});

test("the figure draws the covers of a run that the table counts", () => {
  const { ways, rows } = needs.find(({ need }) => need === "Twenty covers at once") ?? { ways: [], rows: [] };
  const { runs } = ran.needs["Twenty covers at once"] ?? { runs: {} };
  // As a build draws it with the pictures, then without them.
  const drawn = [true, false].map((has) =>
    covers(() => has)
      .split("<p>")
      .slice(1),
  );
  expect([ran.twenty.length, ...drawn.map(({ length }) => length)]).toEqual([20, ways.length, ways.length]);
  const lost = new Set<string>();
  for (const [i, { name }] of ways.entries()) {
    const { covers: [least, most] = [0, 0], missing = [] } = runs[name] ?? {};
    const came = ran.twenty.filter((id) => !missing.includes(id)).length;
    expect(came).toBeWithin(least, most + 1);
    for (const [shelves, full] of [
      [drawn[0], (id: string) => `/covers/${id}.jpg`],
      [drawn[1], () => "plain"],
    ] as const) {
      expect(shelves?.[i]).toStartWith(`<b>${name}</b> ${came} of 20 covers</p>`);
      const frames = [...(shelves?.[i] ?? "").matchAll(/<span(?: class="(\w+)")?>(?:<img src="([^"]+)")?/g)];
      expect(frames.map(([, plain, src]) => plain ?? src)).toEqual(
        ran.twenty.map((id) => (missing.includes(id) ? "none" : full(id))),
      );
    }
    // The text under the figure: another run refuses more or fewer, and others.
    if (missing.length) expect([least < most, lost.has(String(missing))]).toEqual([true, false]);
    lost.add(String(missing));
  }
  // The caption: the two others send their twenty at once, and each one that IGDB refuses is a cover less.
  const [ours, ...others] = ways.map(({ name }) => ({ name, ...runs[name] }));
  const [few = 0, many] = ours?.requests ?? [];
  expect([few, ours?.refused, others.length]).toEqual([many, [0, 0], 2]);
  for (const { requests, refused: [least, most] = [0, 0], covers: came } of others)
    expect([requests, least > 0, came]).toEqual([[20, 20], true, [20 - most, 20 - least]]);
  const names = others.map(({ name }) => name).join(" and ");
  expect(covers()).toContain(
    `igdb-kit put the twenty queries in ${WORDS[few]} requests. ${names} each sent twenty at once.`,
  );
  expect(compared).toContain(`| ${rows.at(-1)?.join(" | ")} |\n\n${COVERS}\n`);
});

test("the first need takes the same time each way: no code adds a tenth of a second to IGDB's own", () => {
  const [first] = Object.values(ran.needs);
  // `adds` is the time that went by less the waits for IGDB. Those of several requests at once add up to more.
  const ones = Object.values(first?.runs ?? {}).map(({ requests = [], adds = 100 }) => [
    ...requests,
    adds < 100,
  ]);
  expect(ones).toEqual([1, 2, 3].map(() => [1, 1, true]));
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
  const slow = Object.values(ran.packages).filter(({ ms }) => ms > 3_900);
  for (const { requests, covers } of slow) expect([...requests, ...covers]).toEqual([20, 20, 20, 20]);
  expect(compared).toContain(`The ${WORDS[slow.length]} slowest keep to IGDB's four requests a second.`);
});

test("the page says which of the other packages give every cover, and in how long", () => {
  const { "igdb-kit": kit, ...others } = ran.packages;
  const all = Object.values(others).filter(({ covers }) => covers[0] === 20);
  const [least, most] = [Math.min, Math.max].map(
    (of) => WORDS[Math.round(of(...all.map(({ ms }) => ms)) / 1000)],
  );
  expect(compared).toContain(
    `${Words(all.length)} of the ${WORDS[Object.keys(others).length]} [other packages](#the-other-packages) give the twenty too, in ${least} to ${most} seconds: igdb-kit takes ${((kit?.ms ?? 0) / 1000).toFixed(1)}.`,
  );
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
}, 60_000);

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
    // Said in round words, within 5%: IGDB has more games each day.
    const counts = [ran.igdb, ran.meant].flatMap((said) => /"count":(\d+)/.exec(said ?? "")?.[1] ?? []);
    const numbers = sent.replace("PlayStation 5", "").matchAll(/(over |more than )?\b(\d[\d,]*)\b/gi);
    const near = [...numbers].map(([, over, n = ""], i) => {
      const share = Number(counts[i]) / Number(n.replaceAll(",", ""));
      return share < 1.05 && share >= (over ? 1 : 0.95);
    });
    expect([code, near]).toEqual([code, counts.map(() => true)]);
  }
});

test("the page counts them right", () => {
  const count = (of: (one: (typeof thirteen)[number]) => boolean) => thirteen.filter(of).length;
  const underlined = WORDS[count((m) => !!m.editor)];
  const stopped = WORDS[count((m) => !m.editor && !m.requests)];
  expect(typescript).toContain(
    `The editor underlines ${underlined} of them, and igdb-kit stops ${stopped} more`,
  );
  const silent = WORDS[count((m) => m.igdb.startsWith("200 "))];
  expect(typescript).toContain(`${silent} get an answer without an error`);
  // In JavaScript: IGDB refuses the first that leaves, and answers the two others.
  const left = thirteen.filter((m) => m.requests);
  expect(left.map((m) => [m.what, m.igdb.startsWith("200 ")])).toEqual([
    ["a number written as a text", false],
    ["the wrong operator on a list", true],
    ["a wrong id", true],
  ]);
  const [stop, pass] = [count((m) => !m.requests && !!m.says), count((m) => !m.requests && !m.says)];
  expect(typescript).toContain(
    `${Words(stop)} of the thirteen stop there. ${Words(left.length)} still leave: `,
  );
  expect(typescript).toContain(`The last ${WORDS[pass]} show in the answer: `);
});

test("a wrong field in JavaScript: igdb-kit says which before it asks, igdb-api-node after", () => {
  const [field, , replaced] = thirteen;
  expect([field?.requests, replaced?.requests, record.misspelled.requests]).toEqual([0, 0, 1]);
  for (const said of [field?.says, record.misspelled.says])
    expect(compared).toContain(`\`${said?.replace(/: .*/, "")}\``);
  expect(record.misspelled.why).toBe("Invalid field name: 'naem'");
  expect(typescript).toContain(`// ${replaced?.says}\n`);
});
