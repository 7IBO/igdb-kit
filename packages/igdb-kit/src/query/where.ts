import { unknownField } from "../core/closest";
import { QueryError } from "../core/errors";
import { quoted, shown } from "../core/util";
import type { Locale } from "../game/locale";
import { languagesOf, parseLocale } from "../game/locale-languages";
import { booleanFields, listFields, numberFields, textFields } from "../generated/lists";
import {
  type EndpointName,
  type Endpoints,
  endpoints,
  entities,
  GameStatus,
  GameType,
  type Language,
  LanguageSupportType,
  listKinds,
  type Platform,
  removedFields,
  Theme,
  timestampFields,
} from "../generated/schema";
import { type DateInput, dateSeconds } from "./dates";
import type { constantsKey, IdOf, IdsOf, PlainNumber } from "./ids";
import { type ReleaseFilter, releaseFilterParts } from "./release-filter";
import { NOT_RELEASED_STATUSES } from "./release-period";
import type { TimestampKeys } from "./types";

/** @internal The largest number that IGDB compares a field with. In a list of ids, it accepts any. */
export const LARGEST_NUMBER = 2_147_483_647;

type Scalar = string | number | boolean;
type Value = Scalar | Date;

/**
 * The game types of full games: main games, their remakes, remasters, ports and expanded
 * re-releases, and expansions. `searchAll()` and `g.mainGames()` keep these by default, and `where`
 * takes them as `g.game_type.in(...MAIN_GAME_TYPES)`. Mods, forks, DLCs, bundles, episodes,
 * seasons, packs and updates outnumber main games in most searches (153 mods out of 381 game hits
 * for "zelda").
 */
export const MAIN_GAME_TYPES: readonly number[] = [
  GameType.MainGame,
  GameType.Expansion,
  GameType.StandaloneExpansion,
  GameType.Remake,
  GameType.Remaster,
  GameType.ExpandedGame,
  GameType.Port,
];

/**
 * @internal Names in a condition, which the client turns into ids before sending: IGDB answers
 * `involved_companies.company = (70)` in under a second, and the name filter it replaces in 10 to
 * 25 seconds.
 */
export interface NameLookup {
  /** The name filter as it appears in the condition text, replaced by `field = (ids)`. */
  readonly text: string;
  /** The relation the ids are matched on: `involved_companies.company`, `platforms`. */
  readonly field: string;
  /** The endpoint the names are looked up in: `companies`, `platforms`. */
  readonly endpoint: EndpointName;
  /** Names, each matched in full, ignoring case. */
  readonly names: readonly string[];
}

/** A compiled `where` condition. Combine with `.and()` / `.or()` or the {@link and} / {@link or} helpers. */
export class Condition {
  /** @internal */
  constructor(
    readonly text: string,
    private readonly composite = false,
    /** @internal Names the client resolves to ids before sending. */
    readonly lookups: readonly NameLookup[] = [],
  ) {}

  /** This condition and the others must all hold. */
  and(...others: Condition[]): Condition {
    return and(this, ...others);
  }

  /** This condition or one of the others must hold. */
  or(...others: Condition[]): Condition {
    return or(this, ...others);
  }

  /** @internal Text safe to embed inside another `&` / `|` expression. */
  get operand(): string {
    return this.composite ? `(${this.text})` : this.text;
  }

  /** The condition as Apicalypse: `rating >= 90 & rating_count > 100`. */
  toString(): string {
    return this.text;
  }
}

/**
 * @internal A condition, of this copy of igdb-kit or of another one. Fields of the builder answer to
 * any name, so what the value owns is asked, never `value.text`.
 */
export const isCondition = (value: unknown): value is Condition =>
  typeof value === "object" && value !== null && Object.hasOwn(value, "text");

function join(op: "&" | "|", given: Condition[]): Condition {
  const conditions = given.flat(); // and([a, b])
  if (conditions.length === 0) throw new QueryError("and()/or() need at least one condition");
  const wrong = conditions.findIndex((condition) => !isCondition(condition));
  if (wrong !== -1)
    throw new QueryError(
      `${op === "&" ? "and" : "or"}(): argument ${wrong + 1} is ${shown(conditions[wrong])}, not a condition such as g.rating.gte(80)`,
    );
  if (conditions.length === 1) return conditions[0] as Condition;
  return new Condition(
    conditions.map((c) => c.operand).join(` ${op} `),
    true,
    conditions.flatMap((c) => c.lookups),
  );
}

/**
 * Every condition must hold: Apicalypse's `a & b`.
 *
 * ```ts
 * await igdb.games
 *   .where((g) => and(g.rating.gte(90), g.platforms.any(Platform.PlayStation5)))
 *   .count();
 * // under 100
 * ```
 */
export const and = (...conditions: Condition[]): Condition => join("&", conditions);
/**
 * At least one of the conditions must hold: Apicalypse's `a | b`.
 *
 * ```ts
 * await igdb.games
 *   .where((g) => or(g.genres.any(Genre.Puzzle), g.themes.any(Theme.Horror)))
 *   .count();
 * // about 59,000
 * ```
 */
export const or = (...conditions: Condition[]): Condition => join("|", conditions);

interface NullFilter {
  /** `field = null`: the field is absent. */
  isNull(): Condition;
  /** `field != null`: the field is present. */
  notNull(): Condition;
}

