type Row = Record<string, unknown>;

const idOf = (link: unknown) => (link as Row | null)?.id ?? link;

/**
 * Makes ids again of the relations that a query asked for as ids. When a request also reads the
 * fields of a relation of the same row, in another query of the multiquery or through another path of
 * this one, IGDB answers `[{ id: 6 }]` where `[6]` was asked.
 */
export function asAsked(rows: unknown, paths: readonly string[]): void {
  if (!Array.isArray(rows)) return;
  // The relations whose fields are asked for, each with the paths inside.
  const opened = new Map<string, string[]>();
  for (const path of paths) {
    const [name = "", ...inside] = path.split(".");
    if (inside.length > 0) opened.set(name, [...(opened.get(name) ?? []), inside.join(".")]);
  }
  for (const row of rows as Row[]) {
    for (const name in row) {
      const value = row[name];
      if (typeof value !== "object") continue;
      const inside = opened.get(name);
      if (inside) asAsked([value].flat(), inside);
      else if (!Array.isArray(value)) row[name] = idOf(value);
      // IGDB writes a list whole, as ids or as rows.
      else if (typeof value[0] === "object") row[name] = value.map(idOf);
    }
  }
}
