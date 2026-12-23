import { slugOf } from "./guides";
import { exported } from "./written";

export type Member = {
  name: string;
  optional: boolean;
  type: string;
  doc: string;
  deprecated?: string;
  /** What it can be, when its type is a name for many words: ParentRelation. */
  values?: string[];
  /** The functions it takes, such as those of `hooks`, each with what it is called with. */
  calls?: Member[];
};
export type Param = {
  name: string;
  optional: boolean;
  rest: boolean;
  type: string;
  members?: Member[];
  values?: string[];
};
/** One thing igdb-kit exports or a query offers, as scripts/functions.ts reads it from the source. */
export type Entry = {
  name: string;
  kind: "function" | "method" | "class" | "const";
  /** The module it is imported from. */
  from: string;
  /** The class or the type that holds a method: Query, IGDBClient. */
  of?: string;
  file: string;
  doc: string;
  deprecated?: string;
  params: Param[];
  /** What it gives, its keys written out when they are few. */
  returns: string;
  /** The same by its type's name: GameRelease | null. */
  returnsName?: string;
  awaited?: boolean;
  /** What the value it gives holds, when it is an object of igdb-kit. */
  gives?: Member[];
  givesName?: string;
  values?: string[];
  /** The fields a …Fields() function gives to select(). */
  fields?: string[];
  extends?: string;
};

/**
 * A page of functions. An item is a name, `Class.method` for a method, with
 * the functions that give its fields after it: "releaseDate releaseDateFields".
 * `Class.*` is a table of all its methods.
 */
export type Topic = {
  slug: string;
  title: string;
  lead: string;
  /** The guides that teach it, a section of theirs after "#". */
  read: string[];
  items: string[];
};