/** Filters on a number. IGDB takes whole numbers only: a decimal is refused, on the ratings too. */
export interface NumberFilter<T extends number = number> extends NullFilter {
  /** `field = value`: equals it. */
  eq(value: T): Condition;
  /**
   * `field != value`: is another number, or none: rows where the field is empty match, except under
   * `search()`.
   *
   * Through a relation it asks for a row that differs: `g.cover.width.ne(100)` leaves out the games
   * without a cover, and `g.involved_companies.company.ne(70)` keeps a game of Nintendo's as soon as
   * another company worked on it.
   */
  ne(value: T): Condition;
  /** `field > value`: above it. */
  gt(value: number): Condition;
  /** `field >= value`: at least it. */
  gte(value: number): Condition;
  /** `field < value`: below it. */
  lt(value: number): Condition;
  /** `field <= value`: at most it. */
  lte(value: number): Condition;
  /** `field = (a, b)`, or `field = a | field = b` on a rating: equals any of the values. */
  in(...values: T[]): Condition;
  /** `field != (a, b)`, or `field != a & field != b` on a rating: equals none of the values. */
  notIn(...values: T[]): Condition;
}

/**
 * Filters on an id whose table has constants. The two forms of a method are for a call on one of several
 * tables. The first is the same in all of them, so `g[relation].id.eq(n)` can be called. The type
 * parameter of the second lets TypeScript take the filters of a table for those of another, so
 * `igdb[table].where((row) => ...)` knows what `row` is.
 */
export interface IdFilter<T extends number> extends NumberFilter<PlainNumber> {
  eq(value: PlainNumber): Condition;
  eq<V extends T>(value: V): Condition;
  ne(value: PlainNumber): Condition;
  ne<V extends T>(value: V): Condition;
  in(...values: PlainNumber[]): Condition;
  in<V extends T[]>(...values: V): Condition;
  notIn(...values: PlainNumber[]): Condition;
  notIn<V extends T[]>(...values: V): Condition;
}

/**
 * Filters on a Unix-timestamp field. Values are {@link DateInput}s: a `Date` or a `"YYYY-MM-DD"` string
 * is converted to the seconds IGDB counts, so `gte(new Date())` never compares milliseconds to
 * seconds, and a number is taken as seconds (one in milliseconds is refused).
 */
export interface TimestampFilter extends NullFilter {
  /** `field = date`: at this second; for a whole day, use `between()`. */
  eq(value: DateInput): Condition;
  /** `field != date`: at another second, or without a date. */
  ne(value: DateInput): Condition;
  /** `field > date`: after it. */
  gt(value: DateInput): Condition;
  /** `field >= date`: on it or after. */
  gte(value: DateInput): Condition;
  /** `field < date`: before it. */
  lt(value: DateInput): Condition;
  /** `field <= date`: on it or before. */
  lte(value: DateInput): Condition;
  /** `field >= from & field < to`: on or after `from`, before `to`. */
  between(from: DateInput, to: DateInput): Condition;
  /** `field = (a, b)`: at one of these dates, to the second. */
  in(...values: DateInput[]): Condition;
  /** `field != (a, b)`: at none of these dates, or without a date. */
  notIn(...values: DateInput[]): Condition;
}

interface TextOptions {
  /** @defaultValue `true` */
  caseSensitive?: boolean;
}

interface PartOptions {
  /** @defaultValue `false` */
  caseSensitive?: boolean;
}

export interface StringFilter extends NullFilter {
  /**
   * `field = "value"`, or `field ~ "value"` (the whole value, ignoring case) with `caseSensitive:
   * false`. On a `checksum`, which IGDB compares in full only, `field = ("value")`.
   */
  eq(value: string, options?: TextOptions): Condition;
  /**
   * `field != "value"`: is another text, capitals counting, or none.
   *
   * Through a relation it asks for a row that differs: `g.genres.slug.ne("shooter")` keeps a shooter
   * that has a second genre. For the games without that genre, `g.genres.none(Genre.Shooter)`.
   */
  ne(value: string): Condition;
  /** `field = ("a", "b")`: is one of these texts, capitals counting. */
  in(...values: string[]): Condition;
  /** `field != ("a", "b")`: is none of these texts, capitals counting, or is empty. */
  notIn(...values: string[]): Condition;
  /** `field ~ "value"*`, whatever the capitals; `field = "value"*` with `caseSensitive`. */
  startsWith(value: string, options?: PartOptions): Condition;
  /** `field ~ *"value"`, whatever the capitals; `field = *"value"` with `caseSensitive`. */
  endsWith(value: string, options?: PartOptions): Condition;
  /** `field ~ *"value"*`, whatever the capitals; `field = *"value"*` with `caseSensitive`. */
  contains(value: string, options?: PartOptions): Condition;
}

export interface BooleanFilter extends NullFilter {
  /** `field = true` or `field = false`. */
  eq(value: boolean): Condition;
  /** `field != true` or `field != false`. */
  ne(value: boolean): Condition;
}

/**
 * Filters on a field that holds several values: `genres`, `platforms`. On a relation they are ids.
 * There is no `eq()`: IGDB reads `genres = 5` as "this genre and no other", which `exactly()` says.
 */
export interface ArrayFilter<T extends Scalar> extends NullFilter {
  /** `field = (a, b)`, or `field = ["a"] | field = ["b"]` on texts: contains at least one of the values. */
  any(...values: T[]): Condition;
  /** `field = [a, b]`: contains all of the values. */
  all(...values: T[]): Condition;
  /** `field != (a, b)`, or `field != ["a"] & field != ["b"]` on texts: contains none of the values. */
  none(...values: T[]): Condition;
  /**
   * @deprecated IGDB has no "does not contain all" operator: its documented `= ![a, b]` is a syntax
   * error. Throws a `QueryError`. Use `none()` for "contains none of the values".
   */
  notAll(...values: T[]): Condition;
  /** `field = {a, b}`: contains exactly these values, ids included. */
  exactly(...values: T[]): Condition;
}

