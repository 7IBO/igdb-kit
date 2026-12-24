// What IGDB's one line does not say of the fields people mix up or read
// wrong: said after it, never in its place (a wrong line is corrected in
// igdb-kit's codegen). Each was read on IGDB's own rows, in December 2026.

import { singular } from "./singular";

type Advice = {
  say: string;
  /** The field to take in its place, offered beside it. */
  use?: string;
};

const PERIOD = "A month alone is its first day, a quarter or a year its last";

export const ADVICE: Record<string, Advice> = {
  "platforms.platform_family": {
    say: "Set on 84 of 220 platforms: PC and Mac have none, and Linux holds Android and Google Stadia.",
  },
  "games.franchise": {
    say: "Rarely set, and always in franchises too.",
    use: "franchises",
  },
  "games.franchises": { say: "Mario Kart 8 has nine. Its series is in collections." },
  "games.collections": { say: "The series: Mario Kart, for Mario Kart 8." },
  "games.parent_game": { say: "Of a port or a remake too, the original. An edition has version_parent." },
  "games.version_parent": { say: "A DLC or a remake has parent_game." },
  "games.bundles": { say: "To list the games of a bundle, filter games on bundles." },
  "games.dlcs": { say: "Other add-ons are in expansions." },
  "games.expansions": { say: "Other add-ons are in dlcs." },
  "games.expanded_games": { say: "Fuller versions, as Mario Kart 8 Deluxe." },
  "games.game_status": { say: "Empty on most released games." },
  "games.rating": { say: "Out of 100. Critics: aggregated_rating. Both: total_rating." },
  "games.aggregated_rating": { say: "Out of 100. IGDB's users: rating. Both: total_rating." },
  "games.total_rating": { say: "Out of 100." },
  "games.tags": { say: "genres, themes and keywords are easier to read." },
  "games.first_release_date": { say: `${PERIOD}.` },
  "release_dates.date": { say: `${PERIOD}: date_format says which.` },
  "platform_version_release_dates.date": { say: `${PERIOD}: date_format says which.` },
  "release_dates.human": { say: 'Ready to show, in English: "Dec 10, 2020", "Q3 2026", "TBD".' },
  "external_games.uid": { say: 'A text even when it is a number: "1091500" on Steam.' },
  "events.time_zone": { say: 'Such as "PST", "EST" or "JST".' },
  "game_videos.video_id": { say: "Its page: https://www.youtube.com/watch?v={video_id}" },
  "game_versions.games": { say: "The editions, the base game included." },
};

/** A field in words: IGDB's line, then what it leaves out. Few of IGDB's lines have a full stop. */
export const told = (...lines: (string | null | undefined | false)[]) =>
  lines
    .flatMap((t) => (t ? [t.trim()] : []))
    .map((t) => (/[.!?:]$|https:\S+$/.test(t) ? t : `${t}.`))
    .join(" ");

/** What part of a table's rows IGDB fills a field on, as people say it. */
export function share(filled: number, rows: number): string {
  if (!filled || !rows) return "0%";
  const p = (100 * filled) / rows;
  if (p < 0.1) return "less than 0.1%";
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
  const row = singular(endpoint).replace(/_/g, " ");
  // A field that is never filled has its own sentence (lib/schema.ts).
  const rare = !f.empty && f.filled && f.filled[0] / f.filled[1] < RARE;
  const [usual, most] = f.lists ?? [0, 0];
  const n = (x: number) => x.toLocaleString("en-US");
  const said = [
    rare && f.filled ? `Filled on ${share(...f.filled)} of ${endpoint.replace(/_/g, " ")}` : "",
    // Long on most rows, or on one row enough to fill an answer.
    usual >= 10 || most >= 100
      ? usual === most
        ? `Up to ${n(most)} per ${row}`
        : `Often ${n(usual)} per ${row}, up to ${n(most)}`
      : "",
  ].filter(Boolean);
  return said.length ? told(...said) : null;
}
