// Under the example of a function that reads a row of IGDB: the field as it
// comes, then the call. Only where the field says something else than what is
// to be shown. The rows are IGDB's, kept by scripts/both-ways.ts.
import {
  ageRating,
  bestImage,
  companies,
  franchisesOf,
  languages,
  ratingOf,
  releaseDate,
  releasesByPlatform,
  storeLinks,
} from "../../packages/igdb-kit/src/game/index";
import {
  AgeRatingOrganization,
  ImageType,
  imageUrl,
  Platform,
  toDate,
} from "../../packages/igdb-kit/src/index";
import kept from "../data/both-ways.json";
import type { asked } from "./both-rows";

type Asked = ReturnType<typeof asked>;
/** As if IGDB left no field out: it leaves out `franchise`, and that is what the page shows. */
type Whole<T> = T extends object ? { [K in keyof T]-?: Whole<NonNullable<T[K]>> } : T;
const { dota, lastOfUs, nier, robotronX, witcher3 } = kept as unknown as {
  [K in keyof Asked]: Whole<Awaited<Asked[K]>>;
};

export type Reading = {
  code: string;
  /** What the code gives: a test runs it. */
  value: unknown;
  /** The same, as the page says it. */
  gives: string;
  note: string;
  /** Said after the code. */
  as?: string;
};
type Said = Omit<Reading, "value">;
/** What a page draws under an example. */
export type Pair = { of: string; field: Said; call: Said };
export type Both = Pair & { row: object; field: Reading; call: Reading };
const read = <V>(
  code: string,
  value: V,
  gives: (value: V) => string | undefined,
  note: string,
  as?: string,
): Reading => ({ code, value, gives: gives(value) ?? "empty", note, as });

const day = (d: Date) => d.toLocaleDateString("en-US", { dateStyle: "medium", timeZone: "UTC" });
/** The widths of the two sizes, as the comment of imageUrl() gives them. */
const WIDTHS: Record<string, number> = { t_thumb: 90, t_cover_big: 264 };
const px = (url: string) => `${WIDTHS[url.split("/").at(-2) ?? ""]} px wide`;
const PICTURES: Record<number, string> = {
  [ImageType.ConceptArt]: "concept art",
  [ImageType.KeyArtWithoutLogo]: "its key art",
};
const onPS4 = nier.release_dates.filter((r) => r.platform === Platform.PlayStation4);
const background = bestImage(lastOfUs, { prefer: "background" });
const spoken = languages(witcher3).filter((l) => l.audio);
const pegi = witcher3.age_ratings.findIndex((r) => r.organization === AgeRatingOrganization.PEGI);

const PAIRS: Record<string, Both> = {
  releaseDate: {
    of: dota.name,
    row: dota,
    field: read(
      "first_release_date",
      dota.first_release_date,
      (seconds) => day(toDate(seconds)),
      "how IGDB stores a year alone",
      "as a date",
    ),
    call: read("releaseDate(game)?.human", releaseDate(dota)?.human, String, "only the year is known"),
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
    field: read("cover.url", witcher3.cover.url, px, "cropped to a square"),
    call: read(
      'imageUrl(cover.image_id, "cover_big")',
      imageUrl(witcher3.cover.image_id, "cover_big"),
      px,
      "the whole cover",
    ),
  },
  bestImage: {
    of: lastOfUs.name,
    row: lastOfUs,
    field: read(
      "artworks[0]",
      lastOfUs.artworks[0],
      (a) => PICTURES[a?.image_type ?? 0],
      "a sketch, first in the list",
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
      "up to three a language: audio, subtitles, interface",
    ),
    call: read(
      "languages(game)",
      languages(witcher3),
      (r) => `${r.length} languages`,
      `${spoken.length} of them with audio`,
    ),
  },
  companies: {
    of: witcher3.name,
    row: witcher3,
    field: read(
      "involved_companies[0].company.name",
      witcher3.involved_companies[0]?.company.name,
      String,
      `the first of ${witcher3.involved_companies.length}, a publisher`,
    ),
    call: read(
      "companies(game).developers[0]?.name",
      companies(witcher3).developers[0]?.name,
      String,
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
    call: read("storeLinks(game)", storeLinks(witcher3), (r) => `${r.length} links`, "all to stores"),
  },
  ratingOf: {
    of: robotronX.name,
    row: robotronX,
    field: read("total_rating", robotronX.total_rating, String, "from one critic's review"),
    call: read(
      "ratingOf(game, { minCount: 20 })",
      ratingOf(robotronX, { minCount: 20 }),
      String,
      "too few reviews to show it",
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
      'ageRating(game, { locale: "fr-FR" })?.label',
      ageRating(witcher3, { locale: "fr-FR" })?.label,
      String,
      "PEGI's label, for a visitor in France",
    ),
  },
  franchisesOf: {
    of: witcher3.name,
    row: witcher3,
    field: read("franchise", witcher3.franchise, (f) => f?.name, "IGDB rarely fills it"),
    call: read(
      "franchisesOf(game).main?.name",
      franchisesOf(witcher3).main?.name,
      String,
      "found in `franchises`",
    ),
  },
};
/** By the name of the function. */
export const BOTH_WAYS = new Map(Object.entries(PAIRS));
