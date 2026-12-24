import { expect, test } from "bun:test";
import { openapi } from "./openapi";
import { allEndpoints } from "./schema";
import { constants } from "./written";

type Property = Record<string, unknown>;
const doc = (await openapi()) as {
  tags: { name: string }[];
  paths: Record<string, { post: { tags: string[]; requestBody: { content: Property } } }>;
  components: Record<string, Record<string, { enum?: number[]; properties?: Record<string, Property> }>>;
};

test("the OpenAPI file has every endpoint, its count, and multiquery", () => {
  for (const e of allEndpoints) {
    expect(doc.paths[`/${e}`]).toBeDefined();
    expect(doc.paths[`/${e}/count`]).toBeDefined();
  }
  expect(Object.keys(doc.paths)).toHaveLength(allEndpoints.length * 2 + 1);
});

test("every reference and every tag of the OpenAPI file leads somewhere", () => {
  for (const [, kind, name] of JSON.stringify(doc).matchAll(/"#\/components\/(\w+)\/(\w+)"/g))
    expect(doc.components[kind as string]?.[name as string]).toBeDefined();
  const tags = doc.tags.map((t) => t.name);
  expect(Object.values(doc.paths).flatMap((p) => p.post.tags.filter((t) => !tags.includes(t)))).toEqual([]);
});

test("a link is an id, by name when it is a fixed value, or its row", () => {
  expect(doc.components.schemas?.Game?.properties?.genres).toMatchObject({
    type: "array",
    items: {
      anyOf: [
        { $ref: "#/components/schemas/GenreId" },
        { type: "integer" },
        { $ref: "#/components/schemas/Genre" },
      ],
    },
  });
  expect(doc.components.schemas?.Game?.properties?.dlcs).toMatchObject({
    items: { anyOf: [{ type: "integer" }, { $ref: "#/components/schemas/Game" }] },
  });
});

test("the OpenAPI file names each of igdb-kit's enums, and the fields IGDB leaves empty", async () => {
  for (const { name, keys } of Object.values(await constants()))
    expect(doc.components.schemas?.[`${name}Id`]?.enum).toEqual(Object.keys(keys).map(Number));
  expect(doc.components.schemas?.ReleaseDate?.properties?.d?.description).toContain(
    "Never filled: read date instead",
  );
});
