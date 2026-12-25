// The functions that read a row, as they are written without igdb-kit
// (lib/by-hand.ts): what IGDB leaves to its reader, where a few lines do it.
// biome-ignore-all lint/suspicious/noTemplateCurlyInString: the code shown fills its own strings
import { type ByHand, one, WORDS, word } from "./hand-code";

/** What both read of the row is the same: the row itself has other fields. */
const read: ByHand["same"] = (kit, hand) => [kit.value, hand.value];
/** The request for one game, then the lines that read it. */
const game = (fields: string, id: number, after: string): ByHand => ({
  code: one("games", `fields ${fields}; where id = ${id};`, { after: after.trim() }),
  same: read,
});
const times = (after: string): ByHand => ({
  code: one("game_time_to_beats", "fields hastily, normally, completely, count; where game_id = 1942;", {
    after: after.trim(),
  }),
  same: read,
});
/** In the order of their names: igdb-kit has each language where the game first names it. */
const inOrder = (names: string[]) => [...names].sort();

export const ROWS: Record<string, ByHand> = {
  "fn-companies": game(
    "involved_companies.company.name, involved_companies.developer",
    1942,
    `
type Involved = { company?: { name: string }; developer?: boolean };
const [game] = (await res.json()) as { involved_companies?: Involved[] }[];
// A company can have two rows on one game.
const developers = new Set<string>();
for (const { company, developer } of game?.involved_companies ?? [])
  if (company && developer) developers.add(company.name);
[...developers];`,
  ),
  "fn-externalId": game(
    "external_games.external_game_source, external_games.uid",
    1942,
    `
type StoreId = { external_game_source?: number; uid?: string };
const [game] = (await res.json()) as { external_games?: StoreId[] }[];
game?.external_games?.find((id) => id.external_game_source === 1)?.uid; // 1: Steam`,
  ),
  "fn-relatedGames": game(
    "expanded_games.name",
    1020,
    `
type Game = { id: number; name: string };
const [game] = (await res.json()) as { expanded_games?: Game[] }[];
game?.expanded_games ?? [];`,
  ),
  "fn-parentGame": {
    ...game(
      "game_type.type, parent_game.name, version_parent.name, version_title",
      240009,
      `
type Game = { id: number; name: string };
type Row = {
  game_type?: { type: string };
  parent_game?: Game;
  version_parent?: Game;
  version_title?: string;
};
const [dlc] = (await res.json()) as Row[];
// An edition can have both.
const edition = dlc?.version_parent && {
  relation: "Edition",
  game: dlc.version_parent,
  title: dlc.version_title ?? null,
};
const parent = dlc?.parent_game && {
  relation: dlc.game_type?.type,
  game: dlc.parent_game,
  title: null,
};
edition ?? parent ?? null;`,
    ),
    note: WORDS,
    same: (kit, { value }) => [kit.value, { ...value, relation: word(value.relation) }],
  },
  "fn-gameKind": {
    ...game(
      "name, game_type.type, version_parent",
      119402,
      `
type Row = { game_type?: { type: string }; version_parent?: number };
const [game] = (await res.json()) as Row[];
// IGDB has some editions as bundles.
game?.version_parent ? "Edition" : game?.game_type?.type;`,
    ),
    note: WORDS,
    same: (kit, { value }) => [kit.value, word(value)],
  },
  "fn-franchisesOf": game(
    "franchise.name, franchises.name",
    1942,
    `
type Franchise = { id: number; name: string };
type Row = { franchise?: Franchise; franchises?: Franchise[] };
const [game] = (await res.json()) as Row[];
const all = game?.franchises ?? [];
// IGDB rarely says which one is the main one.
const main = game?.franchise ?? (all.length === 1 ? all[0] : undefined);
const others = all.filter(({ id }) => id !== main?.id);
({ main: main ?? null, others });`,
  ),
  "fn-ratingOf": game(
    "aggregated_rating, aggregated_rating_count, rating, rating_count",
    1942,
    `
type Row = {
  aggregated_rating?: number;
  aggregated_rating_count?: number;
  rating?: number;
  rating_count?: number;
};
const [game] = (await res.json()) as Row[];
const critics = {
  value: game?.aggregated_rating,
  count: game?.aggregated_rating_count ?? 0,
  source: "critics",
};
const users = {
  value: game?.rating,
  count: game?.rating_count ?? 0,
  source: "users",
};
critics.count >= 3 ? critics : users.count >= 20 ? users : null;`,
  ),
  "fn-playtimes": times(`
type Times = {
  hastily?: number;
  normally?: number;
  completely?: number;
  count?: number;
};
const [row] = (await res.json()) as Times[];
const { hastily = null, normally = null, completely = null, count = null } = row ?? {};
// A row can have no time at all.
const known = hastily ?? normally ?? completely;
known ? { hastily, normally, completely, count } : null;`),
  "fn-timeToBeat": times(`
type Times = { hastily?: number; normally?: number; completely?: number };
const [row] = (await res.json()) as Times[];
const seconds = row?.normally ?? row?.hastily ?? row?.completely ?? 0;
const minutes = Math.max(1, Math.round(seconds / 60));
const hours = seconds / 3600;
// Half an hour counts under ten hours.
const rounded = hours < 10 ? Math.round(hours * 2) / 2 : Math.round(hours);
const shown = rounded.toLocaleString("en-US");
const played = minutes < 60 ? \`\${minutes} min\` : \`\${shown} hr\`;
seconds ? played : null;`),
  "fn-videoLinks": game(
    "videos.video_id, videos.name",
    119133,
    `
type Video = { video_id: string; name?: string };
const [game] = (await res.json()) as { videos?: Video[] }[];
// What a video shows is in its name alone: "Launch Trailer", "Teaser Trailer".
const trailer = game?.videos?.find(
  ({ name = "" }) => /trailer/i.test(name) && !/teaser/i.test(name),
);
trailer && \`https://www.youtube.com/embed/\${trailer.video_id}\`;`,
  ),
  "fn-artworkType": game(
    "artworks.image_type, artworks.artwork_type",
    1942,
    `
type Artwork = { id: number; image_type?: number; artwork_type?: number };
const [game] = (await res.json()) as { artworks?: Artwork[] }[];
// Two artworks in five have only the older of the two fields.
const keyArt = game?.artworks?.filter(
  (artwork) => (artwork.image_type ?? artwork.artwork_type) === 2,
);`,
  ),
  "fn-languages": {
    ...game(
      "language_supports.language.native_name, language_supports.language_support_type",
      1942,
      `
type Support = {
  language?: { native_name: string };
  language_support_type?: number;
};
const [game] = (await res.json()) as { language_supports?: Support[] }[];
const audio = (game?.language_supports ?? [])
  .filter((support) => support.language_support_type === 1) // 1: audio
  .flatMap(({ language }) => language?.native_name ?? []);
audio;`,
    ),
    same: (kit, hand) => [inOrder(kit.value), inOrder(hand.value)],
  },
  "fn-alternativeTitles": game(
    "alternative_names.name, alternative_names.comment",
    1020,
    `
type Title = { name: string; comment?: string };
const [game] = (await res.json()) as { alternative_names?: Title[] }[];
// What a name is stands in its comment, as its author wrote it.
const abbreviations = (game?.alternative_names ?? []).filter(({ comment = "" }) =>
  /^(acronym|abbreviat|short)/i.test(comment),
);
abbreviations.map((title) => title.name);`,
  ),
  "fn-localization": game(
    "game_localizations.name, game_localizations.region",
    1025,
    `
type Localization = { name?: string; region?: number };
const [game] = (await res.json()) as { game_localizations?: Localization[] }[];
game?.game_localizations?.find(({ region }) => region === 3)?.name; // 3: Japan`,
  ),
  "fn-localizedCover": game(
    "cover.image_id, game_localizations.region, game_localizations.cover.image_id",
    1942,
    `
type Cover = { image_id: string };
type Localization = { region?: number; cover?: Cover };
type Row = { cover?: Cover; game_localizations?: Localization[] };
const [game] = (await res.json()) as Row[];
const japan = game?.game_localizations?.find(({ region }) => region === 3);
const cover = japan?.cover ?? game?.cover;
cover && \`https://images.igdb.com/igdb/image/upload/t_cover_big/\${cover.image_id}.jpg\`;`,
  ),
};
