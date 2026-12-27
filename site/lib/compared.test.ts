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
import { DRAWN, OWN, plainly, stepsOf, TYPED } from "../scripts/compared/typed.ts";
import { codeErrors } from "../scripts/guide-app.ts";
import { figure, PICTURES } from "./covers";
import { guideText } from "./guides";
import { writtenWith } from "./ways";

const [compared, typescript, production] = (await Promise.all(
  ["compared", "typescript", "production"].map((slug) => guideText(slug)),
)) as [string, string, string];
const needs = needsOf(compared);
const { thirteen } = record;
const ran = record as unknown as Ran;
const WORDS = "none one two three four five six seven eight nine ten eleven".split(" ");
const Words = (n: number) => WORDS[n]?.replace(/^./, (first) => first.toUpperCase());
const sent = (n: number) => `${WORDS[n]} request${n > 1 ? "s" : ""}`;
/** Whether a page has a sentence: a failure shows the sentence alone, not the page. */
const says = (page: string, sentence: string) =>
  expect([sentence, page.includes(sentence)]).toEqual([sentence, true]);

test("the codes of the page are those that ran", () => {
  const codes = Object.entries(ran.needs).map(([need, { codes }]) => [need, codes]);
  expect(needs.map(({ need, ways }) => [need, ways.map(({ code }) => code)])).toEqual(codes);
});

test("the table under each need holds what its codes sent and gave", () => {
  for (const need of needs) expect(need.rows).toEqual(figures(ran.needs[need.need]?.runs));
  says(compared, `Each code ran ${WORDS[ran.times]} times.`);
});

test("the figure draws the covers of a run that the table counts", () => {
  const { ways, rows } = needs.find(({ need }) => need === "Twenty covers at once") ?? { ways: [], rows: [] };
  const { runs } = ran.needs["Twenty covers at once"] ?? { runs: {} };
  // As a build draws it with the pictures, then without them.
  const drawn = [true, false].map((has) =>
    figure("<!-- covers -->", () => has)
      ?.split("<p>")
      .slice(1),
  );
  expect([ran.twenty.length, ...drawn.map((all) => all?.length)]).toEqual([20, ways.length, ways.length]);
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
  says(
    figure("<!-- covers -->") ?? "",
    `igdb-kit put the twenty queries in ${sent(few)}. ${names} each sent twenty at once.`,
  );
  says(compared, `| ${rows.at(-1)?.join(" | ")} |\n\n<!-- covers -->\n`);
});

const box = ran.needs["A search as you type"]?.runs ?? {};
test("a search box is asked twenty short names letter by letter, and a hundred whole ones", () => {
  expect(ran.typed.filter((text) => !Object.values(TYPED).includes(text))).toEqual([]);
  const steps = ran.typed.flatMap(stepsOf).length;
  for (const [way, { requests, short, whole, listed }] of Object.entries(box)) {
    expect([way, requests, listed?.[1]]).toEqual([way, [1, 1], steps]);
    expect([way, short?.first[1], whole?.first[1]]).toEqual([way, 20, 100]);
  }
  says(compared, "Each search takes one request, whichever way.");
  expect([stepsOf("red dead 2"), stepsOf("gta")]).toEqual([
    ["red", "red d", "red de", "red dea", "red dead", "red dead 2"],
    ["gta"],
  ]);
  expect(["Marvel's Spider-Man", "Pokémon Épée", "Uncharted 4: A Thief’s End"].map(plainly)).toEqual([
    "marvels spider man",
    "pokemon epee",
    "uncharted 4 a thiefs end",
  ]);
});

