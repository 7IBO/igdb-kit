// Code of the docs as text, run or recognised: what scripts/by-hand.ts and its test share.
import { createHash } from "node:crypto";
import ts from "typescript-5.9";
import { BY_HAND } from "../lib/by-hand.ts";
import { DEMOS } from "../lib/demos.ts";
import { EXAMPLES } from "../lib/examples.gen.ts";
import { guides, guideText } from "../lib/guides.ts";

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

/** Runs code as a page shows it, and gives what it ends on: its last expressions, or its last variable. */
export async function run(code: string, fetch: Fetch): Promise<unknown> {
  const file = ts.createSourceFile("x.ts", code, ts.ScriptTarget.Latest, true);
  const asked: string[] = [];
  let last = "undefined";
  const lines = file.statements.map((s) => {
    if (ts.isExpressionStatement(s)) {
      const text = s.expression.getText().replace(/^console\.log\(([\s\S]*)\)$/, "$1");
      asked.push(text);
      return `out.push(${text});`;
    }
    const name = ts.isVariableStatement(s) && s.declarationList.declarations[0]?.name;
    // const { count } and const [game] hold one name.
    if (name) last = name.getText().replace(/[^\w$]/g, "");
    return s.getText();
  });
  if (!asked.length) lines.push(`out.push(${last});`);
  const js = ts.transpile(
    `return (async () => { const out: unknown[] = [];\n${lines.join("\n")}\nreturn out; })()`,
    { target: ts.ScriptTarget.ESNext },
  );
  const out = (await new Function("fetch", js)(fetch)) as unknown[];
  return out.length > 1 ? out : out[0];
}

const blocks = Promise.all((await guides()).map((g) => guideText(g.slug))).then((all) =>
  all.flatMap((md) => [...md.matchAll(/```ts\n([\s\S]*?)```/g)].map(([, code = ""]) => code)),
);
/** What an example says, its comments aside: another text is to be run again on IGDB. */
export async function keyOf(name: string) {
  const own = name.startsWith("fn-") ? EXAMPLES[name.slice(3)]?.code : undefined;
  const find = DEMOS[name]?.find;
  const code = own ?? (find && (await blocks).find((b) => b.includes(find))) ?? "";
  const said = `${code}\n${BY_HAND[name]?.code ?? ""}`.replace(/(?<!:)\/\/.*$/gm, "").replace(/\s+/g, "");
  return createHash("sha256").update(said).digest("hex").slice(0, 12);
}
