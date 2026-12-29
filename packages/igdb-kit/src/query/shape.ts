type Row = Record<string, unknown>;

const idOf = (link: unknown) => (link as Row | null)?.id ?? link;

/**
 * Makes ids again of the relations that a query asked for as ids. When an earlier query of the
 * multiquery, or another path of this one, reads the fields of a relation of the same row, IGDB
 * answers `[{ id: 6 }]` where `[6]` was asked.
 */
export function asAsked(rows: unknown, paths: readonly string[]): void {
  if (!Array.isArray(rows)) return;
  // The relations whose fields are asked for, each with the paths inside.
  const opened = new Map<string, string[]>();
  for (const path of paths) {
    const [name = "", ...inside] = path.split(".");
    if (inside.length > 0) opened.set(name, [...(opened.get(name) ?? []), inside.join(".")]);
  }
  // Those of all the rows at once: the paths are read once, not for each row.
  for (const [name, inside] of opened)
    asAsked(
      (rows as Row[]).flatMap((row) => row?.[name] ?? []),
      inside,
    );
  for (const row of rows as Row[]) {
    for (const name in row) {
      const value = row[name];
      if (typeof value !== "object" || opened.has(name)) continue;
      if (!Array.isArray(value)) row[name] = idOf(value);
      // IGDB writes a list whole, as ids or as rows.
      else if (typeof value[0] === "object") row[name] = value.map(idOf);
    }
  }
}
