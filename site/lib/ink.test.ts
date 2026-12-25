import { expect, test } from "bun:test";
import { apicalypse, type Consts, constsOf, curlCode, fetchCode, kitCode, sentCode } from "./code";
import { highlighter, inked } from "./code-block";
import { enums } from "./enums";
import { callHtml } from "./hanging";
import { type InkLang, ink } from "./ink";
import { opening } from "./opens";
import { allEndpoints, fieldOf } from "./schema";

const CHARS: Record<string, string> = { "&lt;": "<", "&gt;": ">", "&amp;": "&" };
/**
 * A code as `class:text` parts, without its spaces. An expression inside a
 * template is left out: there shiki's theme colours the names it leaves plain
 * everywhere else.
 */
function parts(html: string) {
  const out: string[] = [];
  let last = "";
  const drawn = html.replace(/\$\{[^`]*?\}/g, "…");
  for (const [, cls = "", inside, plain] of drawn.matchAll(
    /<span class="t-(\w+)">([^<]*)<\/span>|([^<]+)/g,
  )) {
    const text = (inside ?? plain ?? "").replace(/&\w+;/g, (c) => CHARS[c] ?? c).replace(/\s/g, "");
    if (!text) continue;
    if (cls === last && out.length) out[out.length - 1] += text;
    else out.push(`${cls}:${text}`);
    last = cls;
  }
  return out;
}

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
  codes.push([sentCode("fetch", sent), "ts"], [sentCode("curl", sent), "sh"]);
  for (const [code, lang] of codes)
    expect(parts(ink(code, lang))).toEqual(parts(inked(h, code, lang).join("\n")));
});

test("a call in a bubble has its language's colours", () => {
  const call = "where rating >= 80 & version_parent = null;";
  expect(parts(callHtml(call, "apicalypse"))).toEqual(parts(ink(call, "apicalypse")));
  expect(parts(callHtml(call, "apicalypse"))).not.toEqual(parts(callHtml(call, "ts")));
});

test("Apicalypse, which shiki does not know, has the same colours", () => {
  expect(
    parts(ink('fields name;\nwhere rating >= 80 & name ~ "a & b"*;\nsort rating desc;', "apicalypse")),
  ).toEqual([
    "k:fields",
    ":name;",
    "k:where",
    ":rating",
    "k:>=",
    "n:80",
    "k:&",
    ":name",
    "k:~",
    's:"a&b"',
    "k:*",
    ":;",
    "k:sort",
    ":rating",
    "k:desc",
    ":;",
  ]);
});
