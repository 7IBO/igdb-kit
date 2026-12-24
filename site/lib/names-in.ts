// The names igdb-kit gives the enums' values in each of its languages. A
// language is read when the reader picks it, and kept for the next pages.
import { useSyncExternalStore } from "react";
import type { LabelDictionary } from "../../packages/igdb-kit/src/i18n/types.ts";

type Texts = Record<string, Record<number, string> | undefined>;
type Read = () => Promise<LabelDictionary>;

/** The locale label() takes, the language in its own words, and its names. English is on the page. */
export const LANGUAGES: { locale: string; name: string; read?: Read }[] = [
  { locale: "en", name: "English" },
  {
    locale: "de",
    name: "Deutsch",
    read: () => import("../../packages/igdb-kit/src/i18n/de.ts").then((m) => m.de),
  },
  {
    locale: "es",
    name: "Español",
    read: () => import("../../packages/igdb-kit/src/i18n/es.ts").then((m) => m.es),
  },
  {
    locale: "fr",
    name: "Français",
    read: () => import("../../packages/igdb-kit/src/i18n/fr.ts").then((m) => m.fr),
  },
  {
    locale: "ja",
    name: "日本語",
    read: () => import("../../packages/igdb-kit/src/i18n/ja.ts").then((m) => m.ja),
  },
  {
    locale: "pl",
    name: "Polski",
    read: () => import("../../packages/igdb-kit/src/i18n/pl.ts").then((m) => m.pl),
  },
  {
    locale: "pt-BR",
    name: "Português",
    read: () => import("../../packages/igdb-kit/src/i18n/pt-BR.ts").then((m) => m.ptBR),
  },
  {
    locale: "ru",
    name: "Русский",
    read: () => import("../../packages/igdb-kit/src/i18n/ru.ts").then((m) => m.ru),
  },
  {
    locale: "zh-CN",
    name: "简体中文",
    read: () => import("../../packages/igdb-kit/src/i18n/zh-CN.ts").then((m) => m.zhCN),
  },
];

const KEY = "igdb-kit-docs-names";
type Names = { locale: string; texts: Texts };
const ENGLISH: Names = { locale: "en", texts: {} };
let now = ENGLISH;
let asked: string | undefined;
const readers = new Set<() => void>();

/** Names the values in this language, on every table of the page. */
export async function nameIn(locale: string) {
  const language = LANGUAGES.find((l) => l.locale === locale);
  if (!language) return;
  asked = locale;
  // Offline, the names stay in the language they are in.
  const read = await language.read?.().catch(() => null);
  if (read === null || asked !== locale) return;
  now = read ? { locale, texts: read.labels as Texts } : ENGLISH;
  try {
    localStorage.setItem(KEY, locale);
  } catch {}
  for (const tell of readers) tell();
}

function watch(tell: () => void) {
  readers.add(tell);
  if (asked === undefined) {
    let kept: string | null = null;
    try {
      kept = localStorage.getItem(KEY);
    } catch {}
    asked = "en";
    if (kept && kept !== "en") nameIn(kept);
  }
  return () => {
    readers.delete(tell);
  };
}

/** The language the names are shown in, and its names by table and id. */
export const useNames = () =>
  useSyncExternalStore(
    watch,
    () => now,
    () => ENGLISH,
  );