/** On a relation to rows with a name: platforms, genres, themes, franchises, companies... */
export interface NamedFilter {
  /**
   * The relation points to one of the rows with these names, written in full:
   * `g.platforms.named("PS5", "Nintendo Switch")`.
   *
   * ```ts
   * await igdb.games
   *   .where((g) => g.platforms.named("PS5", "Nintendo Switch"))
   *   .count(); // over 37,000
   * ```
   *
   * Capitals and accents do not count, and a platform also matches by its abbreviation or
   * alternative name. A name that no row has throws a `NotFoundError`, which suggests the closest
   * ones, and a name that 500 rows have, such as "Trailer" among videos, throws a `QueryError`:
   * compare it with `name.eq()`. When you know the value as you write the code, its enum
   * (`Platform.PlayStation5`) is checked by TypeScript and sends no request more.
   *
   * The client looks the names up before the query and filters on their ids, kept for a day: a
   * reference endpoint (platforms, genres, themes, game modes…) is read whole, any other is asked for
   * each name. On a reference endpoint the client's `labels` match too: with `labels: [fr]`,
   * `g.genres.named("Jeu de rôle")`. A part in parentheses can then name several rows: "Logo du jeu"
   * is the three game logos of `artwork_types`.
   */
  named(...names: string[]): Condition;
}

type NamedOf<U> = "name" extends keyof U ? NamedFilter : unknown;

type FieldFilter<T> = [T] extends [readonly (infer U)[]]
  ? U extends Scalar
    ? ArrayFilter<U>
    : ArrayFilter<IdOf<U>> & WhereFields<U> & NamedOf<U>
  : [T] extends [string]
    ? StringFilter
    : [T] extends [number]
      ? NumberFilter<T>
      : [T] extends [boolean]
        ? BooleanFilter
        : NumberFilter<IdOf<T>> & WhereFields<T> & NamedOf<T>;

/** The filters on the row's own `id`. */
type IdFilterOf<E> = [E] extends [{ readonly [constantsKey]?: number }] ? IdFilter<IdOf<E>> : NumberFilter;

/**
 * The argument of `where((e) => …)`. Each field exposes the filters valid for its type; a relation can
 * be filtered by id or by one of its own fields (`g.platforms.name.eq("PC")`). Filtering three levels
 * deep makes IGDB time out: resolve the id first instead.
 */
export type WhereFields<E> = {
  readonly [K in keyof E & string]-?: K extends TimestampKeys<E>
    ? TimestampFilter
    : K extends "id"
      ? IdFilterOf<E>
      : FieldFilter<E[K]>;
};

/** @internal An Apicalypse literal: a quoted string, a number, `null`, or a `Date` in Unix seconds. */
export function literal(value: Value | null): string {
  if (value === null) return "null";
  if (value instanceof Date) return String(dateSeconds(value, "where"));
  if (typeof value === "string") return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
  if (typeof value === "number" && !Number.isFinite(value)) {
    throw new QueryError(`Invalid number in where: ${value}`);
  }
  return String(value);
}

const list = (values: readonly Value[], open: string, close: string) =>
  `${open}${values.map(literal).join(",")}${close}`;

type FieldKind = "number" | "decimal" | "boolean" | "text" | "texts" | "checksum" | "timestamp" | "relation";

/** What is known of a field when it is filtered. */
interface Field {
  readonly kind: FieldKind;
  /** It holds several values: `genres`, `akas`. */
  readonly several?: boolean | undefined;
  /** The entity a relation points to: it is compared with ids. */
  readonly target?: string | undefined;
  /** The entity that the relation is a field of. */
  readonly owner?: string | undefined;
}

function fieldKind(entity: string, field: string): FieldKind {
  if (field === "checksum") return "checksum";
  if (timestampFields[entity]?.includes(field)) return "timestamp";
  const own = listKinds[entity]?.[field];
  if (own !== undefined) return own;
  if (textFields.includes(`${entity}.${field}`)) return "text";
  if (booleanFields.includes(field)) return "boolean";
  return numberFields.includes(field) ? "number" : "text";
}

const NUMBER = ["number", "a number", "numbers"] as const;
const TEXT = ["string", "a text", "texts"] as const;
/** The type of the values of each kind of field, and how an error calls one and several. */
const HELD: Record<FieldKind, readonly [type: string, one: string, several: string]> = {
  number: NUMBER,
  decimal: NUMBER,
  boolean: ["boolean", "true or false", "true or false"],
  text: TEXT,
  texts: TEXT,
  checksum: TEXT,
  timestamp: ["", "a date", "dates"],
  relation: ["number", "an id", "ids"],
};

/**
 * The rows of a table without a name are often about one that has: the company of an involved company.
 * Not the row they were reached from: the networks of an event are not called as the event is.
 */
function namedIn({ target = "", owner }: Field): string | undefined {
  const fields = entities[target] ?? {};
  return Object.keys(fields).find(
    (field) =>
      "name" in (entities[fields[field] || ""] ?? {}) &&
      fields[field] !== owner &&
      target.toLowerCase().includes(field.replaceAll("_", "")),
  );
}

