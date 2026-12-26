import { type EndpointName, type Endpoints, endpoints, entities, type Game } from "../generated/schema";
import { endpointEntity } from "../query/query";
import type { Unarray } from "../query/types";

/** The field of `E` that points to games: a `game` or `games` relation, or a `game_id` number. */
type GameLinkKey<E> = {
  [K in keyof E]-?: K extends "game" | "games"
    ? Unarray<NonNullable<E[K]>> extends Game
      ? K
      : never
    : K extends "game_id"
      ? K
      : never;
}[keyof E];

/**
 * Endpoints whose rows point to games, which `findByGames()` and views can group by game: through a
 * `game` relation (`release_dates`, `websites`, `language_supports`…), a `games` array (`characters`,
 * `events`, `collections`, `franchises`) or a `game_id` number (`game_time_to_beats`,
 * `popularity_primitives`). `search` is left out: it only answers with a search term.
 */
export type GameLinkedEndpoint = Exclude<
  { [N in EndpointName]: [GameLinkKey<Endpoints[N]>] extends [never] ? never : N }[EndpointName],
  "search"
>;

/**
 * Fields of `E` that point to other rows, which `findBy()` can group by: a relation (`game`,
 * `parent_game`, `version_parent`, `bundles`, `company`, `parent`...) or an `..._id` number
 * (`game_id`).
 */
export type LinkField<E> = {
  [K in keyof E]-?: Unarray<NonNullable<E[K]>> extends { id: number }
    ? K
    : K extends `${string}_id`
      ? NonNullable<E[K]> extends number
        ? K
        : never
      : never;
}[keyof E] &
  string;

/** The row that the field `F` of `E` points to. */
export type LinkedRow<E, F extends keyof E> =
  NonNullable<E[F]> extends readonly (infer Row)[] ? Row : NonNullable<E[F]>;

/**
 * Fields of `E` that point to games, which `linkedBy()` can link a view by: any relation to games
 * (`game`, `games`, and on `games` itself `version_parent`, `parent_game`, `bundles`...) or `game_id`.
 */
export type GameLinkField<E> = {
  [K in keyof E]-?: Unarray<NonNullable<E[K]>> extends Game ? K : K extends "game_id" ? K : never;
}[keyof E] &
  string;

/** Whether `field` of the endpoint points to games, as `GameLinkField` reads it. */
export function isGameLinkField(endpoint: EndpointName, field: string): boolean {
  const type = entities[endpointEntity(endpoint)]?.[field];
  return type === "Game" || (type === 0 && field === "game_id");
}

/**
 * The field linking an endpoint's rows to games, read from the schema: `game` first (`game_versions`
 * also has `games`, its editions), then `game_id`, then `games`. Undefined when there is none.
 *
 * ```ts
 * gameLink("release_dates"); // "game"
 * gameLink("platforms"); // undefined
 * ```
 *
 * A game lists most of these rows in a field of its own (`websites`, `release_dates`, `cover`), but
 * not those of `characters`, `collection_memberships`, `events`, `game_time_to_beats`,
 * `game_version_feature_values`, `game_versions`, `logos` and `popularity_primitives`: a copy finds
 * them by this field alone.
 */
export function gameLink(endpoint: EndpointName): string | undefined {
  if (endpoint === "search" || !(endpoint in endpoints)) return undefined;
  const fields = entities[endpointEntity(endpoint)] ?? {};
  if (fields.game === "Game") return "game";
  if (fields.game_id === 0) return "game_id";
  if (fields.games === "Game") return "games";
  return undefined;
}
