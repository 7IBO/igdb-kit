# The IGDB API (v4)

Any programming language can call IGDB: send an HTTP request whose body is a short text, get JSON back. This page goes from the key to the errors, for Python, PHP, Go or a shell. In TypeScript, igdb-kit does all of this for you: [the two side by side](docs/compared.md).

## Get a key

IGDB belongs to Twitch, so its key is a Twitch application.

1. [Sign up on Twitch](https://www.twitch.tv/signup) and turn on two-factor authentication.
2. [Register an application](https://dev.twitch.tv/console/apps/create): any name, `http://localhost` as the redirect URL, which IGDB does not use, and the client type **Confidential**.
3. Open it and press **New Secret**. You now have a client id and a client secret. The secret stays on your server.

## Get a token

The key gives a token, which every request carries:

```sh
curl https://id.twitch.tv/oauth2/token \
  -d client_id=$TWITCH_CLIENT_ID \
  -d client_secret=$TWITCH_CLIENT_SECRET \
  -d grant_type=client_credentials
```

```json
{ "access_token": "access12345token", "expires_in": 5316180, "token_type": "bearer" }
```

It lasts about two months: `expires_in` is in seconds. Keep it, and ask for another one when it runs out or when IGDB answers 401. The code without igdb-kit in these docs reads it from `IGDB_TOKEN`. A user's token from a Twitch sign-in does not work here.

## Send a request

A POST to `https://api.igdb.com/v4/` followed by an endpoint, with two headers and the query as its body:

```sh
curl https://api.igdb.com/v4/games \
  -H "Client-ID: $TWITCH_CLIENT_ID" \
  -H "Authorization: Bearer $IGDB_TOKEN" \
  -d 'fields name, rating, cover.image_id; where rating_count > 500; sort rating desc; limit 2;'
```

```json
[
  {
    "id": 22439,
    "name": "The Witcher 3: Wild Hunt - Game of the Year Edition",
    "rating": 97.6472740879546,
    "cover": { "id": 89392, "image_id": "co1wz4" }
  },
  {
    "id": 119171,
    "name": "Baldur's Gate III",
    "rating": 95.43567800684046,
    "cover": { "id": 289025, "image_id": "co670h" }
  }
]
```

The same in Python, from the key to the names (`pip install requests`):

```python
import os
import requests

client_id = os.environ["TWITCH_CLIENT_ID"]
token = requests.post(
    "https://id.twitch.tv/oauth2/token",
    data={
        "client_id": client_id,
        "client_secret": os.environ["TWITCH_CLIENT_SECRET"],
        "grant_type": "client_credentials",
    },
).json()["access_token"]


def igdb(endpoint, query):
    answer = requests.post(
        f"https://api.igdb.com/v4/{endpoint}",
        headers={"Client-ID": client_id, "Authorization": f"Bearer {token}"},
        data=query.encode(),
    )
    answer.raise_for_status()
    return answer.json()


for game in igdb("games", 'search "zelda"; fields name, first_release_date; limit 5;'):
    print(game["name"])
```

In Postman, the query goes in Body, raw, Text. Ten rows with nothing but an `id` mean that the body did not arrive.

## Write a query

IGDB calls this language Apicalypse. The best-rated games on PS4 or PS5:

```apicalypse
fields name, rating, cover.image_id;
where platforms = (48,167) & rating_count > 500;
sort rating desc;
limit 10;
```

Line by line: the name, the rating and the cover of each game, among those on PS4 (48) or PS5 (167) with more than 500 ratings, the best rated first, ten of them. Fields and ids are in the lists at the end.

Every part ends with a `;`, the last one too, and they come in any order. Keywords are in lower case, and a comment is a syntax error. The endpoint is not in the text but in the address: `POST https://api.igdb.com/v4/games`. [The whole request](#send-a-request) also carries your client id and a token.

### Parts

| Apicalypse | What it says |
|---|---|
| `fields name, cover.image_id;` | What to read: a dot follows a relation, `*` takes every field. With no `fields`, a row holds its id alone |
| `exclude summary;` | What to leave out of `fields *` |
| `where rating > 80;` | Which rows to keep |
| `search "zelda";` | Rows found by words, best match first. Never with `sort` |
| `sort rating desc;` | In what order, `asc` or `desc`, by one field |
| `limit 50;` | How many rows: 10 without it, 500 at most |
| `offset 100;` | How many rows to skip |

`search` works on `games`, `characters`, `collections`, `platforms` and `themes`. It finds words, not parts of them: `"zeld"` finds nothing. On `companies` it always gives an empty list, with no error: write `where name ~ "nintendo"*;` there.

Some examples on the web shorten the keywords to `f`, `x`, `w`, `s` for `sort`, `l` and `o`: IGDB reads both.

### Filters

What goes after `where`, here to choose games:

| Apicalypse | Kept when |
|---|---|
| `game_type = 0` | its type is 0, a main game |
| `game_type = (0,8,9)` | its type is one of the three |
| `rating >= 80` | its rating is 80 or more. `>`, `<` and `<=` work too |
| `first_release_date >= 1767225600` | it came out in 2026 or later |
| `platforms = (48,167)` | it is on 48, on 167 or on both |
| `platforms = [48,167]` | it is on 48 and on 167 |
| `platforms = {48,167}` | it is on 48 and 167, and on nothing else |
| `platforms = 48` | it is on 48 alone. For every game on 48, write `(48)` |
| `platforms != (48,167)` | it is on neither, or has no platform |
| `name = "Portal"` | its name is Portal, capitals included. With `~`, whatever the capitals |
| `name ~ "zelda"*` | its name starts with zelda, whatever the capitals |
| `name ~ *"zelda"` | its name ends with zelda, whatever the capitals |
| `name ~ *"zelda"*` | its name contains zelda, whatever the capitals |
| `cover = null` | it has no cover |
| `cover != null` | it has a cover |
| `genres.name = "Shooter"` | one of its genres has this name. A dot follows a relation |
| `rating > 80 & hypes > 10` | both conditions are true |
| `rating > 80 \| hypes > 10` | at least one of the two is true |

- `&` is read before `|`, and parentheses group conditions.
- `!=` with a value also keeps the rows where the field is empty. Beside a `search` it can drop them: write `(rating = null | rating != 80)` there.
- After a dot, `!=` looks for one that differs: `genres.name != "Shooter"` keeps a shooter that has a second genre. To leave shooters out, write `genres != (5)`.
- Never write `.id` after a relation: IGDB ignores `genres.id = (5)`, with no error, and gives every game. Write `genres = (5)`.
- A text goes between double quotes, a number, `true` and `false` without them.
- In a text after `~`, `_` stands for any one character and `%` for any number of them. Accents count: `name ~ "pok_mon"*` finds Pokemon and Pokémon.
- Numbers are whole: IGDB refuses `rating > 80.5`.
- A date is in Unix seconds, counted from 1 January 1970 in UTC: 1767225600 is 1 January 2026.

## Common queries

| To get | Endpoint | Query |
|---|---|---|
| A game by its name, without its DLCs and mods | `games` | `search "zelda"; fields name; where game_type = (0,8,9) & version_parent = null; limit 10;` |
| A game by its Steam id | `external_games` | `fields game.name; where external_game_source = 1 & uid = "292030";` |
| What a game page shows | `games` | `fields name, summary, cover.image_id, genres.name, platforms.name, involved_companies.developer, involved_companies.company.name; where id = 1942;` |
| The PS5 games of January 2027 | `release_dates` | `fields date, game.name; where platform = 167 & date_format = 0 & date >= 1798761600 & date < 1801440000; sort date asc; limit 500;` |
| What people play now | `popularity_primitives` | `fields game_id, value; where popularity_type = 3; sort value desc; limit 10;` |
| The games a studio made | `games` | `fields name; where involved_companies.company = 908 & involved_companies.developer = true; limit 500;` |
| The trailers of a game | `games` | `fields videos.name, videos.video_id; where id = 1942;` |
| Its age ratings | `games` | `fields age_ratings.organization.name, age_ratings.rating_category.rating; where id = 1942;` |

- `date_format = 0` keeps the dates known to the day: the others are a month, a quarter or a year.
- `popularity_primitives` gives ids. Ask `games` for the names with `where id = (17269,1020);`.
- The id of a studio comes from `companies`, with `where name ~ "cd projekt red";`.
- A trailer is at `https://www.youtube.com/watch?v=` followed by its `video_id`.

## Fields people mix up

| To get | Read | Because |
|---|---|---|
| The series of a game | `collections` | `franchises` holds every brand in it: nine for Mario Kart 8 |
| The players' score | `rating` | `aggregated_rating` is the critics', `total_rating` both |
| The game a DLC or a remake comes from | `parent_game` | An edition has `version_parent` instead |
| The games of a bundle | `games`, with `where bundles = (22439);` | `bundles` lists the bundles a game is in |
| The title in Japan, Korea or Europe | `game_localizations` | `alternative_names` has the other languages, and says which in `comment` |
| The id of a game on a store | `external_games.uid` | `id` is IGDB's own |
| How long a game takes | `game_time_to_beats` | In seconds: 258675 is 72 hours |
| The country of a company | `companies.country` | An ISO 3166-1 number: 616 is Poland |

## Read the answer

- A field with no value is missing from the row.
- A relation, a field that leads to other rows, gives their ids until you ask for one of their fields: `genres` gives `[12, 31]`, `genres.name` gives the names too.
- Ask for a relation in one way per request. When one query of a multiquery reads `platforms.name`, a later one that asks for the `platforms` of the same game gets `[{ "id": 6 }]` instead of `[6]`, and loses the ids of deleted rows.
- The number of rows that match is in the `x-count` header. For the number alone, send the `where` to `/games/count`.
- Past 500 rows, sort by id and ask for `where id > 1942;`, with the last id you got.
- A `search` cannot be sorted: read its pages with `offset`, until one is empty. Some hold fewer rows than their `limit` before the last.
- `/multiquery` answers up to ten queries in one request, each with a name: `query games "witcher" { fields name; where id = 1942; }; query games/count "ps5" { where platforms = (167); };`. A `search` in one of them empties the whole answer.

## Show an image

Build the address from the `image_id`: `https://images.igdb.com/igdb/image/upload/t_cover_big/co1wz4.jpg`. The `url` field leads to a 90 pixel thumbnail.

| Size | What you get |
|---|---|
| `t_cover_small` | The whole image, 90 x 128 pixels at most |
| `t_cover_big` | The whole image, 264 x 374 at most: 264 x 352 for a cover of the usual shape |
| `t_720p`, `t_1080p` | The whole image, 1280 x 720 or 1920 x 1080 at most: 540 x 720 for a cover |
| `t_screenshot_med`, `t_screenshot_big` | The image cut to 555 x 312, or 940 x 529 |
| `t_thumb` | The image cut to a square of 90 x 90 |

Add `_2x` to any size for twice the pixels: `t_cover_big_2x`. `.webp` and `.png` work in place of `.jpg`.

## Limits and errors

4 requests a second, and 8 open at once.

| Answer | Why | What to do |
|---|---|---|
| 400 | The query cannot be read, or a number is too large, such as a date in milliseconds | `cause` says where |
| 401 | The token or the client id is wrong, missing or out of date | Ask for a new token |
| 403 | `limit` is above 500, or the endpoint is closed to free keys: the three of content safety ratings | Read 500 rows at a time, and leave those three out |
| 403, with no `cause` | A firewall takes a text of the query for an attack: `<svg>`, `onclick=`, `../` | Leave that text out. If `limit 1;` alone gets it too, the token or the client id is refused |
| 406 | `search` and `sort` together | Keep one |
| 413 | The answer is larger than 10 MB | Ask for fewer rows, or fewer fields |
| 429 | Too many requests | Wait a second, then send it again |
| 500 | A text in a list of numbers, `platforms = ("167")`, a list on a decimal field, a number above 2147483647 in `tags`, or IGDB is down | Send `limit 1;` alone: if a row comes, the query is most likely wrong |
| 408, 504 | IGDB worked on it for more than 27 seconds | Filter on an id rather than on a name two dots away |
| `[]` | Nothing matches, often because of a replaced field | See below |
| A CORS error | IGDB does not answer browsers | Call it from your server |

## Replaced fields

IGDB gave new names to these fields. It still accepts the old ones and mostly matches nothing with them, with no error.

| Endpoint | Fields |
|---|---|
| `age_ratings` | `category` is now `organization`, `content_descriptions` is now `rating_content_descriptions`, `rating` is now `rating_category` |
| `characters` | `gender` is now `character_gender`, `species` is now `character_species` |
| `companies` | `change_date_category` is now `change_date_format`, `start_date_category` is now `start_date_format` |
| `company_websites` | `category` is now `type` |
| `external_games` | `category` is now `external_game_source`, `media` is now `game_release_format` |
| `games` | `category` is now `game_type`, `collection` is now `collections`, `follows` is gone, `status` is now `game_status` |
| `platform_version_release_dates` | `category` is now `date_format`, `region` is now `release_region` |
| `platform_websites` | `category` is now `type` |
| `platforms` | `category` is now `platform_type` |
| `popularity_primitives` | `popularity_source` is now `external_popularity_source` |
| `popularity_types` | `popularity_source` is now `external_popularity_source` |
| `release_dates` | `category` is now `date_format`, `region` is now `release_region` |
| `websites` | `category` is now `type` |

## Terms

The API is free. For a commercial project, ask partner@igdb.com for a partnership first, and tell your users that the data comes from IGDB.com. You may store the data: [IGDB prefers it](https://api-docs.igdb.com/#business-related-faq). Your key falls under the [Twitch Developer Services Agreement](https://legal.twitch.com/legal/developer-agreement/).

## Every endpoint and its fields

`→ games` is the id of a row of `games`, and `→ games[]` a list of them. A type followed by `[]` is a list. A timestamp is in Unix seconds. Every row also has an `id`, a `checksum` and two dates, `created_at` and `updated_at`. No checksum on: `popularity_primitives`, `search`. No dates on: `age_rating_content_descriptions`, `age_ratings`, `alternative_names`, `artworks`, `character_mug_shots`, `company_logos`, `company_websites`, `covers`, `executables`, `game_engine_logos`, `game_version_feature_values`, `game_version_features`, `game_videos`, `logos`, `multiplayer_modes`, `platform_families`, `platform_logos`, `platform_version_companies`, `platform_versions`, `platform_websites`, `screenshots`, `search`, `websites`.

- age_rating_categories: rating string, organization → age_rating_organizations
- age_rating_content_description_types: slug string, name string
- age_rating_content_descriptions: category integer (deprecated), description string
- age_rating_content_descriptions_v2: description string, organization → age_rating_organizations, description_type → age_rating_content_description_types
- age_rating_organizations: name string
- age_ratings: synopsis string, organization → age_rating_organizations, rating_category → age_rating_categories, rating_content_descriptions → age_rating_content_descriptions_v2[]
- alternative_names: comment string, game → games, name string
- artwork_types: slug string, name string
- artworks: alpha_channel boolean, animated boolean, game → games, height integer, image_id string, url string, width integer, artwork_type → artwork_types (deprecated), image_type → image_types
- award_categories: award_ceremony → award_ceremonies, award_category_type → award_category_types, award_category_icon → award_category_icons, name string, voting_type integer, award_entries → award_entries[]
- award_category_icons: award_category → award_categories, alpha_channel boolean, animated boolean, height integer, image_id string, url string, width integer
- award_category_type_icons: award_category_type → award_category_types, alpha_channel boolean, animated boolean, height integer, image_id string, url string, width integer
- award_category_types: name string, slug string, award_category_type_icon → award_category_type_icons, award_categories → award_categories[]
- award_ceremonies: event → events, award_series → award_series, award_categories → award_categories[]
- award_entries: award_category → award_categories, game → games, winner boolean
- award_series: name string, description string, slug string, award_ceremonies → award_ceremonies[]
- character_genders: name string
- character_mug_shots: alpha_channel boolean, animated boolean, height integer, image_id string, url string, width integer
- character_species: name string
- characters: akas string[], description string, games → games[], mug_shot → character_mug_shots, name string, slug string, url string, character_gender → character_genders, character_species → character_species
- collection_membership_types: name string, description string, allowed_collection_type → collection_types
- collection_memberships: game → games, collection → collections, type → collection_membership_types
- collection_relation_types: name string, description string, allowed_child_type → collection_types, allowed_parent_type → collection_types
- collection_relations: child_collection → collections, parent_collection → collections, type → collection_relation_types
- collection_types: name string, description string
- collections: games → games[], name string, slug string, url string, type → collection_types, as_parent_relations → collection_relations[], as_child_relations → collection_relations[]
- companies: change_date timestamp, changed_company_id → companies, country integer, description string, developed → games[], logo → company_logos, name string, parent → companies, published → games[], slug string, start_date timestamp, url string, websites → company_websites[], status → company_statuses, start_date_format → date_formats, change_date_format → date_formats, company_size → company_sizes, company_type_histories → company_type_histories[]
- company_logos: alpha_channel boolean, animated boolean, height integer, image_id string, url string, width integer
- company_sizes: name string
- company_statuses: name string
- company_type_histories: company → companies, company_type → company_types, parent_company → companies
- company_types: name string
- company_websites: trusted boolean, url string, type → website_types
- content_safety_rating_dimensions: content_safety_rating → content_safety_ratings, value integer, description string
- content_safety_ratings: name string
- covers: alpha_channel boolean, animated boolean, game → games, height integer, image_id string, url string, width integer, game_localization → game_localizations, image_type → image_types
- date_formats: format string
- entity_types: name string, description string
- event_logos: event → events, alpha_channel boolean, animated boolean, height integer, image_id string, url string, width integer
- event_networks: event → events, url string, network_type → network_types
- events: name string, description string, slug string, event_logo → event_logos, start_time timestamp, time_zone string, end_time timestamp, live_stream_url string, games → games[], videos → game_videos[], event_networks → event_networks[], award_ceremony → award_ceremonies
- executables: game → games, name string, store string, platform → platforms, file_path string
- external_game_sources: name string
- external_games: game → games, name string, uid string, url string, year integer, platform → platforms, countries integer[], external_game_source → external_game_sources, game_release_format → game_release_formats
- franchises: games → games[], name string, slug string, url string
- game_content_safety_ratings: game → games, content_safety_rating_dimension → content_safety_rating_dimensions, content_safety_rating → content_safety_ratings
- game_engine_logos: alpha_channel boolean, animated boolean, height integer, image_id string, url string, width integer
- game_engines: companies → companies[], description string, logo → game_engine_logos, name string, platforms → platforms[], slug string, url string
- game_localizations: name string, cover → covers, game → games, region → regions
- game_modes: name string, slug string, url string
- game_release_formats: format string
- game_statuses: status string
- game_time_to_beats: game_id integer, hastily integer, normally integer, completely integer, count integer
- game_types: type string
- game_version_feature_values: game → games, game_feature → game_version_features, included_feature integer, note string
- game_version_features: category integer, description string, position integer, title string, values → game_version_feature_values[]
- game_versions: features → game_version_features[], game → games, games → games[], url string
- game_videos: game → games, name string, video_id string
- games: age_ratings → age_ratings[], aggregated_rating number, aggregated_rating_count integer, alternative_names → alternative_names[], artworks → artworks[], bundles → games[], cover → covers, dlcs → games[], expansions → games[], external_games → external_games[], first_release_date timestamp, franchise → franchises, franchises → franchises[], game_engines → game_engines[], game_modes → game_modes[], genres → genres[], hypes integer, involved_companies → involved_companies[], keywords → keywords[], multiplayer_modes → multiplayer_modes[], name string, parent_game → games, platforms → platforms[], player_perspectives → player_perspectives[], rating number, rating_count integer, release_dates → release_dates[], screenshots → screenshots[], similar_games → games[], slug string, standalone_expansions → games[], storyline string, summary string, tags integer[], themes → themes[], total_rating number, total_rating_count integer, url string, version_parent → games, version_title string, videos → game_videos[], websites → websites[], remakes → games[], remasters → games[], expanded_games → games[], ports → games[], forks → games[], language_supports → language_supports[], game_localizations → game_localizations[], collections → collections[], game_status → game_statuses, game_type → game_types, executables → executables[], award_entries → award_entries[]
- genres: name string, slug string, url string
- image_types: name string
- involved_companies: company → companies, developer boolean, game → games, porting boolean, publisher boolean, supporting boolean
- keywords: name string, slug string, url string
- language_support_types: name string
- language_supports: game → games, language → languages, language_support_type → language_support_types
- languages: name string, native_name string, locale string
- logos: alpha_channel boolean, animated boolean, game → games, height integer, image_id string, url string, width integer, image_type → image_types
- multiplayer_modes: campaigncoop boolean, dropin boolean, game → games, lancoop boolean, offlinecoop boolean, offlinecoopmax integer, offlinemax integer, onlinecoop boolean, onlinecoopmax integer, onlinemax integer, platform → platforms, splitscreen boolean
- network_types: name string, event_networks → event_networks[]
- platform_families: name string, slug string
- platform_logos: alpha_channel boolean, animated boolean, height integer, image_id string, url string, width integer
- platform_types: name string
- platform_version_companies: comment string, company → companies, developer boolean, manufacturer boolean
- platform_version_release_dates: date timestamp, human string, m integer, y integer, date_format → date_formats, release_region → release_date_regions
- platform_versions: companies → platform_version_companies[], connectivity string, cpu string, graphics string, main_manufacturer → platform_version_companies, media string, memory string, name string, os string, output string, platform_logo → platform_logos, platform_version_release_dates → platform_version_release_dates[], resolutions string, slug string, sound string, storage string, summary string, url string
- platform_websites: trusted boolean, url string, type → website_types
- platforms: abbreviation string, alternative_name string, generation integer, name string, platform_logo → platform_logos, platform_family → platform_families, slug string, summary string, url string, versions → platform_versions[], websites → platform_websites[], platform_type → platform_types
- player_perspectives: name string, slug string, url string
- popularity_primitives: game_id integer, popularity_type → popularity_types, value number, calculated_at timestamp, external_popularity_source → external_game_sources
- popularity_types: name string, external_popularity_source → external_game_sources
- regions: name string, category string, identifier string
- release_date_regions: region string
- release_date_statuses: name string, description string
- release_dates: date timestamp, game → games, human string, m integer, platform → platforms, y integer, status → release_date_statuses, date_format → date_formats, release_region → release_date_regions
- report_types: name string
- reports: source_item_id integer, target_item_id integer, report_type → report_types, entity_type → entity_types
- screenshots: alpha_channel boolean, animated boolean, game → games, height integer, image_id string, url string, width integer
- search: alternative_name string, character → characters, collection → collections, game → games, name string, platform → platforms, published_at timestamp, theme → themes
- themes: name string, slug string, url string
- website_types: type string
- websites: game → games, trusted boolean, url string, type → website_types

IGDB lists these fields too and fills them on no row: `age_ratings.rating_cover_url`, `award_category_types.description`, `characters.country_name`, `multiplayer_modes.splitscreenonline`, `platform_version_release_dates.platform_version` (read `platform_versions.platform_version_release_dates`), `popularity_primitives.checksum`, `release_dates.d` (read `date`), `search.checksum`, `search.company`, `search.description`.

Most keys do not open `content_safety_ratings`, `content_safety_rating_dimensions`, `game_content_safety_ratings`: IGDB answers 403.

## Fixed values

Endpoints whose rows hardly change, with the ids to write in a filter: `where genres = (31);` keeps the adventure games.

- game_types: 0 Main Game, 1 DLC, 2 Expansion, 3 Bundle, 4 Standalone Expansion, 5 Mod, 6 Episode, 7 Season, 8 Remake, 9 Remaster, 10 Expanded Game, 11 Port, 12 Fork, 13 Pack / Addon, 14 Update
- game_statuses: 0 Released, 2 Alpha, 3 Beta, 4 Early Access, 5 Offline, 6 Cancelled, 7 Rumored, 8 Delisted
- game_release_formats: 1 Digital, 2 Physical
- genres: 2 Point-and-click, 4 Fighting, 5 Shooter, 7 Music, 8 Platform, 9 Puzzle, 10 Racing, 11 Real Time Strategy (RTS), 12 Role-playing (RPG), 13 Simulator, 14 Sport, 15 Strategy, 16 Turn-based strategy (TBS), 24 Tactical, 25 Hack and slash/Beat 'em up, 26 Quiz/Trivia, 30 Pinball, 31 Adventure, 32 Indie, 33 Arcade, 34 Visual Novel, 35 Card & Board Game, 36 MOBA
- themes: 1 Action, 17 Fantasy, 18 Science fiction, 19 Horror, 20 Thriller, 21 Survival, 22 Historical, 23 Stealth, 27 Comedy, 28 Business, 31 Drama, 32 Non-fiction, 33 Sandbox, 34 Educational, 35 Kids, 38 Open world, 39 Warfare, 40 Party, 41 4X (explore, expand, exploit, and exterminate), 42 Erotic, 43 Mystery, 44 Romance
- game_modes: 1 Single player, 2 Multiplayer, 3 Co-operative, 4 Split screen, 5 Massively Multiplayer Online (MMO), 6 Battle Royale
- player_perspectives: 1 First person, 2 Third person, 3 Bird view / Isometric, 4 Side view, 5 Text, 6 Auditory, 7 Virtual Reality
- platforms: 3 Linux, 4 Nintendo 64 (N64), 5 Wii, 6 PC (Microsoft Windows) (PC), 7 PlayStation (PS1), 8 PlayStation 2 (PS2), 9 PlayStation 3 (PS3), 11 Xbox (XBOX), 12 Xbox 360 (X360), 13 DOS, 14 Mac, 15 Commodore C64/128/MAX (C64), 16 Amiga, 18 Nintendo Entertainment System (NES), 19 Super Nintendo Entertainment System (SNES), 20 Nintendo DS (NDS), 21 Nintendo GameCube (NGC), 22 Game Boy Color (GBC), 23 Dreamcast (DC), 24 Game Boy Advance (GBA), 25 Amstrad CPC (ACPC), 26 ZX Spectrum (ZXS), 27 MSX, 29 Sega Mega Drive/Genesis (Genesis/MegaDrive), 30 Sega 32X (Sega32), 32 Sega Saturn (Saturn), 33 Game Boy, 34 Android, 35 Sega Game Gear (Game Gear), 37 Nintendo 3DS (3DS), 38 PlayStation Portable (PSP), 39 iOS, 41 Wii U (WiiU), 42 N-Gage (NGage), 44 Tapwave Zodiac (zod), 46 PlayStation Vita (Vita), 47 Virtual Console (VC), 48 PlayStation 4 (PS4), 49 Xbox One (XONE), 50 3DO Interactive Multiplayer (3DO), 51 Family Computer Disk System (fds), 52 Arcade, 53 MSX2, 55 Legacy Mobile Device (Mobile), 57 WonderSwan, 58 Super Famicom (SFAM), 59 Atari 2600 (Atari2600), 60 Atari 7800 (Atari7800), 61 Atari Lynx (Lynx), 62 Atari Jaguar (Jaguar), 63 Atari ST/STE (Atari-ST), 64 Sega Master System/Mark III (SMS), 65 Atari 8-bit (Atari8bit), 66 Atari 5200 (Atari5200), 67 Intellivision (intellivision), 68 ColecoVision (colecovision), 69 BBC Microcomputer System (bbcmicro), 70 Vectrex (vectrex), 71 Commodore VIC-20 (vic-20), 72 Ouya, 73 BlackBerry OS (blackberry), 74 Windows Phone (Win Phone), 75 Apple II (Apple][), 77 Sharp X1 (x1), 78 Sega CD, 79 Neo Geo MVS (neogeomvs), 80 Neo Geo AES (neogeoaes), 82 Web browser (browser), 84 SG-1000 (sg1000), 85 Donner Model 30 (donner30), 86 TurboGrafx-16/PC Engine (turbografx16), 87 Virtual Boy (virtualboy), 88 Odyssey (odyssey), 89 Microvision (microvision), 90 Commodore PET (cpet), 91 Bally Astrocade (astrocade), 93 Commodore 16 (C16), 94 Commodore Plus/4 (C+4), 95 PDP-1 (pdp1), 96 PDP-10 (pdp10), 97 PDP-8 (pdp-8), 98 DEC GT40 (gt40), 99 Family Computer (famicom), 100 Analogue electronics (analogueelectronics), 101 Ferranti Nimrod Computer (nimrod), 102 EDSAC (edsac), 103 PDP-7 (pdp-7), 104 HP 2100 (hp2100), 105 HP 3000 (hp3000), 106 SDS Sigma 7 (sdssigma7), 107 Call-A-Computer time-shared mainframe computer system (call-a-computer), 108 PDP-11 (pdp11), 109 CDC Cyber 70 (cdccyber70), 110 PLATO (plato), 111 Imlac PDS-1 (imlac-pds1), 112 Microcomputer (microcomputer), 113 OnLive Game System (OnLive), 114 Amiga CD32, 115 Apple IIGS, 116 Acorn Archimedes, 117 Philips CD-i (Philips CDI), 118 FM Towns, 119 Neo Geo Pocket, 120 Neo Geo Pocket Color, 121 Sharp X68000, 122 Nuon, 123 WonderSwan Color, 124 SwanCrystal, 125 PC-8800 Series, 126 TRS-80, 127 Fairchild Channel F, 128 PC Engine SuperGrafx (supergrafx), 129 Texas Instruments TI-99 (ti-99), 130 Nintendo Switch (Switch), 131 Super NES CD-ROM System, 132 Amazon Fire TV (FireTV), 133 Odyssey 2 / Videopac G7000, 134 Acorn Electron, 135 Hyper Neo Geo 64, 136 Neo Geo CD, 137 New Nintendo 3DS (New 3DS), 138 VC 4000, 139 1292 Advanced Programmable Video System, 140 AY-3-8500, 141 AY-3-8610, 142 PC-50X Family, 143 AY-3-8760, 144 AY-3-8710, 145 AY-3-8603, 146 AY-3-8605, 147 AY-3-8606, 148 AY-3-8607, 149 PC-9800 Series, 150 Turbografx-16/PC Engine CD, 151 TRS-80 Color Computer, 152 FM-7, 153 Dragon 32/64, 154 Amstrad PCW (APCW), 155 Tatung Einstein, 156 Thomson MO5, 157 NEC PC-6000 Series, 158 Commodore CDTV, 159 Nintendo DSi, 161 Windows Mixed Reality, 162 Oculus VR, 163 SteamVR (Steam VR), 164 Daydream, 165 PlayStation VR (PSVR), 166 Pokémon mini, 167 PlayStation 5 (PS5), 169 Xbox Series X|S (Series X|S), 170 Google Stadia (Stadia), 236 Exidy Sorcerer, 237 Sol-20, 238 DVD Player, 239 Blu-ray Player, 240 Zeebo, 274 PC-FX, 306 Satellaview, 307 Game & Watch (G&W), 308 Playdia, 309 Evercade, 339 Sega Pico, 372 OOParts, 373 Sinclair ZX81, 374 Sharp MZ-2200, 375 Epoch Cassette Vision, 376 Epoch Super Cassette Vision, 377 Plug & Play, 378 Gamate, 379 Game.com, 380 Casio Loopy, 381 Playdate, 382 Intellivision Amico, 384 Oculus Quest, 385 Oculus Rift, 386 Meta Quest 2, 387 Oculus Go, 388 Gear VR, 389 AirConsole, 390 PlayStation VR2 (PSVR2), 405 Windows Mobile, 406 Sinclair QL, 407 HyperScan, 408 Mega Duck/Cougar Boy, 409 Legacy Computer, 410 Atari Jaguar CD, 411 Handheld Electronic LCD (Handheld), 412 Leapster, 413 Leapster Explorer/LeadPad Explorer, 414 LeapTV, 415 Watara/QuickShot Supervision, 416 64DD, 417 Palm OS, 438 Arduboy, 439 V.Smile, 440 Visual Memory Unit / Visual Memory System, 441 PocketStation, 471 Meta Quest 3, 472 visionOS, 473 Arcadia 2001, 474 Gizmondo, 475 R-Zone, 476 Apple Pippin, 477 Panasonic Jungle, 478 Panasonic M2, 479 Terebikko / See 'n Say Video Phone, 480 Super A'Can, 481 Tomy Tutor / Pyuta / Grandstand Tutor, 482 Sega CD 32X, 486 Digiblast, 487 LaserActive, 504 Uzebox, 505 Elektor TV Games Computer, 506 Amstrad GX4000 (GX4000), 507 Advanced Pico Beena, 508 Nintendo Switch 2 (Switch 2), 509 Polymega, 510 e-Reader / Card-e Reader
- platform_types: 1 Console, 2 Arcade, 3 Platform, 4 Operating_system, 5 Portable_console, 6 Computer
- external_game_sources: 1 Steam, 3 GiantBomb, 5 GOG, 10 Youtube, 11 Microsoft, 13 Apple, 14 Twitch, 15 Android, 20 Amazon, 22 Amazon Luna, 23 Amazon ADG, 26 Epic Games Store, 28 Oculus, 29 Utomik, 30 Itchio, 31 Xbox Marketplace, 32 Kartridge, 36 Playstation Store US, 37 Focus Entertainment, 54 Xbox Game Pass Ultimate Cloud, 55 GameJolt, 121 IGDB
- popularity_types: 1 Visits, 2 Want to Play, 3 Playing, 4 Played, 5 24hr Peak Players, 6 Postitive Reviews, 7 Negative Reviews, 8 Total Reviews, 9 Global Top Sellers, 10 Most Wishlisted Upcoming, 34 24hr Hours Watched
- release_date_regions: 1 europe, 2 north_america, 3 australia, 4 new_zealand, 5 japan, 6 china, 7 asia, 8 worldwide, 9 korea, 10 brazil
- date_formats: 0 YYYYMMDD, 1 YYYYMM, 2 YYYY, 3 YYYYQ1, 4 YYYYQ2, 5 YYYYQ3, 6 YYYYQ4, 7 TBD
- website_types: 1 Official Website, 2 Community Wiki, 3 Wikipedia, 4 Facebook, 5 Twitter, 6 Twitch, 8 Instagram, 9 YouTube, 10 App Store (iPhone), 11 App Store (iPad), 12 Google Play, 13 Steam, 14 Subreddit, 15 Itch, 16 Epic, 17 GOG, 18 Discord, 19 Bluesky, 22 Xbox, 23 Playstation, 24 Nintendo, 25 Meta, 26 GameJolt
- age_rating_organizations: 1 ESRB, 2 PEGI, 3 CERO, 4 USK, 5 GRAC, 6 CLASS_IND, 7 ACB
- language_support_types: 1 Audio, 2 Subtitles, 3 Interface
- character_genders: 0 Male, 1 Female, 2 Other
- character_species: 1 Human, 2 Alien, 3 Animal, 4 Android, 5 Unknown
- release_date_statuses: 1 Alpha, 2 Beta, 3 Early Access, 4 Offline, 5 Cancelled, 6 Full Release, 34 Advanced Access, 35 Digital Compatibility Release, 36 Next-Gen Optimization Patch Release
- regions: 2 Korea (ko-KR), 3 Japan (ja-JP), 4 Europe (EU)
- languages: 1 Arabic (ar), 2 Chinese (Simplified) (zh-CN), 3 Chinese (Traditional) (zh-TW), 4 Czech (cs-CZ), 5 Danish (da-DK), 6 Dutch (nl-NL), 7 English (en-US), 8 English (UK) (en-GB), 9 Spanish (Spain) (es-ES), 10 Spanish (Mexico) (es-MX), 11 Finnish (fi-FI), 12 French (fr-FR), 13 Hebrew (he-IL), 14 Hungarian (hu-HU), 15 Italian (it-IT), 16 Japanese (ja-JP), 17 Korean (ko-KR), 18 Norwegian (nb-NO), 19 Polish (pl-PL), 20 Portuguese (Portugal) (pt-PT), 21 Portuguese (Brazil) (pt-BR), 22 Russian (ru-RU), 23 Swedish (sv-SE), 24 Turkish (tr-TR), 25 Thai (th-TH), 26 Vietnamese (vi-VN), 27 German (de-DE), 28 Ukrainian (uk-UA)
- age_rating_categories: 1 ESRB RP, 2 ESRB EC, 3 ESRB E, 4 ESRB E10+, 5 ESRB T, 6 ESRB M, 7 ESRB AO, 8 PEGI 3, 9 PEGI 7, 10 PEGI 12, 11 PEGI 16, 12 PEGI 18, 13 CERO A, 14 CERO B, 15 CERO C, 16 CERO D, 17 CERO Z, 18 USK 0, 19 USK 6, 20 USK 12, 21 USK 16, 22 USK 18, 23 GRAC ALL, 24 GRAC 12+, 25 GRAC 15+, 26 GRAC 19+, 27 GRAC TESTING, 28 CLASS_IND L, 29 CLASS_IND 10, 30 CLASS_IND 12, 31 CLASS_IND 14, 32 CLASS_IND 16, 33 CLASS_IND 18, 34 ACB G, 35 ACB PG, 36 ACB M, 37 ACB MA 15+, 38 ACB R 18+, 39 ACB RC, 40 GRAC 18+
- company_statuses: 0 active, 1 defunct, 2 merged, 3 renamed
- company_sizes: 1 0-1 employees, 2 2-10 employees, 3 11-50 employees, 4 51-200 employees, 5 201-500 employees, 6 501-1000 employees, 7 1001-5000 employees, 8 5000+ employees
- company_types: 1 Main Company, 2 Division, 3 Subsidiary, 4 Holding Company, 5 Solo Dev
- network_types: 1 Twitch, 2 Official website, 3 YouTube, 4 Twitter
- collection_types: 1 Series
- collection_membership_types: 1 Member, 2 Spin-off
- collection_relation_types: 1 Subseries, 2 Spin-off Series, 34 Story Arc
- platform_families: 1 PlayStation, 2 Xbox, 3 Sega, 4 Linux, 5 Nintendo, 6 Atari, 7 SNK, 8 NEC, 9 Commodore
- image_types: 1 Artwork, 2 Key art without logo, 3 Key art with logo, 4 Concept art, 5 Game logo (white), 6 Game logo (black), 7 Game logo (color), 8 Main cover, 9 Historical cover, 10 Alternative cover, 11 Square cover, 12 Infographic, 13 Icon, 14 Historical logo, 15 Historical icon, 16 Historical artwork
- artwork_types: 1 Artwork, 2 Key art without logo, 3 Key art with logo, 4 Concept art, 5 Game logo (white), 6 Game logo (black), 7 Game logo (color), 8 Infographic, 9 Alternative cover, 10 Historical cover, 11 Square cover, 12 Icon, 13 Historical logo, 14 Historical icon, 15 Historical artwork
- age_rating_content_description_types: 1 Content, 2 Interactive Element

The other endpoints that hold values, such as `age_rating_content_descriptions_v2`, are read like any other: `fields *; limit 500;`.