export const TOPICS: { label: string; topics: Topic[] }[] = [
  {
    label: "Queries",
    topics: [
      {
        slug: "client",
        title: "Client",
        lead: "`createIGDB()` gives the client: a query for each endpoint (`igdb.games`, `igdb.platforms`) and the methods below.",
        read: ["client", "production#what-to-watch"],
        items: [
          "createIGDB",
          "IGDBClient.batch",
          "IGDBClient.searchAll",
          "IGDBClient.expand",
          "IGDBClient.defineView",
          "IGDBClient.popularitySnapshot",
          "IGDBClient.raw",
        ],
      },
      {
        slug: "query",
        title: "Building a query",
        lead: "Every endpoint of the client is a query. Each method gives a new query and changes nothing in the first; nothing is sent before `await`.",
        read: ["queries#selecting-fields", "queries#filtering"],
        items: [
          "Query.select",
          "Query.exclude",
          "Query.where",
          "Query.search",
          "Query.sort",
          "Query.limit",
          "Query.offset",
          "Query.cache",
          "Query.linkedBy",
          "Executable.execute",
          "Executable.toApicalypse",
          "defineSelection",
          "MAX_LIMIT",
        ],
      },
      {
        slug: "rows",
        title: "Reading rows",
        lead: "What ends a query on any endpoint. `await` alone gives the rows, 10 by default.",
        read: ["queries#reading-results", "local-copy#the-first-copy"],
        items: [
          "Query.first",
          "Query.firstOrThrow",
          "Query.findById",
          "Query.findByIdOrThrow",
          "Query.findByIds",
          "Query.findBy",
          "GameLinkedQuery.findByGames",
          "Query.count",
          "Query.withCount",
          "Query.iterate",
          "Query.sync",
          "Query.removed",
        ],
      },
      {
        slug: "games",
        title: "Queries on games",
        lead: "What `igdb.games` has on top of the other queries.",
        read: ["linked-data", "finding-games", "popularity"],
        items: [
          "GamesQuery.popular",
          "GamesQuery.weightedPopular",
          "GamesQuery.releases",
          "GamesQuery.family",
          "GamesQuery.series",
          "GamesQuery.catalog",
          "GamesQuery.match",
          "GamesQuery.findByExternalIds",
          "rankChanges",
        ],
      },
      {
        slug: "conditions",
        title: "Conditions",
        lead: "What `where((g) => …)` can say. Each field offers the operators of its type, and `games` has filters of its own.",
        read: ["queries#filtering"],
        items: [
          "NumberFilter.*",
          "TimestampFilter.*",
          "StringFilter.*",
          "BooleanFilter.*",
          "ArrayFilter.*",
          "NullFilter.*",
          "NamedFilter.named",
          "and",
          "or",
          "GameFilters.mainGames",
          "GameFilters.developedBy",
          "GameFilters.publishedBy",
          "GameFilters.releasedIn",
          "GameFilters.supportsLanguage",
          "GameFilters.playableTogether",
          "MAIN_GAME_TYPES",
        ],
      },
    ],
  },
  {
    label: "Showing a game",
    topics: [
      {
        slug: "releases",
        title: "Release dates",
        lead: "From the `release_dates` of a game to the date a page shows.",
        read: ["display#the-date", "releases"],
        items: [
          "releaseDate releaseDateFields",
          "releasesByPlatform",
          "regionalReleases",
          "formatReleaseDate",
          "releaseRegionName",
          "eventTime eventTimeFields",
          "toDate",
          "toUnix",
        ],
      },
      {
        slug: "names",
        title: "Names",
        lead: "The title and the box art of a game for a locale.",
        read: ["languages", "display#from-one-query-to-a-page"],
        items: [
          "localizedName localizedNameFields",
          "localizedCover localizedCoverFields",
          "localization",
          "alternativeTitles alternativeNameFields",
          "parseAlternativeName",
        ],
      },
      {
        slug: "languages",
        title: "Languages and labels",
        lead: "What a locale picks in IGDB, the languages of a game, and IGDB's labels in the user's language.",
        read: ["languages"],
        items: [
          "languages languageFields",
          "supportsLanguage",
          "languageName",
          "countryName",
          "resolveLocale",
          "createLabels",
          "Labels.label",
          "Labels.description",
          "Labels.entries",
          "en",
        ],
      },
      {
        slug: "images",
        title: "Images and logos",
        lead: "The picture to show, and its address at the size the page needs.",
        read: ["display#images"],
        items: [
          "imageUrl",
          "imageSrcSet",
          "bestImage bestImageFields coverFields",
          "bestLogo logoFields",
          "artworkType",
        ],
      },
      {
        slug: "companies",
        title: "Companies",
        lead: "Who made a game, and in which role.",
        read: ["display#studios-and-stores"],
        items: ["companies companyFields"],
      },
      {
        slug: "links",
        title: "Stores and links",
        lead: "The store pages, sites, videos and store ids of a game.",
        read: ["display#studios-and-stores", "finding-games#ids-from-a-store"],
        items: [
          "storeLinks storeLinkFields",
          "localizeStoreUrl",
          "storeOf",
          "parseStoreUrl",
          "externalIds externalIdFields",
          "externalId",
          "websiteLinks websiteLinkFields",
          "wikipediaLink wikipediaLinkFields",
          "videoLinks videoLinkFields",
        ],
      },
      {
        slug: "ratings",
        title: "Ratings and age ratings",
        lead: "The score to show with its number of votes, and the age rating of the user's country.",
        read: ["display#the-score"],
        items: ["ratingOf ratingFields", "ageRating ageRatingFields", "ageRatings"],
      },
      {
        slug: "play",
        title: "Playtime and players",
        lead: "How long a game takes, with how many players, and the versions of a console.",
        read: ["display#more-for-the-page"],
        items: [
          "timeToBeat timeToBeatFields",
          "playtimes",
          "formatPlaytime",
          "multiplayer multiplayerFields",
          "platformVersions platformVersionFields",
        ],
      },
      {
        slug: "relations",
        title: "Related games",
        lead: "Editions, DLCs, remakes and franchises, read on the rows you already have.",
        read: ["linked-data#dlcs-editions-and-series"],
        items: [
          "gameKind gameKindFields",
          "parentGame parentGameFields",
          "relatedGames relatedGameFields",
          "groupByParent",
          "franchisesOf franchiseFields",
          "duplicateCandidates duplicateFields",
        ],
      },
    ],
  },
  {
    label: "On a server",
    topics: [
      {
        slug: "errors",
        title: "Errors",
        lead: "Every error igdb-kit throws is an `IGDBError`, so one `catch` tells them from yours.",
        read: ["client#errors"],
        items: [
          "IGDBError",
          "QueryError",
          "NotFoundError",
          "RateLimitError",
          "QueueFullError",
          "PayloadTooLargeError",
          "QueryTimeoutError",
          "NetworkError",
          "AuthError",
          "TierError",
          "WebhookError",
          "errorFromResponse",
        ],
      },
      {
        slug: "stores",
        title: "Cache, tokens and rate limit",
        lead: "Where the client keeps its answers, its token and its place in IGDB's quota: in memory by default, in Redis when several processes share them.",
        read: ["client#keep-an-answer", "production#several-servers"],
        items: [
          "memoryCache",
          "memoryTokenStore",
          "sharedLimiter",
          "LocalLimiter",
          "redisCache",
          "redisTokenStore",
          "redisLimiter",
          "RedisLimiter",
          "redisCommand",
        ],
      },
      {
        slug: "webhooks",
        title: "Webhooks",
        lead: "Registering webhooks with `igdb.webhooks`, and receiving what IGDB sends.",
        read: ["local-copy#webhooks"],
        items: [
          "Webhooks.ensure",
          "Webhooks.register",
          "Webhooks.list",
          "Webhooks.get",
          "Webhooks.test",
          "Webhooks.delete",
          "webhookRouter",
          "WebhookRouter.on",
          "WebhookRouter.dispatch",
          "webhookHandler",
          "parseWebhook",
        ],
      },
      {
        slug: "proxy-mcp",
        title: "Proxy and MCP server",
        lead: "IGDB for a browser through your own server, and for an assistant.",
        read: ["production#from-the-browser", "mcp"],
        items: ["igdbProxy", "createMcpServer", "serveLines", "MCP_PROTOCOL_VERSIONS"],
      },
      {
        slug: "schema",
        title: "Schema",
        lead: "IGDB's endpoints and fields as data, with no request.",
        read: ["local-copy#create-the-tables"],
        items: [
          "endpointSchema",
          "endpointNames",
          "jsonSchema",
          "gameLink",
          "REFERENCE_ENDPOINTS",
          "REFERENCE_TTL_MS",
          "SEARCH_KINDS",
          "MAX_BLOCKS",
        ],
      },
    ],
  },
];

