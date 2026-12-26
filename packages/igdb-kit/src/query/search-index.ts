// The `search` endpoint, IGDB's own index: a row per game, character..., with all its names in one text.
import { QueryError } from "../core/errors";
import type { ExecuteOptions, Query } from "./query";
import type { SearchHit } from "./search-all";
import type { SearchKind } from "./search-kinds";
import type { Row, Search } from "./search-ranked";
import { matcher } from "./search-words";

type IndexRow = { id: number; name?: string; alternative_name?: string } & Partial<Record<SearchKind, Row>>;

interface Indexed {
  kind: SearchKind;
  row: Row;
  name: string;
  /** Its other names, one after the other. */
  otherNames: string | undefined;
}

/** @internal The rows IGDB finds for the term, in its order, each with its game, character... */
export async function readIndex(
  endpoint: Query<"search">,
  { term, kinds, whereOfRows }: Search,
  fieldsOf: (kind: SearchKind) => readonly string[],
  limit: number,
  execute: ExecuteOptions,
): Promise<Indexed[]> {
  const filters = kinds.map((kind) =>
    kind === "game" && whereOfRows !== undefined ? `(game != null & ${whereOfRows})` : `${kind} != null`,
  );
  const paths = kinds.flatMap((kind) => fieldsOf(kind).map((path) => `${kind}.${path}`));
  const rows = (await endpoint
    .with({
      fields: ["name", "alternative_name", ...paths],
      search: term,
      where: filters.join(" | "),
      limit,
      inPages: true,
    })
    .execute(execute)) as IndexRow[];
  return rows.flatMap((row) => {
    const kind = kinds.find((kind) => row[kind] !== undefined);
    const found = kind && row[kind];
    // One that IGDB deleted passes `!= null`, and comes back without it.
    if (!found) return [];
    return [{ kind, row: found, name: row.name ?? "", otherNames: row.alternative_name || undefined }];
  });
}

/** @internal The other names of a row that answer the term, when its name does not. */
export const byOtherNames = (
  answers: (name: string) => number | undefined,
  { row, name, otherNames }: Indexed,
): string | undefined =>
  answers(row.name ?? name) === undefined && otherNames !== undefined && answers(otherNames) !== undefined
    ? otherNames
    : undefined;

/** @internal `searchAll()` with `order: "igdb"`. */
export async function inIGDBsOrder(
  endpoint: Query<"search">,
  search: Search,
  execute: ExecuteOptions,
): Promise<SearchHit[]> {
  const { words, select, limit, whereLeftOut } = search;
  if (whereLeftOut)
    throw new QueryError(
      `where.game reaches two relations away, which IGDB cannot filter in its own order: leave order out`,
    );
  const fieldsOf = (kind: SearchKind) => ["name", ...(select[kind] ?? [])];
  const rows = await readIndex(endpoint, search, fieldsOf, limit, execute);
  const answers = matcher(words);
  return rows.map((indexed) => {
    const { kind, row, name, otherNames } = indexed;
    return {
      kind,
      id: row.id,
      name: row.name ?? name,
      ...(otherNames === undefined ? {} : { alternative_name: otherNames }),
      matched: byOtherNames(answers, indexed) === undefined ? "name" : "alternative_name",
      [kind]: row,
    } as SearchHit;
  });
}
