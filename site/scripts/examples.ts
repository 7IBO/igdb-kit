// The examples that Try it runs, written as modules: those of igdb-kit's comments, and the code by hand.
import ts from "typescript-5.9";
import { comments, compiled, importOf } from "../../packages/igdb-kit/scripts/functions/examples.ts";
import { flat } from "../../packages/igdb-kit/scripts/functions/tsdoc.ts";
import { BY_HAND } from "../lib/by-hand.ts";
import { KEPT } from "../lib/ways.ts";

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
  const runs = all.map((x, at) => {
    const file = ts.createSourceFile("x.ts", x.own, ts.ScriptTarget.Latest, true);
    const asked = file.statements.filter(ts.isExpressionStatement).length;
    const lines = file.statements.map((s, line) => {
      if (ts.isExpressionStatement(s)) {
        const text = s.expression.getText();
        return asked > 1 ? `out[${JSON.stringify(flat(text))}] = ${text};` : `return ${text};`;
      }
      // Nothing after it: what the last line reads is the answer.
      if (!asked && line === file.statements.length - 1 && ts.isVariableStatement(s)) {
        const name = s.declarationList.declarations[0]?.name;
        return `${s.getText()}\nreturn ${name && ts.isObjectBindingPattern(name) ? `{ ${name.elements.map((n) => n.name.getText()).join(", ")} }` : name?.getText()};`;
      }
      return s.getText();
    });
    const body = asked > 1 ? ["const out: Record<string, unknown> = {};", ...lines, "return out;"] : lines;
    return `  ${JSON.stringify(keyAt(at))}: {\n    code: ${JSON.stringify(x.code)},\n    run: async (igdb) => {\n${body.join("\n")}\n    },\n  },`;
  });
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
 * module the docs' server runs: under its tab, Try it answers what this code
 * gets from IGDB, in its own requests.
 */
export function byHand(): string {
  const runs = Object.entries(KEPT)
    .filter(([, kept]) => kept.apart)
    .map(([name]) => `  ${JSON.stringify(name)}: async (fetch) => {\n${BY_HAND[name]?.code}\n  },`);
  return `// Written by scripts/prebuild.ts from lib/by-hand.ts, whose test checks its types.
// @ts-nocheck
type Fetch = (url: string, init: RequestInit & { body: string }) => Promise<Response>;

export const HANDS: Record<string, (fetch: Fetch) => Promise<void>> = {
${runs.join("\n")}
};
`;
}
