// The code of an example, igdb-kit's or by hand, run as the page shows it:
// what scripts/by-hand.ts and the tests share.
import { createHash } from "node:crypto";
import ts from "typescript-5.9";
import * as game from "../../packages/igdb-kit/src/game/index.ts";
import * as kit from "../../packages/igdb-kit/src/index.ts";
import { BY_HAND } from "../lib/by-hand.ts";
import { fetchCode } from "../lib/code.ts";
import { DEMOS } from "../lib/demos.ts";
import { EXAMPLES, GUIDES } from "../lib/examples.gen.ts";
import { splitMultiquery } from "../lib/exchanges.ts";
import { fieldOf } from "../lib/schema.ts";
import { guideCode } from "./guide-code.ts";
import { endOf, namesOf } from "./named.ts";

/** What code gives: the value it ends on, or the list of them, and each variable it names. */
export type Ran = { value: unknown; names: Record<string, unknown> };

/**
 * Runs code; `scope` holds what it reads from elsewhere: its imports, or
 * `fetch`. Its value is that of `answer`, when given.
 */
export async function run(code: string, scope: Record<string, unknown>, answer?: string): Promise<Ran> {
  const file = ts.createSourceFile("x.ts", code, ts.ScriptTarget.Latest, true);
  let asked = false;
  let last = "undefined";
  const lines = file.statements.flatMap((s) => {
    if (ts.isImportDeclaration(s)) return [];
    if (ts.isExpressionStatement(s)) {
      asked = true;
      return `out.push(${s.expression.getText().replace(/^console\.log\(([\s\S]*)\)$/, "$1")});`;
    }
    if (!ts.isVariableStatement(s)) return s.getText();
    last = endOf(s);
    const names = s.declarationList.declarations.flatMap((d) => namesOf(d.name));
    return [s.getText(), `Object.assign(names, { ${names.join(", ")} });`];
  });
  if (!asked) lines.push(`out.push(${last});`);
  const js = ts.transpile(
    `return (async () => { const out: unknown[] = [], names = {};\n${lines.join("\n")}\nreturn { value: ${answer ?? "out.length > 1 ? out : out[0]"}, names }; })()`,
    { target: ts.ScriptTarget.ESNext },
  );
  return new Function(...Object.keys(scope), js)(...Object.values(scope));
}
/** What an example of igdb-kit reads from elsewhere: this client, and what the package exports. */
export const kitScope = (igdb: kit.IGDBClient) => ({ ...kit, ...game, createIGDB: () => igdb, igdb });

/** The examples that Try it runs: those of the guides, then those of the functions. */
export const NAMES = [...Object.keys(DEMOS), ...Object.keys(EXAMPLES).map((name) => `fn-${name}`)];
/** igdb-kit's code, as the page shows it. */
export async function codeOf(name: string) {
  const code = name in DEMOS ? await guideCode(name) : EXAMPLES[name.slice(3)]?.code;
  if (!code) throw new Error(`No code for ${name}`);
  return code;
}
/** What Try it runs for it. */
export const triedOf = (name: string) => GUIDES[name] ?? EXAMPLES[name.slice(3)]?.run;

/**
 * IGDB without a network: each query gets one row that has every field it asks
 * for, with `any` for the numbers it does not name. Else `rows` are "full" (the
 * first page of a query that takes 500 has them all, but for the look-up of a
 * name), "bare" (an id, and no other field), or "none". It refuses an empty
 * list, as IGDB does.
 */
export function pretend({ any = 7, rows = "one" }: { any?: number; rows?: string } = {}) {
  const asked: string[] = [];
  const send = async (url: string | URL | Request, init?: RequestInit) => {
    const path = /\/v4\/(.+)$/.exec(String(url))?.[1];
    if (!path) return Response.json({ access_token: "token", expires_in: 5_000_000 });
    const body = String(init?.body ?? "")
      .replace(/\s+/g, " ")
      .trim();
    // A request that asks for what is next holds the second it leaves at.
    asked.push(`${path} ${body}`.replace(/\b\d{10}\b/g, "now"));
    if (body.includes("= ()"))
      return Response.json([{ title: "Syntax Error", status: 400 }], { status: 400 });
    const answer = (path: string, body: string) => {
      if (path.endsWith("/count")) return { count: { none: 0, full: 501 }[rows] ?? 1 };
      if (rows === "none") return { result: [] };
      const row = rows === "bare" ? { id: any } : rowFor(path, body, any);
      if (rows !== "full" || !body.includes("limit 500;") || body.includes("where name ~"))
        return { result: [row] };
      const next = /\bid > \d|\boffset [1-9]/.test(body);
      return { result: Array.from({ length: next ? 0 : 500 }, (_, i) => ({ ...row, id: i + 1 })) };
    };
    const alone = () => {
      const its = answer(path, body);
      return its.result ?? its;
    };
    const data =
      path === "multiquery"
        ? splitMultiquery(body).map((q) => ({ name: q.name, ...answer(q.path, q.body) }))
        : alone();
    return Response.json(data, { headers: { "x-count": "1" } });
  };
  return { asked, fetch: send as typeof fetch };
}
type Row = { [field: string]: unknown };
/** A row has the id asked for and the name looked up. */
function rowFor(path: string, body: string, any: number) {
  const [, name = "Nintendo Switch"] = /"([^"]+)"/.exec(body) ?? [];
  const words: Record<string, string> = { name, abbreviation: "PS5", alternative_name: "PS4" };
  // igdb-kit reads the whole table of what stands under a series: its one row is under that of the examples.
  const ids: Record<string, number> = { parent_collection: 106 };
  const row: Row = { id: Number(/\bwhere id = \(?(\d+)/.exec(body)?.[1] ?? any) };
  for (const field of /fields ([^;]*)/.exec(body)?.[1]?.split(/\s*,\s*/) ?? []) {
    const through = field.split(".");
    let at = row;
    for (const [i, name] of through.entries()) {
      const { type, array } = fieldOf(path, through.slice(0, i + 1).join(".")) ?? {};
      const [before] = [at[name]].flat();
      const linked = typeof before === "object" ? before : i < through.length - 1 && { id: any };
      const own = type === "string" ? (words[name] ?? `${any}`) : type === "boolean" || (ids[name] ?? any);
      if (name !== "*") at[name] = array ? [linked || own] : linked || own;
      at = linked as Row;
    }
  }
  return row;
}
/**
 * The client the examples run on: no wait between its requests, and each query
 * in one of its own, as a reader would send it, unless `grouped`.
 */
export const clientOn = (
  network: typeof fetch,
  key = { clientId: "id", accessToken: "token" },
  { grouped = false } = {},
) =>
  kit.createIGDB({
    ...key,
    multiquery: grouped,
    // Longer than igdb-kit's own: a busy machine can take more to start the queries of one example.
    batchWindowMs: 50,
    limiter: { acquire: async () => () => {}, reportRateLimited: () => {} },
    fetch: network,
  });

/** What an example says and asks for, its comments aside: once one of them changes, it is run again on IGDB. */
export async function keyOf(name: string) {
  const code = await codeOf(name);
  const { asked, fetch } = pretend();
  await run(code, kitScope(clientOn(fetch)));
  const hand =
    BY_HAND[name]?.code ??
    (["list", "first", "count"] as const).map((returns) => fetchCode({ endpoint: "x", returns }, "x"));
  const said = [code, hand, asked].join("\n").replace(/(?<!:)\/\/.*$/gm, "");
  return createHash("sha256").update(said.replace(/\s+/g, "")).digest("hex").slice(0, 12);
}
