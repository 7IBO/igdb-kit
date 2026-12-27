// The pages "igdb-kit, fetch and the other clients" and "TypeScript" say what
// was run: `bun scripts/compared.ts` runs it again and writes their tables.
import { expect, test } from "bun:test";
import { Genre, MAIN_GAME_TYPES, Platform } from "../../packages/igdb-kit/src/index";
import record from "../data/compared.json";
import { MISTAKES, markOf, PACKAGES } from "../scripts/compared/packages.ts";
import {
  dayOf,
  figures,
  idsOf,
  linesOf,
  needsOf,
  packageRows,
  type Ran,
  rowsOf,
  written,
} from "../scripts/compared/tables.ts";
import { DRAWN, OWN, plainly, stepsOf, TYPED } from "../scripts/compared/typed.ts";
import { codeErrors } from "../scripts/guide-app.ts";
import { figure, PICTURES } from "./covers";
import { escaped } from "./details";
import { guideText } from "./guides";
import { guide } from "./md";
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

test("the codes of the page, and IGDB's own search, are those that ran", () => {
  const codes = Object.entries(ran.needs).map(([need, { codes }]) => [need, codes]);
  const own = (need: string) => (need === "A search as you type" ? [OWN.code] : []);
  expect(needs.map(({ need, ways }) => [need, [...ways.map(({ code }) => code), ...own(need)]])).toEqual(
    codes,
  );
});

test("a run writes its day and its tables in both pages, and changes nothing else", () => {
  for (const page of [compared, typescript]) expect(written(page, ran) === page).toBe(true);
  // Another day, another figure under a need and another one of a package: a line of the page each.
  const other = structuredClone(ran);
  other.on = "2031-01-02";
  const { runs } = other.needs["A search as you type"] ?? { runs: {} };
  runs.fetch = { ...runs.fetch, ms: 9_870 };
  other.packages["igdb-kit"] = { ...(other.packages["igdb-kit"] as Ran["packages"][string]), weight: 7 };
  const [before, after] = [compared, written(compared, other)].map((page) => page.split("\n"));
  const changed = after?.filter((line, i) => line !== before?.[i]) ?? [];
  expect([after?.length, changed.length]).toEqual([before?.length, 3]);
  says(changed[0] ?? "", "run on IGDB on 2 January 2031.");
  says(changed[1] ?? "", "| 9.87\u00a0s |");
  says(changed[2] ?? "", "| 7\u00a0KB |");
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
  says(
    compared,
    `igdb-kit gathers the queries started together: these twenty left as ${WORDS[few]}, for twenty ids.`,
  );
});

test("the page draws both figures, and a build fetches every picture of them", async () => {
  // A guide keeps a package's name whole on its line, with a span around it.
  const html = (await guide("compared")).replace(/<span class="nb">(igdb-[a-z-]+)<\/span>/g, "$1");
  const figures = ["covers", "typing"].map((name) => figure(`<!-- ${name} -->`));
  expect(figures.map((drawn) => !!drawn && html.includes(drawn))).toEqual([true, true]);
  const listed = Object.values(box).flatMap(({ drawn = [] }) => drawn.flatMap(({ cover }) => cover ?? []));
  expect(PICTURES.toSorted()).toEqual([...new Set([...ran.twenty, ...listed])].toSorted());
});

test("the ids that a code writes as numbers are counted one by one", () => {
  expect(idsOf("where platforms = (167) & game_type = (0,8,9);")).toBe(4);
  expect(idsOf(".where((g) => g.platforms.any(Platform.PlayStation5))")).toBe(0);
});

const box = ran.needs["A search as you type"]?.runs ?? {};
const boxes = needs.find(({ need }) => need === "A search as you type")?.ways ?? [];
/** The names that one way listed for a text that the page names. */
const listedFor = (way: string, text: string) => box[way]?.apart?.[text]?.names ?? [];

