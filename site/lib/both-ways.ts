// Under the example of a function that reads a row of IGDB: the field as it
// comes, then the call. Only where the field says something else than what is
// to be shown. The rows are IGDB's, kept by scripts/both-ways.ts.
import {
  ageRating,
  bestImage,
  bestImageFields,
  companies,
  companyFields,
  franchisesOf,
  languageFields,
  languages,
  ratingFields,
  ratingOf,
  releaseDate,
  releaseDateFields,
  releasesByPlatform,
  storeLinks,
} from "../../packages/igdb-kit/src/game/index";
import {
  AgeRatingOrganization,
  type IGDBClient,
  ImageType,
  imageUrl,
  Platform,
  toDate,
} from "../../packages/igdb-kit/src/index";
import kept from "../data/both-ways.json";

/**
 * The rows read. Their games came out long ago: the date of one to come
 * changes, and the page would then say something false of it.
 */
export const asked = ({ games }: Pick<IGDBClient, "games">) => ({
  /** Its only date is a year. */
  dota: games.select("name", "first_release_date", ...releaseDateFields()).findByIdOrThrow(2283),
  /** Out on one console in six regions, not all on the same day. */
  nier: games.select("name", ...releaseDateFields()).findByIdOrThrow(11208),
  witcher3: games
    .select(
      "name",
      "cover.url",
      "cover.image_id",
      "franchise.name",
      "franchises.name",
      "websites.url",
      "websites.trusted",
      "age_ratings.organization",
      "age_ratings.rating_category",
      ...companyFields("name"),
      ...languageFields(),
    )
    .findByIdOrThrow(1942),
  /** Its first artwork is a logo. */
  eldenRing: games.select("name", ...bestImageFields()).findByIdOrThrow(119133),
  /** Rated 100 by one person. */
  robotronX: games.select("name", ...ratingFields()).findByIdOrThrow(9186),
});
type Asked = ReturnType<typeof asked>;
/** As if IGDB left no field out: it leaves out `franchise`, and that is what the page shows. */
type Whole<T> = T extends object ? { [K in keyof T]-?: Whole<NonNullable<T[K]>> } : T;
const { dota, eldenRing, nier, robotronX, witcher3 } = kept as unknown as {
  [K in keyof Asked]: Whole<Awaited<Asked[K]>>;
};

type Reading = {
  code: string;
  /** What the code gives: a test runs it. */
  value: unknown;
  /** The same, as the page says it. */
  gives: string;
  note: string;
  /** Said after the code. */
  as?: string;
};
export type Both = { of: string; row: object; field: Reading; call: Reading };
const read = <V>(
  code: string,
  value: V,
  gives: (value: V) => string | undefined,
  note: string,
  as?: string,
): Reading => ({ code, value, gives: gives(value) ?? "empty", note, as });

const day = (d: Date) => d.toLocaleDateString("en-US", { dateStyle: "medium", timeZone: "UTC" });
/** The pixels of the two sizes, as the comment of imageUrl() gives them. */
const wide = (url: string) => (url.includes("/t_cover_big/") ? "264 px wide" : "90 px wide");
const PICTURES: Record<number, string> = {
  [ImageType.GameLogoBlack]: "its logo",
  [ImageType.KeyArtWithoutLogo]: "its key art",
};
const onPS4 = nier.release_dates.filter((r) => r.platform === Platform.PlayStation4);
const background = bestImage(eldenRing, { prefer: "background" });
const { developers } = companies(witcher3);
const pegi = witcher3.age_ratings.findIndex((r) => r.organization === AgeRatingOrganization.PEGI);

