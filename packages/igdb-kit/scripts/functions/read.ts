// What a reader of igdb-kit can call, read from its source for functions.md and
// the docs site: written by hand they would drift from the code.
import ts from "typescript-5.9";
import type { Entry, Param } from "./entry";
import { checker, doc, ENTRIES, hidden, ours, program, SRC } from "./source";
import { CALLED, choices, core, literals, members, named, resolved, valuesOf, written } from "./types";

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
  // Said by the body alone when there are overloads. A name, DAY_MS, is told in words by the comment.
  const byDefault = (label: string) => {
    const value = calls
      .flatMap((c) => [...c.parameters])
      .find((p) => p.name.getText() === label && p.initializer)?.initializer;
    return value && (ts.isLiteralExpression(value) || /^(true|false)$/.test(value.getText()))
      ? value.getText()
      : undefined;
  };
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
      const said = params.get(label);
      if (said) {
        if (said.type === "string" && p.type && ts.isFunctionTypeNode(p.type))
          said.from = p.type.parameters.map((q) => q.name.getText());
        // What one overload lets out can be left out: raw() without withCount.
        const also = said.members && p.type && members(checker.getTypeFromTypeNode(p.type));
        for (const m of said.members ?? [])
          m.optional ||= Boolean(also?.find((x) => x.name === m.name)?.optional);
        continue;
      }
      const type = p.type && checker.getTypeFromTypeNode(p.type);
      params.set(label, {
        name: label,
        rest,
        optional:
          Boolean(p.questionToken || p.initializer) ||
          open.some((c) => !c.parameters.some((q) => q.name.getText() === p.name.getText())),
        type: written(p.type),
        byDefault: byDefault(label),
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
  const longest = (long.find(keys) ?? [...long].reverse().find((c) => core(c.type)) ?? long[0]) as Call;
  const result = longest.type && resolved(longest.type);
  const gives = core(result);
  // With fewer arguments, another answer: multiplayer(game) gives every row.
  const short = open.filter((c) => c.parameters.length < most).map((c) => named(c.type && resolved(c.type)));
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
    returnsName: [...new Set([...short, named(result)])].join(" | "),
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
  const seen = new Map<string, ts.Symbol>();
  for (const [from, file] of Object.entries(ENTRIES)) {
    const source = program.getSourceFile(SRC + file);
    const module = source && checker.getSymbolAtLocation(source);
    if (!module) throw new Error(`No exports read from ${file}`);
    for (const exported of checker.getExportsOfModule(module)) {
      const symbol = exported.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exported) : exported;
      const name = exported.name;
      const known = seen.get(name);
      if (known === symbol) continue;
      if (!known) seen.set(name, symbol);
      if (symbol.declarations?.[0]?.getSourceFile().fileName.includes("/generated/")) continue;
      if (symbol.flags & (ts.SymbolFlags.Function | ts.SymbolFlags.Class | ts.SymbolFlags.Variable)) {
        const e = entry(symbol, name, from);
        if (e) out.push(known ? { ...e, of: from } : e);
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

if (import.meta.main) console.log(JSON.stringify(functions(), null, 1));
