// The examples of igdb-kit's comments and of the guides: compiled against the
// library, and written as a module for those that Try it runs.
import ts from "typescript-5.9";
import { functions } from "./functions.ts";
import { checker, ENTRIES, flat, program, SRC } from "./source.ts";

/** One example, as a module: what it takes from igdb-kit imported, `igdb` declared. */
type Example = {
  key: string;
  code: string;
  own: string;
  used: string[];
  from: Map<string, string>;
  given: string;
};
/** A text that holds examples: a comment of the library, a guide. `given` declares what it takes from the page. */
type Told = { key: string; doc: string; given?: string };
const comments = (): Told[] =>
  functions().map((e) => ({ key: `${e.of ? `${e.of}.` : ""}${e.name}`, doc: e.doc }));
function examples(told: Told[]): Example[] {
  const from = new Map<string, string>();
  for (const file of [...Object.values(ENTRIES), "i18n/fr.ts"]) {
    const module = checker.getSymbolAtLocation(program.getSourceFile(SRC + file) as ts.SourceFile);
    for (const e of module ? checker.getExportsOfModule(module) : [])
      if (
        e.flags & ts.SymbolFlags.Alias
          ? checker.getAliasedSymbol(e).flags & ts.SymbolFlags.Value
          : e.flags & ts.SymbolFlags.Value
      )
        if (!from.has(e.name)) from.set(e.name, file);
  }
  return told.flatMap(({ key, doc, given = "" }) =>
    [...doc.matchAll(/```ts\n([\s\S]*?)```/g)].map(([, code = ""]) => {
      const own = code.replace(/^import [\s\S]*?;$/gm, "").replace(/^export /gm, "");
      const used = [...new Set(own.match(/\b[A-Za-z_]\w*\b/g))].filter(
        (n) => from.has(n) && !new RegExp(`(const|let) (${n}\\b|\\{[^}]*\\b${n}\\b)`).test(own),
      );
      return { key, code, own, used, from, given };
    }),
  );
}
const importOf = (n: string, x: Example, at: string) =>
  `import { ${n} } from "${at}${x.from.get(n)?.replace(".ts", "")}";`;

/** Names an example takes from its reader (locale, db, secret), and what an unknown one leads to. */
const UNDECLARED = [2304, 2552, 2580, 2582, 2591, 2867, 2868, 7006, 7031, 18004];

/** Each example with what the compiler says of it. */
function compiled(told: Told[]) {
  const all = examples(told);
  const nameOf = (at: number) => `${SRC}example-${at}.ts`;
  const files = new Map(
    all.map((x, at) => [
      nameOf(at),
      `${x.used.map((n) => importOf(n, x, SRC)).join("\n")}\nimport type { EndpointName, IGDBClient } from "${SRC}index";\n${/const igdb\b/.test(x.own) ? "" : "declare const igdb: IGDBClient;"}\n${x.given}\nexport {};\n${x.own}`,
    ]),
  );
  const host = ts.createCompilerHost(program.getCompilerOptions());
  const { getSourceFile, fileExists } = host;
  host.fileExists = (f) => files.has(f) || fileExists(f);
  host.getSourceFile = (f, target) => {
    const text = files.get(f);
    return text === undefined
      ? (program.getSourceFile(f) ?? getSourceFile(f, target))
      : ts.createSourceFile(f, text, target);
  };
  const built = ts.createProgram([...files.keys()], program.getCompilerOptions(), host, program);
  return all.map((x, at) => {
    const file = built.getSourceFile(nameOf(at)) as ts.SourceFile;
    const said = [...built.getSyntacticDiagnostics(file), ...built.getSemanticDiagnostics(file)];
    return { ...x, file, said };
  });
}

/** What each module of igdb-kit exports, types included. */
const exported = (entry: string) => {
  const module = checker.getSymbolAtLocation(program.getSourceFile(SRC + ENTRIES[entry]) as ts.SourceFile);
  return new Set(module ? checker.getExportsOfModule(module).map((e) => e.name) : []);
};
/** An example that imports a name from a module that does not hold it. */
const importErrors = (told: Told[]) =>
  told.flatMap(({ key, doc }) =>
    [...doc.matchAll(/^import (?:type )?\{([^}]+)\} from "(igdb-kit[^"]*)"/gm)].flatMap(
      ([, names = "", entry = ""]) =>
        entry in ENTRIES
          ? names
              .split(",")
              .map((n) => n.replace(/\btype\b| as .*/g, "").trim())
              .filter((n) => n && !exported(entry).has(n))
              .map((n) => `${key}: ${n} is not in ${entry}`)
          : [],
    ),
  );

/** An example that imports from igdb-kit and uses another name of it: copied as it is, it does not run. */
export const notImported = (told: Told[]) =>
  examples(told).flatMap(({ key, code, own, used, from }) => {
    if (!/ from "igdb-kit/.test(code)) return [];
    const imported = new Set(
      [...code.matchAll(/^import (?:type )?\{([^}]+)\}/gm)].flatMap(([, names = ""]) =>
        names.split(",").map((n) => n.replace(/\btype\b| as .*/g, "").trim()),
      ),
    );
    const bare = own.replace(/\/\/.*$/gm, "").replace(/"[^"\n]*"/g, '""');
    return used
      .filter((n) => !imported.has(n) && new RegExp(`(?<![.\\w])${n}\\b(?!\\s*:)`).test(bare))
      .map((n) => `${key}: ${n}, of ${from.get(n)}`);
  });

/** What is wrong in the examples, each compiled against the library as a reader would. */
export function exampleErrors(told = comments()): string[] {
  const wrong = compiled(told).flatMap(({ key, file, said }) =>
    said
      .filter((d) => !UNDECLARED.includes(d.code))
      .map(
        (d) =>
          `${key}: ${ts.flattenDiagnosticMessageText(d.messageText, " ")} (${d.code}) ${flat(file.text.split("\n")[file.getLineAndCharacterOfPosition(d.start ?? 0).line] ?? "")}`,
      ),
  );
  return [...importErrors(told), ...wrong];
}

/**
 * The examples that read IGDB, as a module the docs' server runs: Try it on
 * the page of a function gives what its own example gives. Those that need a
 * name of the reader's, build a client, or read a table to its end stay out.
 */
export function runnable(): string {
  const all = compiled(comments()).filter(
    (x) =>
      !x.said.length &&
      // Told under its function, without its example.
      !x.key.endsWith("Fields") &&
      /(?<![.\w])igdb\s*\.(?!webhooks)/.test(x.own) &&
      !/\bfor\b|createIGDB|popularitySnapshot/.test(x.own),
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
