import { COMPARED, didYouMean, distanceFrom } from "../core/closest";
import { NotFoundError, QueryError } from "../core/errors";
import { LONGEST, plain } from "../core/titles";
import { type EndpointName, endpoints, entities } from "../generated/schema";
import type { LabelDictionary } from "../i18n/types";
import { REFERENCE_ENDPOINTS } from "../links/expand";
import {
  type ExecuteOptions,
  MAX_BODY_BYTES,
  MAX_LIMIT,
  Query,
  type QueryRequest,
  type QueryRunner,
} from "./query";
import { whateverAccents } from "./search-words";
import { literal, type NameLookup } from "./where";

/** How long a name lookup is cached: a day, like the reference endpoints of `expand()`. */
const LOOKUP_TTL_MS = 24 * 3600_000;
/** How long the rows that suggestions are taken from are: they weigh a hundred times more. */
const SUGGESTIONS_TTL_MS = 3600_000;

interface Row {
  id: number;
  name?: string;
  abbreviation?: string;
  alternative_name?: string;
  developed?: number[];
  published?: number[];
  games?: number[];
  total_rating_count?: number;
}

/** Most suggestions listed for a name that matches nothing. */
const SUGGESTIONS = 5;
/** Most names suggestions are looked for: a list of wrong names is a wrong list. */
const SUGGESTED = 10;

/** Fields of a reference endpoint a name is matched on, besides `name`: "PS5" is a platform's abbreviation. */
const otherNames: Partial<Record<EndpointName, (keyof Row)[]>> = {
  platforms: ["abbreviation", "alternative_name"],
};

/**
 * @internal The request with its names replaced by ids. A reference endpoint (`platforms`,
 * `genres`, `themes`...) is read whole, once, and the names matched on it; any other gets one
 * cached `name ~ "..."` query per distinct name, all sent together so batching packs them. Each
 * name filter becomes `field = (ids)`. A name that matches nothing throws a `NotFoundError` with the rows
 * that contain it, those with the most games first ("Ubisoft" suggests "Ubisoft Entertainment" and
 * "Ubisoft Montreal" before small studios), then those a typing mistake away.
 */
export async function resolveLookups(
  request: QueryRequest,
  runner: QueryRunner,
  options: ExecuteOptions = {},
): Promise<QueryRequest> {
  if (!request.lookups?.length) return request;
  const body = await namesToIds(request.body, request.lookups, runner, options);
  const bytes = new TextEncoder().encode(body).length;
  if (bytes > MAX_BODY_BYTES) {
    throw new QueryError(
      `Query body is ${bytes} bytes once names are replaced by ids, above IGDB's limit of ${MAX_BODY_BYTES}`,
      { endpoint: request.endpoint },
    );
  }
  return { ...request, body, lookups: undefined };
}

/** @internal `text`, a filter or a whole query, with the names of its `lookups` replaced by ids. */
export async function namesToIds(
  text: string,
  lookups: readonly NameLookup[],
  runner: QueryRunner,
  options: ExecuteOptions = {},
): Promise<string> {
  const send: ExecuteOptions = { signal: options.signal, priority: options.priority };
  const namesBy = new Map<EndpointName, string[]>();
  for (const lookup of lookups) {
    const names = namesBy.get(lookup.endpoint) ?? [];
    for (const name of lookup.names) if (!names.includes(name)) names.push(name);
    namesBy.set(lookup.endpoint, names);
  }
  const idsOf = await findNames(runner, namesBy, send, text);

  let out = text;
  // Longest first: the filter of several names contains the filter of each one.
  for (const lookup of [...lookups].sort((a, b) => b.text.length - a.text.length)) {
    const ids = [
      ...new Set(lookup.names.flatMap((name) => idsOf.get(nameKey(lookup.endpoint, name)) ?? [])),
    ].sort((a, b) => a - b);
    out = out.split(lookup.text).join(`${lookup.field} = (${ids.join(",")})`);
  }
  return out;
}

/**
 * @internal The ids of the rows of `endpoint` with these names ("PS5" is a platform's abbreviation),
 * matched as a name filter matches them: throws a `NotFoundError` when one matches nothing.
 */
