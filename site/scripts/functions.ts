// Reads what igdb-kit exports from its source, TSDoc included, for the pages
// of its functions: written by hand they would drift from the code. The site's
// own TypeScript has no compiler API any more, hence the 5.9 beside it.
import { fileURLToPath } from "node:url";
import ts from "typescript-5.9";
import type { Entry, Member, Param } from "../lib/functions.ts";

// TypeScript names files with slashes on every system: compared with a path
// of Windows, no function was found there.
const SRC = fileURLToPath(new URL("../../packages/igdb-kit/src/", import.meta.url)).replaceAll("\\", "/");
const ENTRIES: Record<string, string> = {
  "igdb-kit": "index.ts",
  "igdb-kit/game": "game/index.ts",
  "igdb-kit/i18n": "i18n/index.ts",
  "igdb-kit/redis": "redis/index.ts",
  "igdb-kit/webhooks": "webhooks/index.ts",
  "igdb-kit/proxy": "proxy/index.ts",
  "igdb-kit/schema": "schema/index.ts",
  "igdb-kit/mcp": "mcp/index.ts",
};
/** Interfaces and classes whose methods are called, so documented one by one. */
const CALLED = new Set([
  "IGDBClient",
  "Query",
  "GamesQuery",
  "GameLinkedQuery",
  "Executable",
  "View",
  "Condition",
  "Webhooks",
  "WebhookRouter",
  "GameFilters",
  "NullFilter",
  "NumberFilter",
  "TimestampFilter",
  "StringFilter",
  "BooleanFilter",
  "ArrayFilter",
  "NamedFilter",
  "Labels",
  "Task",
  "Single",
  "SingleOrThrow",
  "Count",
  "WithCount",
  // Four clients to choose from: named, never listed as options.
  "RedisLike",
]);

/** More values than this and the type is shown by its name, its values in the text. */
const SHORT = 14;

const program = ts.createProgram(
  Object.values(ENTRIES).map((f) => SRC + f),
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
const checker = program.getTypeChecker();
const ours = (n?: ts.Node) => n?.getSourceFile().fileName.startsWith(SRC) ?? false;
const flat = (t: string) => t.replace(/\s+/g, " ").trim();

/** A symbol's TSDoc as Markdown: its links as code, a call when it is one. */
function doc(symbol: ts.Symbol, at?: ts.Declaration) {
  const parts = at
    ? ts.getJSDocCommentsAndTags(at).filter(ts.isJSDoc).at(-1)
    : symbol.declarations?.flatMap((d) => ts.getJSDocCommentsAndTags(d).filter(ts.isJSDoc)).at(0);
  if (!parts) return { text: "", internal: false, deprecated: undefined as string | undefined };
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
  return {
    text: words(parts.comment).trim(),
    internal: Boolean(tag("internal")),
    deprecated: gone ? flat(words(gone.comment)) : undefined,
  };
}

/** The strings a type allows, when it allows nothing else, in the order they are written. */
function literals(type: ts.Type, symbol = type.aliasSymbol): string[] | undefined {
  const alias = symbol?.declarations?.find(ts.isTypeAliasDeclaration)?.type;
  if (alias && ts.isUnionTypeNode(alias)) {
    const values = alias.types.map((t) =>
      ts.isLiteralTypeNode(t) && ts.isStringLiteral(t.literal) ? t.literal.text : undefined,
    );
    if (values.every((v) => v !== undefined)) return values;
  }
  const all = type.isUnion() ? type.types : [type];
  const real = all.filter((t) => !(t.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Null)));
  return real.length && real.every((t) => t.isStringLiteral())
    ? real.map((t) => (t as ts.StringLiteralType).value)
    : undefined;
}

const hidden = (d: ts.Declaration) =>
  Boolean(ts.getCombinedModifierFlags(d) & (ts.ModifierFlags.Private | ts.ModifierFlags.Protected));

