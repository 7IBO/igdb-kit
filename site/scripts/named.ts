import ts from "typescript-5.9";

/** The names a declaration gives: `const { game, total } = …` gives two. */
export const namesOf = (name: ts.BindingName): string[] =>
  ts.isIdentifier(name)
    ? [name.text]
    : name.elements.flatMap((e) => (ts.isBindingElement(e) ? namesOf(e.name) : []));
/** The value of the last declaration: its one name, or an object of them. */
export function endOf(s: ts.VariableStatement) {
  const names = s.declarationList.declarations.flatMap((d) => namesOf(d.name));
  return names.length > 1 ? `{ ${names.join(", ")} }` : (names[0] ?? "undefined");
}