export async function idsNamed(
  runner: QueryRunner,
  endpoint: EndpointName,
  names: readonly string[],
  options: ExecuteOptions = {},
): Promise<number[]> {
  const send: ExecuteOptions = { signal: options.signal, priority: options.priority };
  const idsOf = await findNames(runner, new Map([[endpoint, [...new Set(names)]]]), send);
  return [...new Set(names.flatMap((name) => idsOf.get(nameKey(endpoint, name)) ?? []))];
}

const nameKey = (endpoint: EndpointName, name: string) => `${endpoint} ${name}`;

/** The ids of each name, keyed by `nameKey`; throws when a name matches nothing. */
async function findNames(
  runner: QueryRunner,
  namesBy: Map<EndpointName, string[]>,
  send: ExecuteOptions,
  query?: string,
): Promise<Map<string, number[]>> {
  const found = await Promise.all(
    [...namesBy].map(async ([endpoint, names]) => ({
      endpoint,
      ...(await (REFERENCE_ENDPOINTS.has(endpoint) ? fromTable : byName)(runner, endpoint, names, send)),
    })),
  );
  const missing = found.filter((f) => f.suggestions.size > 0);

  if (missing.length > 0) {
    throw new NotFoundError(missing.flatMap(told).reduce(sentences), {
      endpoint: missing[0]?.endpoint,
      query,
      suggestions: [...new Set(missing.flatMap((f) => [...f.suggestions.values()].flat()))],
    });
  }
  return new Map(
    found.flatMap(({ endpoint, ids }) =>
      [...ids].map(([name, of]) => [nameKey(endpoint, name), of] as const),
    ),
  );
}

interface Found {
  ids: Map<string, number[]>;
  /** The names that match nothing, each with the ones to suggest. */
  suggestions: Map<string, string[]>;
}

/** What to say of the names of a table that match nothing: a sentence each, one for those without a suggestion. */
function told({ endpoint, suggestions }: Found & { endpoint: EndpointName }): string[] {
  const none = (names: string[]) =>
    `No ${label(endpoint)} named ${names.map((name) => `"${name}"`).join(", ")}`;
  const alone = [...suggestions].filter(([, close]) => close.length === 0).map(([name]) => name);
  return [
    ...(alone.length > 0 ? [none(alone)] : []),
    ...[...suggestions].flatMap(([name, close]) =>
      close.length > 0 ? [none([name]) + didYouMean(close)] : [],
    ),
  ];
}

const sentences = (text: string, next: string) => `${text}${text.endsWith("?") ? "" : "."} ${next}`;

/** Names matched on a whole reference endpoint, read once and cached for a day. */
async function fromTable(
  runner: QueryRunner,
  endpoint: EndpointName,
  names: string[],
  send: ExecuteOptions,
): Promise<Found> {
  const others = otherNames[endpoint] ?? [];
  const translated = translations(runner.labels ?? [], endpoint);
  const rows = await new Query<EndpointName, Row>(runner, endpoint, {
    fields: ["id", "name", ...others],
    sort: { field: "id", direction: "asc" },
    limit: MAX_LIMIT,
    inPages: true,
    cacheTtlMs: LOOKUP_TTL_MS,
  }).execute(send);
  const ownLabels = (row: Row) => translated.flatMap((labels) => labels[row.id] ?? []);
  // A row's names: its own, a platform's other names ("PSX, PSOne, PS" is a list), then its labels
  // in the client's dictionaries ("Jeu de rôle (RPG)").
  const namesOf = (row: Row): Named[] => {
    const own = others.flatMap((field) => (typeof row[field] === "string" ? row[field].split(",") : []));
    return [
      ...[row.name ?? "", ...own].map((text) => ({ text: foldName(text), shown: row.name || text })),
      ...ownLabels(row).map((text) => ({ text: foldName(text), shown: text })),
    ];
  };
  const texts = new Map(
    rows.map((row) => {
      const all = namesOf(row);
      // "Role-playing (RPG)" also answers to "Role-playing" and "RPG", "PC (Microsoft Windows)" to "PC";
      // folded first, so that "角色扮演（RPG）" splits too.
      const parts = all.flatMap(
        ({ text, shown }) =>
          /^(.+?)\s*\((.+)\)$/
            .exec(text)
            ?.slice(1)
            .map((part) => ({ text: part.trim(), shown })) ?? [],
      );
      return [row, [...all, ...parts].filter(({ text }) => text !== "")];
    }),
  );
  const ids = new Map<string, number[]>();
  const suggestions = new Map<string, string[]>();
  for (const name of names) {
    const wanted = foldName(name);
    const matching = rows.filter((row) => texts.get(row)?.some(({ text }) => text === wanted));
    ids.set(
      name,
      matching.map((row) => row.id),
    );
    if (matching.length === 0)
      suggestions.set(name, suggestions.size < SUGGESTED ? closest(wanted, [...texts.values()]) : []);
  }
  return { ids, suggestions };
}

