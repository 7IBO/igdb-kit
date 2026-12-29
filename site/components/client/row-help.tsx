"use client";
import { Snippet } from "./snippet";

// What each line of the form does, the same for every code tab, then how
// igdb-kit and Apicalypse write it.
const both = (kit: string, api: string): [string, string][] => [
  ["igdb-kit", kit],
  ["Apicalypse", api],
];
const ROW_HELP: Record<string, [what: string, code: [string, string][]]> = {
  endpoint: ["The endpoint the rows come from.", both("igdb.games", "POST /v4/games")],
  select: [
    "The fields each row brings back. id always comes.",
    both('.select("name", "cover.image_id")', "fields name,cover.image_id;"),
  ],
  where: [
    "Conditions every row must meet, all of them.",
    both(".where((g) => and(g.rating.gte(80), …))", "where rating >= 80 & …;"),
  ],
  search: [
    "Whole words to look for, the best match first. searchAll() goes further: words being typed, every language, no mods.",
    both('.search("zelda")', 'search "zelda";'),
  ],
  sort: [
    "The order of the rows. Without it, a search gives the best match first, and any other query no set order.",
    both('.sort("rating", "desc")', "sort rating desc;"),
  ],
  limit: ["How many rows, 500 at most. Without it, 10.", both(".limit(10)", "limit 10;")],
  offset: ["How many rows to skip first. Without it, none.", both(".offset(20)", "offset 20;")],
  returns: [
    "What the call gives back.",
    [
      ["List", "await query // the rows"],
      ["First", "query.first() // one row or null"],
      ["Count", "query.count() // how many match"],
      ["List and total", "query.withCount() // both"],
    ],
  ],
};
export const rowHelp = (k: string, endpoint: string) => {
  const [what, code] = ROW_HELP[k] ?? ["", []];
  return (
    <>
      {/* On its endpoint of that name, IGDB gives a search the rows added last. */}
      {endpoint === "search" ? what.replace("the best match first", "the highest id first") : what}
      <Snippet of={code} />
    </>
  );
};
