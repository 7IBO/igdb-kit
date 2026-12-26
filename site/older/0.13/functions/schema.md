# Schema

IGDB's endpoints and fields as data, with no request. Imported from `igdb-kit/schema`, but `gameLink()`, `REFERENCE_ENDPOINTS`, `REFERENCE_TTL_MS`, `SEARCH_KINDS` and `MAX_BLOCKS` from `igdb-kit`.

In the guides: [Create the tables](/guides/local-copy#create-the-tables).

## endpointSchema()

```ts
endpointSchema(endpoint: EndpointName)
```

An endpoint with its fields, their types and descriptions, and the fields that point to it.

```ts
import { endpointSchema } from "igdb-kit/schema";
endpointSchema("games").fields.find((f) => f.name === "platforms");
// { name: "platforms", type: "relation", array: true, endpoint: "platforms", description: "Platforms this game was released on" }
```

Deprecated fields IGDB replaced or stopped filling are left out, and those it still fills are marked. A `timestamp` is in Unix seconds, and `values` names the values of an integer that holds one of a few.

Ten fields are there though IGDB never fills them, and need no column: `age_ratings.rating_cover_url`,
`award_category_types.description`, `characters.country_name`, `multiplayer_modes.splitscreenonline`,
`platform_version_release_dates.platform_version`, `popularity_primitives.checksum`,
`release_dates.d`, `search.company`, `search.description` and `search.checksum`.

**Returns** `EndpointSchema`:

| Key | Type | |
|---|---|---|
| `endpoint` | `EndpointName` | The endpoint's name: `"games"`. |
| `entity` | `string` | The name of its rows' type in igdb-kit: `Game`, `ReleaseDate`... |
| `searchable` | `boolean` | Whether it accepts `search "..."`. |
| `fields` | `{ name, type, array, endpoint, values, description, deprecated }[]` | Its fields in IGDB's order, `id` first. |
| `linkedFrom` | `{ endpoint, field, array }[]` | The fields of other endpoints that point to its rows: where a local copy needs an index, and what a deletion leaves dangling. `release_dates.game` and `characters.games` point to games. |

## endpointNames

Every endpoint name, sorted.

## jsonSchema()

```ts
jsonSchema(endpoint: EndpointName)
```

The JSON Schema of one row of an endpoint as IGDB returns it without expansion: relations are ids, timestamps Unix seconds, every field optional but `id`.

```ts
const schema = jsonSchema("genres");
schema.properties; // { id: { type: "integer" }, name: { type: "string", … }, … }
```

For validating stored rows or declaring a tool's output.

**Returns** `JsonSchema`.

## gameLink()

From `igdb-kit`.

```ts
gameLink(endpoint: EndpointName)
```

The field linking an endpoint's rows to games, read from the schema: `game` first (`game_versions` also has `games`, its editions), then `game_id`, then `games`.

```ts
gameLink("release_dates"); // "game"
gameLink("platforms"); // undefined
```

Undefined when there is none.

A game lists most of these rows in a field of its own (`websites`, `release_dates`, `cover`), but
not those of `characters`, `collection_memberships`, `events`, `game_time_to_beats`,
`game_version_feature_values`, `game_versions`, `logos` and `popularity_primitives`: a copy finds
them by this field alone.

**Returns** `string`.

## REFERENCE_ENDPOINTS

From `igdb-kit`.

The endpoints whose rows rarely change, each small enough for one request (measured October 2026: 220 platforms, 28 languages, 23 genres, 3 regions…).

`expand()` reads them whole once and keeps them in the client's cache, so expanding their ids usually costs no request.

## REFERENCE_TTL_MS

From `igdb-kit`.

How long `expand()` keeps a reference endpoint when its query sets no `cache()`: a day.

## SEARCH_KINDS

From `igdb-kit`.

The kinds `searchAll()` can return.

## MAX_BLOCKS

From `igdb-kit`.

IGDB accepts at most 10 queries per multiquery.