/** A checksum is a text to TypeScript, and an id of its own form to IGDB. */
const holdsText = ({ kind }: Field) => kind === "text" || kind === "texts";

/** What to write instead of a value that the field does not take. */
function instead(path: string, field: Field, op: string, value: unknown): string {
  const { target } = field;
  if (Array.isArray(value)) return op === "eq" ? ": use in()" : op === "ne" ? ": use notIn()" : "";
  if (value === null) return `: use ${op.startsWith("n") ? "notNull" : "isNull"}()`;
  // The shorter ones are read as texts.
  if (holdsText(field) && Number.isInteger(value))
    return ": JavaScript rounds a number this long, pass it as a text";
  if (target === undefined) return "";
  if (typeof (value as { id?: unknown } | undefined)?.id === "number") return ": pass its id";
  if (typeof value !== "string") return "";
  if (/^\d+$/.test(value)) return ": pass a number";
  const named = `named(${quoted(value)})`;
  if ("name" in (entities[target] ?? {})) return `: use ${path}.${named}`;
  const about = namedIn(field);
  return about === undefined ? "" : `: use ${path}.${about}.${named}`;
}

/**
 * The values given to an operator, checked against the field: IGDB's own errors do not name it, a text
 * in a list of ids is a 500, as when IGDB is down, and `any([6, 48])` is `any(6, 48)`.
 */
function checked(path: string, field: Field) {
  const [type, single, plural] = HELD[field.kind];
  const of = field.target === undefined ? "" : ` of ${endpointOf.get(field.target)}`;
  const check = (op: string, value: Value | null, takes: string): Value | null => {
    // An empty field has a place among values, `rating_count = (80,null)`. IGDB finds none among several
    // texts, `akas = [null]`, and refuses null where a row must have every value.
    if (value === null && takes === plural && field.kind !== "texts" && !WHOLE.includes(op)) return value;
    if (field.kind === "timestamp") return dateSeconds(value as DateInput, path);
    // A store's id is a text that programs hold as a number: `uid.in(730, 570)`.
    if (holdsText(field) && (typeof value === "bigint" || Number.isSafeInteger(value))) return String(value);
    const number = typeof value === "bigint" || Number.isFinite(value);
    if (type === "number" ? !number : typeof value !== type)
      throw new QueryError(
        `${path}.${op}() takes ${takes}${of}, got ${shown(value)}${instead(path, field, op, value)}`,
      );
    // Past 32 bits, a number in a list of tags is a 500, as when IGDB is down.
    if (field.several && field.kind === "number" && Math.abs(Number(value)) > LARGEST_NUMBER)
      throw new QueryError(`${path} holds numbers up to ${LARGEST_NUMBER}, got ${value}`);
    return whole(path, value as Value);
  };
  const one = (op: string, value: Value) => check(op, value, single) as Value;
  const all = (op: string, values: readonly Value[]): Value[] => {
    const each = values.flat() as Value[];
    if (each.length === 0) throw new QueryError(`${path}.${op}(): pass at least one value`);
    return each.map((value) => check(op, value, plural) as Value);
  };
  return { one, all };
}

/** IGDB refuses every decimal in a filter, `89.0` included, with a message that does not say so. */
function whole(path: string, value: Value): Value {
  if (typeof value === "number" && !Number.isInteger(value))
    throw new QueryError(
      `IGDB takes whole numbers only in a filter, got ${value} for ${path}: filter on ${Math.floor(value)} for a minimum or ${Math.ceil(value)} for a maximum, then compare the rows you read`,
    );
  return value;
}

const ORDERED = ["gt", "gte", "lt", "lte", "between"];
/** The operators of one value, which mislead on a field that holds several: `genres = 5` is "this genre alone". */
const OF_ONE = ["eq", "ne", ...ORDERED];
const IN_TEXT = ["startsWith", "endsWith", "contains"];
/** The operators that ask for every one of their values. */
const WHOLE = ["all", "exactly"];

const refuse = (message: string) => (): Condition => {
  throw new QueryError(message);
};
/** An operator of one value on a field that holds several: only "is empty" reads the same on both. */
const notOfSeveral = (path: string, op: string) => (value?: unknown) => {
  if (value === null && op === "eq") return new Condition(`${path} = null`);
  if (value === null && op === "ne") return new Condition(`${path} != null`);
  throw new QueryError(
    `${path} holds several values: use ${path}.any(), all(), none() or exactly() rather than ${op}()`,
  );
};

/** The operators that IGDB refuses on a field, or misreads: each says what to write. */
function refused(
  path: string,
  { kind, several, target }: Field,
): Record<string, (value?: unknown) => Condition> {
  const [type, one, many] = HELD[kind];
  const holds = `${path} holds ${several ? many : one}`;
  const each = (ops: readonly string[], say: (op: string) => (value?: unknown) => Condition) =>
    Object.fromEntries(ops.map((op) => [op, say(op)]));
  return {
    ...(type === "string" || type === "boolean"
      ? each(ORDERED, (op) => refuse(`${holds}: ${op}() is for numbers and dates`))
      : {}),
    ...(kind === "checksum"
      ? each(IN_TEXT, () => refuse(`IGDB compares ${path} in full only: use eq(), ne(), in() or notIn()`))
      : {}),
    ...(type !== "string"
      ? each(IN_TEXT, (op) =>
          refuse(
            target !== undefined && "name" in (entities[target] ?? {})
              ? `${holds}: use ${path}.name.${op}()`
              : `${holds}: ${op}() is for texts`,
          ),
        )
      : {}),
    ...(several
      ? each(kind === "texts" ? [...OF_ONE, ...IN_TEXT] : OF_ONE, (op) => notOfSeveral(path, op))
      : each(WHOLE, (op) => refuse(`${path} holds one value: use in() rather than ${op}()`))),
  };
}

