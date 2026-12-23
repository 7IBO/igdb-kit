// What a number or a text of an answer means when IGDB's own words for it
// need a table or a sum: a country's code, a playtime in seconds, an image
// address with no protocol. Each note says it, then the igdb-kit call that
// gives it. Loaded with the first answer, not with the page.
import { countryName } from "../../packages/igdb-kit/src/game/display.ts";
import { formatPlaytime } from "../../packages/igdb-kit/src/game/playtime.ts";
import { IMAGES, imageCode } from "./images";
import { inCode } from "./singular";

export type Note = {
  title: string;
  /** What the call changes, when the value read is not what it gives. */
  text?: string;
  /** The call, and the entry of igdb-kit it is imported from. */
  code?: [from: string, code: string];
};

const KIT = "igdb-kit";
const GAME = "igdb-kit/game";

/**
 * Fields IGDB still sends for `*` and has replaced: none is in its proto, so
 * igdb-kit types none. The only five of its 88 open tables (23/12).
 */
const RETIRED: Record<string, string> = {
  "external_games.category": "external_game_source",
  "external_games.media": "game_release_format",
  "games.status": "game_status",
  "popularity_primitives.popularity_source": "external_popularity_source",
  "popularity_types.popularity_source": "external_popularity_source",
};

const month = new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" });

export function explain(endpoint: string | undefined, field: string, v: unknown): Note | null {
  const now = RETIRED[`${endpoint}.${field}`];
  if (now)
    return {
      title: "Deprecated by IGDB",
      text: `${now} takes its place.`,
      code: [KIT, `.select("${now}")`],
    };
  if (field === "country" && typeof v === "number") {
    const name = countryName(v, "en");
    return name ? { title: name, code: [GAME, `countryName(${inCode(endpoint, field)}, "en")`] } : null;
  }
  if (["hastily", "normally", "completely"].includes(field) && typeof v === "number") {
    const time = formatPlaytime(v, { locale: "en" });
    return time ? { title: time, code: [GAME, `formatPlaytime(${inCode(endpoint, field)})`] } : null;
  }
  if (field === "m" && typeof v === "number" && v >= 1 && v <= 12)
    return { title: month.format(Date.UTC(2024, v - 1, 1)) };
  if (field === "video_id" && typeof v === "string")
    return { title: `youtube.com/watch?v=${v}`, code: [GAME, "videoLinks(game)"] };
  // "What does imageUrl() add?" (23/12): IGDB's address is of one size and
  // no browser opens it as it is, so both are said, then what the call gives.
  if (field === "url" && typeof v === "string" && v.startsWith("//images.")) {
    const of = IMAGES[endpoint ?? ""] ?? { size: "1080p", px: [1920, 1080], as: "image" };
    return {
      title: "90 × 90 px, without https:",
      text: "imageUrl() writes the whole address, at any size up to 1080p.",
      code: [KIT, imageCode(`${of.as}.url`, of)],
    };
  }
  // A plain number for IGDB: no field is reached through it, unlike "game".
  if (field === "game_id" && typeof v === "number")
    return {
      title: "A game's id",
      code: [KIT, `igdb.games.findById(${v})`],
    };
  return null;
}
