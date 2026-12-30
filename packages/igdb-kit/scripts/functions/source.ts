// igdb-kit's source as TypeScript reads it, its comments included. TypeScript 7
// has another compiler API, so this one is the 5.9's.
import { fileURLToPath } from "node:url";
import ts from "typescript-5.9";

// TypeScript names files with slashes on every system: compared with a path
// of Windows, no function is found.
export const SRC = fileURLToPath(new URL("../../src/", import.meta.url)).replaceAll("\\", "/");
export const ENTRIES: Record<string, string> = {
  "igdb-kit": "index.ts",
  "igdb-kit/browser": "browser.ts",
  "igdb-kit/game": "game/index.ts",
  "igdb-kit/i18n": "i18n/index.ts",
  "igdb-kit/redis": "redis/index.ts",
  "igdb-kit/webhooks": "webhooks/index.ts",
  "igdb-kit/proxy": "proxy/index.ts",
  "igdb-kit/schema": "schema/index.ts",
  "igdb-kit/mcp": "mcp/index.ts",
};
/** The labels of a language, a module each: an example takes one, no list names them. */
export const LANGUAGES: Record<string, string> = Object.fromEntries(
  ["fr", "de", "es", "pt-BR", "pl", "ru", "ja", "zh-CN"].map((l) => [`igdb-kit/i18n/${l}`, `i18n/${l}.ts`]),
);

export const program = ts.createProgram(
  Object.values({ ...ENTRIES, ...LANGUAGES }).map((f) => SRC + f),
  {
    target: ts.ScriptTarget.ES2022,
    lib: ["lib.es2022.d.ts", "lib.dom.d.ts"],
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    strict: true,
    types: [],
    noEmit: true,
  },
);
export const checker = program.getTypeChecker();
export const ours = (n?: ts.Node) => n?.getSourceFile().fileName.startsWith(SRC) ?? false;
export const flat = (t: string) => t.replace(/\s+/g, " ").trim();

/** A symbol's TSDoc as Markdown: its links as code, a call when it is one. */
export function doc(symbol: ts.Symbol, at?: ts.Declaration) {
  const parts = at
    ? ts.getJSDocCommentsAndTags(at).filter(ts.isJSDoc).at(-1)
    : symbol.declarations?.flatMap((d) => ts.getJSDocCommentsAndTags(d).filter(ts.isJSDoc)).at(0);
  if (!parts)
    return {
      text: "",
      internal: false,
      deprecated: undefined as string | undefined,
      byDefault: undefined as string | undefined,
    };
  const words = (c?: string | ts.NodeArray<ts.JSDocComment>) =>
    typeof c === "string"
      ? c
      : (c ?? [])
          .map((p) => {
            if (!ts.isJSDocLink(p)) return p.text;
            const name = p.name?.getText() ?? "";
            const last = name.split(".").at(-1) ?? name;
            const target = p.name && checker.getSymbolAtLocation(p.name);
            const real =
              target && target.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(target) : target;
            const calls = real?.declarations?.some(
              (d) => ts.isFunctionDeclaration(d) || ts.isMethodDeclaration(d) || ts.isMethodSignature(d),
            );
            return `\`${last}${calls ? "()" : ""}\``;
          })
          .join("");
  const tag = (name: string) => parts.tags?.find((t) => t.tagName.text === name);
  const gone = tag("deprecated");
  const value = tag("defaultValue");
  return {
    text: words(parts.comment).trim(),
    internal: Boolean(tag("internal")),
    deprecated: gone ? flat(words(gone.comment)) : undefined,
    byDefault: value ? flat(words(value.comment)).replace(/^`|`$/g, "") : undefined,
  };
}

export const hidden = (d: ts.Declaration) =>
  Boolean(ts.getCombinedModifierFlags(d) & (ts.ModifierFlags.Private | ts.ModifierFlags.Protected));
