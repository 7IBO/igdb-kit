# The raw API

Any programming language can call IGDB: send an HTTP request whose body is a short text, get JSON back. This page is enough to do it in Python, PHP, Go or a shell. In TypeScript, igdb-kit does all of this for you: [the two side by side](compared.md).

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

IGDB calls this language Apicalypse. Each part ends with a `;`, in any order.

| Part | What it does |
|---|---|
| `fields name, cover.image_id;` | The fields to get. A dot reads the row a field leads to, `*` takes every field. Without it you get ids alone |
| `exclude summary;` | Leaves a field out of `fields *` |
| `where rating > 80 & platforms = (48,167);` | Filters: `&` is and, `\|` is or, parentheses group |
| `search "zelda";` | Finds by whole words, best match first, on `games`, `characters`, `collections`, `platforms` and `themes`: `"zeld"` finds nothing. It cannot be sorted |
| `sort rating desc;` | Orders the rows, `asc` or `desc` |
| `limit 500; offset 500;` | How many rows, and how many to skip. 10 by default, 500 at most |

What a filter can say:

| Filter | Keeps a game when |
|---|---|
| `platforms = (48,167)` | it is on at least one of the two |
| `platforms = [48,167]` | it is on both |
| `platforms = {48,167}` | it is on these two and nothing else |
| `platforms != (48,167)` | it is on neither |
| `platforms = 48` | it is on 48 alone |
| `name ~ *"zelda"*` | its name contains the word, whatever the capitals |
| `name ~ "zelda"*` | its name starts with it |
| `cover = null`, `cover != null` | the field is empty, or filled |
| `first_release_date >= 1767225600` | it came out on or after 1 January 2026: dates are in Unix seconds |

`search` on `companies` always gives an empty list, with no error: write `where name ~ "nintendo"*;` there.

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
- The number of rows that match is in the `x-count` header. For the number alone, send the `where` to `/games/count`.
- Past 500 rows, sort by id and ask for `where id > 1942;`, with the last id you got.
- A `search` cannot be sorted: read its pages with `offset`, until one is empty. Some hold fewer rows than their `limit` before the last.
- `/multiquery` answers up to ten queries in one request, each with a name: `query games "witcher" { fields name; where id = 1942; }; query games/count "ps5" { where platforms = (167); };`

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
| 406 | `search` and `sort` together | Keep one |
| 413 | The answer is larger than 10 MB | Ask for fewer rows, or fewer fields |
| 429 | Too many requests | Wait a second, then send it again |
| 408, 504 | IGDB worked on it for more than 27 seconds | Filter on an id rather than on a name two dots away |
| `[]` | Nothing matches, often because of a replaced field | See below |
| A CORS error | IGDB does not answer browsers | Call it from your server |

## Replaced fields

IGDB gave new names to these fields. It still accepts the old ones and mostly matches nothing with them, with no error.

<!-- replaced-fields -->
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
<!-- /replaced-fields -->

## Terms

The API is free. For a commercial project, ask partner@igdb.com for a partnership first, and tell your users that the data comes from IGDB.com. You may store the data: [IGDB prefers it](https://api-docs.igdb.com/#business-related-faq). Your key falls under the [Twitch Developer Services Agreement](https://legal.twitch.com/legal/developer-agreement/).

## In one file

- [igdb.md](../igdb.md): this page with the fields of every endpoint and the ids of the fixed values, for an assistant
- [openapi.json](https://igdb-kit.7ibo.dev/openapi.json): the same in OpenAPI 3.1, for Postman or a client generator

## Next

- [API reference](https://igdb-kit.7ibo.dev/reference): each endpoint with its fields, and a query to run
- [With an AI](mcp.md): an assistant that writes these queries, or asks IGDB itself
- [igdb-kit and the raw API](compared.md): what the library does for you, in TypeScript
