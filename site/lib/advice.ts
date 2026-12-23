// What IGDB's one line does not say of the fields people mix up. Each
// statement was read on IGDB's own rows on 23/12/2026, with the counts of
// data/fill.json: "Other franchises", say its docs, where the main one is too.

export type Advice = {
  say: string;
  /** The field to take in its place, offered beside it. */
  use?: string;
};

export const ADVICE: Record<string, Advice> = {
  "games.franchise": {
    say: "One franchise, set on very few games and always in franchises too. Take franchises.",
    use: "franchises",
  },
  "games.franchises": {
    say: "Every franchise of the game, its main one included: nine for Mario Kart 8, from Mario to Zelda. Its series is in collections.",
  },
  "games.collections": {
    say: "The series: Mario Kart for Mario Kart 8, where franchises lists nine.",
  },
  "games.parent_game": {
    say: "The game a DLC, an expansion, a port, a remake or a remaster comes from. An edition has version_parent instead.",
  },
  "games.version_parent": {
    say: "The game an edition is a version of: The Witcher 3 for its Game of the Year Edition. A DLC or a remake has parent_game instead.",
  },
  "games.bundles": {
    say: "The bundles that hold this game. For the games inside a bundle, ask for those whose bundles have its id.",
  },
  "games.dlcs": {
    say: "The add-ons IGDB files as DLC. Others are in expansions: take both to have them all.",
  },
  "games.expansions": {
    say: "The add-ons IGDB files as expansions. Others are in dlcs: take both to have them all.",
  },
  "games.expanded_games": { say: "Fuller versions of this game, as Mario Kart 8 Deluxe for Mario Kart 8." },
  "games.involved_companies": {
    say: "Developers and publishers alike: each row says which with developer, publisher, porting and supporting.",
  },
  "games.game_status": {
    say: "Empty on most released games: a missing status does not mean unreleased.",
  },
  "games.rating": { say: "IGDB's users. Critics are in aggregated_rating, both together in total_rating." },
  "games.aggregated_rating": {
    say: "Critics. IGDB's users are in rating, both together in total_rating.",
  },
  "game_versions.games": { say: "The editions, the base game included. The base game alone is in game." },
};

/** What part of a table's rows IGDB fills a field on, as people say it. */
export function share(filled: number, rows: number): string {
  if (!filled || !rows) return "0%";
  const p = (100 * filled) / rows;
  if (p < 0.1) return "under 0.1%";
  if (p < 10) return `${Number(p.toFixed(1))}%`;
  // 99.97% is not every row.
  return filled < rows ? `${Math.min(99, Math.round(p))}%` : "100%";
}

/** Under this part, a menu says it beside the field: most answers come back without it. */
export const RARE = 0.1;

type Counted = { filled?: [number, number]; usual?: [number, number] };
/** What a field's counts tell before it is chosen: often empty, or long. Null when it is neither. */
export function counts(f: Counted, endpoint: string): string | null {
  const rare = f.filled && f.filled[0] / f.filled[1] < RARE;
  const said = [
    rare && f.filled ? `On ${share(...f.filled)} of ${endpoint.replace(/_/g, " ")}.` : "",
    f.usual && f.usual[0] >= 10
      ? f.usual[0] === f.usual[1]
        ? `${f.usual[0]} on a well-known game.`
        : `${f.usual[0]} on a well-known game, up to ${f.usual[1]}.`
      : "",
  ].filter(Boolean);
  return said.length ? said.join(" ") : null;
}
