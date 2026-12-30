// What the search answers for the words a developer types: a name in full or
// in part, several words in any order, a common word the docs say otherwise
// ("trending" is popularity), the question of someone who arrives ("php",
// "get a key"), and a typo. Kept apart from the window that shows it, so that
// tests ask the questions.
export type Item = {
  title: string;
  href: string;
  kind: string;
  name?: string;
  in?: string;
  /** Words that find the item without being its title. */
  also?: string;
  /** The number IGDB stores for a value of an enum: what many come for. */
  id?: number;
};
/** A word is most often a name in the code. */
const KINDS = [
  "Start",
  "Guide",
  "Function",
  "Method",
  "Endpoint",
  "Enum",
  "Field",
  "Section",
  "About",
  "Text",
];
/** A phrase is a question: the pages that answer it come before the names that hold its words. */
const PHRASE = [
  "Start",
  "Guide",
  "About",
  "Section",
  "Endpoint",
  "Enum",
  "Function",
  "Method",
  "Field",
  "Text",
];

/** What visitors type, and the titles that answer it, the best first. */
export const SAID: [typed: string[], titles: string[]][] = [
  // Arriving
  [["igdb", "what is igdb", "home"], ["Getting started"]],
  [["install", "setup", "quick start", "quickstart", "tutorial", "introduction", "npm"], ["Getting started"]],
  [["node", "nodejs", "bun", "deno"], ["Getting started"]],
  [
    ["typescript", "typed", "type error", "type safety", "typesafe"],
    ["TypeScript", "Selecting fields"],
  ],
  [
    ["dependencies", "bundle size", "weight", "requirements", "node version", "lock in", "uninstall"],
    ["What it asks of you", "Getting started"],
  ],
  [
    ["sdk", "wrapper", "library"],
    ["Getting started", "igdb-kit, fetch and the other clients"],
  ],
  [
    ["why igdb-kit", "comparison", "compare", "alternatives", "benchmark", "with or without igdb-kit"],
    ["igdb-kit, fetch and the other clients", "Getting started"],
  ],
  [["nextjs", "app router", "server components"], ["Next.js"]],
  [
    [
      "framework",
      "web app",
      "backend",
      "nestjs",
      "fastify",
      "koa",
      "elysia",
      "solidjs",
      "solidstart",
      "tanstack start",
    ],
    ["Frameworks", "Next.js"],
  ],
  [
    ["react", "reactjs", "vite", "spa", "angular", "tanstack query", "react query", "usequery"],
    ["React with Vite", "Next.js", "React Router"],
  ],
  [["nuxt", "nuxtjs", "vue", "vuejs", "nitro"], ["Nuxt"]],
  [["svelte", "sveltekit"], ["SvelteKit"]],
  [["astro"], ["Astro"]],
  [["remix", "react router"], ["React Router"]],
  [["hono"], ["Hono"]],
  [["express", "expressjs"], ["Express"]],
  [
    ["key", "api key", "client id", "client secret", "secret", "credentials", "login", "sign up"],
    ["Get a key", "Getting started"],
  ],
  [["twitch", "twitch app", "create twitch app", "register application", "account"], ["Get a key"]],
  [["token", "access token", "app access token", "bearer", "oauth"], ["Get a token"]],
  [
    [
      "python",
      "django",
      "php",
      "laravel",
      "go",
      "golang",
      "java",
      "c#",
      "ruby",
      "rails",
      "rust",
      "swift",
      "kotlin",
      "curl",
      "rest",
    ],
    ["The raw API", "Send a request"],
  ],
  [
    ["postman", "insomnia"],
    ["Send a request", "openapi.json"],
  ],
  [["swagger", "openapi", "json schema"], ["openapi.json"]],
  [["free", "pricing", "terms", "attribution", "commercial", "commercial use"], ["Terms"]],
  [
    ["legal", "imprint", "contact"],
    ["Legal notice", "Terms"],
  ],
  [["privacy", "cookie policy"], ["Privacy"]],
  [
    ["license", "licence", "mit", "open source"],
    ["What it asks of you", "Terms"],
  ],
  [["chatgpt", "claude", "cursor", "copilot", "ai", "llm", "llms.txt", "agents.md"], ["With an AI"]],
  [["igdb-kit/mcp"], ["In your own server", "With an AI"]],
  [["migrate", "migration"], ["Moving to igdb-kit"]],
  [["apicalypse", "query language", "query syntax"], ["Apicalypse"]],
  [
    ["igdb-api-node", "apicalypse npm", "apicalypse library"],
    ["From igdb-api-node or apicalypse", "Moving to igdb-kit", "igdb-kit, fetch and the other clients"],
  ],
  [
    ["axios", "fetch"],
    ["Send a request", "From fetch"],
  ],
  [["reference", "endpoints", "tables", "fields", "data model"], ["All endpoints"]],
  [["upgrade", "breaking changes", "release notes", "what's new", "versions"], ["Changelog"]],
  // Running
  [
    ["cors", "browser", "frontend", "client side", "igdb-kit/browser", "igdb-kit/proxy"],
    ["From the browser", "igdbProxy()"],
  ],
  [["vercel"], ["Next.js", "Serverless"]],
  [["netlify", "lambda", "edge", "serverless"], ["Serverless"]],
  [
    ["cloudflare", "cloudflare workers", "workers", "wrangler"],
    ["Cloudflare Workers", "Serverless"],
  ],
  [
    ["env", "dotenv", "environment variable", "process env"],
    ["The same file everywhere", "The key"],
  ],
  [["deploy", "hosting", "production", "go live", "launch"], ["In production"]],
  [
    ["redis", "several servers", "cluster", "igdb-kit/redis"],
    ["Several servers", "redisLimiter()"],
  ],
  [["logs", "logging", "monitoring", "metrics", "alert"], ["What to watch"]],
  [
    [
      "database",
      "dump",
      "store games",
      "download games",
      "copy games",
      "every game",
      "export",
      "mirror",
      "backup",
      "sql",
      "csv",
    ],
    ["Local copy", "sync()"],
  ],
  [
    ["cron", "daily update", "nightly", "what changed", "updated games", "recent changes", "since"],
    ["Each day, what changed", "sync()"],
  ],
  [
    ["deleted games", "deleted", "removed games", "game disappeared"],
    ["What was deleted", "removed()"],
  ],
  [
    ["create table", "database schema", "columns", "prisma", "drizzle", "igdb-kit/schema"],
    ["Create the tables", "endpointSchema()"],
  ],
  [["igdb-kit/webhooks"], ["Webhooks"]],
  // Errors
  [
    ["400", "syntax error", "bad request"],
    ["QueryError", "Limits and errors"],
  ],
  [
    ["401", "unauthorized"],
    ["AuthError", "Limits and errors"],
  ],
  [
    ["403", "forbidden", "firewall"],
    ["QueryError", "TierError", "Limits and errors"],
  ],
  [["404"], ["NotFoundError"]],
  [["406"], ["Limits and errors"]],
  [
    ["408", "504", "timeout"],
    ["QueryTimeoutError", "Limits and errors"],
  ],
  [
    ["413", "too large"],
    ["PayloadTooLargeError", "Limits and errors"],
  ],
  [
    ["429", "too many requests"],
    ["RateLimitError", "What IGDB allows", "Limits and errors"],
  ],
  [
    ["rate limit", "requests per second", "throttle", "quota"],
    ["What IGDB allows", "RateLimitError", "Limits and errors"],
  ],
  // The number of rows as well as the number of requests.
  [["limit"], ["limit()", "What IGDB allows", "Limits and errors"]],
  [["500"], ["NetworkError", "QueryError", "limit()"]],
  [["502", "503"], ["NetworkError"]],
  [
    ["empty", "empty array", "empty list", "no results", "returns nothing", "[]"],
    ["Limits and errors", "Replaced fields"],
  ],
  [
    ["only ids", "ids instead of names"],
    ["Selecting fields", "Read the answer"],
  ],
  // Asking
  [
    ["pagination", "paginate", "next page"],
    ["offset()", "withCount()", "iterate()"],
  ],
  [["page"], ["offset()", "withCount()"]],
  [["total", "total count"], ["withCount()"]],
  [
    ["more than 500", "max limit", "all results"],
    ["iterate()", "MAX_LIMIT"],
  ],
  [
    ["operators", "filter", "where syntax", "not equal"],
    ["Filtering", "Filters"],
  ],
  [
    ["games by genre", "games by platform", "games by theme"],
    ["Filtering", "Common queries"],
  ],
  [
    ["join", "nested", "relations", "include"],
    ["Linked data", "Selecting fields"],
  ],
  [
    ["multiquery", "multi query", "apicalypse multiquery", "apicalypse multi query"],
    ["Several queries at once", "batch()"],
  ],
  [
    ["n+1", "one query per game", "many games at once", "bulk"],
    ["Rows that point to a game", "findByGames()", "Send queries together"],
  ],
  [
    ["dlc", "dlcs", "expansion", "expansions", "edition", "editions", "remake", "remakes", "remaster"],
    ["DLCs, editions and series", "family()", "gameKind()"],
  ],
  [
    ["series", "saga", "sequels"],
    ["The games of a series or a studio", "series()", "Collections"],
  ],
  [
    ["reuse fields", "type of a row", "typescript type", "infer type"],
    ["Selecting fields", "defineSelection()"],
  ],
  [
    ["enum", "enums", "constants", "ids", "id to name", "ids to names", "list of ids"],
    ["Enums", "label()"],
  ],
  [
    [
      "autocomplete",
      "search bar",
      "typeahead",
      "search as you type",
      "fuzzy search",
      "search by name",
      "exact name",
    ],
    ["A search box", "searchAll()"],
  ],
  [
    ["steam id", "steam appid", "appid", "twitch id", "twitch game id", "store id", "external id"],
    ["findByExternalIds()", "Ids from a store", "externalIds()"],
  ],
  [
    ["psn", "playstation id", "ppsa", "cusa", "concept id", "title id", "np communication id", "npwr"],
    ["PlayStation ids"],
  ],
  [["without dlc", "exclude dlc", "only games", "mods"], ["mainGames()"]],
  // Showing
  [["igdb-kit/game"], ["A game page"]],
  [
    ["upcoming", "upcoming games", "new releases", "next releases", "coming soon", "new games", "calendar"],
    ["Release calendar", "releases()"],
  ],
  [
    ["trending", "popular", "popular games", "most played", "top games", "best sellers", "popscore"],
    ["Popularity", "popular()"],
  ],
  [
    ["most anticipated", "most wanted", "most awaited", "hype", "hypes", "wishlist", "want to play"],
    ["Which measure", "popular()", "games.hypes"],
  ],
  [
    ["rising", "climbing", "trend history", "popularity history"],
    ["What climbs, what falls", "popularitySnapshot()", "rankChanges()"],
  ],
  [
    ["top rated", "best games", "score", "metacritic", "rating of a game"],
    ["The score", "ratingOf()", "games.total_rating"],
  ],
  [
    ["how long to beat", "hltb", "playtime", "duration"],
    ["timeToBeat()", "Game time to beats"],
  ],
  [
    ["image size", "small image", "bigger image", "blurry", "resolution", "thumbnail", "image url"],
    ["imageUrl()", "Images", "Show an image"],
  ],
  [
    ["cover of a game", "cover image", "cover url", "cover size"],
    ["imageUrl()", "coverFields()", "Covers"],
  ],
  [
    ["trailer", "video", "youtube"],
    ["videoLinks()", "Game videos"],
  ],
  [
    ["description", "description of a game", "synopsis"],
    ["games.summary", "games.storyline"],
  ],
  [
    ["translation", "translate", "i18n", "localization", "igdb-kit/i18n"],
    ["Languages", "label()", "localizedName()"],
  ],
  ["de es fr ja pl pt-br ru zh-cn".split(" ").map((language) => `igdb-kit/i18n/${language}`), ["Languages"]],
  [
    ["developer", "studio", "publisher"],
    ["companies()", "developedBy()", "publishedBy()"],
  ],
  [
    ["games of a company", "games of a studio", "studio games"],
    ["developedBy()", "publishedBy()", "catalog()"],
  ],
];
// With no text, the list shows the pages; sections and functions come with
// a search, a few of each kind so that one kind never fills the list.
const PER = 6;
const TOP = ["games", "platforms", "genres", "companies", "covers", "release_dates"];
/** Words left out beside another: "igdb" is every page's, and "redis hosting" asks about Redis. */
const JOIN = new Set(
  "a an the all of by to in on for from with how what which are be can you do does i get is it my me and or not list find use igdb hosting example examples".split(
    " ",
  ),
);

