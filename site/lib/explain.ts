// What a number or a text of an answer means when IGDB's own words for it
// need a table or a sum: a country's code, a playtime in seconds, an image
// address with no protocol. Each line ends on the igdb-kit call that gives
// it. Loaded with the first answer, not with the page.
import { countryName } from "../../packages/igdb-kit/src/game/display.ts";
import { formatPlaytime } from "../../packages/igdb-kit/src/game/playtime.ts";

export type Note = { title: string; code: string };

const month = new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" });

export function explain(endpoint: string | undefined, field: string, v: unknown): Note | null {
  if (field === "country" && typeof v === "number") {
    const name = countryName(v, "en");
    return name ? { title: name, code: `countryName(${v}, "en")` } : null;
  }
  if (["hastily", "normally", "completely"].includes(field) && typeof v === "number") {
    const time = formatPlaytime(v, { locale: "en" });
    return time ? { title: time, code: `formatPlaytime(${v})` } : null;
  }
  if (field === "m" && typeof v === "number" && v >= 1 && v <= 12)
    return { title: month.format(Date.UTC(2024, v - 1, 1)), code: "" };
  if (field === "video_id" && typeof v === "string")
    return { title: `youtube.com/watch?v=${v}`, code: "videoLinks(game)" };
  if (field === "url" && typeof v === "string" && v.startsWith("//images."))
    return {
      title: "A small thumbnail, with no https: in front",
      code: `imageUrl(${endpoint === "covers" ? "cover" : "image"}.image_id, "${endpoint === "covers" ? "cover_big" : "1080p"}")`,
    };
  // A plain number for IGDB: no field is reached through it, unlike "game".
  if (field === "game_id" && typeof v === "number")
    return {
      title: "A game's id, which IGDB does not link to its fields",
      code: `igdb.games.findById(${v})`,
    };
  return null;
}
