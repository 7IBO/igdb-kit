import { QueryError } from "../core/errors";
import { shown } from "../core/util";
import { type EndpointName, entities } from "../generated/schema";
import { type ExecuteOptions, endpointEntity, type Query, toIds, tooHeavy } from "../query/query";
import { gameLink } from "./link-fields";

type Row = Record<string, unknown> & { id: number };

/**
 * Rows of `query` that point to each of `gameIds`, by the field `linkedBy()` set or the endpoint's
 * own. See {@link findByLink}.
 */
export async function findByGames<R>(
  query: Query<EndpointName, R>,
  gameIds: readonly number[],
  options: ExecuteOptions = {},
): Promise<Map<number, R[]>> {
  const link = query.state.link ?? gameLink(query.endpoint);
  if (link === undefined) {
    throw new QueryError(
      `findByGames() needs an endpoint that points to games, not ${query.endpoint}: name the field with linkedBy()`,
    );
  }
  return findByLink(query, link, gameIds, options, "findByGames()");
}

/** `query.findBy()`: {@link findByLink}, by a relation or an `..._id` number, as `LinkField` reads it. */
export async function findBy<R>(
  query: Query<EndpointName, R>,
  field: string,
  ids: readonly number[],
  options: ExecuteOptions,
): Promise<Map<number, R[]>> {
  const type = entities[endpointEntity(query.endpoint)]?.[field];
  if (typeof type !== "string" && !(type === 0 && field.endsWith("_id"))) {
    throw new QueryError(
      `findBy() needs a relation or an ..._id field of ${query.endpoint}, got ${shown(field)}`,
    );
  }
  return findByLink(query, field, ids, options);
}

/**
 * Rows of `query` whose field `link` points to each of `ids`, with the query's fields and `where`.
 * Every requested id is in the map, with an empty array when nothing points to it. A row that points
 * to several of the ids (a character in two games) is the same object under each. The query's `sort`
 * and `limit` apply to each id's rows; without `sort`, rows are in id order. The link and sort
 * fields are requested when not selected, and left out of the rows. With a single id, `link` can be
 * a nested path (`collection.games`): every row is that id's.
 *
 * Ids are sent 500 per query, and the first pages go out together so batching packs them into
 * multiqueries. Pages hold 500 rows, fewer when the selected rows are heavy. A query that fills its
 * page is counted, from IGDB's `x-count` when the page went out alone, else with a count request,
 * then split into smaller id lists sized from the count and read in parallel; a single game with
 * more rows than a page is read with an id cursor. A page IGDB finds too heavy is split in two by
 * its ids, the halves sent alone, or read with smaller pages for a single game; so is a page of 100
 * ids or more (100 rows for a single game) that gets no answer in time.
 */