const low = (s: string | undefined) => (s ?? "").toLowerCase();
/** "families" and "family", "names" and "name": what they share. */
const stem = (w: string) =>
  w.length > 4 && w !== "series"
    ? w.replace(/(ies|y)$/, "").replace(/s$/, "")
    : w.length > 3
      ? w.replace(/s$/, "")
      : w;
const wordsOf = (w: string) => {
  const all = w.split(/[\s_.]+/).filter(Boolean);
  const kept = all.filter((x) => !JOIN.has(x));
  return kept.length ? kept : all;
};

/** What a result shows of the words typed: all together, then each. */
export function marked(text: string): string[] {
  const w = text.trim().toLowerCase().replace(/\(\)$/, "");
  if (!w) return [];
  const each = wordsOf(w).map(stem);
  return [...new Set([w, ...(each.length > 1 ? each : [])])];
}

/** A question whatever its order, its plurals, its hyphens and its small words: "how do I get an API key" is "api key". */
const words = (text: string) => wordsOf(text.replace(/-/g, " ")).map(stem).sort();
const answers = SAID.flatMap(([typed, titles]) => typed.map((q) => ({ q: words(q), titles })));
/** The titles that answer a question, the best first: the same words, or the most of them that stand for one. */
function answered(text: string, part = false): string[] {
  const asked = words(text);
  const known = answers
    .filter(({ q }) => (part || q.length === asked.length) && q.every((x) => asked.includes(x)))
    .sort((x, y) => y.q.length - x.q.length)[0];
  return known?.titles ?? [];
}