test("the page says what the searches by hand miss, and what igdb-kit takes for it", () => {
  const { "igdb-kit": kit, fetch: filter, [OWN.name]: own } = box;
  says(compared, "IGDB's own `search` takes whole words: `porta` gives it Porta Nubi.");
  expect(own?.drawn?.find(({ typed }) => typed === "porta")?.name).toBe("Porta Nubi");
  says(compared, "it loses names typed without their apostrophe, or with their Roman numeral");
  const lost = filter?.whole?.missed ?? {};
  expect(Object.keys(lost).filter((name) => !/['’]|\b[IVX]+\b/.test(name))).toEqual([]);
  says(compared, "it has nothing for `marvels spider man`, nor for `grand theft auto iii`");
  for (const name of ["Marvel's Spider-Man", "Grand Theft Auto III"]) expect(lost[name]).toBeNull();
  says(compared, "`searchAll()` has neither gap.");
  expect([kit?.short?.missed, kit?.whole?.missed]).toEqual([{}, {}]);
  says(compared, "IGDB's own `search` found [the hundred](#a-search-as-you-type)");
  expect(own?.whole?.missed).toEqual({});
  says(compared, "hence a tenth of a second more");
  expect(Math.round(((kit?.ms ?? 0) - (filter?.ms ?? 0)) / 100)).toBe(1);
});

test("the second figure draws the first game that each way lists at each letter", () => {
  const drawn = Object.entries(box).map(([way, { drawn = [] }]) => ({ way, drawn }));
  const [kit, filter, client, own] = drawn;
  expect([filter?.drawn, client?.drawn]).toEqual([kit?.drawn, kit?.drawn]);
  const lines = [{ ...kit, way: "igdb-kit, fetch and igdb-api-node" }, own];
  for (const has of [true, false]) {
    const [, ...lists] = figure("<!-- typing -->", () => has)?.split("<table") ?? [];
    expect(lists).toHaveLength(lines.length);
    for (const [i, line] of lines.entries()) {
      const list = lists[i] ?? "";
      says(list, `<caption><b>${line?.way}</b></caption>`);
      expect([...list.matchAll(/<th scope="col">([^<]*)</g)].map(([, typed]) => typed)).toEqual(
        stepsOf(DRAWN),
      );
      const cells = [...list.matchAll(/<td><span(?: class="(\w+)")?>(.*?)<\/span><\/td>/g)];
      expect(cells.map(([, plain = "", inside = ""]) => [plain, inside])).toEqual(
        (line?.drawn ?? []).map(({ name, cover }) => [
          cover ? (has ? "" : "plain") : "none",
          expect.stringContaining(
            cover && has ? `src="/covers/${cover}.jpg" alt="${name}"` : (name ?? "nothing"),
          ),
        ]),
      );
    }
  }
  expect(PICTURES).toEqual(
    expect.arrayContaining(drawn.flatMap((way) => way.drawn.flatMap(({ cover }) => cover ?? []))),
  );
  says(compared, "|\n\n<!-- typing -->\n");
});

test("IGDB's own search ranks its rows like the codes of the page", () => {
  const ways = needs.find(({ need }) => need === "A search as you type")?.ways ?? [];
  const ranks = (code = "") =>
    /const plain = [\s\S]*? : 0\);\n/.exec(code.replaceAll(": Game) =>", ") =>"))?.[0];
  const [, ...hand] = [...ways.map(({ code }) => code), OWN.code].map(ranks);
  expect(hand[0]).toContain("plain(name) === plain(typed)");
  expect(hand).toEqual([hand[0], hand[0], hand[0]]);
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
  says(
    compared,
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
  const slow = Object.values(ran.packages).filter(({ ms }) => ms > 3_900);
  for (const { requests, covers } of slow) expect([...requests, ...covers]).toEqual([20, 20, 20, 20]);
  says(compared, `The ${WORDS[slow.length]} slowest keep to IGDB's four requests a second.`);
});

test("the page says which of the other packages give every cover, and in how long", () => {
  const { "igdb-kit": kit, ...others } = ran.packages;
  const all = Object.values(others).filter(({ covers }) => covers[0] === 20);
  const [least, most] = [Math.min, Math.max].map(
    (of) => WORDS[Math.round(of(...all.map(({ ms }) => ms)) / 1000)],
  );
  says(
    compared,
    `${Words(all.length)} of the ${WORDS[Object.keys(others).length]} [other packages](#the-other-packages) give the twenty too, in ${least} to ${most} seconds: igdb-kit takes ${((kit?.ms ?? 0) / 1000).toFixed(1)}.`,
  );
});

test("the pages say what igdb-kit weighs", () => {
  const { client, browser, imageUrl, game } = ran.loads;
  says(
    compared,
    `- **To load**: ${ran.packages["igdb-kit"]?.weight} KB compressed, on your server. In a browser, the client of [\`igdb-kit/browser\`](production.md#from-the-browser) takes ${Math.round(browser)} KB to start, \`imageUrl()\` alone less than ${Math.ceil(imageUrl)} KB, and all the functions of [A game page](display.md) less than ${Math.ceil(game / 5) * 5} KB.`,
  );
  const [few, many] = [browser, client].map((size) => Math.round(size / 10) * 10);
  says(production, `about ${few} KB compressed, instead of ${many}.`);
});

test("both pages say the day it was", () => {
  for (const page of [compared, typescript]) says(page, ` on ${dayOf(ran)}.`);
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
  expect(files.size).toBe(10);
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
  says(typescript, `The editor underlines ${underlined} of them, and igdb-kit stops ${stopped} more`);
  const silent = WORDS[count((m) => m.igdb.startsWith("200 "))];
  says(typescript, `${silent} get an answer without an error`);
  // In JavaScript: the one that leaves gets an empty list.
  const left = thirteen.filter((m) => m.requests);
  expect(left.map((m) => [m.what, m.igdb])).toEqual([["a wrong id", "200 []"]]);
  const [stop, pass] = [count((m) => !m.requests && !!m.says), count((m) => !m.requests && !m.says)];
  says(
    typescript,
    `${Words(stop)} of the thirteen stop there. One still leaves: an id that no platform has, which gets no game and no error. The last ${WORDS[pass]} show in the answer: `,
  );
});

test("a wrong field in JavaScript: igdb-kit says which before it asks, igdb-api-node after", () => {
  const [field, , replaced] = thirteen;
  expect([field?.requests, replaced?.requests, record.misspelled.requests]).toEqual([0, 0, 1]);
  for (const said of [field?.says, record.misspelled.says])
    says(compared, `\`${said?.replace(/: .*/, "")}\``);
  expect(record.misspelled.why).toBe("Invalid field name: 'naem'");
  for (const { says: said } of [field, replaced].filter((m) => !!m)) says(typescript, `// ${said}\n`);
});
