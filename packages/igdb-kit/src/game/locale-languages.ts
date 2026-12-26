import { Language } from "../generated/schema";

/** What a locale says, with its likely script and country when it leaves them out. */
export interface ParsedLocale {
  canonical: string;
  language: string;
  script: string | null;
  country: string | null;
}

// Where English is closer to IGDB's "English" (American) than to "English (UK)".
const americanEnglish = /* @__PURE__ */ new Set("US CA PR PH GU VI AS MP UM 419 003 019 021".split(" "));
// Where Spanish is closer to IGDB's "Spanish (Mexico)" than to "Spanish (Spain)".
const latinAmericanSpanish = /* @__PURE__ */ new Set(
  "MX GT SV HN NI CR PA CU DO PR CO VE EC PE BO CL AR UY PY US 419 003 005 013 019 029".split(" "),
);

const languageIds: Record<string, number> = {
  ar: Language.Arabic,
  cs: Language.Czech,
  da: Language.Danish,
  nl: Language.Dutch,
  fi: Language.Finnish,
  fr: Language.French,
  he: Language.Hebrew,
  iw: Language.Hebrew,
  hu: Language.Hungarian,
  it: Language.Italian,
  ja: Language.Japanese,
  ko: Language.Korean,
  nb: Language.Norwegian,
  nn: Language.Norwegian,
  no: Language.Norwegian,
  pl: Language.Polish,
  ru: Language.Russian,
  sv: Language.Swedish,
  tr: Language.Turkish,
  th: Language.Thai,
  vi: Language.Vietnamese,
  de: Language.German,
  uk: Language.Ukrainian,
};

/** `Language` ids of a locale's language, best first. Empty when IGDB does not list it. */
export function languagesOf({ language, script, country }: ParsedLocale): number[] {
  const { English, EnglishUK, SpanishSpain, SpanishMexico, ChineseSimplified, ChineseTraditional } = Language;
  switch (language) {
    case "en":
      return country === null || americanEnglish.has(country) ? [English, EnglishUK] : [EnglishUK, English];
    case "es":
      return country !== null && latinAmericanSpanish.has(country)
        ? [SpanishMexico, SpanishSpain]
        : [SpanishSpain, SpanishMexico];
    case "pt":
      return country === "PT" || (country !== null && country !== "BR" && /^[A-Z]{2}$/.test(country))
        ? [Language.PortuguesePortugal, Language.PortugueseBrazil]
        : [Language.PortugueseBrazil, Language.PortuguesePortugal];
    case "zh":
      return script === "Hant"
        ? [ChineseTraditional, ChineseSimplified]
        : [ChineseSimplified, ChineseTraditional];
    default: {
      const id = languageIds[language];
      return id === undefined ? [] : [id];
    }
  }
}

/**
 * The language, script and country of a locale, the script and country completed with their likely
 * values when the runtime knows them (`Intl.Locale.prototype.maximize`).
 */
export function parseLocale(locale: string): ParsedLocale {
  const tag = locale.trim().replace(/_/g, "-");
  try {
    const given = new Intl.Locale(tag);
    const likely = given.maximize();
    return {
      canonical: given.toString(),
      language: given.language,
      script: likely.script ?? null,
      country: likely.region ?? null,
    };
  } catch {
    // Not a valid BCP 47 tag: read what can be read.
    const parts = tag.split("-");
    const language = (parts[0] ?? "").toLowerCase();
    const script = parts.find((p, i) => i > 0 && /^[a-z]{4}$/i.test(p));
    const country = parts.find((p, i) => i > 0 && /^(?:[a-z]{2}|\d{3})$/i.test(p))?.toUpperCase();
    return {
      canonical: tag,
      language,
      script: script ? script[0]?.toUpperCase() + script.slice(1).toLowerCase() : null,
      country: country ?? null,
    };
  }
}
