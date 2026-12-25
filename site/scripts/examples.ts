// The examples that Try it runs, written as modules: those of igdb-kit's
// comments and of the guides, then the code by hand.
import ts from "typescript-5.9";
import {
  comments,
  compiled,
  examples,
  importOf,
} from "../../packages/igdb-kit/scripts/functions/examples.ts";
import { flat } from "../../packages/igdb-kit/scripts/functions/tsdoc.ts";
import { BY_HAND } from "../lib/by-hand.ts";
import { DEMOS } from "../lib/demos.ts";
import { KEPT } from "../lib/ways.ts";
import { guideCode } from "./guide-code.ts";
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
 * The examples of igdb-kit's comments that read IGDB. Those that need a name
 * of the reader's, build a client, or read a table to its end stay out, and so
 * does anything of webhooks: it would write to the docs' Twitch application.
 */
const ofFunctions = () =>
  compiled(comments()).filter(
    (x) =>
      !x.said.length &&
      // Told under its function, without its example.
      !x.key.endsWith("Fields") &&
      /(?<![.\w])igdb\s*\./.test(x.own) &&
      !/\bfor\b|createIGDB|popularitySnapshot|webhook/i.test(x.own),
  );

/** Those of the guides that lib/demos.ts names: they run on the client of the docs, and write in no log. */
async function ofGuides() {
  const told = await Promise.all(
    Object.keys(DEMOS).map(async (key) => ({ key, doc: `\`\`\`ts\n${await guideCode(key)}\`\`\`` })),
  );
  return examples(told).map(({ own, ...x }) => {
    const code = own
      .replace(/^const igdb = createIGDB\([\s\S]*?^\}\);$/m, "")
      .replace(/^type .*$/gm, "")
      .replace(/^console\.log\((.*)\);$/gm, "$1;");
    return { ...x, own: code, used: x.used.filter((name) => new RegExp(`\\b${name}\\b`).test(code)) };
  });
}

/** Both as a module the docs' server runs: Try it gives what the code its reader has gives. */
export async function runnable(): Promise<string> {
  const [own, taught] = [ofFunctions(), await ofGuides()];
  const names = new Map(
    [...own, ...taught].flatMap((x) =>
      x.used.map((n) => [n, importOf(n, x, "../../packages/igdb-kit/src/")]),
    ),
  );
  // A function's second example runs as sort-2.
  const keyAt = (at: number) => {
    const nth = own.slice(0, at + 1).filter((x) => x.key === own[at]?.key).length;
    return `${own[at]?.key}${nth > 1 ? `-${nth}` : ""}`;
  };
  const functions = own.map(
    (x, at) =>
      `  ${JSON.stringify(keyAt(at))}: {\n    code: ${JSON.stringify(x.code)},\n    run: async (igdb) => {\n${giving(x.own)}\n    },\n  },`,
  );
  const guides = taught.map(
    ({ key, own }) => `  ${JSON.stringify(key)}: async (igdb) => {\n${giving(own, DEMOS[key]?.answer)}\n  },`,
  );
  return `// Written by scripts/prebuild.ts from the examples in igdb-kit's comments and guides.
import type { IGDBClient } from "../../packages/igdb-kit/src/index";
${[...names.values()].join("\n")}

type Run = (igdb: IGDBClient) => Promise<unknown>;

/** By the name of the function. */
export const EXAMPLES: Record<string, { code: string; run: Run }> = {
${functions.join("\n")}
};

/** By the name that lib/demos.ts gives it. */
export const GUIDES: Record<string, Run> = {
${guides.join("\n")}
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
      ([name, { code }]) =>
        `  ${JSON.stringify(name)}: async (fetch) => {\n${giving(code, DEMOS[name]?.answer)}\n  },`,
    );
  return `// Written by scripts/prebuild.ts from lib/by-hand.ts, whose test checks its types.
// @ts-nocheck
type Fetch = (url: string, init: RequestInit & { body: string }) => Promise<Response>;

export const HANDS: Record<string, (fetch: Fetch) => Promise<unknown>> = {
${runs.join("\n")}
};
`;
}
