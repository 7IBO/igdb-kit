// Code of the docs, compiled as its reader would, in memory, at a folder that
// does not exist. The files a guide gives, its blocks that open on a path
// (`// lib/igdb.ts`), go together as the app they make: each block alone
// proves little when one imports the other.
import path from "node:path";
import ts from "typescript-5.9";

const SITE = path.join(import.meta.dirname, "..");
const KIT = path.join(SITE, "../packages/igdb-kit/src");
const ROOT = `${SITE}/guide-app/`;

const BROWSER: ts.CompilerOptions = {
  target: ts.ScriptTarget.ES2022,
  lib: ["lib.esnext.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"],
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  jsx: ts.JsxEmit.ReactJSX,
  strict: true,
  noEmit: true,
  skipLibCheck: true,
  types: ["node", "react"],
  typeRoots: [`${SITE}/node_modules/@types`],
  paths: {
    "@/*": [`${ROOT}*`],
    "igdb-kit": [`${KIT}/index.ts`],
    "igdb-kit/*": [`${KIT}/*/index.ts`, `${KIT}/*.ts`],
    // The packages a guide installs beside igdb-kit, which its own tests have.
    redis: [`${KIT}/../node_modules/redis`],
  },
};
/** What Next.js writes from the folders of the app: the names between brackets are the page's parameters. */
const NEXT = `type Names<R extends string> = R extends \`\${string}[\${infer N}]\${infer Rest}\` ? N | Names<Rest> : never;
declare type PageProps<R extends string> = { params: Promise<{ [K in Names<R>]: string }> };`;

/** The app's client, for a guide that starts from it instead of giving it again. */
const CLIENT = `import { createIGDB } from "igdb-kit";
export const igdb = createIGDB({ clientId: "", clientSecret: "" });`;

/** The files of a guide, by their path in the app. */
export const appFiles = (md: string) =>
  new Map(
    [...md.matchAll(/```tsx?\n\/\/ (\S+\.tsx?)\n([\s\S]*?)```/g)].map(([, at = "", code = ""]) => [at, code]),
  );

/** What the compiler says of the app a guide makes: nothing, when a reader can copy it whole. */
export function appErrors(md: string): string[] {
  const files = appFiles(md);
  if (!files.size) return [];
  files.set("next.d.ts", NEXT);
  if (!files.has("lib/igdb.ts")) files.set("lib/igdb.ts", CLIENT);
  return codeErrors(files);
}

/**
 * What the compiler says of files, each by its path in the app. Without the
 * browser's types, as in a server of Node.js, `res.json()` is unknown and not any.
 */
export function codeErrors(app: Map<string, string>, { browser = true } = {}): string[] {
  const files = new Map([...app].map(([at, code]) => [ROOT + at, code]));
  const options = browser ? BROWSER : { ...BROWSER, lib: ["lib.esnext.d.ts"], types: ["node"] };
  const host = ts.createCompilerHost(options);
  const { fileExists, readFile, getSourceFile } = host;
  host.directoryExists = undefined;
  host.fileExists = (f) => files.has(f) || fileExists(f);
  host.readFile = (f) => files.get(f) ?? readFile(f);
  host.getSourceFile = (f, target) => {
    const text = files.get(f);
    return text === undefined ? getSourceFile(f, target) : ts.createSourceFile(f, text, target);
  };
  const program = ts.createProgram([...files.keys()], options, host);
  return [...files.keys()].flatMap((name) => {
    const file = program.getSourceFile(name);
    return [...program.getSyntacticDiagnostics(file), ...program.getSemanticDiagnostics(file)].map(
      (d) =>
        `${name.slice(ROOT.length)}:${(file?.getLineAndCharacterOfPosition(d.start ?? 0).line ?? 0) + 1} ${ts.flattenDiagnosticMessageText(d.messageText, " ")}`,
    );
  });
}
