import type { Language, ReleaseDateRegion } from "../generated/schema";
import type { Selection } from "../links/selection";
import { type DateInput, dateMillis } from "../query/dates";
import type { IdOf } from "../query/ids";
import type { ReleasePrecision } from "../query/release-period";
import { alpha2 } from "./countries";
import { type Locale, resolveLocale } from "./locale";
import { parseLocale } from "./locale-languages";
import type { Requires } from "./select";

export interface FormatReleaseDateOptions {
  /** BCP 47 locale: `"fr-FR"`, `"ja"`. */
  locale: Locale;
  /**
   * `"medium"`: "Nov 19, 2026", "Nov 2026" in `en-US`. `"long"`: "November 19, 2026", "November
   * 2026". `"short"`: "11/19/26", "11/2026". Quarters, years and TBD are the same in every style.
   * @defaultValue `"medium"`
   */
  dateStyle?: "long" | "medium" | "short" | undefined;
  /** Your own texts, for a language igdb-kit has none for (English is the fallback). */
  labels?:
    | {
        /** Such as "TBD". */
        tbd?: string | undefined;
        /** Such as "Q4 2026". */
        quarter?: ((quarter: number, year: number) => string) | undefined;
      }
    | undefined;
}

type QuarterLabel = (quarter: number, year: number) => string;

// Quarter and TBD texts per language: `Intl` writes neither.
const englishLabels: [tbd: string, quarter: QuarterLabel] = ["TBD", (q, y) => `Q${q} ${y}`];
const releaseLabels: Record<string, [tbd: string, quarter: QuarterLabel]> = {
  en: englishLabels,
  fr: ["À déterminer", (q, y) => `T${q} ${y}`],
  de: ["Noch offen", (q, y) => `Q${q} ${y}`],
  es: ["Por determinar", (q, y) => `${q}.º trimestre de ${y}`],
  it: ["Da definire", (q, y) => `${q}° trimestre ${y}`],
  pt: ["A definir", (q, y) => `${q}º trimestre de ${y}`],
  nl: ["Nog niet bekend", (q, y) => `${q}e kwartaal ${y}`],
  pl: ["Do ustalenia", (q, y) => `${["I", "II", "III", "IV"][q - 1]} kwartał ${y}`],
  ru: ["Дата не объявлена", (q, y) => `${q}-й квартал ${y}`],
  tr: ["Belirlenecek", (q, y) => `${y} ${q}. çeyrek`],
  ja: ["未定", (q, y) => `${y}年第${q}四半期`],
  zh: ["待定", (q, y) => `${y}年第${q}季度`],
  "zh-Hant": ["待定", (q, y) => `${y}年第${q}季`],
  ko: ["미정", (q, y) => `${y}년 ${q}분기`],
};

/**
 * A release date that {@link formatReleaseDate} writes: the result of {@link releaseDate} or a
 * calendar release of `releases()`, or a date stored with its precision, `{ date, precision }`.
 * Dates are a `Date`, a `"YYYY-MM-DD"` or ISO string, or Unix seconds.
 */
export type FormatReleaseDateInput =
  | {
      /** How much of the date is known: `"day"`, `"month"`, `"quarter"`, `"year"` or `"tbd"`. */
      precision: ReleasePrecision;
      /** First day of the period; `null` for `tbd`. */
      start: DateInput | null;
      /** Read from `start` when missing. */
      year?: number | null | undefined;
      /** Read from `start` when missing. */
      quarter?: number | null | undefined;
    }
  | {
      /** How much of the date is known: `"day"`, `"month"`, `"quarter"`, `"year"` or `"tbd"`. */
      precision: ReleasePrecision;
      /**
       * Instead of `start`: any day of the period, such as IGDB's `release_dates.date`; `null` or
       * `undefined` for `tbd`.
       */
      date: DateInput | null | undefined;
    };

/**
 * A release date as text in the visitor's language, from what {@link releaseDate} or `releases()`
 * gives: "Nov 19, 2026", "Q4 2026" or "TBD" in `en-US`.
 *
 * ```ts
 * const release = releaseDate(game, { locale: "fr-FR" });
 * if (release) formatReleaseDate(release, { locale: "fr-FR" }); // "28 janv. 2021"
 * formatReleaseDate(
 *   { date: "2026-12-31", precision: "quarter" },
 *   { locale: "fr-FR" },
 * ); // "T4 2026"
 * ```
 *
 * IGDB's own `human` is always in English. Days and months come from `Intl`. Quarters and TBD are
 * written in 13 languages (English, French, German, Spanish, Italian, Portuguese, Dutch, Polish,
 * Russian, Turkish, Japanese, Chinese and Korean), in English for the others unless `labels` gives
 * them.
 *
 * A date stored with its precision works too, with its year and quarter read from the date, and so
 * does a result of `releaseDate()` that went through JSON. Dates are in the Gregorian calendar, as
 * IGDB's are, whatever the locale's: a Thai page shows 2026, not 2569. An invalid date, or a number
 * in milliseconds, throws a `QueryError`.
 */