/** Exported or public, and on no page: what a reader meets under another name. */
export const LEFT_OUT: Record<string, string> = {
  "Executable.then": "await",
  "Executable.catch": "as on any promise",
  "Executable.finally": "as on any promise",
  "Task.*": "as on any query",
  "Single.*": "as on any query",
  "SingleOrThrow.*": "as on any query",
  "Count.*": "as on any query",
  "WithCount.*": "as on any query",
  "View.*": "the methods of a query, on the rows of a view",
  "Condition.*": "and() and or()",
  Executable: "what every query is",
  Query: "its methods have their pages",
  GamesQuery: "its methods have their page",
  GameLinkedQuery: "findByGames()",
  Single: "what first() gives",
  SingleOrThrow: "what firstOrThrow() gives",
  Count: "what count() gives",
  WithCount: "what withCount() gives",
  Task: "what is sent at await",
  View: "defineView()",
  Condition: "what an operator gives",
  Webhooks: "igdb.webhooks",
  WebhookRouter: "webhookRouter()",
};

const FILTERS: Record<string, string> = {
  NumberFilter: "Numbers",
  TimestampFilter: "Dates",
  StringFilter: "Texts",
  BooleanFilter: "Yes or no",
  ArrayFilter: "Lists",
  NullFilter: "Any field",
};

const keyOf = (e: Entry) => (e.of ? `${e.of}.${e.name}` : e.name);
const allTopics = TOPICS.flatMap((g) => g.topics);
export const topicOf = (slug: string) => allTopics.find((t) => t.slug === slug);
/** `Class.*`'s section takes the name a reader knows: Numbers, Dates. */
const groupOf = (item: string) => FILTERS[item.replace(/\.\*$/, "")] ?? item;
const idOf = (item: string) =>
  item.endsWith(".*") ? groupOf(item).toLowerCase().replace(/ /g, "-") : (item.split(".").at(-1) ?? item);
const callable = (e?: Entry) => e?.kind === "function" || e?.kind === "method";

/** functions.md holds every page of functions, one under each title, then the enums: where a link to a part of it leads here. */
export function listed(part = "") {
  const topic = allTopics.find((t) => slugOf(t.title) === part);
  return topic ? `/functions/${topic.slug}` : part === "enums" ? "/reference/enums" : "/functions";
}