test("a search box is asked twenty short names letter by letter, and a hundred whole ones", () => {
  expect(ran.typed.filter((text) => !Object.values(TYPED).includes(text))).toEqual([]);
  const steps = ran.typed.flatMap(stepsOf).length;
  expect(Object.keys(box)).toEqual([...boxes.map(({ name }) => name), OWN.name]);
  for (const [way, { requests, short, whole, listed }] of Object.entries(box))
    expect([way, requests, short, whole, listed?.[1]]).toEqual([way, [1, 1], [20, 20], [100, 100], steps]);
  expect(ran.typed).toHaveLength(20);
  says(
    compared,
    "Twenty well-known games were typed by the short name people give them, letter by letter from the third. Once typed, each way puts all twenty first, and does the same for the hundred best known games, typed whole in small letters, without punctuation. The table says how often the list held the game on the way, and how long one search takes.",
  );
  says(
    compared,
    "IGDB's own `search` found [the hundred](#a-search-as-you-type), with its rows sorted like those of the codes there.",
  );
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

test("each way searches the games that igdb-kit keeps, and lists eight", () => {
  const kinds = `game_type = (${MAIN_GAME_TYPES.toSorted((a, b) => a - b).join()})`;
  const [kit = "", ...hand] = [...boxes.map(({ code }) => code), OWN.code];
  expect(hand.map((code) => [code.includes(kinds), code.includes("version_parent = null")])).toEqual(
    hand.map(() => [true, true]),
  );
  expect([kit.includes("limit: 8,"), ...hand.map((code) => code.includes(".slice(0, 8)"))]).toEqual([
    true,
    ...hand.map(() => true),
  ]);
  says(compared, "A list of eight games, without mods, DLCs or editions:");
  expect(OWN.code).toContain('fetch("https://api.igdb.com/v4/games", {');
  says(
    compared,
    "Its last line is IGDB's own `search` on `games`, with the same filters and the same order.",
  );
});

test("the page says where each search is better, and what it takes to write", () => {
  const [kit, byFetch, client] = boxes.map(({ name, code }) => ({ name, code, ...box[name] }));
  says(compared, "IGDB's own `search` takes whole words: `porta` gives it Porta Nubi.");
  expect(box[OWN.name]?.drawn?.find(({ typed }) => typed === "porta")?.name).toBe("Porta Nubi");
  says(
    compared,
    `By hand, two filters in one request follow each letter as \`searchAll()\` does, a tenth of a second sooner, in ${linesOf(byFetch?.code ?? "")} lines with \`fetch\` and ${linesOf(client?.code ?? "")} with igdb-api-node, instead of ${WORDS[linesOf(kit?.code ?? "")]}.`,
  );
  for (const hand of [byFetch, client]) {
    expect(Math.round(((kit?.ms ?? 0) - (hand?.ms ?? 0)) / 100)).toBe(1);
    expect(hand?.listed).toEqual(kit?.listed);
  }
  says(
    compared,
    "They differ on other texts. Only `searchAll()` finds Pokémon Sword by its French name typed without accents, “pokemon epee”.",
  );
  const ways = Object.keys(box);
  expect(ways).toEqual(["igdb-kit", "fetch", "igdb-api-node", OWN.name]);
  const has = (text: string, name: string) => ways.map((way) => listedFor(way, text).includes(name));
  expect(has("pokemon epee", "Pokémon Sword")).toEqual([true, false, false, false]);
  says(compared, "Only the two filters find Minecraft for “craft”: `searchAll()` wants the start of a word.");
  expect(has("craft", "Minecraft")).toEqual([false, true, true, false]);
  says(
    compared,
    "Each search takes one request, but `searchAll()` sends a second one, to IGDB's own `search`, when no name holds every word: “zelda botw” finds Breath of the Wild that way, and nothing with the filters.",
  );
  const zelda = ["The Legend of Zelda: Breath of the Wild"];
  expect(ways.map((way) => listedFor(way, "zelda botw"))).toEqual([zelda, [], [], zelda]);
  const twice = Object.entries(box).flatMap(([way, { apart = {} }]) =>
    Object.entries(apart).flatMap(([text, { requests }]) => (requests === 1 ? [] : [[way, text, requests]])),
  );
  expect(twice).toEqual([["igdb-kit", "zelda botw", 2]]);
});

test("a share is 100% when every one is there, never before", () => {
  const share = (had: number) => figures({ way: { listed: [had, 1_000] } })[1]?.[1];
  expect([share(1_000), share(999), share(404)]).toEqual(["100%", "99%", "40%"]);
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
      const cells = [
        ...list.matchAll(
          /<td><span(?: class="(\w+)")?>(?:<img src="([^"]+)" alt=""[^>]*>)?<\/span><span>([^<]*)<\/span><\/td>/g,
        ),
      ];
      expect(cells.map(([, plain, src, name]) => [plain ?? src, name])).toEqual(
        (line?.drawn ?? []).map(({ name = "Nothing", cover }) => [
          cover ? (has ? `/covers/${cover}.jpg` : "plain") : "none",
          escaped(name),
        ]),
      );
    }
  }
  says(compared, "|\n\n<!-- typing -->\n");
});