export function formatReleaseDate(
  release: FormatReleaseDateInput,
  options: FormatReleaseDateOptions,
): string {
  const { dateStyle = "medium", labels } = options;
  // The canonical tag, which Intl reads: "pt-BR" for "pt_BR".
  const { locale, language, script } = resolveLocale(options.locale);
  const [tbd, quarter] =
    releaseLabels[language === "zh" && script === "Hant" ? "zh-Hant" : language] ?? englishLabels;
  const { precision } = release;
  const period: Extract<FormatReleaseDateInput, { start: unknown }> =
    "start" in release ? release : { precision, start: release.date ?? null };
  if (precision === "tbd" || period.start == null) return labels?.tbd ?? tbd;
  const date = new Date(dateMillis(period.start, "release date"));
  if (precision === "quarter") {
    const year = period.year ?? date.getUTCFullYear();
    return (labels?.quarter ?? quarter)(period.quarter ?? Math.floor(date.getUTCMonth() / 3) + 1, year);
  }
  // Gregorian, as IGDB's dates and the quarters above, whatever the locale's own calendar.
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...options, calendar: "gregory", timeZone: "UTC" }).format(date);
  if (precision === "day") return format({ dateStyle });
  if (precision === "month")
    return format({
      year: "numeric",
      month: dateStyle === "medium" ? "short" : dateStyle === "long" ? "long" : "2-digit",
    });
  return format({ year: "numeric" });
}

// `ReleaseDateRegion` ids as UN M.49 or ISO 3166 codes, which `Intl.DisplayNames` reads.
const releaseRegionCodes: Record<number, [code: string, english: string]> = {
  1: ["150", "Europe"],
  2: ["003", "North America"],
  3: ["AU", "Australia"],
  4: ["NZ", "New Zealand"],
  5: ["JP", "Japan"],
  6: ["CN", "China"],
  7: ["142", "Asia"],
  8: ["001", "World"],
  9: ["KR", "South Korea"],
  10: ["BR", "Brazil"],
};

/**
 * The name of a `ReleaseDateRegion` in the visitor's language: "North America", "Japan", or "world"
 * for a worldwide release. Null for an id added to IGDB after this version.
 *
 * ```ts
 * releaseRegionName(ReleaseDateRegion.NorthAmerica, "fr-FR"); // "Amérique du Nord"
 * ```
 */
export function releaseRegionName(region: IdOf<ReleaseDateRegion>, locale: Locale): string | null {
  const known = releaseRegionCodes[region];
  if (!known) return null;
  return displayName("region", known[0], locale) ?? known[1];
}

/**
 * The name of a country from an ISO 3166-1 code, numeric as IGDB stores them (`companies.country`,
 * `external_games.countries`: 250) or alpha-2 (`"FR"`). Null when unknown.
 *
 * ```ts
 * countryName(250, "fr-FR"); // "France"
 * countryName("DE", "en-US"); // "Germany"
 * ```
 */
export function countryName(country: number | string, locale: Locale): string | null {
  const letters = typeof country === "number" ? alpha2(country) : country.toUpperCase();
  if (!letters || !/^[A-Z]{2}$/.test(letters)) return null;
  return displayName("region", letters, locale);
}

// Tags of IGDB's 28 `languages` that name them best: "Chinese (Simplified)" is `zh-Hans`, "Spanish
// (Mexico)" stands for Latin American Spanish, and "Norwegian" is not only Bokmål.
const languageTags: Record<number, string> = {
  1: "ar",
  2: "zh-Hans",
  3: "zh-Hant",
  4: "cs",
  5: "da",
  6: "nl",
  7: "en-US",
  8: "en-GB",
  9: "es-ES",
  10: "es-419",
  11: "fi",
  12: "fr",
  13: "he",
  14: "hu",
  15: "it",
  16: "ja",
  17: "ko",
  18: "no",
  19: "pl",
  20: "pt-PT",
  21: "pt-BR",
  22: "ru",
  23: "sv",
  24: "tr",
  25: "th",
  26: "vi",
  27: "de",
  28: "uk",
};

const igdbLocales: Record<string, number> = {
  "zh-CN": 2,
  "zh-TW": 3,
  "en-US": 7,
  "en-GB": 8,
  "es-ES": 9,
  "es-MX": 10,
  "nb-NO": 18,
  "pt-PT": 20,
  "pt-BR": 21,
};

export interface LanguageNameOptions {
  /**
   * The language's name in itself ("Deutsch", "日本語") rather than in `locale`.
   * @defaultValue `false`
   */
  native?: boolean | undefined;
}

/**
 * The name of a language in the visitor's language: "French", "British English", "Simplified
 * Chinese" in `en-US`. Takes a `Language` id, IGDB's `languages.locale` (`"zh-TW"`, `"es-MX"`) or
 * any BCP 47 tag. Names are as `Intl` writes them, in lowercase in some languages. Null when
 * unknown.
 *
 * ```ts
 * languageName("zh-TW", "fr-FR"); // "chinois traditionnel"
 * languageName(Language.Japanese, "en-US", { native: true }); // "日本語"
 * ```
 */