export async function findByLink<R>(
  query: Query<EndpointName, R>,
  link: string,
  targetIds: readonly number[],
  options: ExecuteOptions = {},
  method = "findBy()",
): Promise<Map<number, R[]>> {
  const { fields, search, offset, sort, limit } = query.state;
  if (search !== undefined) throw new QueryError(`${method} cannot be combined with search`);
  if (offset !== undefined)
    throw new QueryError(`${method} cannot be combined with offset: use limit, per id`);

  const ids = toIds(targetIds, method);
  const result = new Map<number, R[]>(ids.map((id) => [id, []]));
  if (ids.length === 0) return result;
  const single = ids.length === 1;
  if (!single && link.includes(".")) throw new QueryError(`${method} groups by ${link} for one id only`);
  /** Ids per query: the filter on 500 ids stays far under IGDB's body limit. */
  const chunkSize = 500;

  // The link field is needed to group rows of several ids, and the sort field to sort them; each is
  // removed again unless selected.
  const covers = (field: string) => fields.some((f) => f === "*" || f === field || f.startsWith(`${field}.`));
  const selects = (field: string) => covers(field) && !query.state.exclude?.includes(field);
  const selectsLink = selects(link);
  // Rows always have their id: a sort on it needs nothing more.
  const sortField = sort && sort.field !== "id" ? sort.field : undefined;
  const selectsSort = sortField === undefined || selects(sortField);
  const added = [
    ...(selectsLink || single ? [] : [link]),
    ...(sortField === undefined || selectsSort ? [] : [sortField]),
  ];
  const base = query.with({
    fields: added.length
      ? [...new Set([...(fields.length ? fields : ["id"]), ...added.filter((f) => !covers(f))])]
      : fields,
    exclude: query.state.exclude?.filter((f) => !added.includes(f)),
    sort: { field: "id", direction: "asc" },
    limit: undefined,
    offset: undefined,
  });
  const rows = base.pageRows();

  const found = new Map<number, Row>();
  const keep = (page: Row[]) => {
    for (const row of page) found.set(row.id, row);
  };
  const filtered = (chunk: number[]) => base.narrow(`${link} = (${chunk.join(",")})`);
  /** The rest of one game's rows, after `after`, in pages that halve while IGDB finds them too heavy. */
  const readOn = async (chunk: number[], after: number, pageSize: number, execute: ExecuteOptions) => {
    for await (const page of filtered(chunk).cursorPages({ ...execute, after, pageSize }))
      keep(page as Row[]);
  };

  // The halves of a page that failed go alone: batched together, they would make the same request again.
  const alone = { ...options, batch: false };

  /** Reads the rows of `chunk`, with its first page alone when it is such a half. */
  const load = async (chunk: number[], half = false): Promise<void> => {
    // What a page that fails is halved by: its ids, or the rows of one id's pages.
    const halvable = chunk.length > 1 ? chunk.length : rows;
    let first: Row[];
    let counted: number | undefined;
    try {
      const page = await filtered(chunk)
        .narrow("id > -1")
        .limit(rows)
        .with({ expectedRows: Math.min(rows, chunk.length * 4), halvable })
        .rowsAndTotal(half ? alone : options);
      first = page.rows as Row[];
      counted = page.total;
    } catch (error) {
      if (!tooHeavy(error)) throw error;
      if (chunk.length > 1) {
        const middle = Math.ceil(chunk.length / 2);
        await Promise.all([load(chunk.slice(0, middle), true), load(chunk.slice(middle), true)]);
      } else {
        await readOn(chunk, -1, Math.max(1, Math.ceil(rows / 2)), alone);
      }
      return;
    }
    keep(first);
    if (first.length < rows) return;
    if (chunk.length > 1) {
      // Too many rows for one page: split the ids so each part should fit in one.
      const total = counted ?? (await filtered(chunk).count().execute(options));
      const size = Math.max(1, Math.floor((rows * 0.8 * chunk.length) / Math.max(total, 1)));
      if (size < chunk.length) {
        const parts: number[][] = [];
        for (let i = 0; i < chunk.length; i += size) parts.push(chunk.slice(i, i + size));
        await Promise.all(parts.map((part) => load(part)));
        return;
      }
    }
    await readOn(chunk, (first[first.length - 1] as Row).id, rows, options);
  };
  const chunks: number[][] = [];
  for (let i = 0; i < ids.length; i += chunkSize) chunks.push(ids.slice(i, i + chunkSize));
  await Promise.all(chunks.map((chunk) => load(chunk)));

  // Sorted once, in id order where the sort field is equal: each id's rows keep that order.
  const ordered = [...found.values()].sort((a, b) => a.id - b.id);
  if (sort) ordered.sort(compareBy(sort.field, sort.direction));
  for (const row of ordered) {
    // A copy without the fields added: an identical call in flight shares these rows and still needs them.
    let shown = row;
    if (!selectsLink || !selectsSort) {
      shown = { ...row };
      if (!selectsLink) delete shown[link];
      if (!selectsSort) delete shown[sortField as string];
    }
    for (const id of single ? ids : linkedIds(row[link])) result.get(id)?.push(shown as R);
  }
  if (limit !== undefined) {
    for (const [id, group] of result) if (group.length > limit) result.set(id, group.slice(0, limit));
  }
  return result;
}

/** The ids in a link value: an id, an array of ids, or expanded objects (`games.name` selected). */
function linkedIds(value: unknown): number[] {
  const values = Array.isArray(value) ? value : value === undefined || value === null ? [] : [value];
  return values.map((v) => (typeof v === "object" && v !== null ? (v as { id: number }).id : (v as number)));
}

/** Stable order on one scalar field; rows without the field go last, as in IGDB. */
function compareBy(field: string, direction: "asc" | "desc") {
  const sign = direction === "asc" ? 1 : -1;
  return (a: unknown, b: unknown): number => {
    const x = (a as Record<string, unknown>)[field] as string | number | boolean | undefined;
    const y = (b as Record<string, unknown>)[field] as string | number | boolean | undefined;
    if (x === y) return 0;
    if (x === undefined) return 1;
    if (y === undefined) return -1;
    return (x < y ? -1 : 1) * sign;
  };
}
