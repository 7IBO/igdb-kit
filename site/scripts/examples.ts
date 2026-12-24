// The examples that Try it runs, written as modules: those of igdb-kit's comments, and the code by hand.
import ts from "typescript-5.9";
import { comments, compiled, importOf } from "../../packages/igdb-kit/scripts/functions/examples.ts";
import { flat } from "../../packages/igdb-kit/scripts/functions/tsdoc.ts";
import { BY_HAND } from "../lib/by-hand.ts";
import { KEPT } from "../lib/ways.ts";
import { endOf } from "./named.ts";

/**
 * Code whose value is its answer: what it ends on, or each of its values by
 * its text when it reads several, or `answer`, the variable that holds it.
 */
function giving(code: string, answer?: string) {
  if (answer) return `${code}\nreturn ${answer};`;
  const file = ts.createSourceFile("x.ts", code, ts.ScriptTarget.Latest, true);
  const asked = file.statements.filter(ts.isExpressionStatement).length;
  const lines = file.statements.map((s, line) => {
    if (ts.isExpressionStatement(s)) {
      const text = s.expression.getText();
      return asked > 1 ? `out[${JSON.stringify(flat(text))}] = ${text};` : `return ${text};`;
    }
    // Nothing after it: what the last line reads is the answer.
    if (!asked && line === file.statements.length - 1 && ts.isVariableStatement(s))
      return `${s.getText()}\nreturn ${endOf(s)};`;
    return s.getText();
  });
  return (asked > 1 ? ["const out: Record<string, unknown> = {};", ...lines, "return out;"] : lines).join(
    "\n",
  );
}

/**
 * The examples that read IGDB, as a module the docs' server runs: Try it on
 * the page of a function gives what its own example gives. Those that need a
 * name of the reader's, build a client, or read a table to its end stay out,
 * and so does anything of webhooks: it would write to the docs' Twitch
 * application.
 */
export function runnable(): string {
  const all = compiled(comments()).filter(
    (x) =>
      !x.said.length &&
      // Told under its function, without its example.
      !x.key.endsWith("Fields") &&
      /(?<![.\w])igdb\s*\./.test(x.own) &&
      !/\bfor\b|createIGDB|popularitySnapshot|webhook/i.test(x.own),
  );
  const names = new Map(
    all.flatMap((x) => x.used.map((n) => [n, importOf(n, x, "../../packages/igdb-kit/src/")])),
  );
  // A function's second example runs as sort-2.
  const keyAt = (at: number) => {
    const nth = all.slice(0, at + 1).filter((x) => x.key === all[at]?.key).length;
    return `${all[at]?.key}${nth > 1 ? `-${nth}` : ""}`;
  };
  const runs = all.map(
    (x, at) =>
      `  ${JSON.stringify(keyAt(at))}: {\n    code: ${JSON.stringify(x.code)},\n    run: async (igdb) => {\n${giving(x.own)}\n    },\n  },`,
  );
  return `// Written by scripts/prebuild.ts from the examples in igdb-kit's comments.
import type { IGDBClient } from "../../packages/igdb-kit/src/index";
${[...names.values()].join("\n")}

export const EXAMPLES: Record<string, { code: string; run: (igdb: IGDBClient) => Promise<unknown> }> = {
${runs.join("\n")}
};
`;
}

/**
 * The code by hand of the examples that igdb-kit asks for otherwise, as a
 * module the docs' server runs: under its tab, Try it gives what this code
 * gives, in its own requests.
 */
export function byHand(): string {
  const runs = Object.entries(BY_HAND)
    .filter(([name]) => KEPT[name]?.apart)
    .map(
      ([name, { code, answer }]) =>
        `  ${JSON.stringify(name)}: async (fetch) => {\n${giving(code, answer)}\n  },`,
    );
  return `// Written by scripts/prebuild.ts from lib/by-hand.ts, whose test checks its types.
// @ts-nocheck
type Fetch = (url: string, init: RequestInit & { body: string }) => Promise<Response>;

export const HANDS: Record<string, (fetch: Fetch) => Promise<unknown>> = {
${runs.join("\n")}
};
`;
}