/** Whether a text holds a word: a short one only where a word starts, "all" is not in Pinball. */
function holds(text: string, x: string) {
  if (x.length > 3) return text.includes(x);
  for (let at = text.indexOf(x); at >= 0; at = text.indexOf(x, at + 1))
    if (!at || !/[a-z0-9]/.test(text[at - 1] ?? "")) return true;
  return false;
}
const plain = (w: string) => w.split(" ").map(stem).join(" ");

/** An item as it is searched, worked out once: two thousand of them are read at each key. */
type Known = {
  title: string;
  /** Its other name, or its own when the title says a table before: "franchise" is games.franchise. */
  name: string;
  /** Its title without its plural: "company" is Companies. */
  one: string;
  also: string;
  /** Its names, then all it says: a text counts for less than a name. */
  named: string;
  said: string;
  /** The words of a value's name in IGDB, "PC (Microsoft Windows)", a space around each, and its id. */
  spoken: string;
};
const known = new WeakMap<Item, Known>();
function read(i: Item): Known {
  let k = known.get(i);
  if (k) return k;
  const title = low(i.title).replace(/\(\)$/, "");
  const dot = i.kind === "Field" || i.kind === "Enum" ? title.indexOf(".") : -1;
  const also = low(i.also);
  const named = `${title} ${low(i.name)}`;
  k = {
    title,
    name: dot < 0 ? low(i.name) : title.slice(dot + 1),
    one: plain(title),
    also,
    named,
    said: i.kind === "Field" || i.kind === "Endpoint" ? named : `${named} ${low(i.in)} ${also}`,
    spoken: i.kind === "Enum" ? ` ${also.replace(/[^\p{L}\p{N}]+/gu, " ")} ${i.id ?? ""} ` : "",
  };
  known.set(i, k);
  return k;
}