/** A name of a row, folded, and what to call the row when that name is the near one. */
interface Named {
  text: string;
  shown: string;
}

/**
 * The names to suggest for one that matches nothing, five at most: those that contain it, as words
 * first, then those a typing mistake away, but not much further than the nearest. `weights` says
 * which rows come first among equals.
 */
function closest(wanted: string, rows: readonly (readonly Named[])[], weights?: readonly number[]): string[] {
  const distance = distanceFrom(wanted);
  const near = rows.flatMap((names, i) => {
    const [best] = names
      .map(({ text, shown }) => ({ far: distance(text), shown, weight: weights?.[i] ?? 0 }))
      .sort((a, b) => a.far - b.far);
    return best && best.far < Number.POSITIVE_INFINITY ? [best] : [];
  });
  near.sort((a, b) => a.far - b.far || b.weight - a.weight);
  // Rows that differ by capitals or accents alone are one name to type.
  const names = new Map<string, string>();
  for (const { far, shown } of near) {
    const key = foldName(shown);
    // One letter and a word more: "Blizzard Entertainment" for "blizard", behind a name that holds it.
    if (far <= (near[0]?.far ?? 0) + 1.5 && !names.has(key)) names.set(key, shown);
  }
  return [...names.values()].slice(0, SUGGESTIONS);
}

/** The labels of `endpoint` in each dictionary, by id: "Jeu de rôle (RPG)" for genre 12 in French. */
function translations(dictionaries: readonly LabelDictionary[], endpoint: EndpointName) {
  const tables = (dictionary: LabelDictionary) =>
    dictionary.labels as Partial<Record<string, Readonly<Record<number, string | undefined>>>>;
  return dictionaries.flatMap((dictionary) => {
    const labels = tables(dictionary)[endpoint];
    return labels ? [labels] : [];
  });
}

/**
 * @internal A name as `named()` compares it: "jeu de role" finds "Jeu de rôle", as "и" finds "й" and
 * "RPG" finds "ＲＰＧ". The voicing marks of kana count, so ガ stays apart from カ.
 */
export const foldName = (text: string): string => plain(text.trim());

/**
 * One cached query per name, whatever its accents, as IGDB may hold a row twice: "Eidos Montreal"
 * with one game and "Eidos Montréal" with 59. Then, for the names that no row has, the rows that
 * contain them and those that a typing mistake keeps apart from them, to suggest some.
 */