/** Where each function and method is described: `releaseDate` → /functions/releases#releaseDate. */
export async function functionPages() {
  const all = await exported();
  const out = new Map<string, string>();
  const put = (name: string, href: string) => {
    if (!out.has(name)) out.set(name, href);
  };
  for (const t of allTopics)
    for (const item of t.items)
      for (const one of item.split(" ")) {
        const href = `/functions/${t.slug}#${idOf(one)}`;
        if (one.endsWith(".*")) for (const e of all.filter((x) => `${x.of}.*` === one)) put(e.name, href);
        // get(), list() and delete() say nothing alone: igdb.webhooks.get().
        else put(one.replace(/^Webhooks\./, "webhooks.").replace(/^[A-Z]\w*\./, ""), href);
      }
  return out;
}

/** The operators of a condition, each told in the table of its kind: gte() under Numbers. */
export async function operators() {
  const all = await exported();
  const pages = await functionPages();
  const names = new Map<string, { title: string; href: string; in: string; text: string }>();
  for (const t of allTopics)
    for (const item of t.items.filter((i) => i.endsWith(".*")))
      for (const e of all.filter((x) => `${x.of}.*` === item))
        if (!names.has(e.name))
          names.set(e.name, {
            title: `${e.name}()`,
            href: pages.get(e.name) ?? `/functions/${t.slug}`,
            in: t.title,
            text: flat(e.doc),
          });
  return names;
}

const plainType = (t: string) =>
  t.length <= 60 && !/^[A-Z](\[\])?$|=>|[A-Z]\w* &|^\w+Path|extends|^\{/.test(t);
/** Only the types that say something in a call: not `game: G & Requires<…>`. */
const KNOWN = /^(number|string|boolean|Locale|Date|"|\(|DateInput|EndpointName|ImageSize)/;

/** The call as a reader types it: releaseDate(game, { region?, locale? }). */
function signature(e: Entry, typed = true) {
  if (!callable(e)) return e.name;
  const args = e.params.map((p) => {
    const name = `${p.rest ? "..." : ""}${p.name}`;
    if (p.members && p.members.length <= 6)
      return `{ ${p.members.map((m) => `${m.name}${m.optional ? "?" : ""}`).join(", ")} }`;
    const type = typed && !p.members && plainType(p.type) && KNOWN.test(p.type) ? `: ${p.type}` : "";
    return `${name}${p.optional ? "?" : ""}${type}`;
  });
  return `${e.name}(${args.join(", ")})`;
}

const code = (t: string) => `\`${t}\``;
const cell = (t: string) => t.replace(/\s*\n\s*/g, " ").replace(/\|/g, "\\|");
const html = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");

/** A row of options, of keys or of operators: a name, its type, what it is. */
type Row = { name: string; type: string; doc: string };
/** What most callers set of a long list of options. The others are folded under them. */
export const MAIN: Record<string, string[]> = {
  createIGDB: [
    "clientId",
    "clientSecret",
    "proxyUrl",
    "cache",
    "cacheTtlMs",
    "hooks",
    "tokenStore",
    "limiter",
    "labels",
  ],
};
/**
 * The page has a line for each: the name over its type, and its text beside
 * them, under them on a phone, where the three columns of a table said « Type »
 * and « What it is » on every row. Copy page keeps the table.
 */
type Writer = {
  call: (text: string) => string;
  anchor: (id: string) => string;
  /** The first `open` rows, or all of them: a click shows the others. */
  rows: (head: string, of: Row[], open?: number) => string;
  /** What few readers need, one line until a click. `text` opens it where nothing folds. */
  fold: (title: string, blocks: string[], text?: string) => string;
};
const closed = (title: string, inside: string) =>
  `<details class="fold"><summary><span>${html(title).replace(/`([^`]+)`/g, "<code>$1</code>")}</span></summary>\n\n${inside}\n\n</details>`;
const PAGE: Writer = {
  call: (t) => `<p class="call"><code>${html(t)}</code></p>`,
  anchor: (id) => `<span id="${id}"></span>`,
  rows: (head, of, open = of.length) => {
    const said = (rows: Row[]) =>
      `<dl class="opts" aria-label="${head}">\n${rows
        .map(
          (r) =>
            `<div><dt><code>${html(r.name)}</code>${r.type ? ` <span class="ty">${typeHtml(r.type)}</span>` : ""}</dt><dd>\n\n${r.doc}\n\n</dd></div>`,
        )
        .join("\n")}\n</dl>`;
    const rest = of.slice(open);
    return rest.length
      ? `${said(of.slice(0, open))}\n\n${closed(`${rest.length} more options`, said(rest))}`
      : said(of);
  },
  fold: (title, blocks) => closed(title, blocks.join("\n\n")),
};
const TEXT: Writer = {
  call: (t) => `\`\`\`ts\n${t}\n\`\`\``,
  anchor: () => "",
  rows: (head, of) => {
    const typed = of.some((r) => r.type);
    const line = (r: Row) =>
      `| ${[code(cell(r.name)), ...(typed ? [r.type && code(cell(r.type))] : []), cell(r.doc)].join(" | ")} |`;
    return `| ${head} |${typed ? " Type |" : ""} |\n|---|${typed ? "---|" : ""}---|\n${of.map(line).join("\n")}`;
  },
  fold: (_, blocks, text) => [text, ...blocks].filter(Boolean).join("\n\n"),
};
/** A union goes to the next line between two of its types, and « } » never alone. */
const typeHtml = (t: string) =>
  t
    .replace(/ \}/g, "\u00a0}")
    .replace(/\}\[\]/g, "}\u2060[]")
    .split(/ (?=\| )/)
    .map((x) => `<span>${html(x)}</span>`)
    .join(" ");
