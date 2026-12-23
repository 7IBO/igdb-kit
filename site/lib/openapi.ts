import { endpointNames, endpointSchema, jsonSchema } from "../../packages/igdb-kit/src/schema/index.ts";
import { KIT } from "./schema";
import { SITE } from "./site";

type Json = Record<string, unknown>;
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const answers = (schema: Json, description: string) => ({
  "200": { description, content: { "application/json": { schema } } },
  "400": { $ref: "#/components/responses/Refused" },
  "401": { $ref: "#/components/responses/NotSignedIn" },
  "429": { $ref: "#/components/responses/TooMany" },
});
const body = (example: string) => ({
  required: true,
  content: { "text/plain": { schema: { type: "string" }, example } },
});

/** A row as IGDB answers it: a link is an id, or the row itself once one of its fields is asked for. */
function row(endpoint: (typeof endpointNames)[number]): Json {
  const { $schema: _, ...schema } = jsonSchema(endpoint);
  const properties = { ...(schema.properties as Record<string, Json>) };
  for (const f of endpointSchema(endpoint).fields) {
    const own = properties[f.name] as Json;
    const change = (item: Json) =>
      f.type === "relation" && f.endpoint
        ? { oneOf: [item, ref(endpointSchema(f.endpoint).entity)] }
        : f.values
          ? { ...item, enum: Object.values(f.values), "x-enum-varnames": Object.keys(f.values) }
          : item;
    const { description, deprecated, type, ...rest } = own;
    const said = { ...(description ? { description } : {}), ...(deprecated ? { deprecated } : {}) };
    properties[f.name] = f.array
      ? { type: "array", items: change(rest.items as Json), ...said }
      : { ...change({ type, ...rest }), ...said };
  }
  return { ...schema, properties };
}

/**
 * IGDB's API as an OpenAPI 3.1 file, which IGDB does not publish, made of the
 * schema igdb-kit ships. OpenAPI has no word for Apicalypse: the body of a
 * query is a text, and which fields it brings back is not in the file.
 */
export function openapi(): Json {
  const paths: Json = {};
  for (const e of endpointNames) {
    const { entity, searchable } = endpointSchema(e);
    paths[`/${e}`] = {
      post: {
        operationId: e,
        summary: `Rows of ${e}`,
        description: `Fields, links and a query to run: ${SITE}/reference/${e}`,
        requestBody: body(searchable ? 'search "zelda"; fields *; limit 10;' : "fields *; limit 10;"),
        responses: answers(
          { type: "array", items: ref(entity) },
          "The rows, with the fields the query names.",
        ),
      },
    };
    paths[`/${e}/count`] = {
      post: {
        operationId: `${e}_count`,
        summary: `How many rows of ${e} match`,
        requestBody: { ...body("where id > 0;"), required: false },
        responses: answers({ type: "object", properties: { count: { type: "integer" } } }, "The count."),
      },
    };
  }
  paths["/multiquery"] = {
    post: {
      operationId: "multiquery",
      summary: "Up to ten queries in one request",
      requestBody: body('query games "Best" { fields name; sort rating desc; limit 5; };'),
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
      description:
        "Made by igdb-kit from IGDB's protobuf file and API docs; not made or endorsed by IGDB or Twitch. The body of a query is Apicalypse, a text.",
    },
    externalDocs: { url: SITE, description: "igdb-kit's docs" },
    servers: [{ url: "https://api.igdb.com/v4" }],
    security: [{ twitch: [], clientId: [] }],
    paths,
    components: {
      schemas: Object.fromEntries(endpointNames.map((e) => [endpointSchema(e).entity, row(e)])),
      responses: {
        Refused: refused("The query is not one IGDB reads. The answer says where."),
        NotSignedIn: refused("The token or the Client-ID is missing, wrong or out of date."),
        TooMany: refused("More than 4 requests in a second."),
      },
      securitySchemes: {
        twitch: {
          type: "oauth2",
          flows: { clientCredentials: { tokenUrl: "https://id.twitch.tv/oauth2/token", scopes: {} } },
        },
        clientId: { type: "apiKey", in: "header", name: "Client-ID" },
      },
    },
  };
}
