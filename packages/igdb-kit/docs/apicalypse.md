# Apicalypse

The language of IGDB's queries: a short text, sent as the body of the request. igdb-kit writes it for you. This page is for reading a query, or for writing one from another language.

## A query

The best-rated games on PS4 or PS5:

```apicalypse
fields name, rating, cover.image_id;
where platforms = (48,167) & rating_count > 500;
sort rating desc;
limit 10;
```

Every part ends with a `;`, the last one too, and they come in any order. Keywords are in lower case, and a comment is a syntax error. The endpoint is not in the text but in the address: `POST https://api.igdb.com/v4/games`. [The whole request](raw-api.md#send-a-request) also carries a key and a token.

## Parts

| Apicalypse | What it says | igdb-kit |
|---|---|---|
| `fields name, cover.image_id;` | What to read. A dot follows a relation, `*` takes every field. Without it, ids alone | `.select("name", "cover.image_id")` |
| `exclude summary;` | What to leave out of `fields *` | `.exclude("summary")` |
| `where rating > 80;` | Which rows to keep | `.where((g) => g.rating.gt(80))` |
| `search "zelda";` | Rows found by whole words, best match first. Never with `sort` | `.search("zelda")` |
| `sort rating desc;` | In what order, `asc` or `desc`, by one field | `.sort("rating", "desc")` |
| `limit 50;` | How many rows: 10 without it, 500 at most | `.limit(50)` |
| `offset 100;` | How many rows to skip | `.offset(100)` |

`search` works on `games`, `characters`, `collections`, `platforms` and `themes`, and finds whole words: `"zeld"` finds nothing. On `companies` it always gives an empty list, with no error: write `where name ~ "nintendo"*;` there.

Some examples on the web shorten the keywords to `f`, `x`, `w`, `s`, `l` and `o`: IGDB reads both.

## Filters

| Apicalypse | Kept when | igdb-kit |
|---|---|---|
| `platforms = (48,167)` | it is on at least one of the two | `g.platforms.any(48, 167)` |
| `platforms = [48,167]` | it is on both | `g.platforms.all(48, 167)` |
| `platforms = {48,167}` | it is on these two and nothing else | `g.platforms.exactly(48, 167)` |
| `platforms = 48` | it is on 48 alone. For every game on 48, write `(48)` | `g.platforms.exactly(48)` |
| `platforms != (48,167)` | it is on neither, or has no platform | `g.platforms.none(48, 167)` |
| `game_type = (0,8,9)` | its type is one of these | `g.game_type.in(0, 8, 9)` |
| `name = "Portal"` | its name is exactly this one, capitals included | `g.name.eq("Portal")` |
| `name ~ *"zelda"*` | its name contains it, in any case | `g.name.contains("zelda")` |
| `name ~ "zelda"*` | its name starts with it, in any case | `g.name.startsWith("zelda")` |
| `cover = null` | it has no cover | `g.cover.isNull()` |
| `cover != null` | it has one | `g.cover.notNull()` |
| `first_release_date >= 1767225600` | it came out in 2026 or later | `g.first_release_date.gte("2026-01-01")` |
| `rating > 80 & hypes > 10` | both are true | `and(g.rating.gt(80), g.hypes.gt(10))` |
| `rating > 80 \| hypes > 10` | one of the two is | `or(g.rating.gt(80), g.hypes.gt(10))` |

Parentheses group conditions. A date is a number of seconds: 1767225600 is 1 January 2026. Numbers are whole: IGDB refuses `rating > 80.5`.

In igdb-kit, a date is written as a date, and `Platform.PlayStation5` stands for 167.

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

igdb-kit does it by itself: [queries started together](client.md#send-queries-together) share one request.

## Next

- [The raw API](raw-api.md): a key, a token, then a first request in any language.
- [Queries](queries.md): the same in full with igdb-kit.
