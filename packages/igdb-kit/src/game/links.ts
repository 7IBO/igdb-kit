import { WebsiteType } from "../generated/schema";
import type { Selection } from "../links/selection";
import { type Locale, resolveLocale } from "./locale";
import { idOf, type Ref, type Requires } from "./select";

/** Fields of `websites` that {@link websiteLinks} reads; `websites.trusted` too when selected. */
export type WebsiteLinkFields = "websites.type" | "websites.url";

/** The fields {@link websiteLinks} reads, `websites.trusted` included, to spread into `select()`. */
export function websiteLinkFields(): Selection<"games", WebsiteLinkFields | "websites.trusted"> {
  return Object.freeze(["websites.type", "websites.url", "websites.trusted"] as const);
}

interface WebsiteRow {
  type?: Ref | undefined;
  url?: string | undefined;
  trusted?: boolean | undefined;
}

/** A game whose selection lets {@link websiteLinks} work. */
export interface WebsiteLinksInput {
  websites?: readonly WebsiteRow[] | undefined;
}

/** What a website is for, from its `WebsiteType`. */
export type WebsiteKind = "official" | "wiki" | "social" | "store" | "other";

export interface WebsiteLink {
  /** What the site is for. */
  kind: WebsiteKind;
  /** `WebsiteType` id; `label("website_types", type, locale)` of `igdb-kit/i18n` names it. */
  type: number | null;
  /** Its address. */
  url: string;
  /** `websites.trusted` when selected, else null. IGDB never trusts official sites, wikis and console stores. */
  trusted: boolean | null;
}

export interface WebsiteLinksOptions {
  /** Only these kinds, in this order. Default: all, official site first, then wikis, social networks, stores. */
  kinds?: readonly WebsiteKind[] | undefined;
}

const kindsByType: Record<number, WebsiteKind> = {
  [WebsiteType.OfficialWebsite]: "official",
  [WebsiteType.CommunityWiki]: "wiki",
  [WebsiteType.Wikipedia]: "wiki",
  [WebsiteType.Facebook]: "social",
  [WebsiteType.Twitter]: "social",
  [WebsiteType.Twitch]: "social",
  [WebsiteType.Instagram]: "social",
  [WebsiteType.YouTube]: "social",
  [WebsiteType.Subreddit]: "social",
  [WebsiteType.Discord]: "social",
  [WebsiteType.Bluesky]: "social",
  [WebsiteType.AppStoreIPhone]: "store",
  [WebsiteType.AppStoreIPad]: "store",
  [WebsiteType.GooglePlay]: "store",
  [WebsiteType.Steam]: "store",
  [WebsiteType.Itch]: "store",
  [WebsiteType.Epic]: "store",
  [WebsiteType.GOG]: "store",
  [WebsiteType.Xbox]: "store",
  [WebsiteType.Playstation]: "store",
  [WebsiteType.Nintendo]: "store",
  [WebsiteType.Meta]: "store",
  [WebsiteType.GameJolt]: "store",
};

const allKinds: readonly WebsiteKind[] = ["official", "wiki", "social", "store", "other"];

/**
 * The websites of a game by kind: its official site, wikis (Wikipedia, community wiki), social
 * networks (Discord, X, Bluesky, YouTube, Twitch, Reddit...) and stores, each address once. The
 * kind comes from IGDB's type. `trusted` filters nothing: IGDB never sets it on official sites,
 * community wikis and console stores. A social link with no page (`https://twitter.com/`) is left
 * out. For stores recognized from the address, with product ids and localized pages, use
 * `storeLinks()`.
 *
 * ```ts
 * const game = await igdb.games
 *   .select("websites.type", "websites.url")
 *   .findByIdOrThrow(1942);
 * websiteLinks(game, { kinds: ["official", "social"] });
 * // [{ kind: "official", type: 1, url: "http://www.thewitcher.com", trusted: null }, { kind: "social", type: 4, ... }]
 * ```
 */