/** The members of an options or a result type of igdb-kit: undefined for a number, a row of IGDB, a type of the platform. */
function members(type: ts.Type | undefined, deep = 0, own?: ts.Node): Member[] | undefined {
  if (!type) return undefined;
  const bare = checker.getNonNullableType(type);
  if (bare.isUnion() && !bare.types.every((t) => t.flags & ts.TypeFlags.Object)) return undefined;
  if (bare.flags & (ts.TypeFlags.Primitive | ts.TypeFlags.TypeParameter | ts.TypeFlags.Literal))
    return undefined;
  const said = (bare.aliasSymbol ?? type.aliasSymbol ?? bare.symbol)?.name;
  if (!own && said && CALLED.has(said)) return undefined;
  if (bare.getCallSignatures().length || checker.isArrayType(bare) || checker.isTupleType(bare))
    return undefined;
  // clientId?: undefined says that an option belongs to the other form.
  const absent = (p: ts.Symbol) =>
    (p.declarations?.[0] as ts.PropertySignature | undefined)?.type?.kind === ts.SyntaxKind.UndefinedKeyword;
  const props = (bare.isUnion() ? bare.types : [bare])
    .flatMap((t) => checker.getPropertiesOfType(t))
    .filter((p, at, all) => !absent(p) && all.findIndex((q) => q.name === p.name && !absent(q)) === at);
  const mine = props.filter((p) =>
    p.declarations?.some((d) => ours(d) && !d.getSourceFile().fileName.includes("/generated/")),
  );
  if (!mine.length || mine.length < props.length / 2) return undefined;
  return mine.flatMap((p): Member[] => {
    const d = p.declarations?.[0];
    const about = doc(p);
    if (!d || about.internal || (own && d.parent !== own) || hidden(d)) return [];
    const node = (d as ts.PropertySignature).type;
    // name = "QueryError", which every error has.
    if (p.name.startsWith("__@") || (ts.isPropertyDeclaration(d) && !node && !about.text)) return [];
    // A method bound to its object has its own entry.
    if (ts.isPropertyDeclaration(d) && d.initializer && ts.isArrowFunction(d.initializer)) return [];
    const returns = ts.isMethodSignature(d) || ts.isMethodDeclaration(d);
    const values = !returns && valuesOf(node);
    const calls = deep || returns ? undefined : callsOf(node);
    return [
      {
        name: p.name + (returns ? "()" : ""),
        optional: Boolean(p.flags & ts.SymbolFlags.Optional),
        type: returns ? written(d.type, deep) : written(node, deep),
        doc: about.text,
        ...(about.deprecated ? { deprecated: about.deprecated } : {}),
        ...(values ? { values } : {}),
        ...(calls ? { calls } : {}),
      },
    ];
  });
}

/** The functions an option takes, when it takes nothing else, such as `hooks`: each with what it is called with. */
function callsOf(node: ts.TypeNode | undefined): Member[] | undefined {
  if (!node) return undefined;
  const type = checker.getNonNullableType(checker.getTypeFromTypeNode(node));
  if (!(type.flags & (ts.TypeFlags.Object | ts.TypeFlags.Intersection))) return undefined;
  const all = checker.getPropertiesOfType(type).map((p) => {
    const d = p.declarations?.[0];
    const call = d && ours(d) && ts.isPropertySignature(d) && d.type;
    if (!call || !ts.isFunctionTypeNode(call)) return undefined;
    return { name: p.name, optional: true, type: written(call.parameters[0]?.type), doc: doc(p).text };
  });
  return all.length && all.every((m) => m !== undefined) ? all : undefined;
}

/** The words an argument takes, when they are too many to stand in the call. */
function choices(type: ts.Type) {
  const all = literals(checker.getBaseConstraintOfType(type) ?? type);
  return all && all.length <= 40 && all.join('" | "').length > 50 ? all : undefined;
}

/** The values of a type shown by its name because they are many: `Store`, not the 77 endpoints. */
function valuesOf(node: ts.TypeNode | undefined): string[] | undefined {
  if (!node) return undefined;
  if (ts.isUnionTypeNode(node)) return node.types.map(valuesOf).find((v) => v);
  if (ts.isArrayTypeNode(node)) return valuesOf(node.elementType);
  if (!ts.isTypeReferenceNode(node)) return undefined;
  const all = literals(checker.getTypeFromTypeNode(node), checker.getSymbolAtLocation(node.typeName));
  return all && all.length > SHORT && all.length <= 40 ? all : undefined;
}