async function byName(
  runner: QueryRunner,
  endpoint: EndpointName,
  names: string[],
  send: ExecuteOptions,
): Promise<Found> {
  const fields = entities[endpoints[endpoint].entity] ?? {};
  const query = new Query<EndpointName, Row>(runner, endpoint, {
    fields: ["name"],
    limit: MAX_LIMIT,
    inPages: true,
    cacheTtlMs: LOOKUP_TTL_MS,
  });
  const ask = async (name: string): Promise<Row[]> => {
    // IGDB takes 9 seconds to say that no row has a name of 16,000 letters.
    if (name.length > LONGEST) return [];
    const slug = "slug" in fields ? slugs(name) : [];
    const pattern = whateverAccents(name);
    const all = [`name ~ ${literal(name)}`, ...slug];
    if (pattern !== undefined && pattern !== name.toLowerCase()) all.push(`name ~ ${literal(pattern)}`);
    let rows = await query.where(all.join(" | ")).execute(send);
    if (rows.length < MAX_LIMIT) return rows;
    // Rows are missing: too many names fit the pattern, or fit "100%", which `~` reads as one.
    const exact = [`name ${/[%_]/.test(name) ? "=" : "~"} ${literal(name)}`, ...slug];
    rows = await query.where(exact.join(" | ")).execute(send);
    if (rows.length < MAX_LIMIT) return rows;
    const quoted = JSON.stringify(name);
    throw new QueryError(
      `Too many rows of ${endpoint} are named ${quoted} to filter on their ids: write .name.eq(${quoted}, { caseSensitive: false }) in place of .named(${quoted})`,
      { endpoint },
    );
  };
  const found = await Promise.all(names.map(ask));
  // "_" and "%" are any characters in what `~` compares: the names that come back are compared again.
  const ids = new Map(
    names.map((name, i) => {
      const wanted = foldName(name);
      const same = (found[i] ?? []).filter((row) => row.name && foldName(row.name) === wanted);
      return [name, same.map((row) => row.id)];
    }),
  );
  const missing = names.filter((name) => ids.get(name)?.length === 0);
  if (missing.length === 0) return { ids, suggestions: new Map() };

  // 500 rows at most: the best known games, or the oldest rows, which are the best known elsewhere.
  const counted = (["developed", "published", "games", "total_rating_count"] as const).filter(
    (field) => field in fields,
  );
  const wide = query.with({
    fields: ["name", ...counted],
    sort: counted.includes("total_rating_count")
      ? { field: "total_rating_count", direction: "desc" }
      : { field: "id", direction: "asc" },
    cacheTtlMs: SUGGESTIONS_TTL_MS,
  });
  const weight = (row: Row) =>
    counted.reduce((sum, field) => {
      const value = row[field];
      return sum + (typeof value === "number" ? value : (value?.length ?? 0));
    }, 0);
  const close = async (name: string): Promise<string[]> => {
    const wanted = foldName(name);
    if (wanted.length > COMPARED) return [];
    // Apart, so that the 500 rows of one do not hide those of another.
    const filters = [`name ~ *${literal(name)}*`, halves(name), ...oneMistake(name)];
    const rows = await Promise.all(filters.map((filter) => wide.where(filter).execute(send))).catch(
      (error: unknown) => {
        // The name is wrong all the same: say so without a suggestion.
        if (send.signal?.aborted) throw error;
        return [];
      },
    );
    const near = [...new Map(rows.flat().map((row) => [row.id, row])).values()];
    return closest(
      wanted,
      near.map(({ name: shown = "" }) => [{ text: foldName(shown), shown }]),
      near.map(weight),
    );
  };
  const suggested = await Promise.all(missing.slice(0, SUGGESTED).map(close));
  return { ids, suggestions: new Map(missing.map((name, i) => [name, suggested[i] ?? []])) };
}

/**
 * The filter on IGDB's address of a row, its name without accents: "cd-projekt-red-wroclaw", and
 * "eidos-montreal--1" for the second of a name.
 */
function slugs(name: string): string[] {
  const slug = plain(name)
    .replace(/['’]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return slug === "" ? [] : [`slug = (${["", "--1", "--2"].map((nth) => literal(slug + nth)).join(",")})`];
}

/** The rows that start or end as the name does: whatever the mistakes, they are in its other half. */
function halves(name: string): string {
  const letters = [...name];
  const middle = Math.ceil(letters.length / 2);
  const [start, end] = [letters.slice(0, middle), letters.slice(middle)].map((half) => half.join("").trim());
  return `name ~ ${literal(start ?? "")}*${end ? ` | name ~ *${literal(end)}` : ""}`;
}

/** Letters of a name that a mistake is looked for in, one pattern for each. */
const READ_CLOSELY = 24;

/**
 * The rows that one mistake keeps apart from the name, or from their first words: "Bethesda
 * Softworks" for "Betesda". Any two letters in a row may be the wrong ones, so that a letter
 * missing, one too many, another one and two swapped are all found. None for a few letters, which
 * would leave one to look for.
 */
function oneMistake(name: string): string[] {
  const letters = [...name].slice(0, READ_CLOSELY);
  if (letters.length < 4) return [];
  const without = (at: number) => `${letters.slice(0, at).join("")}%${letters.slice(at + 2).join("")}`;
  return [
    letters
      .slice(1)
      .map((_, at) => `name ~ ${literal(without(at))}*`)
      .join(" | "),
  ];
}

/** "company", "game mode", "player perspective": the endpoint's entity in words. */
function label(endpoint: EndpointName): string {
  return endpoints[endpoint].entity.replace(/(?<=[a-z])(?=[A-Z])/g, " ").toLowerCase();
}