export function websiteLinks<G extends object>(
  game: G & Requires<G, WebsiteLinkFields>,
  options: WebsiteLinksOptions = {},
): WebsiteLink[] {
  const kinds = options.kinds ?? allKinds;
  const seen = new Set<string>();
  const links: WebsiteLink[] = [];
  for (const row of (game as WebsiteLinksInput).websites ?? []) {
    const type = idOf(row.type) ?? null;
    const kind = (type === null ? undefined : kindsByType[type]) ?? "other";
    if (!row.url || !kinds.includes(kind)) continue;
    const page = parse(row.url);
    if (!page || (kind === "social" && page.path === "")) continue;
    if (seen.has(page.key)) continue;
    seen.add(page.key);
    links.push({ kind, type, url: row.url, trusted: row.trusted ?? null });
  }
  return links.sort((a, b) => kinds.indexOf(a.kind) - kinds.indexOf(b.kind));
}

/** The address without protocol, `www.` and trailing slash, so that two spellings of one page count once. */
function parse(url: string): { key: string; path: string } | undefined {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return undefined;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return undefined;
  const path = `${parsed.pathname}${parsed.search}`.replace(/\/+$/, "");
  return { key: `${parsed.hostname.toLowerCase().replace(/^www\./, "")}${path}`, path };
}

/** Fields of `websites` that {@link wikipediaLink} reads. */
export type WikipediaLinkFields = "websites.url";

/** The fields {@link wikipediaLink} reads, to spread into `select()`. */
export function wikipediaLinkFields(): Selection<"games", WikipediaLinkFields> {
  return Object.freeze(["websites.url"] as const);
}

/** A Wikipedia article of a game, from {@link wikipediaLink}. */
export interface WikipediaLink {
  /** `https://<language>.wikipedia.org/...`, the desktop address even for a mobile link. */
  url: string;
  /** Wikipedia's code of the article's language, from its address: `"ja"`, `"no"` for Bokmål. */
  language: string;
  /** `"locale"` when the article is in the language of the locale, `"english"` for the fallback. */
  match: "locale" | "english";
}

export interface WikipediaLinkOptions {
  /** The user's locale: `"fr-FR"` for the French article. */
  locale: Locale;
  /** Fall back on the English article. Default true. */
  english?: boolean | undefined;
}

/** Locales whose Wikipedia is not at their language code. */
const wikipediaCodes: Record<string, string> = {
  nb: "no",
  fil: "tl",
  yue: "zh-yue",
  lzh: "zh-classical",
  gsw: "als",
  iw: "he",
  in: "id",
  ji: "yi",
};

/**
 * The game's Wikipedia article in the language of the locale, else in English, among its websites
 * of any type (IGDB files some under another type); null when it has neither. In October 2026,
 * about 4% of IGDB's Wikipedia links were in another language than English, most of them Japanese.
 *
 * ```ts
 * const game = await igdb.games
 *   .select(...wikipediaLinkFields())
 *   .findByIdOrThrow(id);
 * wikipediaLink(game, { locale: "ja-JP" }); // { url: "https://ja.wikipedia.org/wiki/…", language: "ja", match: "locale" }
 * ```
 */
export function wikipediaLink<G extends object>(
  game: G & Requires<G, WikipediaLinkFields>,
  options: WikipediaLinkOptions,
): WikipediaLink | null {
  const own = resolveLocale(options.locale).language;
  const wanted = wikipediaCodes[own] ?? own;
  const found = new Map<string, string>();
  for (const row of (game as WebsiteLinksInput).websites ?? []) {
    const article = row.url ? wikipediaArticle(row.url) : undefined;
    if (article && !found.has(article.language)) found.set(article.language, article.url);
  }
  const url = found.get(wanted);
  if (url) return { url, language: wanted, match: "locale" };
  const english = found.get("en");
  return english && options.english !== false ? { url: english, language: "en", match: "english" } : null;
}

