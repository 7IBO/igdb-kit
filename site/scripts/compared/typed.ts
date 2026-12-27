/**
 * What someone types to find a game, by its id: small letters, no sign, and the
 * short name that people give it. Those of the twenty games with the most
 * ratings on IGDB, and of the next ones, which can join them.
 */
export const TYPED: Record<number, string> = {
  1020: "gta 5",
  1942: "witcher 3",
  72: "portal 2",
  472: "skyrim",
  732: "gta san andreas",
  71: "portal",
  25076: "red dead 2",
  19560: "god of war",
  1009: "last of us",
  233: "half life 2",
  127: "assassins creed 2",
  20: "bioshock",
  733: "gta vice city",
  7346: "breath of the wild",
  231: "half life",
  74: "mass effect 2",
  501: "arkham city",
  7331: "uncharted 4",
  538: "bioshock infinite",
  500: "arkham asylum",
  434: "red dead redemption",
  73: "mass effect",
  11156: "horizon zero dawn",
};

/** The texts that a search box sees while one is typed, from the third letter. A space that ends one says nothing. */
export const stepsOf = (typed: string) => [
  ...new Set(Array.from({ length: typed.length - 2 }, (_, i) => typed.slice(0, i + 3).trimEnd())),
];

/** The one whose steps the page draws. */
export const DRAWN = "portal";

/** What one way reads and another does not: the page names them, and they count in no figure. */
export const APART = ["pokemon epee", "craft", "zelda botw"];

/** A name as it is typed whole: small letters, without its accents nor its signs. */
export const plainly = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[\u0300-\u036f'’]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** What a search box lists: the kinds of games that `searchAll()` keeps, and no edition of another game. */
export const GAMES = "version_parent = null & game_type = (0,2,4,8,9,10,11)";

/**
 * What most would write first, by its name in the table: IGDB's own search, on
 * the same games. It runs like the codes of the page, and ranks its rows as they do.
 */
export const OWN = {
  name: "IGDB's search",
  code: String.raw`
async function search(typed) {
  if (!typed.trim()) return [];
  const res = await fetch("https://api.igdb.com/v4/games", {
    method: "POST",
    headers: {
      "Client-ID": process.env.TWITCH_CLIENT_ID,
      Authorization: "Bearer " + process.env.IGDB_TOKEN,
    },
    body: "search " + JSON.stringify(typed.trim()) + "; fields name, total_rating_count, cover.image_id; " +
      "where ${GAMES}; limit 500;",
  });
  const plain = (name = "") =>
    name.normalize("NFD").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const asked = plain(typed);
  const rank = ({ name, total_rating_count: known = 0 }) =>
    (known + 1) * (plain(name) === asked ? 50 : plain(name).includes(asked) ? 2 : 1);
  return (await res.json()).sort((a, b) => rank(b) - rank(a)).slice(0, 8);
}`,
};