/** A type as a reader wants it: its values when they are a few words, its keys when it is a small object. */
function written(node: ts.TypeNode | undefined, deep = 0): string {
  if (!node) return "";
  if (ts.isParenthesizedTypeNode(node)) {
    const inside = written(node.type, deep);
    return /^(\w+|\{ [^|]*)$/.test(inside) ? inside : `(${inside})`;
  }
  if (ts.isUnionTypeNode(node))
    return node.types
      .filter((t) => t.kind !== ts.SyntaxKind.UndefinedKeyword)
      .map((t) => written(t, deep))
      .join(" | ");
  if (ts.isArrayTypeNode(node)) {
    const of = written(node.elementType, deep);
    return of.includes(" | ") && !of.startsWith("(") ? `(${of})[]` : `${of}[]`;
  }
  if (ts.isTypeOperatorNode(node) && node.operator === ts.SyntaxKind.ReadonlyKeyword)
    return written(node.type, deep);
  if (ts.isIntersectionTypeNode(node)) {
    // C & Requires<C, …>: what C is by default, never the check on what was selected.
    const real = node.types.filter((t) => !/^Requires/.test(t.getText()));
    if (real.length === 1 && real.length < node.types.length) {
      const of = checker.getTypeFromTypeNode(real[0] as ts.TypeNode).symbol?.declarations?.[0];
      return written((of && ts.isTypeParameterDeclaration(of) && of.default) || real[0], deep);
    }
    const inside = deep < 1 ? members(checker.getTypeFromTypeNode(node), deep + 1) : undefined;
    if (inside && inside.length <= 8) return `{ ${inside.map((m) => m.name).join(", ")} }`;
  }
  if (ts.isTypeReferenceNode(node)) {
    const name = node.typeName.getText();
    const type = checker.getTypeFromTypeNode(node);
    // N extends EndpointName: the names it takes, not the letter.
    const limit = type.symbol?.declarations?.find(ts.isTypeParameterDeclaration)?.constraint;
    if (type.flags & ts.TypeFlags.TypeParameter && limit) {
      const of = checker.getTypeFromTypeNode(limit);
      if (literals(of)) return written(limit, deep);
    }
    const args = node.typeArguments?.map((a) => written(a, deep)) ?? [];
    if (["Promise", "Task", "Readonly", "NoInfer"].includes(name) && args.length) return args[0] ?? "";
    if (["ReadonlyArray", "Iterable"].includes(name)) return `${args[0]}[]`;
    if (name === "AsyncGenerator") return `AsyncGenerator<${args[0]}>`;
    if (["AsyncIterable", "Map", "Set", "ReadonlySet", "Record", "Partial"].includes(name))
      return `${name}<${args.filter((a) => a !== "void" && a !== "").join(", ")}>`;
    const said = literals(type, checker.getSymbolAtLocation(node.typeName));
    if (said && said.length <= SHORT) return said.map((v) => `"${v}"`).join(" | ");
    const inside = deep < 1 && !CALLED.has(name) ? members(type, deep + 1) : undefined;
    if (inside && inside.length <= 8) return `{ ${inside.map((m) => m.name).join(", ")} }`;
    return name;
  }
  if (ts.isTypeLiteralNode(node)) {
    const inside = members(checker.getTypeFromTypeNode(node), deep + 1);
    return inside
      ? `{ ${inside.map((m) => m.name + (m.optional ? "?" : "")).join(", ")} }`
      : flat(node.getText());
  }
  return flat(node.getText());
}

/** What awaiting a query object gives: the T of its `extends Executable<T>`. */
function resolved(node: ts.TypeNode): ts.TypeNode {
  const target = ts.isTypeReferenceNode(node) && checker.getTypeFromTypeNode(node).symbol?.declarations?.[0];
  if (!target || !ts.isClassDeclaration(target) || target.name?.text === "Query") return node;
  const base = target.heritageClauses?.[0]?.types[0];
  return (base?.expression.getText() === "Executable" && base.typeArguments?.[0]) || node;
}

/** The same type by its name, where a table under it says what it holds. */
function named(node: ts.TypeNode | undefined): string {
  if (!node) return "";
  if (ts.isParenthesizedTypeNode(node)) return named(node.type);
  if (ts.isUnionTypeNode(node))
    return node.types
      .filter((t) => t.kind !== ts.SyntaxKind.UndefinedKeyword)
      .map(named)
      .join(" | ");
  if (ts.isArrayTypeNode(node)) return `${named(node.elementType)}[]`;
  if (ts.isTypeOperatorNode(node)) return named(node.type);
  if (ts.isTypeReferenceNode(node)) {
    const name = node.typeName.getText();
    const args = node.typeArguments?.map(named).filter((a) => a !== "void" && a !== "") ?? [];
    if (["Promise", "Task"].includes(name)) return args[0] ?? "";
    if (name === "AsyncGenerator") return `AsyncGenerator<${args[0]}>`;
    return name === "Map" ? `Map<${args.join(", ")}>` : name;
  }
  return ts.isTypeLiteralNode(node) ? "" : flat(node.getText());
}

/** The type a call gives once awaited, without its list or its null: what its table describes. */
function core(node: ts.TypeNode | undefined): ts.TypeNode | undefined {
  if (!node) return undefined;
  if (ts.isParenthesizedTypeNode(node)) return core(node.type);
  if (ts.isArrayTypeNode(node)) return core(node.elementType);
  if (ts.isTypeOperatorNode(node)) return core(node.type);
  if (ts.isUnionTypeNode(node)) {
    const real = node.types.filter(
      (t) =>
        t.kind !== ts.SyntaxKind.UndefinedKeyword &&
        !(ts.isLiteralTypeNode(t) && t.literal.kind === ts.SyntaxKind.NullKeyword),
    );
    return real.length === 1 ? core(real[0]) : undefined;
  }
  if (ts.isTypeReferenceNode(node)) {
    const name = node.typeName.getText();
    const last = node.typeArguments?.at(name === "Map" ? -1 : 0);
    if (["Promise", "Task", "Map", "AsyncGenerator", "Iterable"].includes(name) && last) return core(last);
  }
  return node;
}

type Call = ts.SignatureDeclaration & { type?: ts.TypeNode };

function entry(symbol: ts.Symbol, name: string, from: string, of?: string): Entry | undefined {
  const all = (symbol.declarations ?? []).filter(ours);
  const first = all[0];
  if (!first) return undefined;
  const about = doc(symbol);
  if (about.internal) return undefined;
  const file = first.getSourceFile().fileName.slice(SRC.length);
  const base = {
    name,
    from,
    of,
    file,
    doc: about.text,
    ...(about.deprecated ? { deprecated: about.deprecated } : {}),
  };
  let calls = all.filter(
    (d): d is Call => ts.isFunctionDeclaration(d) || ts.isMethodDeclaration(d) || ts.isMethodSignature(d),
  );
  // const or = (…) => …, or a method bound to its object: readonly dispatch = async (…) => …
  if (
    (ts.isVariableDeclaration(first) || ts.isPropertyDeclaration(first)) &&
    first.initializer &&
    ts.isArrowFunction(first.initializer)
  )
    calls = [first.initializer as unknown as Call];
  const typed =
    ts.isPropertySignature(first) && first.type ? checker.getTypeFromTypeNode(first.type) : undefined;
  const held = typed?.getCallSignatures()[0]?.declaration as Call | undefined;
  if (held && ours(held)) calls = [held];
  if (!calls.length) {
    if (ts.isClassDeclaration(first)) {
      const own = members(checker.getDeclaredTypeOfSymbol(symbol), 0, first) ?? [];
      return {
        ...base,
        kind: "class",
        params: [],
        returns: "",
        gives: own.filter((m) => !m.name.endsWith("()")),
        extends: first.heritageClauses?.[0]?.types[0]?.expression.getText(),
      };
    }
    if (ts.isVariableDeclaration(first))
      return { ...base, kind: "const", params: [], returns: written(first.type) };
    return undefined;
  }
  // The overloads are what a reader can call, never the body under them.
  const open = calls.length > 1 ? calls.filter((c) => !(c as ts.FunctionDeclaration).body) : calls;
  const params = new Map<string, Param>();
  for (const call of open)
    for (const p of call.parameters) {
      if (p.name.getText() === "this") continue;
      const rest = Boolean(p.dotDotDotToken);
      // search(...[term]: […]) is a condition on the endpoint: a reader passes one text.
      if (!ts.isIdentifier(p.name)) {
        params.set("term", { name: "term", rest: false, optional: false, type: "string" });
        continue;
      }
      const label = p.name.text;
      if (params.has(label)) continue;
      const type = p.type && checker.getTypeFromTypeNode(p.type);
      params.set(label, {
        name: label,
        rest,
        optional:
          Boolean(p.questionToken || p.initializer) ||
          open.some((c) => !c.parameters.some((q) => q.name.getText() === p.name.getText())),
        type: written(p.type),
        members: members(type),
        values: type && choices(type),
      });
    }
  // The overload whose answer has keys to list, else the last one, the widest:
  // string | null, not the string of a known id.
  const most = Math.max(...open.map((c) => c.parameters.length));
  const long = open.filter((c) => c.parameters.length === most);
  const keys = (c: Call) => {
    const of = core(c.type && resolved(c.type));
    return of && members(checker.getTypeFromTypeNode(of));
  };
  const longest = (long.find(keys) ?? long.findLast((c) => core(c.type)) ?? long[0]) as Call;
  const result = longest.type && resolved(longest.type);
  const gives = core(result);
  const awaited = longest.type && ts.isTypeReferenceNode(longest.type) ? longest.type.typeName.getText() : "";
  const picked =
    longest.type && ts.isTypeReferenceNode(longest.type) && awaited === "Selection"
      ? longest.type.typeArguments?.[1]
      : undefined;
  return {
    ...base,
    kind: of ? "method" : "function",
    params: [...params.values()],
    returns: written(result),
    returnsName: named(result),
    awaited: ["Promise", "Task"].includes(awaited),
    gives: gives && members(checker.getTypeFromTypeNode(gives)),
    givesName: gives && ts.isTypeReferenceNode(gives) ? gives.typeName.getText() : undefined,
    values: valuesOf(gives),
    fields: picked && literals(checker.getTypeFromTypeNode(picked)),
  };
}

/** Every function, method, class and constant a reader of igdb-kit can call. */
export function functions(): Entry[] {
  const out: Entry[] = [];
  const seen = new Set<string>();
  for (const [from, file] of Object.entries(ENTRIES)) {
    const source = program.getSourceFile(SRC + file);
    const module = source && checker.getSymbolAtLocation(source);
    if (!module) throw new Error(`No exports read from ${file}`);
    for (const exported of checker.getExportsOfModule(module)) {
      const symbol = exported.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exported) : exported;
      const name = exported.name;
      if (seen.has(name)) continue;
      seen.add(name);
      if (symbol.declarations?.[0]?.getSourceFile().fileName.includes("/generated/")) continue;
      if (symbol.flags & (ts.SymbolFlags.Function | ts.SymbolFlags.Class | ts.SymbolFlags.Variable)) {
        const e = entry(symbol, name, from);
        if (e) out.push(e);
      }
    }
  }
  // The methods, read on the types that hold them, exported or not.
  for (const source of program.getSourceFiles()) {
    if (!source.fileName.startsWith(SRC) || source.fileName.includes("/generated/")) continue;
    const from =
      Object.entries(ENTRIES).find(
        ([, f]) => f.includes("/") && source.fileName.startsWith(SRC + f.split("/")[0]),
      )?.[0] ?? "igdb-kit";
    for (const node of source.statements) {
      const named =
        ts.isClassDeclaration(node) || ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)
          ? node.name
          : undefined;
      if (!named || !CALLED.has(named.text)) continue;
      const list = ts.isTypeAliasDeclaration(node)
        ? ts.isIntersectionTypeNode(node.type)
          ? node.type.types.filter(ts.isTypeLiteralNode).flatMap((t) => [...t.members])
          : []
        : [...(node as ts.ClassDeclaration | ts.InterfaceDeclaration).members];
      const done = new Set<string>();
      for (const m of list) {
        if (!m.name || !ts.isIdentifier(m.name) || done.has(m.name.text)) continue;
        if (hidden(m)) continue;
        done.add(m.name.text);
        const symbol = checker.getSymbolAtLocation(m.name);
        const e = symbol && entry(symbol, m.name.text, from, named.text);
        if (e) out.push(e);
      }
    }
  }
  return out;
}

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

if (import.meta.main) console.log(JSON.stringify(functions(), null, 1));
