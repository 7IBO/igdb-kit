// What IGDB's one line does not say of the fields people mix up. Each
// statement was read on IGDB's own rows on 23/12/2026, with the counts of
// data/fill.json: "Other franchises", say its docs, where the main one is too.

type Advice = {
  say: string;
  /** The field to take in its place, offered beside it. */
  use?: string;
};

export const ADVICE: Record<string, Advice> = {
  "platforms.platform_family": {
    say: "Set on 84 of 220 platforms: PC and Mac have none, and Linux holds Android and Google Stadia.",
  },
  "games.franchise": {
    say: "Rarely set, and always in franchises too.",
    use: "franchises",
  },
  "games.franchises": {
    say: "All of them, the main one included: Mario Kart 8 has nine. Its series is in collections.",
  },
  "games.collections": {
    say: "The series: Mario Kart, for Mario Kart 8.",
  },
  "games.parent_game": {
    say: "The original of a DLC, an expansion, a port or a remake. An edition has version_parent.",
  },
  "games.version_parent": {
    say: "The original of an edition. A DLC or a remake has parent_game.",
  },
  "games.bundles": {
    say: "The bundles that hold this game, not the games of a bundle.",
  },
  "games.dlcs": {
    say: "Other add-ons are in expansions.",
  },
  "games.expansions": {
    say: "Other add-ons are in dlcs.",
  },
  "games.expanded_games": { say: "Fuller versions, as Mario Kart 8 Deluxe." },
  "games.involved_companies": {
    say: "Developers and publishers alike: each row says its role.",
  },
  "games.game_status": {
    say: "Empty on most released games.",
  },
  "games.rating": { say: "IGDB's users. Critics: aggregated_rating. Both: total_rating." },
  "games.aggregated_rating": {
    say: "Critics. IGDB's users: rating. Both: total_rating.",
  },
  "game_versions.games": { say: "The editions, the base game included." },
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

type Counted = {
  filled?: [number, number];
  empty?: boolean;
  lists?: [usual: number, most: number, mean: number];
};
/** What a field's counts tell before it is chosen: often empty, or long. Null when it is neither. */
export function counts(f: Counted, endpoint: string): string | null {
  // A field that is never filled has its own sentence (lib/schema.ts).
  const rare = !f.empty && f.filled && f.filled[0] / f.filled[1] < RARE;
  const [usual, most] = f.lists ?? [0, 0];
  const n = (x: number) => x.toLocaleString("en-US");
  const said = [
    rare && f.filled ? `On ${share(...f.filled)} of ${endpoint.replace(/_/g, " ")}` : "",
    // Long on most rows, or on one row enough to fill an answer.
    usual >= 10 || most >= 100 ? (usual === most ? n(usual) : `Often ${n(usual)}, up to ${n(most)}`) : "",
  ].filter(Boolean);
  return said.length ? said.join(" · ") : null;
}