/**
 * The filters of the field at `path`, in the form IGDB takes (measured in December 2026 with every
 * operator on every field):
 * - a list on a decimal, `rating = (80,90)`, is an SQL error;
 * - `akas = ("a","b")` matches no character and `!= ("a")` leaves none out, `["a"]` works;
 * - a checksum is a UUID: only `= ("…")` and `!= ("…")` compare it.
 */
function filterOps(path: string, field: Field): Record<string, (...args: never[]) => Condition> {
  const { kind } = field;
  const c = (rest: string) => new Condition(`${path} ${rest}`);
  const { one, all } = checked(path, field);
  const is = (op: string, sign: string) => (v: Value, o?: TextOptions) => {
    if (v === null) return c(`${sign} null`);
    const value = literal(one(op, v));
    if (kind === "checksum") return c(`${sign} (${value})`);
    return c(`${op === "eq" && kind === "text" && o?.caseSensitive === false ? "~" : sign} ${value}`);
  };
  const ordered = (op: string, sign: string) => (v: Value) => c(`${sign} ${literal(one(op, v))}`);
  const among =
    (op: string, sign: "=" | "!=") =>
    (...v: Value[]) => {
      const values = all(op, v);
      const [open, close] = kind === "texts" ? ["[", "]"] : ["", ""];
      return kind === "texts" || kind === "decimal"
        ? new Condition(
            values
              .map((value) => `${path} ${sign} ${open}${literal(value)}${close}`)
              .join(sign === "=" ? " | " : " & "),
            values.length > 1,
          )
        : c(`${sign} ${list(values, "(", ")")}`);
    };
  const text = (op: string, before: string, after: string) => (value: string, o?: PartOptions) =>
    c(`${o?.caseSensitive ? "=" : "~"} ${before}${literal(one(op, value))}${after}`);
  return {
    isNull: () => c("= null"),
    notNull: () => c("!= null"),
    eq: is("eq", "="),
    ne: is("ne", "!="),
    gt: ordered("gt", ">"),
    gte: ordered("gte", ">="),
    lt: ordered("lt", "<"),
    lte: ordered("lte", "<="),
    between: (from: Value, to: Value) =>
      new Condition(
        `${path} >= ${literal(one("between", from))} & ${path} < ${literal(one("between", to))}`,
        true,
      ),
    in: among("in", "="),
    notIn: among("notIn", "!="),
    any: among("any", "="),
    all: (...v: Value[]) => c(`= ${list(all("all", v), "[", "]")}`),
    none: among("none", "!="),
    notAll: refuse(
      `IGDB has no "does not contain all" operator (its "= ![...]" is a syntax error): use none() for "contains none"`,
    ),
    exactly: (...v: Value[]) => c(`= ${list(all("exactly", v), "{", "}")}`),
    startsWith: text("startsWith", "", "*"),
    endsWith: text("endsWith", "*", ""),
    contains: text("contains", "*", "*"),
    ...refused(path, field),
  };
}

/**
 * The filters of a relation's `id`, put on the relation itself, which holds it: IGDB ignores one on
 * `genres.id`, without an error, and gives every game. On a relation to several rows, "is" is "one of
 * them is", as it is for their other fields, and "is not" has two readings, so it is not guessed.
 */
function relationId(path: string, field: Field): Record<string, (...args: never[]) => Condition> {
  const ops = filterOps(path, field);
  if (!field.several) return ops;
  const { any } = ops as Record<"any", (...args: never[]) => Condition>;
  return { ...ops, eq: any, in: any, notIn: notOfSeveral(path, "notIn") };
}

const OPS = new Set(Object.keys(filterOps("", { kind: "number" })));

/**
 * Options of {@link GameFilters.releasedIn}: a {@link ReleaseFilter}, whose options all apply to the
 * same release date.
 */
export interface ReleasedInOptions extends ReleaseFilter {
  /**
   * Released on or after this date: a `Date`, a `"YYYY-MM-DD"` string or Unix seconds. IGDB stores
   * a month on its first day, a quarter on its last and a year on December 31. TBD releases have no
   * date and never match.
   */
  from?: DateInput | undefined;
}

/**
 * Filters made for games, on the root of `where((g) => …)`. IGDB matches every condition on one array
 * of relations (`involved_companies`, `release_dates`) against the same entry, in the whole `where`:
 * `developedBy("FromSoftware")` only matches games that FromSoftware itself developed. The flip side
 * is that two such filters joined with `and` must hold for one entry:
 * `and(g.developedBy("FromSoftware"), g.publishedBy("Bandai Namco Entertainment"))` asks for one
 * company that is both, `and(g.releasedIn({ platforms: 48 }), g.releasedIn({ platforms: 6 }))` for one
 * date on two platforms, and neither matches a game. Run two queries instead. `or` works as expected.
 */