/** Words as they are looked for: as typed, and as the names of the code write them. */
function look(w: string) {
  const under = w.replace(/ /g, "_");
  const joined = w.replace(/[ _-]/g, "");
  return {
    w,
    one: plain(w),
    whole: [...new Set([w, under, joined])],
    under,
    within: [...new Set([w, under, joined, ...(w.includes(" ") ? [] : [stem(w)])])],
    each: wordsOf(w).map(stem),
  };
}
type Look = ReturnType<typeof look>;

/**
 * 0 the name itself, 1 it starts with the words, 2 it holds them, 2.5 what it
 * says holds them, 3 every word is there; null, not found.
 */
function rank(i: Item, { w, one, whole, under, within, each }: Look): number | null {
  const k = read(i);
  const { title: t, name: n } = k;
  if (i.kind === "Field") {
    const main = t.startsWith("games.") ? 0 : 0.5;
    if (t === w || n === w || n === under) return main;
    if (t.startsWith(w) || n.startsWith(under)) return 1 + main;
  } else if (i.kind !== "Text") {
    if (k.one === one || whole.some((x) => t === x || n === x)) return 0;
    // By its name in IGDB, its abbreviation or its id: PlayStation 5, PS5, 167.
    if (k.spoken.includes(` ${w} `)) return 1;
    if (whole.some((x) => t.startsWith(x) || n.startsWith(x))) return 1;
  }
  if (i.kind === "Guide") {
    // "rating" is no word of the guide named migrating.
    if (` ${t} ${n}`.replace(/-/g, " ").includes(` ${w}`)) return 2;
  } else if (i.kind !== "Text" && within.some((x) => t.includes(x) || n.includes(x))) return 2;
  // A field or a function by its description only once the text is a real word.
  if ((i.kind === "Enum" || i.kind === "Text" || w.length > 3) && k.also.includes(w)) return 2.5;
  if (each.length < 2 || !each.every((x) => holds(k.said, x) || x === String(i.id))) return null;
  return each.every((x) => holds(k.named, x) || x === String(i.id)) ? 2 : 3;
}