/** The language and desktop https address of a Wikipedia page (`ja.m.wikipedia.org` is `ja`). */
function wikipediaArticle(url: string): { language: string; url: string } | undefined {
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    return undefined;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return undefined;
  const language = /^([a-z]{2,3}(?:-[a-z]+)*)\.(?:m\.)?wikipedia\.org$/.exec(
    parsed.hostname.toLowerCase(),
  )?.[1];
  if (!language || language === "www") return undefined;
  return {
    language,
    url: `https://${language}.wikipedia.org${parsed.pathname}${parsed.search}${parsed.hash}`,
  };
}

/** Fields of `videos` that {@link videoLinks} reads. */
export type VideoLinkFields = "videos.video_id" | "videos.name";

/** The fields {@link videoLinks} reads, to spread into `select()`. */
export function videoLinkFields(): Selection<"games", VideoLinkFields> {
  return Object.freeze(["videos.video_id", "videos.name"] as const);
}

interface VideoRow {
  video_id?: string | undefined;
  name?: string | undefined;
}

/** A game whose selection lets {@link videoLinks} work. */
export interface VideoLinksInput {
  videos?: readonly VideoRow[] | undefined;
}

/** What a video shows, from its name: 71% of IGDB's videos are trailers, 26% gameplay. */
export type VideoKind = "trailer" | "gameplay" | "teaser" | "intro" | "other";

export interface VideoLink {
  /** What the video shows, read from its name. */
  kind: VideoKind;
  /** IGDB's name ("Launch Trailer", "Gameplay Video"), in English; null on 2.4% of videos. */
  name: string | null;
  /** The YouTube id. */
  video_id: string;
  /** `https://www.youtube.com/watch?v=…` */
  url: string;
  /** `https://www.youtube.com/embed/…`, for an `<iframe>`. */
  embedUrl: string;
  /** `https://i.ytimg.com/vi/…/hqdefault.jpg`, 480x360, which every video has. */
  thumbnailUrl: string;
}

// Checked against 5,000 names: "Gameplay Trailer" is a trailer, "Gameplay Demo" gameplay.
const videoKinds: [VideoKind, RegExp][] = [
  ["teaser", /teaser/i],
  ["trailer", /tr[aá]iler|tv spot|bande[- ]annonce/i],
  ["gameplay", /gameplay|walkthrough|playthrough|\bdemo\b/i],
  ["intro", /\bintro|opening/i],
];

/**
 * The videos of a game as YouTube links, in IGDB's order: every `video_id` IGDB has is a YouTube
 * id. `kind` comes from the name: a teaser, a trailer (launch, announcement, gameplay trailers), a
 * gameplay video or demo, an intro, or anything else (developer diaries, interviews).
 *
 * ```ts
 * const game = await igdb.games
 *   .select("videos.video_id", "videos.name")
 *   .findByIdOrThrow(119133);
 * videoLinks(game).find((v) => v.kind === "trailer")?.embedUrl; // "https://www.youtube.com/embed/D1mDo1CEMuE"
 * ```
 */
export function videoLinks<G extends object>(game: G & Requires<G, VideoLinkFields>): VideoLink[] {
  const seen = new Set<string>();
  const links: VideoLink[] = [];
  for (const row of (game as VideoLinksInput).videos ?? []) {
    const id = row.video_id?.trim();
    if (!id || !/^[\w-]{11}$/.test(id) || seen.has(id)) continue;
    seen.add(id);
    const name = row.name?.trim() || null;
    links.push({
      kind: (name && videoKinds.find(([, pattern]) => pattern.test(name))?.[0]) || "other",
      name,
      video_id: id,
      url: `https://www.youtube.com/watch?v=${id}`,
      embedUrl: `https://www.youtube.com/embed/${id}`,
      thumbnailUrl: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    });
  }
  return links;
}
