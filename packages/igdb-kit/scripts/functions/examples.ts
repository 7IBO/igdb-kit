// The examples of igdb-kit's comments and of the guides, compiled against the
// library as a reader's own code would be.
import ts from "typescript-5.9";
import { functions } from "./read";
import { checker, ENTRIES, flat, LANGUAGES, program, SRC } from "./source";

/** One example, as a module: what it takes from igdb-kit imported, `igdb` declared. */
type Example = {
  key: string;
  code: string;
  own: string;
  used: string[];
  from: Map<string, string>;
  given: string;
};
/** Each module that an example can import from, with its file. */
const MODULES = { ...ENTRIES, ...LANGUAGES };
/** The names of a code that it imports from igdb-kit, each with its module. */
const importsOf = (code: string) =>
  [...code.matchAll(/^import (?:type )?\{([^}]+)\} from "(igdb-kit[^"]*)"/gm)].flatMap(
    ([, names = "", entry = ""]) =>
      names
        .split(",")
        .map((n) => n.replace(/\btype\b| as .*/g, "").trim())
        .filter(Boolean)
        .map((name) => ({ name, entry })),
  );

/** A text that holds examples: a comment of the library, a guide. `given` declares what it takes from the page. */
type Told = { key: string; doc: string; given?: string };
export const comments = (): Told[] =>
  functions().map((e) => ({ key: `${e.of ? `${e.of}.` : ""}${e.name}`, doc: e.doc }));
export function examples(told: Told[]): Example[] {
  const from = new Map<string, string>();
  for (const file of Object.values(MODULES)) {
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
      const own = code.replace(/^import [\s\S]*?;$/gm, "").replace(/^export (?!default)/gm, "");
      const used = [...new Set(own.match(/\b[A-Za-z_]\w*\b/g))].filter(
        (n) => from.has(n) && !new RegExp(`(const|let) (${n}\\b|\\{[^}]*\\b${n}\\b)`).test(own),
      );
      // Two modules have a createIGDB(): the example says which one it takes.
      const said = importsOf(code).flatMap(({ name, entry }) => {
        const file = MODULES[entry];
        return file ? [[name, file] as const] : [];
      });
      return { key, code, own, used, from: new Map([...from, ...said]), given };
    }),
  );
}
export const importOf = (n: string, x: Example, at: string) =>
  `import { ${n} } from "${at}${x.from.get(n)?.replace(".ts", "")}";`;

/** Names an example takes from its reader (locale, db, secret), and what an unknown one leads to. */
const UNDECLARED = [2304, 2552, 2580, 2582, 2591, 2867, 2868, 7006, 7031, 18004];

/** Each example with what the compiler says of it. */
export function compiled(told: Told[]) {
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

/** What a module of igdb-kit exports, types included. Nothing when there is no such module. */
const exported = (entry: string) => {
  const file = program.getSourceFile(SRC + MODULES[entry]);
  const module = file && checker.getSymbolAtLocation(file);
  return new Set(module ? checker.getExportsOfModule(module).map((e) => e.name) : []);
};
/** An example that imports a name from a module that does not hold it. */
const importErrors = (told: Told[]) =>
  told.flatMap(({ key, doc }) =>
    importsOf(doc)
      .filter(({ name, entry }) => !exported(entry).has(name))
      .map(({ name, entry }) => `${key}: ${name} is not in ${entry}`),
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