/** Letters to change, add, drop or swap between two words, given up past `max`. */
export function apart(a: string, b: string, max: number) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let before: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      let d = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        d = Math.min(d, before[j - 2] + 1);
      row.push(d);
    }
    before = last;
    last = row;
  }
  return last[b.length];
}
/** The words of a name: "firstReleaseDate" and "first_release_date" hold the same three. */
const parts = (i: Item) =>
  `${i.title} ${i.name ?? ""}`
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z0-9]+/);
/**
 * Whether each of these words starts one of a name, or is one when it is
 * short: the "ring" of a game's title says nothing of Filtering, nor its
 * "us" of the USK.
 */
const begins = (i: Item, text: string) =>
  read(i).spoken.includes(` ${text} `) ||
  wordsOf(text).every((x) => parts(i).some((p) => (x.length > 3 ? p.startsWith(stem(x)) : p === x)));
function typo(i: Item, w: string): number | null {
  if (i.kind === "Text") return null;
  const max = w.length > 6 ? 2 : 1;
  const near = Math.min(
    ...parts(i).map((p) => (p.length > 3 ? Math.min(apart(w, p, max), apart(w, stem(p), max)) : 9)),
  );
  return near <= max ? 4 + near : null;
}

function top(pool: Item[], kinds: string[], of: (i: Item) => number | null) {
  const hits = pool.flatMap((i) => {
    const r = of(i);
    return r === null ? [] : [{ i, r }];
  });
  // The kind that holds the closest name comes first: and() before the
  // guides that say "and", isNull() before the functions that tell of null.
  // The kinds keep their order otherwise.
  const groups = kinds.map((k, at) => {
    const list = hits
      .filter((h) => h.i.kind === k)
      // The values of an enum come with the most used first, and keep that order.
      .sort((a, b) => a.r - b.r || (k === "Enum" ? 0 : a.i.title.length - b.i.title.length))
      .slice(0, k === "Text" ? 4 : PER);
    const best = list[0]?.r ?? 9;
    // A known answer is below 0, and its place says which kind is first.
    return {
      at: best < 0 ? best : at + kinds.length * [0, 0.5, 2, 2.5].filter((r) => best > r).length,
      list,
    };
  });
  return groups.sort((a, b) => a.at - b.at).flatMap((g) => g.list.map((h) => h.i));
}
/** Whether a name holds the words, a text left aside: past this rank, an item only speaks of them. */
const NAMED = 2;