/** R, what was selected, says nothing to a reader: the text beside it does. */
const plain = (type: string) =>
  /^[A-Z]$|^[A-Z] & /.test(type)
    ? ""
    : type
        .replace(/^[A-Z]\[\]$|^\[[A-Z], [A-Z]\]$/, "array")
        .replace(/^[A-Z](?= \| null$)/, "object")
        .replace(/<[A-Z]>/g, "");

const rowOf = (m: Member): Row => ({
  name: `${m.name}${m.optional ? "?" : ""}`,
  type: plain(m.type),
  doc: [m.doc.split("\n\n```")[0], m.values && `${oneOf(m.values)}.`].filter(Boolean).join(" "),
});
const list = (names: string[]) =>
  names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
const oneOf = (values: string[]) => `One of ${values.map((v) => code(`"${v}"`)).join(", ")}`;

/**
 * A comment in the order a reader needs it: what it does, an example, then the
 * rest, where another example stays after the sentence that opens it.
 */
function told(doc: string) {
  const [example] = doc.match(/```[\s\S]*?```/) ?? [];
  const parts = (example ? doc.replace(example, "\n\n") : doc).split(/(```[\s\S]*?```)|\n\s*\n/);
  const [head = "", ...rest] = parts.map((x) => (x ?? "").trim()).filter(Boolean);
  const lead = first(head);
  const more = [flat(head).slice(lead.length).trim(), ...rest].filter(Boolean);
  return { lead, blocks: example ? [example] : [], more };
}
/** The text a reader meets after the example, in words: past it, a click shows the rest. */
const NOTES = 60;
const wordsIn = (t: string) => (t.startsWith("```") ? 0 : t.split(/\s+/).filter(Boolean).length);
function split(more: string[]) {
  let said = 0;
  let at = more.findIndex((x, i) => {
    said += wordsIn(x);
    return i > 0 && said > NOTES;
  });
  if (at < 0) at = more.length;
  // A few words more are not worth a click, and an example stays with the sentence that opens it.
  if (more.slice(at).reduce((n, x) => n + wordsIn(x), 0) < 25) at = more.length;
  if (more[at]?.startsWith("```")) at--;
  return { notes: more.slice(0, at), rest: more.slice(at) };
}
const flat = (t: string) => t.replace(/\s+/g, " ").trim();
/** The first sentence: a period inside code, or after "e.g", does not end it. */
const first = (paragraph: string) =>
  /^((?:`[^`]*`|\([^)]*\)|[^`])*?[.!?])(?= [A-Z`"]|$)/.exec(flat(paragraph))?.[1] ?? flat(paragraph);

/** What a call gives, in words when its type is a class a reader never names. */
const GIVES: Record<string, string> = {
  "Expanded[]": "the rows, each id under `key` replaced by its entity.",
  RelatedGames:
    "`parent`, as `parentGame()` gives it, and a list for each relation: `dlcs`, `expansions`, `standalone_expansions`, `remakes`, `remasters`, `expanded_games`, `ports`, `forks` and `bundles`.",
  "R | null": "the row, or `null`.",
  R: "the row.",
  "R[]": "the rows, as selected.",
  "Map<number, R[]>": "a `Map` from each id to its rows.",
  "Map<string, R>": "a `Map` from each id found to its game.",
  "AsyncGenerator<R>": "the rows one by one, for `for await`.",
  "AsyncGenerator<R[]>": "the rows a page at a time, for `for await`.",
};
const SILENT = new Set([
  "this",
  "QueryOf",
  "Condition",
  "View",
  "Selection",
  "void",
  "T",
  "",
  "BestImageFields",
  "ItemOf | null",
  "IGDBClient",
  "BatchResult",
]);

/** What the page has said already, so that it says it once. */
type Said = {
  gives: Map<string, string>;
  values: Map<string, string>;
  options: { of: string; has: Map<string, string> }[];
  /** The options of execute(), which most methods take too. */
  common: Map<string, string>;
};

function section(
  e: Entry,
  helpers: Entry[],
  said: Said,
  from: string | undefined,
  view: Writer,
  guide?: Taught,
) {
  const { gives: shown, options: seen } = said;
  const { lead, blocks, more } = told(e.doc);
  const call = signature(e);
  const out: string[] = [];
  if (e.from !== from && e.kind !== "method") out.push(`From ${code(e.from)}.`);
  // first() under « first() » says nothing more.
  if (callable(e) && e.params.length) out.push(view.call(call));
  const { notes, rest: rare } = split(more);
  out.push(lead, ...blocks, ...notes);
  for (const p of e.params) {
    if (p.values) {
      const key = p.values.join();
      const before = said.values.get(key);
      if (before) out.push(`${code(p.name)} takes the same values as in ${code(`${before}()`)}.`);
      // Said by the text of the function already, with more on each.
      else if (!p.values.every((v) => e.doc.includes(`\`${v}\``)))
        out.push(`${code(p.name)} is one of ${p.values.map((v) => code(`"${v}"`)).join(", ")}.`);
      if (!before) said.values.set(key, e.name);
    }
    if (!p.members?.length) continue;
    const several = e.params.filter((x) => x.members?.length).length > 1;
    // releasesByPlatform() takes the options of releaseDate(): said, not repeated.
    const from = seen.find((x) => p.members?.every((m) => x.has.get(m.name) === m.doc && m.doc));
    if (from && p.members.length > 1) {
      const names = p.members.map((m) => code(m.name));
      out.push(`${list(names)} are those of ${code(`${from.of}()`)}.`);
    } else {
      seen.push({ of: e.name, has: new Map(p.members.map((m) => [m.name, m.doc])) });
      // signal, priority and batch came back under ten methods, 94 words each time.
      const shared = p.members.filter((m) => e.name !== "execute" && said.common.get(m.name) === m.doc);
      const own = p.members.filter((m) => !shared.includes(m));
      const main = MAIN[e.name];
      const place = (m: Member) => (main?.includes(m.name) ? main.indexOf(m.name) : 99);
      if (main) own.sort((a, b) => place(a) - place(b));
      if (own.length) out.push(view.rows(several ? p.name : "Option", own.map(rowOf), main?.length));
      if (shared.length)
        out.push(
          `${list(shared.map((m) => code(m.name)))} ${shared.length > 1 ? "are those" : "is that"} of ${code("execute()")}.`,
        );
      for (const m of own)
        if (m.calls)
          out.push(
            view.fold(
              `The functions of ${code(m.name)}`,
              [view.rows("Function", m.calls.map(rowOf))],
              `The functions of ${code(m.name)}, each with what it is called with:`,
            ),
          );
    }
  }
  for (const f of helpers) {
    // The list says what the first sentence would: which fields.
    const { lead: which, more: rest } = told(f.doc);
    const list = f.fields?.map(code).join(", ");
    out.push(
      `${view.anchor(f.name)}**Select its fields** with ${code(`...${signature(f)}`)}${list ? `: ${list}.` : `. ${which}`}`,
      ...rest,
    );
  }
  const given = e.returnsName ?? "";
  if (GIVES[given]) out.push(`**Returns** ${GIVES[given]}`);
  else if (callable(e) && !SILENT.has(given)) {
    const name = e.givesName ?? "";
    const before = shown.get(name);
    if (before) out.push(`**Returns** ${code(given)}, the same as ${code(`${before}()`)}.`);
    else if (e.gives?.length) {
      shown.set(name, e.name);
      const what = { "": "an object", "[]": "an array of objects" }[given] ?? code(given);
      out.push(`**Returns** ${what}:`, view.rows("Key", e.gives.map(rowOf)));
    } else out.push(`**Returns** ${code(e.returns)}.${e.values ? ` ${oneOf(e.values)}.` : ""}`);
  }
  const own = e.kind === "class" ? e.gives?.filter((m) => m.name !== "name") : undefined;
  if (own?.length) out.push(view.rows("Property", own.map(rowOf)));
  if (rare.length) out.push(view.fold(`More about \`${callable(e) ? `${e.name}()` : e.name}\``, rare));
  if (guide) out.push(`In the guides: [${guide.title}](${guide.href}).`);
  return out.filter(Boolean).join("\n\n");
}

