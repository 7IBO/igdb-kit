import { expect, test } from "bun:test";
import { apicalypse, type Consts, constsOf, curlCode, fetchCode, kitCode, sentCode } from "./code";
import { highlighter, inked } from "./code-block";
import { enums } from "./enums";
import { callHtml, cuts } from "./hanging";
import { type InkLang, ink } from "./ink";
import { opening } from "./opens";
import { allEndpoints, fieldOf } from "./schema";

test("the reference colours its code as the guides do", async () => {
  const h = await highlighter();
  const consts = (await Bun.file(`${import.meta.dir}/../public/consts.json`).json()) as Consts;
  const codes: [string, InkLang][] = [];
  const queries = [
    ...allEndpoints.map(opening),
    // What a visitor can type, each character that a code has to escape.
    { ...opening("games"), search: `it's "a" \\ \`b\` $c \${d} é\u2028` },
    ...(await enums()).flatMap((e) => e.uses.map(({ query }) => query)),
  ];
  for (const q of queries) {
    const at = (path: string) => fieldOf(q.endpoint, path);
    const body = apicalypse(q, at);
    codes.push(
      [kitCode(q, at, constsOf(consts, at)), "ts"],
      [fetchCode(q, body), "ts"],
      [curlCode(q, body), "sh"],
    );
  }
  // What a run sent: the ids of a name, then the rows, and a request without a body.
  const sent = [
    { path: "platforms", body: 'fields id; where name ~ "ps5"; limit 5;', data: [{ id: 167 }] },
    { path: "games", body: 'fields name; where platforms = (167) & name ~ *"it\'s"*; limit 10;', data: [] },
    { path: "games/count", body: "", data: { count: 1 } },
  ] as unknown as Parameters<typeof sentCode>[1];
  codes.push(
    [sentCode("fetch", sent), "ts"],
    [sentCode("curl", sent), "sh"],
    ["const n = rows.length;", "ts"],
  );
  for (const [code, lang] of codes)
    expect(code.split("\n").map((line) => ink(line, lang))).toEqual(inked(h, code, lang));
});

test("a variable called from, or type, is no word of the language", () => {
  const code = `\`where date >= \${from} & popularity_type = \${type};\``;
  expect(ink(code, "ts")).not.toContain("t-k");
  expect(ink('import { a } from "a";', "ts")).toContain('<span class="t-k">from</span>');
});

test("a call in a bubble has its language's colours", () => {
  const call = "where rating >= 80 & version_parent = null;";
  expect(callHtml(call, "apicalypse")).toBe(cuts(ink(call, "apicalypse"), "apicalypse"));
  expect(callHtml(call, "apicalypse")).toContain('<span class="t-k">where</span>');
});

test("Apicalypse, which shiki does not know, has the same colours", () => {
  const code = 'fields name;\nwhere rating >= 80 & name ~ "a & b"*;\nsort rating desc;';
  expect(ink(code, "apicalypse").split("\n")).toEqual([
    '<span class="t-k">fields</span> name;',
    '<span class="t-k">where</span> rating <span class="t-k">&gt;=</span> <span class="t-n">80</span> <span class="t-k">&amp;</span> name <span class="t-k">~</span> <span class="t-s">"a &amp; b"</span><span class="t-k">*</span>;',
    '<span class="t-k">sort</span> rating <span class="t-k">desc</span>;',
  ]);
});