/** What the docs hold for the words typed, and the search for a game of that name where they hold none. */
export type Found = { list: Item[]; game?: Item };
export function find(pool: Item[], text: string): Found {
  const { list, whole } = results(pool, text);
  // A part that a line of the list opens already is not listed again for its text.
  const open = new Set(list.flatMap((i) => (i.kind === "Text" ? [] : [i.href])));
  const said = text.trim();
  return {
    list: list.filter((i) => i.kind !== "Text" || !open.has(i.href)),
    game: whole
      ? undefined
      : {
          title: `Search the games for “${said}”`,
          href: `/reference/games?q=${encodeURIComponent(JSON.stringify({ search: said }))}`,
          kind: "Game",
        },
  };
}

/** `whole`: a name holds all the words, or a known question does. */
function results(pool: Item[], text: string): { list: Item[]; whole: boolean } {
  const all = (list: Item[]) => ({ list, whole: true });
  const some = (list: Item[]) => ({ list, whole: false });
  const typed = text.toLowerCase().trim().replace(/^\./, "").replace(/\(.*$/, "").replace(/\s+/g, " ");
  // "solid.js" is solidjs where that name is known, or else its first word. Next.js is the title of a page.
  const w = pool.some((i) => read(i).title === typed)
    ? typed
    : typed.replace(/(\w+)[. ]js$/, (_, x) => (answered(`${x}js`).length ? `${x}js` : x));
  if (!w)
    return all(
      KINDS.flatMap((k) =>
        pool
          .filter(
            (i) =>
              i.kind === k &&
              (k === "Start" || k === "Guide" || (k === "Endpoint" && TOP.includes(i.name ?? ""))),
          )
          .slice(0, k === "Guide" ? 8 : PER),
      ),
    );
  const each = wordsOf(w);
  const bare = each.join(" ");
  const kinds = each.length > 1 ? PHRASE : KINDS;
  const answer = (titles: string[]) => (i: Item) => {
    const at = i.kind === "Text" ? -1 : titles.indexOf(i.title);
    return at < 0 ? null : at / 100 - 1;
  };
  // "games.cover" typed in full is that field, and no question about covers.
  const whole = w.includes(".") && pool.some((i) => read(i).title === w);
  const told = answer(whole ? [] : answered(w));
  let named = /[_.]/.test(w);
  // "list of platforms" is platforms, "is null" is isNull().
  const looks = (bare === w ? [w] : [w, bare]).map(look);
  const found = top(pool, kinds, (i) => {
    const ranks = looks.flatMap((x) => rank(i, x) ?? []);
    const best = told(i) ?? (ranks.length ? Math.min(...ranks) : null);
    named ||= i.kind !== "Text" && best !== null && best <= NAMED;
    return best;
  });
  // A name of code is found where it is written: t_cover_big.
  if (found.some((i) => i.kind !== "Text") || (found.length && !w.includes(" ")))
    return { list: found, whole: named };
  // The words are together in no name. A question among them answers first,
  // "browser" in "browser cookies"; or else those of them that say the most
  // are asked alone, "switch 2" in "games on switch 2". Both before the texts
  // that hold every word, and neither is sure: Astro Bot is a game.
  if (each.length > 1) {
    const part = top(pool, kinds, answer(answered(w, true)));
    if (part.length) return some([...part, ...found]);
    const names = pool.filter((i) => i.kind !== "Text");
    for (let n = each.length - 1; n > 0; n--) {
      const [alone] = each
        .slice(0, each.length - n + 1)
        .map((_, at) => look(each.slice(at, at + n).join(" ")))
        .map((x) => ({
          x: x.w,
          hits: names.filter((i) => (rank(i, x) ?? 9) <= NAMED && begins(i, x.w)).length,
        }))
        .filter((a) => a.hits)
        .sort((a, b) => a.hits - b.hits);
      if (alone) {
        const of = names.filter((i) => begins(i, alone.x));
        return some([...results(of, alone.x).list, ...found]);
      }
    }
  }
  if (found.length) return some(found);
  return some(w.length > 3 ? top(pool, KINDS, (i) => typo(i, w)) : []);
}