/** Where a guide teaches a function, by the function's name; a guide or its section, by its address. */
export type Taught = { title: string; href: string };
export async function topicText(slug: string, forPage: boolean, taught = new Map<string, Taught>()) {
  const topic = topicOf(slug);
  if (!topic) throw new Error(`No topic ${slug}`);
  const all = await exported();
  const byKey = new Map(all.map((e) => [keyOf(e), e]));
  const get = (key: string) => {
    const e = byKey.get(key);
    if (!e) throw new Error(`${slug} names ${key}, which igdb-kit does not have`);
    return e;
  };
  const view = forPage ? PAGE : TEXT;
  const { main: from, others } = await topicModules(topic);
  const imported = from && ` Imported from ${code(from)}${others && `, ${others}`}.`;
  const runs = get("Executable.execute").params.flatMap((p) => p.members ?? []);
  const said: Said = {
    gives: new Map(),
    values: new Map(),
    options: [],
    common: new Map(runs.map((m) => [m.name, m.doc])),
  };
  const parts = topic.items.map((item) => {
    const [main = item, ...fields] = item.split(" ");
    if (main.endsWith(".*")) {
      const list = all.filter((e) => `${e.of}.*` === main && !e.deprecated);
      const rows = list.map((e) => ({ name: signature(e, false), type: "", doc: e.doc }));
      return `## ${groupOf(main)}\n\n${view.rows("Operator", rows)}`;
    }
    const e = get(main);
    return `## ${e.name}${callable(e) ? "()" : ""}\n\n${section(e, fields.map(get), said, from, view, taught.get(e.name))}`;
  });
  const read = topic.read.flatMap((at) => taught.get(`/guides/${at}`) ?? []);
  const guides = read.length ? `\n\nIn the guides: ${list(read.map((g) => `[${g.title}](${g.href})`))}.` : "";
  return `# ${topic.title}\n\n${topic.lead}${imported}${guides}\n\n${parts.join("\n\n")}\n`;
}

