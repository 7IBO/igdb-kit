// igdb-kit's types in the words of a page: the values, the keys, the name.
import ts from "typescript-5.9";
import type { Member } from "./entry";
import { checker, doc, flat, hidden, ours } from "./source";

/** Interfaces and classes whose methods are called, so documented one by one. */
export const CALLED = new Set([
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

/** The strings a type allows, when it allows nothing else, in the order they are written. */
export function literals(type: ts.Type, symbol = type.aliasSymbol): string[] | undefined {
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

const F = ts.TypeFlags;
/** A text, a number, a value or a type parameter: nothing in it to list. */
const SIMPLE =
  F.StringLike |
  F.NumberLike |
  F.BigIntLike |
  F.BooleanLike |
  F.EnumLike |
  F.ESSymbolLike |
  F.VoidLike |
  F.Null |
  F.Literal |
  F.TypeParameter;

/** The members of an options or a result type of igdb-kit: undefined for a number, a row of IGDB, a type of the platform. */
export function members(type: ts.Type | undefined, deep = 0, own?: ts.Node): Member[] | undefined {
  if (!type) return undefined;
  const real = checker.getNonNullableType(type);
  // string | MatchInput: a text goes too, the options are those of the other.
  const objects = real.isUnion() ? real.types.filter((t) => !(t.flags & ts.TypeFlags.String)) : [];
  const bare = objects.length === 1 ? (objects[0] as ts.Type) : real;
  if (bare.isUnion() && !bare.types.every((t) => t.flags & ts.TypeFlags.Object)) return undefined;
  if (bare.flags & SIMPLE) return undefined;
  const said = (bare.aliasSymbol ?? type.aliasSymbol ?? bare.symbol)?.name;
  if (!own && said && CALLED.has(said)) return undefined;
  if (bare.getCallSignatures().length || checker.isArrayType(bare) || checker.isTupleType(bare))
    return undefined;
  // clientId?: undefined says that an option belongs to the other form.
  const absent = (p: ts.Symbol) =>
    (p.declarations?.[0] as ts.PropertySignature | undefined)?.type?.kind === ts.SyntaxKind.UndefinedKeyword;
  const forms = (bare.isUnion() ? bare.types : [bare]).map((t) =>
    checker.getPropertiesOfType(t).filter((p) => !absent(p)),
  );
  const props = forms.flat().filter((p, at, all) => all.findIndex((q) => q.name === p.name) === at);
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
        ...(forms[0]?.some((q) => q.name === p.name) ? {} : { other: true }),
        ...(about.byDefault ? { byDefault: about.byDefault } : {}),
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
export function choices(type: ts.Type) {
  const all = literals(checker.getBaseConstraintOfType(type) ?? type);
  return all && all.length <= 40 && all.join('" | "').length > 50 ? all : undefined;
}

/** The values of a type shown by its name because they are many: `Store`, not the 77 endpoints. */
export function valuesOf(node: ts.TypeNode | undefined): string[] | undefined {
  if (!node) return undefined;
  if (ts.isUnionTypeNode(node)) return node.types.map(valuesOf).find((v) => v);
  if (ts.isArrayTypeNode(node)) return valuesOf(node.elementType);
  if (!ts.isTypeReferenceNode(node)) return undefined;
  const all = literals(checker.getTypeFromTypeNode(node), checker.getSymbolAtLocation(node.typeName));
  return all && all.length > SHORT && all.length <= 40 ? all : undefined;
}

/** An id of a table, checked by the types: for a reader a number, or several where a list goes too. */
function idOf(node: ts.TypeReferenceNode): string | undefined {
  const [, beside] = node.typeArguments ?? [];
  const name = node.typeName.getText();
  if (name === "IdOf" || name === "Known") return "number";
  if (name !== "IdsOf") return undefined;
  return beside ? `number | (number | ${written(beside)})[]` : "number | number[]";
}

/** A type as a reader wants it: its values when they are a few words, its keys when it is a small object. */
export function written(node: ts.TypeNode | undefined, deep = 0): string {
  if (!node) return "";
  if (ts.isParenthesizedTypeNode(node)) {
    const inside = written(node.type, deep);
    return /^(\w+|\{ [^|]*)$/.test(inside) ? inside : `(${inside})`;
  }
  if (ts.isUnionTypeNode(node)) {
    // (F & X) | (F extends X ? F : X), a text checked against the table: X.
    const check = node.types.find((t) => ts.isParenthesizedTypeNode(t) && ts.isConditionalTypeNode(t.type));
    if (check)
      return written(((check as ts.ParenthesizedTypeNode).type as ts.ConditionalTypeNode).extendsType, deep);
    return node.types
      .filter((t) => t.kind !== ts.SyntaxKind.UndefinedKeyword)
      .map((t) => written(t, deep))
      .join(" | ");
  }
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
    if (type.flags & ts.TypeFlags.TypeParameter && limit && literals(checker.getTypeFromTypeNode(limit)))
      return written(limit, deep);
    const id = idOf(node);
    if (id) return id;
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
  // { fetch(url): Answer }["fetch"], a function that may take less than it is given: how it is called.
  if (ts.isIndexedAccessTypeNode(node) && ts.isTypeLiteralNode(node.objectType)) {
    const [call] = node.objectType.members;
    if (call && ts.isMethodSignature(call))
      return `(${call.parameters.map((p) => p.name.getText() + (p.questionToken ? "?" : "")).join(", ")}) => ${call.type?.getText()}`;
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
export function resolved(node: ts.TypeNode): ts.TypeNode {
  const target = ts.isTypeReferenceNode(node) && checker.getTypeFromTypeNode(node).symbol?.declarations?.[0];
  if (!target || !ts.isClassDeclaration(target) || target.name?.text === "Query") return node;
  const base = target.heritageClauses?.[0]?.types[0];
  return (base?.expression.getText() === "Executable" && base.typeArguments?.[0]) || node;
}

/** The same type by its name, where a table under it says what it holds. */
export function named(node: ts.TypeNode | undefined): string {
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
export function core(node: ts.TypeNode | undefined): ts.TypeNode | undefined {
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
