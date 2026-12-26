# Apicalypse

The language of IGDB's queries: a short text, sent as the body of the request. igdb-kit writes it for you. This page is for reading a query, or for writing one by hand, in any programming language.

## A query

The best-rated games on PS4 or PS5:

```apicalypse
fields name, rating, cover.image_id;
where platforms = (48,167) & rating_count > 500;
sort rating desc;
limit 10;
```

Line by line: the name, the rating and the cover of each game, among those on PS4 (48) or PS5 (167) with more than 500 ratings, the best rated first, ten of them. Fields and ids are in the [API reference](https://igdb-kit.7ibo.dev/reference).

Every part ends with a `;`, the last one too, and they come in any order. Keywords are in lower case, and a comment is a syntax error. The endpoint is not in the text but in the address: `POST https://api.igdb.com/v4/games`. [The whole request](raw-api.md#send-a-request) also carries your client id and a token.

## Parts

| Apicalypse | What it says | igdb-kit |
|---|---|---|
| `fields name, cover.image_id;` | What to read: a dot follows a relation, `*` takes every field. With no `fields`, a row holds its id alone | `.select("name", "cover.image_id")` |
| `exclude summary;` | What to leave out of `fields *` | `.exclude("summary")` |
| `where rating > 80;` | Which rows to keep | `.where((g) => g.rating.gt(80))` |
| `search "zelda";` | Rows found by words, best match first. Never with `sort` | `.search("zelda")` |
| `sort rating desc;` | In what order, `asc` or `desc`, by one field | `.sort("rating", "desc")` |
| `limit 50;` | How many rows: 10 without it, 500 at most | `.limit(50)` |
| `offset 100;` | How many rows to skip | `.offset(100)` |

`search` works on `games`, `characters`, `collections`, `platforms` and `themes`. It finds words, not parts of them: `"zeld"` finds nothing. On `companies` it always gives an empty list, with no error: write `where name ~ "nintendo"*;` there.

Some examples on the web shorten the keywords to `f`, `x`, `w`, `s` for `sort`, `l` and `o`: IGDB reads both.

## Filters

What goes after `where`, here to choose games:

| Apicalypse | Kept when | igdb-kit |
|---|---|---|
| `game_type = 0` | its type is 0, a main game | `g.game_type.eq(0)` |
| `game_type = (0,8,9)` | its type is one of the three | `g.game_type.in(0, 8, 9)` |
| `rating >= 80` | its rating is 80 or more. `>`, `<` and `<=` work too | `g.rating.gte(80)` |
| `first_release_date >= 1767225600` | it came out in 2026 or later | `g.first_release_date.gte("2026-01-01")` |
| `platforms = (48,167)` | it is on 48, on 167 or on both | `g.platforms.any(48, 167)` |
| `platforms = [48,167]` | it is on 48 and on 167 | `g.platforms.all(48, 167)` |
| `platforms = {48,167}` | it is on 48 and 167, and on nothing else | `g.platforms.exactly(48, 167)` |
| `platforms = 48` | it is on 48 alone. For every game on 48, write `(48)` | `g.platforms.exactly(48)` |
| `platforms != (48,167)` | it is on neither, or has no platform | `g.platforms.none(48, 167)` |
| `name = "Portal"` | its name is Portal, capitals included. With `~`, whatever the capitals | `g.name.eq("Portal")` |
| `name ~ "zelda"*` | its name starts with zelda, whatever the capitals | `g.name.startsWith("zelda")` |
| `name ~ *"zelda"` | its name ends with zelda, whatever the capitals | `g.name.endsWith("zelda")` |
| `name ~ *"zelda"*` | its name contains zelda, whatever the capitals | `g.name.contains("zelda")` |
| `cover = null` | it has no cover | `g.cover.isNull()` |
| `cover != null` | it has a cover | `g.cover.notNull()` |
| `genres.name = "Shooter"` | one of its genres has this name. A dot follows a relation | `g.genres.name.eq("Shooter")` |
| `rating > 80 & hypes > 10` | both conditions are true | `and(g.rating.gt(80), g.hypes.gt(10))` |
| `rating > 80 \| hypes > 10` | at least one of the two is true | `or(g.rating.gt(80), g.hypes.gt(10))` |

- `&` is read before `|`, and parentheses group conditions.
- `!=` with a value also keeps the rows where the field is empty. Beside a `search` it can drop them: write `(rating = null | rating != 80)` there.
- After a dot, `!=` looks for one that differs: `genres.name != "Shooter"` keeps a shooter that has a second genre. To leave shooters out, write `genres != (5)`.
- Never write `.id` after a relation: IGDB ignores `genres.id = (5)`, with no error, and gives every game. Write `genres = (5)`.
- A text goes between double quotes, a number, `true` and `false` without them.
- In a text after `~`, `_` stands for any one character and `%` for any number of them. Accents count: `name ~ "pok_mon"*` finds Pokemon and Pokémon.
- Numbers are whole: IGDB refuses `rating > 80.5`.
- A date is in Unix seconds, counted from 1 January 1970 in UTC: 1767225600 is 1 January 2026.

In igdb-kit, a condition goes inside `.where((g) => …)`, a date is written as a date, and `Platform.PlayStation5` stands for 167. [Conditions](../functions.md#conditions) lists every operator.

## Several queries at once

`POST /multiquery` takes ten at most, each with a name you choose:

```apicalypse
query games "best" {
  fields name;
  where rating_count > 500;
  sort rating desc;
  limit 3;
};
query games/count "how many" {
  where rating > 80;
};
```

None of them can hold a `search`: IGDB then gives an empty list for them all, with no error.

igdb-kit does it by itself: [queries started together](client.md#send-queries-together) share one request.

## Next

- [The raw API](raw-api.md): a key, a token, a first request, then queries ready to copy.
- [Queries](queries.md): the same in full with igdb-kit.