export interface GameFilters {
  /**
   * Games one of these companies developed (`involved_companies` with `developer`). Pass company ids,
   * or whole company names, whatever their capitals and accents: `developedBy("fromsoftware")` finds
   * the same games. "Ubisoft" is not "Ubisoft Montreal". Ids and names can't be mixed in one call.
   *
   * Names are looked up in `companies` before the query is sent (one request, cached for a day), and
   * the query filters on their ids: by the name of a large company, IGDB can work for 27 seconds and
   * give up. A name that no company has throws a `NotFoundError`, which suggests the closest ones.
   *
   * ```ts
   * await igdb.games
   *   .select("name")
   *   .where((g) => g.developedBy("FromSoftware"))
   *   .sort("rating_count", "desc");
   * // [{ id: 119133, name: "Elden Ring" }, { id: 11133, name: "Dark Souls III" }, …]
   * ```
   */
  developedBy(...companies: number[] | string[]): Condition;
  /**
   * Games one of these companies published, regional publishers included. Takes ids or names.
   *
   * ```ts
   * await igdb.games
   *   .where((g) => and(g.mainGames(), g.publishedBy("Nintendo")))
   *   .count();
   * // over 1,900
   * ```
   *
   * With `developedBy()` in the same `where`, both ask for one company: for the games one made and
   * another published, send two queries and keep the ids they share.
   */
  publishedBy(...companies: number[] | string[]): Condition;
  /**
   * Games with a release date that matches every option at once, such as a platform and a month.
   * Unlike `g.platforms.any()`, which lists every announced platform (cancelled ones included), it
   * looks at actual release dates and, unless `statuses` says otherwise, leaves out cancelled and
   * offline ones.
   *
   * ```ts
   * const january = {
   *   platforms: Platform.PlayStation5,
   *   from: "2026-01-01",
   *   to: "2026-02-01",
   * };
   * await igdb.games
   *   .select("name")
   *   .where((g) => and(g.mainGames(), g.releasedIn(january)));
   * ```
   */
  releasedIn(options: ReleasedInOptions): Condition;
  /**
   * Games in a language: a `Language` id or several, or a locale (`"fr-CA"`: French; `"en-GB"`:
   * English (UK) or English).
   *
   * ```ts
   * await igdb.games
   *   .where((g) => and(g.mainGames(), g.supportsLanguage("fr", "audio")))
   *   .count();
   * // over 8,000
   * ```
   *
   * `kind` keeps one kind of support: `g.supportsLanguage("fr", "audio")` gives the games with a
   * French voice-over. Like the other filters made for games it holds for one `language_supports`
   * row: `and(g.supportsLanguage("fr", "audio"), g.supportsLanguage("fr", "subtitles"))` matches no
   * game.
   */
  supportsLanguage(language: IdsOf<Language> | Locale, kind?: LanguageSupportKind): Condition;
  /**
   * Full games, as a catalog lists them: no DLC, mod, bundle or edition, nothing erotic, offline,
   * cancelled or rumored.
   *
   * ```ts
   * await igdb.games
   *   .select("name")
   *   .search("zelda")
   *   .where((g) => g.mainGames())
   *   .limit(3);
   * // [{ id: 1022, name: "The Legend of Zelda" }, { id: 1025, name: "Zelda II: …" }, …]
   * ```
   *
   * These are the {@link MAIN_GAME_TYPES}, expansions included, without the editions (Gold, GOTY:
   * `version_parent`) and the Erotic theme. One in four has no release date: `includeUndated: false`
   * leaves those out. A game without a status, as most are, or without themes stays.
   */
  mainGames(options?: MainGamesOptions): Condition;
  /**
   * Games that several people can play together, from `multiplayer_modes`, where every condition
   * holds for one row: `playableTogether({ platforms: Platform.NintendoSwitch, players: 4, mode:
   * "local" })` is four players on one Switch, competitive or co-op. A row that names no platform
   * counts for those the game is on. Few games have multiplayer data, so a game left out is not
   * single-player for sure.
   *
   * ```ts
   * const party = await igdb.games
   *   .select("name")
   *   .where((g) =>
   *     g.playableTogether({
   *       platforms: Platform.NintendoSwitch,
   *       players: 4,
   *       mode: "local",
   *     }),
   *   );
   * ```
   */
  playableTogether(options?: PlayableTogetherOptions): Condition;
}

export interface MainGamesOptions {
  /** Keep games without a release date. @defaultValue `true` */
  includeUndated?: boolean | undefined;
  /** Keep games with the Erotic theme. @defaultValue `false` */
  includeAdult?: boolean | undefined;
  /** Keep editions (`version_parent`): Gold, Deluxe, GOTY editions. @defaultValue `false` */
  includeEditions?: boolean | undefined;
  /** Only games with a cover. @defaultValue `false` */
  requireCover?: boolean | undefined;
}

export interface PlayableTogetherOptions {
  /** `Platform` id, or several. A row that names no platform counts for those the game is on. */
  platforms?: IdsOf<Platform> | undefined;
  /** At least this many players. @defaultValue `2` */
  players?: number | undefined;
  /** `"local"`: on one machine (split screen, shared screen). `"online"`. Default: either. */
  mode?: "local" | "online" | undefined;
  /**
   * Co-op only, from IGDB's co-op flags and co-op player counts. Without it, co-op or competitive.
   * @defaultValue `false`
   */
  coop?: boolean | undefined;
}

/** A kind of language support: voice-over, subtitles or interface. */
export type LanguageSupportKind = "audio" | "subtitles" | "interface";

const supportTypes: Record<LanguageSupportKind, number> = {
  audio: LanguageSupportType.Audio,
  subtitles: LanguageSupportType.Subtitles,
  interface: LanguageSupportType.Interface,
};

