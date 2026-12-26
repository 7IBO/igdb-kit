// The types that refuse a constant of another table, such as `Region.Europe` (4) where a
// `ReleaseDateRegion` (1) is asked, which IGDB would answer with another region's rows.
//
// The constants are typed as the members of an enum, which TypeScript tells apart whatever their
// number. Any other number fits: the id of a row, or one that IGDB added after this version. An enum
// of the caller's own does not, since nothing tells it from the enum of another table.

declare const constants: unique symbol;
/** @internal Hidden key on the generated entities that have constants: the type of these. */
export declare const constantsKey: typeof constants;

/**
 * The object that holds the constants of a table: each name of the enum `E`.
 *
 * `& {}` keeps a constant itself where it is copied. Without it, `{ platform: Platform.PlayStation5 }`
 * is any platform to TypeScript, and a library's declaration files name an enum they do not import.
 */
export type Constants<E, K extends keyof E = Extract<keyof E, string>> = { readonly [P in K]: E[P] & {} };

/**
 * Any number that is not the member of another enum: TypeScript takes every number where it wants an
 * enum that lists no value. One for all the tables, so that a filter picked by a variable still takes
 * a number: `g[field].any(id)`.
 */
declare enum PlainNumber {}

export type { PlainNumber };

/** The id of a row of `E`: a constant of its table, or any number. */
export type IdOf<E> =
  | PlainNumber
  | (E extends { readonly [constantsKey]?: infer C extends number } ? C : number);

/** One id or several, for an option; `X` is what a list also takes. */
export type IdsOf<E, X = never> = IdOf<E> | readonly (IdOf<E> | X)[];