test("IGDB's own search ranks its rows like the codes of the page", () => {
  const ways = needs.find(({ need }) => need === "A search as you type")?.ways ?? [];
  const ranks = (code = "") =>
    /const plain = [\s\S]*? : 1\);\n/.exec(code.replaceAll(": Game) =>", ") =>"))?.[0];
  const [, ...hand] = [...ways.map(({ code }) => code), OWN.code].map(ranks);
  expect(hand[0]).toContain("plain(name) === asked ? 50 : ");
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
  // The script has TypeScript read the method of each.
  const { "igdb-kit": _, ...others } = PACKAGES;
  const [of, several] = [Object.values(others), Object.values(others).filter((uses) => uses.several)];
  says(
    compared,
    `${Words(several.length)} of the ${WORDS[of.length]} can also put several queries in one request`,
  );
  says(compared, `${Words(of.length)} other clients of npm with a version since 2025`);
  for (const name of Object.keys(others))
    expect((ran.packages[name]?.released ?? "") >= "2025-01-01").toBe(true);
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
    `- **To load**: ${ran.packages["igdb-kit"]?.weight} KB minified and compressed, on your server. In a browser, the client of [\`igdb-kit/browser\`](production.md#from-the-browser) takes ${Math.round(browser)} KB to start, \`imageUrl()\` alone less than ${Math.ceil(imageUrl)} KB, and all the functions of [A game page](display.md) less than ${Math.ceil(game / 5) * 5} KB.`,
  );
  const [few, many] = [browser, client].map((size) => Math.round(size / 10) * 10);
  says(production, `about ${few} KB minified and compressed, instead of ${many}.`);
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
  // In JavaScript: igdb-kit's own words, those of the language, and the one that leaves for an empty list.
  const ofLanguage = (m: (typeof thirteen)[number]) =>
    !!m.says?.startsWith("Cannot read properties of undefined");
  const own = thirteen.filter((m) => !m.requests && m.says && !ofLanguage(m)).map(({ what }) => what);
  expect(thirteen.filter(ofLanguage).map(({ what }) => what)).toEqual(["a misspelled endpoint"]);
  const left = thirteen.filter((m) => m.requests);
  expect(left.map((m) => [m.what, m.igdb])).toEqual([["a wrong id", "200 []"]]);
  says(
    typescript,
    `igdb-kit stops ${WORDS[own.length]} of the thirteen this way, and JavaScript a tenth: \`igdb.game\` is \`undefined\`. One still leaves: an id that no platform has, which gets no game and no error. The other ${WORDS[count((m) => !m.requests && !m.says)]} show in the answer: `,
  );
  expect(own).toHaveLength(9);
  says(typescript, "A wrong field, filter, sort, search or limit is refused there.");
  const kinds = [/field/, /number|operator|decimal/, /sort/, /search/, /rows/];
  expect(kinds.map((kind) => own.filter((what) => kind.test(what)).length)).toEqual([3, 3, 1, 1, 1]);
});

test("the constant of another table is a number that IGDB would read", () => {
  says(typescript, "IGDB would read the number 5, and give the games on Wii.");
  expect([Number(Genre.Shooter), Number(Platform.Wii)]).toEqual([5, 5]);
});

test("a wrong field in JavaScript: igdb-kit says which before it asks, igdb-api-node after", () => {
  const [field, , replaced] = thirteen;
  expect([field?.requests, replaced?.requests, record.misspelled.requests]).toEqual([0, 0, 1]);
  for (const said of [field?.says, record.misspelled.says])
    says(compared, `\`${said?.replace(/: .*/, "")}\``);
  expect(record.misspelled.why).toBe("Invalid field name: 'naem'");
  for (const { says: said } of [field, replaced].filter((m) => !!m)) says(typescript, `// ${said}\n`);
});