/** The argument of `where((e) => …)` on an endpoint: its fields, plus {@link GameFilters} on `games`. */
export type WhereRoot<N extends EndpointName> = WhereFields<Endpoints[N]> &
  (N extends "games" ? GameFilters : unknown);

const ids = (values: readonly number[], what: string): string => {
  if (values.length === 0) throw new QueryError(`Pass at least one value for the ${what}`);
  for (const id of values) {
    if (!Number.isSafeInteger(id) || id < 0) throw new QueryError(`Invalid ${what} id: ${shown(id)}`);
  }
  return list([...values], "(", ")");
};

function companyRole(role: "developer" | "publisher") {
  const by = role === "developer" ? "developedBy()" : "publishedBy()";
  return (...given: number[] | string[]) => {
    const companies = (given as unknown[]).flat(); // developedBy([908, 1020])
    if (companies.length === 0) throw new QueryError(`${by}: pass at least one company`);
    for (const one of companies)
      if (typeof one !== "number" && (typeof one !== "string" || one.trim() === ""))
        throw new QueryError(`${by} takes company ids or names, got ${shown(one)}`);
    let company: string;
    let lookups: NameLookup[] = [];
    if (companies.every((c) => typeof c === "number")) {
      company = `involved_companies.company = ${ids(companies, "company")}`;
    } else if (companies.every((c) => typeof c === "string")) {
      // `~` matches the whole name, ignoring case. The client sends `involved_companies.company =
      // (ids)` instead (see NameLookup); the name form stays in the text, which IGDB also accepts.
      // Both keep the role on one company entry, where `company = 908 | company.name ~ "..."` would
      // not: IGDB then matches the role on any entry.
      const names = companies.map((name) => name.trim());
      const parts = names.map((name) => `involved_companies.company.name ~ ${literal(name)}`);
      company = parts.length === 1 ? parts.join("") : `(${parts.join(" | ")})`;
      lookups = [{ text: company, field: "involved_companies.company", endpoint: "companies", names }];
    } else {
      throw new QueryError(`${by}: pass company ids or company names, not both`);
    }
    return new Condition(`${company} & involved_companies.${role} = true`, true, lookups);
  };
}

const gameFilters: Record<keyof GameFilters, (...args: never[]) => Condition> = {
  developedBy: companyRole("developer"),
  publishedBy: companyRole("publisher"),
  releasedIn: (options: ReleasedInOptions = {}) => {
    const parts = releaseFilterParts(
      { platforms: options.platforms, regions: options.regions, includeWorldwide: options.includeWorldwide },
      "release_dates.",
    );
    if (options.from !== undefined)
      parts.push(`release_dates.date >= ${dateSeconds(options.from, "releasedIn() from")}`);
    if (options.to !== undefined)
      parts.push(`release_dates.date < ${dateSeconds(options.to, "releasedIn() to")}`);
    // A game with no release date has an empty status too: IGDB counts it with the dates that have none.
    const { statuses } = options;
    if (parts.length === 0 && (statuses === undefined || [statuses].flat().includes(null)))
      parts.push("release_dates != null");
    // `status != (4,5)` alone would drop release dates without a status, which IGDB treats as no match.
    const skipped = NOT_RELEASED_STATUSES.join(",");
    parts.push(
      ...releaseFilterParts(
        { statuses },
        "release_dates.",
        `(release_dates.status = null | release_dates.status != (${skipped}))`,
      ),
    );
    return new Condition(parts.join(" & "), parts.length > 1);
  },
  mainGames: (options: MainGamesOptions = {}) => {
    const parts = [`game_type = ${ids(MAIN_GAME_TYPES, "game type")}`];
    if (!options.includeEditions) parts.push("version_parent = null");
    if (!options.includeAdult) parts.push(`themes != (${Theme.Erotic})`);
    // 92% of games have no status, and stay. IGDB keeps them under a plain `!=`, but not once the
    // query has a search: "zelda" gave 18 games instead of 123. Said in full, both count them.
    const gone = `${GameStatus.Offline},${GameStatus.Cancelled},${GameStatus.Rumored}`;
    parts.push(`(game_status = null | game_status != (${gone}))`);
    if (options.includeUndated === false) parts.push("first_release_date != null");
    if (options.requireCover) parts.push("cover != null");
    return new Condition(parts.join(" & "), true);
  },
  playableTogether: (options: PlayableTogetherOptions = {}) => {
    const players = options.players ?? 2;
    if (!Number.isSafeInteger(players) || players < 1)
      throw new QueryError(`playableTogether(): players must be a positive integer, got ${shown(players)}`);
    if (options.mode !== undefined && options.mode !== "local" && options.mode !== "online")
      throw new QueryError(`playableTogether(): mode must be local or online, got ${shown(options.mode)}`);
    const m = "multiplayer_modes.";
    // IGDB stores 0 for an unknown count: a co-op flag alone stands for two players.
    const kinds = (where: "offline" | "online") => {
      const coop = [`${m}${where}coopmax >= ${players}`];
      if (players <= 2) coop.unshift(`${m}${where}coop = true`);
      return options.coop ? coop : [`${m}${where}max >= ${players}`, ...coop];
    };
    const any = [
      ...(options.mode !== "online" ? kinds("offline") : []),
      ...(options.mode !== "local" ? kinds("online") : []),
    ];
    const parts = [any.length === 1 ? (any[0] as string) : `(${any.join(" | ")})`];
    if (options.platforms !== undefined) {
      const given = options.platforms ?? [];
      const platforms = ids(typeof given === "object" ? given : [given], "platform");
      // One row in six names no platform: it says nothing of one that the game is not on.
      parts.unshift(`(${m}platform = ${platforms} | (${m}platform = null & platforms = ${platforms}))`);
    }
    return new Condition(parts.join(" & "), parts.length > 1);
  },
  supportsLanguage: (language: number | readonly number[] | Locale, kind?: LanguageSupportKind) => {
    const given = typeof language === "string" ? languagesOf(parseLocale(language)) : (language ?? []);
    const languages = typeof given === "object" ? Array.from(given) : [given]; // a Set too
    if (languages.length === 0)
      throw new QueryError(
        typeof language === "string"
          ? `supportsLanguage(): IGDB has no language for the locale "${language}"`
          : "supportsLanguage(): pass at least one language",
      );
    const parts = [`language_supports.language = ${ids(languages, "language")}`];
    if (kind !== undefined) {
      const type = Object.hasOwn(supportTypes, kind) ? supportTypes[kind] : undefined;
      if (type === undefined)
        throw new QueryError(
          `supportsLanguage(): kind must be audio, subtitles or interface, got ${shown(kind)}`,
        );
      parts.push(`language_supports.language_support_type = ${type}`);
    }
    return new Condition(parts.join(" & "), parts.length > 1);
  },
};

