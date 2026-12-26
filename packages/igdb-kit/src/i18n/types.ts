import type { Locale } from "../game/locale";
import type {
  AgeRatingContentDescriptionType,
  AgeRatingContentDescriptionV2,
  ArtworkType,
  CharacterGender,
  CharacterSpecie,
  CollectionMembershipType,
  CollectionRelationType,
  CollectionType,
  CompanySize,
  CompanyStatus,
  CompanyType,
  GameMode,
  GameReleaseFormat,
  GameStatus,
  GameType,
  Genre,
  ImageType,
  LanguageSupportType,
  NetworkType,
  PlatformType,
  PlayerPerspective,
  PopularityType,
  Region,
  ReleaseDateRegion,
  ReleaseDateStatus,
  Theme,
  WebsiteType,
} from "../generated/schema";
import type { PlainNumber } from "../query/ids";

type Ids<E> = E[keyof E];

/** The ids each endpoint with labels takes, by its name. */
export interface LabelIds {
  genres: Ids<typeof Genre>;
  themes: Ids<typeof Theme>;
  game_modes: Ids<typeof GameMode>;
  player_perspectives: Ids<typeof PlayerPerspective>;
  game_types: Ids<typeof GameType>;
  game_statuses: Ids<typeof GameStatus>;
  game_release_formats: Ids<typeof GameReleaseFormat>;
  platform_types: Ids<typeof PlatformType>;
  release_date_statuses: Ids<typeof ReleaseDateStatus>;
  release_date_regions: Ids<typeof ReleaseDateRegion>;
  regions: Ids<typeof Region>;
  website_types: Ids<typeof WebsiteType>;
  language_support_types: Ids<typeof LanguageSupportType>;
  popularity_types: Ids<typeof PopularityType>;
  character_genders: Ids<typeof CharacterGender>;
  character_species: Ids<typeof CharacterSpecie>;
  company_statuses: Ids<typeof CompanyStatus>;
  company_sizes: Ids<typeof CompanySize>;
  company_types: Ids<typeof CompanyType>;
  network_types: Ids<typeof NetworkType>;
  collection_types: Ids<typeof CollectionType>;
  collection_membership_types: Ids<typeof CollectionMembershipType>;
  collection_relation_types: Ids<typeof CollectionRelationType>;
  image_types: Ids<typeof ImageType>;
  artwork_types: Ids<typeof ArtworkType>;
  /** Content and interactive element types of the descriptors. */
  age_rating_content_description_types: Ids<typeof AgeRatingContentDescriptionType>;
  /** The 97 descriptors of the ESRB, PEGI, CERO, GRAC and ClassInd ("Blood and Gore", "Fear"). */
  age_rating_content_descriptions_v2: Ids<typeof AgeRatingContentDescriptionV2>;
}

/** An endpoint {@link createLabels} has labels for. */
export type LabelTable = keyof LabelIds;

/** An endpoint {@link createLabels} also has descriptions for. */
export type DescribedTable =
  | "release_date_statuses"
  | "collection_types"
  | "collection_membership_types"
  | "collection_relation_types";

type Texts<T extends LabelTable> = { readonly [Id in LabelIds[T]]?: string };

/** The number of a constant: 12 for `Genre.RolePlayingRPG`. */
type Plain<Id extends number> = `${Id}` extends `${infer N extends number}` ? N : never;

/**
 * The ids every endpoint of `T` has a label for: those of `LabelIds[T]` for one, the ids they share
 * for several. English has a label for each, so `label()` of such an id is never null.
 */
type KnownId<T extends LabelTable> = (
  T extends LabelTable
    ? (id: Plain<LabelIds[T]>) => void
    : never
) extends (id: infer Id extends number) => void
  ? Id
  : never;

/** An id of these endpoints: a constant, or any number. */
type LabelId<T extends LabelTable> = LabelIds[T] | PlainNumber;

/** The id `V` when it has a label for sure, which a value typed `number` has not. */
type Known<T extends LabelTable, V extends LabelId<T>> = V extends KnownId<T> ? V : never;

/** What `label()` and `description()` take: an id, or a row of a query with any selection. */
type LabelInput<V> = V | LabelRow | null | undefined;

/**
 * The labels of one language. igdb-kit has `en` built in and one entry point per language
 * (`igdb-kit/i18n/fr`); write your own for another language, or to change some labels: an
 * endpoint or an id it leaves out falls back to the next dictionary, then to English.
 */
export interface LabelDictionary {
  /** BCP 47 tag of the language: `"fr"`, `"pt-BR"`, `"zh-CN"`. */
  locale: Locale;
  labels: { readonly [T in LabelTable]?: Texts<T> };
  descriptions?: { readonly [T in DescribedTable]?: Texts<T> } | undefined;
}

/** A row as IGDB returns it: its `id` and, for an id this version has no label for, its own label. */
export interface LabelRow {
  id?: number | undefined;
  name?: string | undefined;
  type?: string | undefined;
  status?: string | undefined;
  format?: string | undefined;
  region?: string | undefined;
  description?: string | undefined;
}

/** One option of {@link Labels.entries}: an id and its label. */
export interface LabelEntry<Id extends number = number> {
  /** The row's id in IGDB. */
  id: Id;
  /** Its label in the visitor's language. */
  label: string;
}

export interface Labels {
  /**
   * The label of a row in the visitor's language, from its id or from the row itself.
   *
   * ```ts
   * const labels = createLabels([fr]);
   * labels.label("genres", Genre.RolePlayingRPG, "fr-FR"); // "Jeu de rôle (RPG)"
   * ```
   *
   * English when no dictionary has it, and the row's own label for an id added to IGDB after this
   * version. Null for an unknown id without a row; a known id, such as `Genre.RolePlayingRPG`,
   * always has a label, so its result is a `string`.
   */
  label<T extends LabelTable, V extends LabelId<T> = KnownId<T>>(
    endpoint: T,
    row: Known<T, V>,
    locale: Locale,
  ): string;
  label<T extends LabelTable, V extends LabelId<T> = LabelId<T>>(
    endpoint: T,
    row: LabelInput<V>,
    locale: Locale,
  ): string | null;
  /**
   * The description of a release status or collection type, as {@link Labels.label} does labels.
   *
   * ```ts
   * const labels = createLabels([fr]);
   * labels.description(
   *   "release_date_statuses",
   *   ReleaseDateStatus.Cancelled,
   *   "fr-FR",
   * );
   * // "Statut indiquant quand le jeu a été annulé sur une plateforme et dans une région données."
   * ```
   */
  description<T extends DescribedTable, V extends LabelId<T> = KnownId<T>>(
    endpoint: T,
    row: Known<T, V>,
    locale: Locale,
  ): string;
  description<T extends DescribedTable, V extends LabelId<T> = LabelId<T>>(
    endpoint: T,
    row: LabelInput<V>,
    locale: Locale,
  ): string | null;
  /**
   * Every id of an endpoint with its label, in IGDB's id order: the options of a filter. To add an
   * option of your own, such as "All", type the list as `LabelEntry[]`.
   *
   * ```ts
   * const labels = createLabels([fr]);
   * labels.entries("game_modes", "fr-FR");
   * // [{ id: 1, label: "Solo" }, { id: 2, label: "Multijoueur" }, …]
   * ```
   */
  entries<T extends LabelTable>(endpoint: T, locale: Locale): LabelEntry<LabelIds[T]>[];
}
