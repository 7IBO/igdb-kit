// The types that refuse a constant of another table, such as `Region.Europe` (4) where a
// `ReleaseDateRegion` (1) is asked, which IGDB would answer with another region's rows.
//
// The constants are typed as the members of an enum, which TypeScript tells apart whatever their
// number. Any other number fits: the id of a row, or one that IGDB added after this version.

import type { Constant } from "../generated/schema";

declare const constants: unique symbol;
/** @internal Hidden key on the generated entities that have constants: the type of these. */
export declare const constantsKey: typeof constants;

/** The object that holds the constants of a table: each name of the enum `E`, without its index by number. */
export type Constants<E, K extends keyof E = Extract<keyof E, string>> = { readonly [P in K]: E[P] };

/** The constants of the table that `E` is a row of, `never` for one that has none. */
export type ConstantsOf<E> = E extends { readonly [constantsKey]?: infer C extends number } ? C : never;

/** The number of an id: 6 for `Platform.PCMicrosoftWindows`, `number` for `number`. */
export type Plain<V extends number> = `${V}` extends `${infer N extends number}` ? N : never;

type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;

/** `V`, unless it is a constant of igdb-kit: `never` then. */
type NotAConstant<V> = V extends number
  ? Same<V, Plain<V>> extends true
    ? V
    : V extends Constant
      ? never
      : V
  : V;

/** An id: one of the constants `C`, or any number `V` that is not the constant of another table. */
export type IdOf<C extends number, V = number> = C | NotAConstant<V>;

/**
 * One id or several, for an option; `X` is what a list also takes. The ids of a list (`V`) and an id
 * alone (`W`) are inferred apart, or TypeScript would read the list itself as an id; for the same
 * reason both kinds of arrays are written.
 */
export type IdsOf<C extends number, V = number, W = number, X = never> =
  | IdOf<C, W>
  | (IdOf<C, V> | X)[]
  | readonly (IdOf<C, V> | X)[];