/** The module most of a topic comes from, and what comes from another. A method is not imported. */
export async function topicModules(topic: Topic) {
  const byKey = new Map((await exported()).map((e) => [keyOf(e), e]));
  const modules = new Map<string, string[]>();
  for (const item of topic.items) {
    const e = byKey.get(item.split(" ")[0] ?? item);
    if (e && e.kind !== "method")
      modules.set(e.from, [...(modules.get(e.from) ?? []), code(`${e.name}${callable(e) ? "()" : ""}`)]);
  }
  const [[main] = [""], ...rest] = [...modules].toSorted(([, a], [, b]) => b.length - a.length);
  const others = rest.map(([module, names]) => `${list(names)} from ${code(module)}`);
  return { main, others: others.length ? `but ${list(others)}` : "" };
}

/** The page's sections, for its menu and the list of every function. */
export async function topicEntries(topic: Topic) {
  const all = await exported();
  return topic.items.map((item) => {
    const [main = item, ...fields] = item.split(" ");
    const e = main.endsWith(".*") ? undefined : all.find((x) => keyOf(x) === main);
    const names = main.endsWith(".*") ? all.filter((x) => `${x.of}.*` === main).map((x) => x.name) : [];
    return {
      id: idOf(main),
      title: e ? `${e.name}${callable(e) ? "()" : ""}` : groupOf(main),
      text: e ? summary(e) : [...new Set(names)].map((n) => `\`${n}()\``).join(", "),
      code: Boolean(e),
      ...(fields.length ? { fields } : {}),
    };
  });
}

/**
 * The first sentence of a function's comment, for the list of them all: what
 * a colon opens, an example or a list, stays on its page. A colon inside code
 * or parentheses opens nothing.
 */
export const summary = (e: Entry) =>
  told(e.doc).lead.replace(/^((?:`[^`]*`|\((?:`[^`]*`|[^()`])*\)|[^`(:])*):( .*)?$/, "$1.");
