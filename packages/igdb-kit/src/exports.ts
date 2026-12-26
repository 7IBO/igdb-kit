// What `igdb-kit` and `igdb-kit/browser` both export: all but `createIGDB()`, which each has its own of.
export { type BatcherOptions, MAX_BLOCKS } from "./batch/batcher";
export { type CacheStore, type MemoryCacheOptions, memoryCache } from "./cache";
export type {
  BatchResult,
  ClientHooks,
  IGDBClient,
  IGDBClientOptions,
  IGDBProxyClientOptions,
  IGDBServerClientOptions,
} from "./client";
export { memoryTokenStore, type StoredToken, type TokenStore } from "./core/auth";
export * from "./core/errors";
export {
  type AcquireOptions,
  type Limiter,
  LocalLimiter,
  type LocalLimiterOptions,
  type Priority,
  sharedLimiter,
} from "./core/limiter";
export type { AuthErrorInfo, RequestLog, TransportHooks } from "./core/transport";
export type { Locale } from "./game/locale";
export * from "./generated/schema";
export {
  type ArtworkTypeFields,
  artworkType,
  type ImageSize,
  type ImageUrlOptions,
  imageSrcSet,
  imageUrl,
} from "./images";
export type { Expanded, IdKeys } from "./links/expand";
export {
  type GameLinkedEndpoint,
  type GameLinkField,
  gameLink,
  type LinkedRow,
  type LinkField,
} from "./links/link-fields";
export { REFERENCE_ENDPOINTS, REFERENCE_TTL_MS } from "./links/reference";
export { defineSelection, type ResultOf, type Selection } from "./links/selection";
export { type NoGameFields, View, type ViewLinks, type ViewRow } from "./links/view";
export { type DateInput, toDate, toUnix } from "./query/dates";
export type { IdOf, IdsOf, PlainNumber } from "./query/ids";
export type { GameMatch, MatchInput } from "./query/match";
export type {
  PopularitySnapshotOptions,
  PopularitySnapshotRow,
  PopularityWeights,
  WeightedPopular,
  WeightedPopularOptions,
} from "./query/popularity";
export {
  Count,
  type CountedPage,
  Executable,
  type ExecuteOptions,
  GameLinkedQuery,
  GamesQuery,
  MAX_LIMIT,
  type PopularOptions,
  Query,
  type QueryOf,
  type QueryRequest,
  Single,
  SingleOrThrow,
  type SyncOptions,
  WithCount,
} from "./query/query";
export {
  type RankChange,
  type RankChangeRow,
  type RankChangeStatus,
  rankChanges,
} from "./query/rank-changes";
export type {
  CatalogGame,
  CatalogOptions,
  CompanyRole,
  GameFamily,
  SeriesGame,
  SeriesOptions,
} from "./query/related";
export type { ReleaseFilter } from "./query/release-filter";
export type {
  CalendarRelease,
  ReleaseCalendarEntry,
  ReleaseDetails,
  ReleasePrecision,
  ReleasesOptions,
} from "./query/releases";
export type { RemovedRow } from "./query/removed";
export type { SearchAll, SearchAllOptions, SearchHit } from "./query/search-all";
export { SEARCH_KINDS, type SearchKind } from "./query/search-kinds";
export { Task } from "./query/task";
export type {
  ExcludePath,
  ExcludeResult,
  FieldPath,
  ScalarPath,
  SelectResult,
  TimestampKeys,
} from "./query/types";
export {
  type ArrayFilter,
  and,
  type BooleanFilter,
  Condition,
  type GameFilters,
  type IdFilter,
  type LanguageSupportKind,
  MAIN_GAME_TYPES,
  type MainGamesOptions,
  type NamedFilter,
  type NumberFilter,
  or,
  type PlayableTogetherOptions,
  type ReleasedInOptions,
  type StringFilter,
  type TimestampFilter,
  type WhereFields,
  type WhereRoot,
} from "./query/where";
export {
  type EnsureWebhooksOptions,
  type RegisterWebhookOptions,
  type Webhook,
  type WebhookOperation,
  Webhooks,
} from "./webhooks/api";
