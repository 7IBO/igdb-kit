import neverFilled from "../../packages/igdb-kit/codegen/never-filled.json";
import { endpointNames, endpointSchema, jsonSchema } from "../../packages/igdb-kit/src/schema/index.ts";
import { opening } from "./opens";
import { apicalypse, type Consts } from "./query";
import { fields, KIT, sideGroups } from "./schema";
import { leadOf } from "./seo";
import { SITE } from "./site";
import { constants } from "./written";

type Json = Record<string, unknown>;
type Endpoint = (typeof endpointNames)[number];
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const named = (response: string) => ({ $ref: `#/components/responses/${response}` });
const answers = (schema: Json, description: string, headers?: Json) => ({
  "200": { description, ...(headers ? { headers } : {}), content: { "application/json": { schema } } },
  "400": named("Refused"),
  "401": named("NotSignedIn"),
  "403": named("NotOpen"),
  "413": named("TooLarge"),
  "429": named("TooMany"),
});
type Example = { summary: string; value: string };
const body = (...examples: Example[]) => ({
  required: true,
  content: {
    "text/plain": {
      schema: { type: "string" },
      examples: Object.fromEntries(examples.map((e, i) => [`example${i + 1}`, e])),
    },
  },
});

/** Queries people send, over the one each endpoint opens on. */
const ALSO: Record<string, Example[]> = {
  games: [
    {
      summary: "Search by name, without DLCs and mods",
      value: 'search "zelda"; fields name; where game_type = (0,8,9) & version_parent = null; limit 10;',
    },
    {
      summary: "What a game page shows",
      value:
        "fields name, summary, cover.image_id, genres.name, platforms.name, involved_companies.developer, involved_companies.company.name; where id = 1942;",
    },
    {
      summary: "The best rated on PS5",
      value:
        "fields name, total_rating; where platforms = (167) & total_rating_count > 100; sort total_rating desc; limit 20;",
    },
  ],
  release_dates: [
    {
      summary: "The PS5 games of January 2027",
      value:
        "fields date, game.name; where platform = 167 & date_format = 0 & date >= 1798761600 & date < 1801440000; sort date asc; limit 500;",
    },
  ],
  external_games: [
    {
      summary: "A game by its Steam id",
      value: 'fields game.name; where external_game_source = 1 & uid = "292030";',
    },
  ],
  popularity_primitives: [
    {
      summary: "What people play now",
      value: "fields game_id, value; where popularity_type = 3; sort value desc; limit 10;",
    },
  ],
  companies: [{ summary: "A studio by its name", value: 'fields name; where name ~ "cd projekt red";' }],
};

/** The ids of a list of fixed values, with igdb-kit's names for them. */
const idsOf = (table: string, { name, keys }: Consts[string]): Json => ({
  type: "integer",
  title: `${name}Id`,
  description: `The ids of ${table}: ${Object.entries(keys)
    .map(([id, key]) => `${id} ${key}`)
    .join(", ")}.`,
  enum: Object.keys(keys).map(Number),
  "x-enum-varnames": Object.values(keys),
});

const NEVER = neverFilled as unknown as Record<string, Record<string, string | null> | undefined>;

/** A row as IGDB answers it: a link is an id, or the row itself once one of its fields is asked for. */
function row(endpoint: Endpoint, consts: Consts): Json {
  const { $schema: _, ...schema } = jsonSchema(endpoint);
  const properties = { ...(schema.properties as Record<string, Json>) };
  for (const f of endpointSchema(endpoint).fields) {
    const own = properties[f.name] as Json;
    const change = (item: Json): Json => {
      if (f.type === "relation" && f.endpoint) {
        const list = consts[f.endpoint];
        // The plain integer stays: IGDB adds a platform before this file knows it.
        return {
          anyOf: [...(list ? [ref(`${list.name}Id`)] : []), item, ref(endpointSchema(f.endpoint).entity)],
        };
      }
      return f.values
        ? { ...item, enum: Object.values(f.values), "x-enum-varnames": Object.keys(f.values) }
        : item;
    };
    const { description, deprecated, type, ...rest } = own;
    const instead = NEVER[endpoint]?.[f.name];
    const empty = instead !== undefined && `IGDB fills it on no row${instead ? `: read ${instead}` : ""}.`;
    const said = [description, empty].filter(Boolean).join(" ");
    const about = { ...(said ? { description: said } : {}), ...(deprecated ? { deprecated } : {}) };
    properties[f.name] = f.array
      ? { type: "array", items: change(rest.items as Json), ...about }
      : { ...change({ type, ...rest }), ...about };
  }
  return { ...schema, properties };
}

