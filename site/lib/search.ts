// What the search answers for the words a developer types: a name in full or
// in part, several words in any order, a common word the docs say otherwise
// ("trending" is popularity), and a typo. Kept apart from the window that
// shows it, so that tests ask the questions.
export type Item = {
  title: string;
  href: string;
  kind: string;
  name?: string;
  in?: string;
  /** Words that find the item without being its title. */
  also?: string;
};
const KINDS = ["Start", "Guide", "Function", "Method", "Endpoint", "Constant", "Field", "Section", "Text"];

const PAGES = ["offset", "withCount", "iterate"];
/** Words the docs say otherwise. */
const SAID: Record<string, string[]> = {
  pagination: PAGES,
  paginate: PAGES,
  "next page": PAGES,
  page: ["offset", "withCount"],
  "total count": ["withCount"],
  total: ["withCount"],
  migrate: ["moving to igdb-kit"],
  migration: ["moving to igdb-kit"],
  upgrade: ["changelog"],
  "breaking changes": ["changelog"],
  enum: ["constant"],
  enums: ["constant"],
  "id to name": ["constant", "label"],
  "ids to names": ["constant", "label"],
  trending: ["popularity", "popular"],
  popular: ["popularity"],
  "popular games": ["popularity", "popular"],
  "top rated": ["total_rating", "ratings"],
  "best games": ["total_rating", "popular"],
  upcoming: ["release calendar", "releases"],
  "upcoming games": ["release calendar", "releases"],
  "new releases": ["release calendar", "releases"],
  "new games": ["release calendar", "releases"],
  hltb: ["game_time_to_beats"],
  "how long to beat": ["game_time_to_beats"],
  playtime: ["game_time_to_beats"],
  login: ["getting started"],
  credentials: ["getting started"],
  install: ["getting started"],
  setup: ["getting started"],
  "image size": ["imageUrl", "sizes"],
  "image sizes": ["imageUrl", "sizes"],
  translation: ["languages"],
  translations: ["languages"],
  "404": ["NotFoundError"],
  "401": ["AuthError"],
  "429": ["RateLimitError"],
  "413": ["PayloadTooLargeError"],
};
// With no text, the list shows the pages; sections and functions come with
// a search, a few of each kind so that one kind never fills the list.
const PER = 6;
const TOP = ["games", "platforms", "genres", "companies", "covers", "release_dates"];
/** Words that join the others and find nothing by themselves. */
const JOIN = new Set("a an the of by to in on for from with how do does i get is my and or".split(" "));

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

/** The names of an item, then all it says: a text counts for less than a name. */
const named = (i: Item) => `${low(i.title)} ${low(i.name)}`;
const said = (i: Item) => `${named(i)} ${low(i.in)} ${low(i.also)}`;

/** 0 the name itself, 1 it starts with the words, 2 it holds them, 3 every word is there; null, not found. */
function rank(i: Item, w: string): number | null {
  const t = low(i.title).replace(/\(\)$/, "");
  // A field by its own name: "franchise" is games.franchise before it is
  // every field of the table franchises.
  const n = i.kind === "Field" ? t.slice(t.indexOf(".") + 1) : low(i.name);
  const under = w.replace(/ /g, "_");
  const joined = w.replace(/[ _-]/g, "");
  if (i.kind !== "Text") {
    if (i.kind === "Field") {
      const main = t.startsWith("games.") ? 0 : 0.5;
      if (n === w || n === under) return main;
      if (n.startsWith(under)) return 1 + main;
    } else {
      if ([w, under, joined, `${w}s`, `${under}s`].some((x) => t === x || n === x)) return 0;
      if (t.startsWith(w) || n.startsWith(under) || t.startsWith(joined)) return 1;
    }
    // "rating" is no word of the guide named migrating.
    if (i.kind === "Guide") {
      if (` ${t} ${n}`.replace(/-/g, " ").includes(` ${w}`)) return 2;
    } else if (t.includes(w) || t.includes(under) || n.includes(under) || t.includes(joined)) return 2;
  }
  // A constant by its name in IGDB or its abbreviation (PS5); a field or a
  // function by its description only once the text is a real word.
  if ((i.kind === "Constant" || i.kind === "Text" || w.length > 3) && low(i.also).includes(w)) return 2.5;
  const words = wordsOf(w);
  if (words.length < 2) return null;
  const all = i.kind === "Text" || i.kind === "Function" || i.kind === "Constant" ? said(i) : named(i);
  if (!words.every((x) => all.includes(stem(x)))) return null;
  return words.every((x) => named(i).includes(stem(x))) ? 2 : 3;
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
function typo(i: Item, w: string): number | null {
  if (i.kind === "Text") return null;
  const max = w.length > 6 ? 2 : 1;
  const near = Math.min(
    ...parts(i).map((p) => (p.length > 3 ? Math.min(apart(w, p, max), apart(w, stem(p), max)) : 9)),
  );
  return near <= max ? 4 + near : null;
}

function top(pool: Item[], of: (i: Item) => number | null) {
  const hits = pool.flatMap((i) => {
    const r = of(i);
    return r === null ? [] : [{ i, r }];
  });
  // The kind that holds the closest name comes first: and() before the
  // guides that say "and", isNull() before the functions that tell of null.
  // The kinds keep their order otherwise.
  const groups = KINDS.map((k, at) => {
    const list = hits
      .filter((h) => h.i.kind === k)
      .sort((a, b) => a.r - b.r || a.i.title.length - b.i.title.length)
      .slice(0, k === "Text" ? 4 : PER);
    const best = list[0]?.r ?? 9;
    return { at: at + KINDS.length * (best === 0 ? 0 : best <= 2 ? 1 : 2), list };
  });
  return groups.sort((a, b) => a.at - b.at).flatMap((g) => g.list.map((h) => h.i));
}

export function find(pool: Item[], text: string): Item[] {
  const w = text.toLowerCase().trim().replace(/^\./, "").replace(/\(.*$/, "").replace(/\s+/g, " ");
  if (!w)
    return KINDS.flatMap((k) =>
      pool
        .filter(
          (i) =>
            i.kind === k &&
            (k === "Start" || k === "Guide" || (k === "Endpoint" && TOP.includes(i.name ?? ""))),
        )
        .slice(0, k === "Guide" ? 8 : PER),
    );
  const asked = [w, ...(Object.hasOwn(SAID, w) ? SAID[w] : [])].map((x) => x.toLowerCase());
  const found = top(pool, (i) => {
    const all = asked.map((x) => rank(i, x)).filter((r) => r !== null);
    return all.length ? Math.min(...all) : null;
  });
  if (found.some((i) => i.kind !== "Text")) return found;
  // The words are together in no name: the one that says the most is asked
  // alone, "ps5" in "ps5 games", before the texts that hold them all.
  const words = wordsOf(w);
  if (words.length > 1) {
    const alone = words
      .map((x) => ({ x, n: pool.filter((i) => rank(i, x) !== null).length }))
      .filter((a) => a.n)
      .sort((a, b) => a.n - b.n)[0];
    if (alone) {
      const names = find(pool, alone.x).filter((i) => i.kind !== "Text");
      return found.length ? [...names, ...found] : find(pool, alone.x);
    }
  }
  if (found.length) return found;
  return w.length > 3 ? top(pool, (i) => typo(i, w)) : [];
}