/** By the name of the function. */
export const BOTH_WAYS: Record<string, Both> = {
  releaseDate: {
    of: dota.name,
    row: dota,
    field: read(
      "first_release_date",
      dota.first_release_date,
      (seconds) => day(toDate(seconds)),
      "a day nobody recorded",
      "as a date",
    ),
    call: read(
      "releaseDate(game)",
      releaseDate(dota),
      (r) => r?.human ?? undefined,
      "only the year is known",
    ),
  },
  releasesByPlatform: {
    of: nier.name,
    row: nier,
    field: read(
      "release_dates",
      nier.release_dates,
      (r) => `${r.length} rows`,
      `${onPS4.length} of them for PlayStation 4, one a region`,
    ),
    call: read(
      "releasesByPlatform(game)",
      releasesByPlatform(nier),
      (r) => `${r.length} platforms`,
      "each with one date",
    ),
  },
  toDate: {
    of: "The same number",
    row: {},
    field: read("new Date(1431993600)", new Date(1431993600), day, "JavaScript counts in milliseconds"),
    call: read("toDate(1431993600)", toDate(1431993600), day, "IGDB counts in seconds"),
  },
  imageUrl: {
    of: witcher3.name,
    row: witcher3,
    field: read("cover.url", witcher3.cover.url, wide, "cropped to a square, with no `https:`"),
    call: read(
      'imageUrl(cover.image_id, "cover_big")',
      imageUrl(witcher3.cover.image_id, "cover_big"),
      wide,
      "the whole cover",
    ),
  },
  bestImage: {
    of: eldenRing.name,
    row: eldenRing,
    field: read(
      "artworks[0]",
      eldenRing.artworks[0],
      (a) => PICTURES[a?.image_type ?? 0],
      `in black, the first of ${eldenRing.artworks.length} artworks`,
    ),
    call: read(
      'bestImage(game, { prefer: "background" })',
      background,
      (b) => PICTURES[b?.type ?? 0],
      `${background?.width} × ${background?.height}, with no logo on it`,
    ),
  },
  languages: {
    of: witcher3.name,
    row: witcher3,
    field: read(
      "language_supports",
      witcher3.language_supports,
      (r) => `${r.length} rows`,
      "up to three for one language",
    ),
    call: read(
      "languages(game)",
      languages(witcher3),
      (r) => `${r.length} languages`,
      "each with its audio and subtitles",
    ),
  },
  companies: {
    of: witcher3.name,
    row: witcher3,
    field: read(
      "involved_companies[0]",
      witcher3.involved_companies[0],
      (c) => c?.company.name,
      `the first of ${witcher3.involved_companies.length}, a publisher`,
    ),
    call: read(
      "companies(game).developers",
      developers,
      (r) => r.map((c) => c.name).join(", "),
      "read by role, not by order",
    ),
  },
  storeLinks: {
    of: witcher3.name,
    row: witcher3,
    field: read(
      "websites",
      witcher3.websites,
      (r) => `${r.length} links`,
      "wikis and social networks among them",
    ),
    call: read("storeLinks(game)", storeLinks(witcher3), (r) => `${r.length} stores`, "one link each"),
  },
  ratingOf: {
    of: robotronX.name,
    row: robotronX,
    field: read("total_rating", robotronX.total_rating, String, "from one vote"),
    call: read(
      "ratingOf(game, { minCount: 20 })",
      ratingOf(robotronX, { minCount: 20 }),
      (r) => String(r?.value ?? r),
      "too few votes to show it",
    ),
  },
  ageRating: {
    of: witcher3.name,
    row: witcher3,
    field: read(
      `age_ratings[${pegi}].rating_category`,
      witcher3.age_ratings[pegi]?.rating_category,
      String,
      "the id of a label, not an age",
    ),
    call: read(
      'ageRating(game, { locale: "fr-FR" })',
      ageRating(witcher3, { locale: "fr-FR" }),
      (r) => r?.label ?? undefined,
      "PEGI's label, for a visitor in France",
    ),
  },
  franchisesOf: {
    of: witcher3.name,
    row: witcher3,
    field: read("franchise", witcher3.franchise, (f) => f?.name, "as on most games that have one"),
    call: read(
      "franchisesOf(game).main",
      franchisesOf(witcher3).main,
      (f) => f?.name,
      "found in `franchises`",
    ),
  },
};