const ABOUT = `Made by igdb-kit from IGDB's protobuf file and API docs. Not made or endorsed by IGDB or Twitch.

**A query** is a text in the body, not JSON, in a language called Apicalypse:

\`fields name, cover.image_id; where rating > 80 & platforms = (48,167); sort rating desc; limit 500; offset 0;\`

- Without \`fields\`, the rows hold their ids alone. A dot reads a linked row, \`*\` every field.
- \`limit\` is 10 by default and 500 at most.
- In \`where\`: \`&\` is and, \`|\` is or, \`= (1,2)\` any of them, \`= [1,2]\` all of them, \`!= (1,2)\` none, \`= null\` empty, \`~ *"zelda"*\` contains.
- \`search "zelda";\` cannot be sorted.
- Dates are in Unix seconds. A field with no value is missing from its row.

**The token** comes from Twitch: a POST to \`https://id.twitch.tv/oauth2/token\` with \`client_id\`, \`client_secret\` and \`grant_type=client_credentials\`. It lasts about two months.

**An image** is at \`https://images.igdb.com/igdb/image/upload/t_cover_big/{image_id}.jpg\`. Other sizes: \`t_cover_small\`, \`t_screenshot_big\`, \`t_720p\`, \`t_1080p\`.

**The limits**: 4 requests a second, 8 open at once.

More, with examples in curl and Python: ${SITE}/guides/raw-api`;

/**
 * IGDB's API as an OpenAPI 3.1 file, which IGDB does not publish, made of the
 * schema igdb-kit ships. OpenAPI has no word for Apicalypse: the body of a
 * query is a text, and which fields it brings back is not in the file.
 */
export async function openapi(): Promise<Json> {
  const consts = await constants();
  const paths: Json = {};
  const groupOf = (e: string) => sideGroups.find((g) => g.endpoints.includes(e))?.label ?? "Other";
  for (const e of endpointNames) {
    const list = fields(e);
    const own: Example = {
      summary: "A few fields of the first rows",
      value: apicalypse(opening(e), (n) => list.find((f) => f.name === n)).replace(/\n/g, " "),
    };
    paths[`/${e}`] = {
      post: {
        tags: [groupOf(e)],
        operationId: e,
        summary: `Rows of ${e}`,
        description: leadOf(e),
        externalDocs: { url: `${SITE}/reference/${e}` },
        requestBody: body(...(ALSO[e] ?? []), own),
        responses: answers(
          { type: "array", items: ref(endpointSchema(e).entity) },
          "The rows, with the fields the query names.",
          { "x-count": { $ref: "#/components/headers/Count" } },
        ),
      },
    };
    paths[`/${e}/count`] = {
      post: {
        tags: [groupOf(e)],
        operationId: `${e}_count`,
        summary: `How many rows of ${e} match`,
        requestBody: { ...body({ summary: "Every row", value: "where id > 0;" }), required: false },
        responses: answers({ type: "object", properties: { count: { type: "integer" } } }, "The count."),
      },
    };
  }
  paths["/multiquery"] = {
    post: {
      tags: ["Several queries"],
      operationId: "multiquery",
      summary: "Up to ten queries in one request",
      requestBody: body({
        summary: "One query, with its name",
        value:
          'query games "Best" { fields name; where total_rating_count > 100; sort total_rating desc; limit 5; };',
      }),
      responses: answers(
        {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string" },
              count: { type: "integer" },
              result: { type: "array", items: { type: "object" } },
            },
          },
        },
        "One result for each query, by its name.",
      ),
    },
  };
  const refused = (description: string) => ({ description });
  return {
    openapi: "3.1.1",
    info: {
      title: "IGDB API",
      version: KIT.version,
      summary: "IGDB's endpoints and fields, as igdb-kit types them.",
      description: ABOUT,
    },
    externalDocs: { url: SITE, description: "igdb-kit's docs" },
    servers: [{ url: "https://api.igdb.com/v4" }],
    security: [{ twitch: [], clientId: [] }],
    tags: [
      ...sideGroups.map((g) => ({ name: g.label, description: `${g.endpoints.join(", ")}.` })),
      { name: "Several queries", description: "Up to ten queries in one request." },
    ],
    paths,
    components: {
      schemas: {
        ...Object.fromEntries(endpointNames.map((e) => [endpointSchema(e).entity, row(e, consts)])),
        ...Object.fromEntries(Object.entries(consts).map(([table, c]) => [`${c.name}Id`, idsOf(table, c)])),
      },
      headers: {
        Count: { description: "How many rows match, past the limit too.", schema: { type: "integer" } },
      },
      responses: {
        Refused: {
          description: "The query is not one IGDB reads.",
          content: {
            "application/json": {
              schema: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    title: { type: "string" },
                    status: { type: "integer" },
                    cause: { type: "string", description: "Where, when IGDB knows." },
                  },
                },
              },
            },
          },
        },
        NotSignedIn: refused("The token or the Client-ID is missing, wrong or out of date."),
        NotOpen: refused("The limit is above 500, or the key does not open this endpoint."),
        TooLarge: refused("The answer is above 10 MB: ask for fewer rows, or fewer fields."),
        TooMany: refused("More than 4 requests in a second: wait one, then send it again."),
      },
      securitySchemes: {
        twitch: {
          type: "oauth2",
          description: "The client id and secret of a Twitch application, for a token of the application.",
          flows: { clientCredentials: { tokenUrl: "https://id.twitch.tv/oauth2/token", scopes: {} } },
        },
        clientId: {
          type: "apiKey",
          in: "header",
          name: "Client-ID",
          description: "The client id of the same Twitch application.",
        },
      },
    },
  };
}