export function languageName(
  language: IdOf<Language> | Locale,
  locale: Locale,
  options: LanguageNameOptions = {},
): string | null {
  let tag: string | undefined;
  if (typeof language === "number") tag = languageTags[language];
  else {
    const code = parseLocale(language).canonical; // "zh_TW" is "zh-TW"
    tag = languageTags[igdbLocales[code] ?? 0] ?? code;
  }
  if (!tag) return null;
  return displayName("language", tag, options.native ? tag : locale);
}

const displayNames = new Map<string, Intl.DisplayNames>();

function displayName(type: "region" | "language", code: string, locale: string): string | null {
  try {
    const key = `${type} ${locale}`;
    let names = displayNames.get(key);
    if (!names) {
      names = new Intl.DisplayNames([parseLocale(locale).canonical, "en"], { type, fallback: "none" });
      displayNames.set(key, names);
    }
    return names.of(code) ?? null;
  } catch {
    return null;
  }
}

/** Fields of `events` that {@link eventTime} reads; `end_time` too when selected. */
export type EventTimeFields = "start_time" | "time_zone";

/** The fields {@link eventTime} reads, `end_time` included, to spread into `igdb.events.select()`. */
export function eventTimeFields(): Selection<"events", EventTimeFields | "end_time"> {
  return Object.freeze(["start_time", "end_time", "time_zone"] as const);
}

// The zones IGDB's events use, as abbreviations: Bun rejects PST, JST and CST, and EST, GMT and CET
// are fixed offsets without summer time. "CST" is ambiguous (China or US Central): US Central here.
const timeZones: Record<string, string> = {
  PST: "America/Los_Angeles",
  PDT: "America/Los_Angeles",
  EST: "America/New_York",
  EDT: "America/New_York",
  CST: "America/Chicago",
  CDT: "America/Chicago",
  JST: "Asia/Tokyo",
  CET: "Europe/Berlin",
  CEST: "Europe/Berlin",
  GMT: "Europe/London",
  BST: "Europe/London",
  UTC: "UTC",
};

export interface EventTimeOptions {
  /** The visitor's locale: `"fr-FR"`. */
  locale: Locale;
  /** IANA zone to show the time in, such as the visitor's. Default: the event's own zone. */
  timeZone?: string | undefined;
}

export interface EventTime {
  /** When the event starts, null when IGDB has no time. */
  start: Date | null;
  /** When it ends, null when IGDB has no time. */
  end: Date | null;
  /** The event's zone as an IANA name (`"America/Los_Angeles"` for IGDB's `"PST"`), null when unknown. */
  timeZone: string | null;
  /** The start in the locale's words, in the zone asked for. Null without a start. */
  text: string | null;
}

/**
 * When an event starts, in the visitor's language and time zone. IGDB stores `start_time` and
 * `end_time` in UTC and the event's zone as an abbreviation (`"PST"`, `"JST"`, `"CET"`), which is
 * turned into an IANA zone here: Bun rejects most of them.
 *
 * ```ts
 * const event = await igdb.events
 *   .select("name", "start_time", "end_time", "time_zone")
 *   .findByIdOrThrow(1121); // Day of the Devs 2026, in Los Angeles
 * eventTime(event, { locale: "fr-FR", timeZone: "Europe/Paris" }).text; // "6 juin 2026, 00:00 UTC+2"
 * ```
 */
export function eventTime<E extends object>(
  event: E & Requires<E, EventTimeFields>,
  options: EventTimeOptions,
): EventTime {
  const input = event as { start_time?: number; end_time?: number; time_zone?: string };
  const start = typeof input.start_time === "number" ? new Date(input.start_time * 1000) : null;
  const end = typeof input.end_time === "number" ? new Date(input.end_time * 1000) : null;
  const timeZone = ianaZone(input.time_zone);
  let text: string | null = null;
  if (start) {
    const zone = ianaZone(options.timeZone) ?? timeZone ?? "UTC";
    const locale = parseLocale(options.locale).canonical;
    text = new Intl.DateTimeFormat(locale, {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: zone,
    }).format(start);
    const offset = new Intl.DateTimeFormat(locale, { timeZone: zone, timeZoneName: "short" })
      .formatToParts(start)
      .find((part) => part.type === "timeZoneName")?.value;
    if (offset) text = `${text} ${offset}`;
  }
  return { start, end, timeZone, text };
}

/** An IANA zone from an IGDB abbreviation or an IANA name; null when neither. */
function ianaZone(zone: string | undefined): string | null {
  if (!zone) return null;
  const known = timeZones[zone.trim().toUpperCase()];
  if (known) return known;
  try {
    return new Intl.DateTimeFormat("en", { timeZone: zone }).resolvedOptions().timeZone;
  } catch {
    return null;
  }
}