/** The endpoint of each entity: `Platform` is read from `platforms`. */
const endpointOf = new Map<string, EndpointName>();
for (const [endpoint, { entity }] of Object.entries(endpoints) as [EndpointName, { entity: string }][])
  if (endpoint !== "search" && !endpointOf.has(entity)) endpointOf.set(entity, endpoint);

/** `named()` on the relation at `path`, to rows of `entity`. */
function named(path: string[], entity: string) {
  const field = path.join(".");
  return (...given: string[]): Condition => {
    const names = given.flat(); // named(["RPG", "Shooter"])
    if (names.length === 0) throw new QueryError(`${field}.named(): pass at least one name`);
    for (const name of names)
      if (typeof name !== "string" || name.trim() === "")
        throw new QueryError(`${field}.named() takes names, got ${shown(name)}`);
    const endpoint = endpointOf.get(entity);
    if (endpoint === undefined) throw new QueryError(`${field}.named(): ${entity} has no endpoint`);
    // The text IGDB would also accept, replaced by `field = (ids)` before sending (see NameLookup).
    const parts = names.map((name) => `${field}.name ~ ${literal(name.trim())}`);
    const text = parts.length === 1 ? parts.join("") : `(${parts.join(" | ")})`;
    return new Condition(text, false, [{ text, field, endpoint, names: names.map((name) => name.trim()) }]);
  };
}

/** A field IGDB filters in no form, but on null: each operator says what to do instead. */
function noFilter(path: string, instead: string): Record<string, (...args: never[]) => Condition> {
  const refuse = (): Condition => {
    throw new QueryError(`IGDB cannot filter on ${path}: ${instead}`);
  };
  const ops = Object.entries(filterOps(path.slice(path.indexOf(".") + 1), { kind: "decimal" }));
  return Object.fromEntries(ops.map(([op, write]) => [op, /null$/i.test(op) ? write : refuse]));
}

/**
 * Builds the proxy passed to `where((e) => …)`, validating each field against the schema. `from` says
 * whose field the relation at `path` is, and if it points to several rows.
 */
export function whereProxy(
  entity: string,
  path: string[] = [],
  from: Pick<Field, "owner" | "several"> = {},
): unknown {
  return new Proxy(Object.create(null), {
    get(_, prop) {
      if (typeof prop !== "string") return undefined;
      if (path.length === 0 && entity === "Game" && Object.hasOwn(gameFilters, prop)) {
        return gameFilters[prop as keyof GameFilters];
      }
      const fields = entities[entity] ?? {};
      const at = [...path, prop].join(".");
      if (path.length > 0) {
        const relation: Field = { kind: "relation", target: entity, ...from };
        if (OPS.has(prop)) return filterOps(path.join("."), relation)[prop];
        if (prop === "id") return relationId(path.join("."), relation);
        if (prop === "named" && Object.hasOwn(fields, "name")) return named(path, entity);
      }
      if (!Object.hasOwn(fields, prop)) {
        throwIfRemoved(entity, prop, at);
        throw new QueryError(unknownField(entity, at, Object.keys(fields)));
      }
      const target = fields[prop];
      const holdsSeveral = listFields[entity]?.includes(prop) ?? false;
      if (entity === "PopularityPrimitive" && prop === "value")
        return noFilter(
          "popularity_primitives.value",
          "filter on popularity_type, sort by value and page with limit() and offset(), or use popular()",
        );
      return target === 0
        ? filterOps(at, { kind: fieldKind(entity, prop), several: holdsSeveral })
        : whereProxy(target as string, [...path, prop], { owner: entity, several: holdsSeveral });
    },
  });
}

/**
 * IGDB still accepts the fields it replaced, but leaves them empty or stops updating them, so a
 * filter on one silently matches nothing or too little (`where category = 0` matches no game).
 * Fails with the name of the replacement instead.
 */
export function throwIfRemoved(entity: string, field: string, path: string): void {
  const removed = removedFields[entity];
  if (!removed || !Object.hasOwn(removed, field)) return;
  const replacement = removed[field];
  throw new QueryError(
    replacement
      ? `${quoted(path)} was replaced by IGDB and is empty or no longer updated: use "${replacement}" instead`
      : `${quoted(path)} was dropped by IGDB and is always empty`,
  );
}
