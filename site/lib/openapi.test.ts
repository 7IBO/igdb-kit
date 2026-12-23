import { expect, test } from "bun:test";
import { openapi } from "./openapi";
import { allEndpoints } from "./schema";

const doc = openapi() as {
  paths: Record<string, unknown>;
  components: Record<string, Record<string, { properties?: Record<string, unknown> }>>;
};

test("the OpenAPI file has every endpoint, its count, and multiquery", () => {
  for (const e of allEndpoints) {
    expect(doc.paths[`/${e}`]).toBeDefined();
    expect(doc.paths[`/${e}/count`]).toBeDefined();
  }
  expect(Object.keys(doc.paths)).toHaveLength(allEndpoints.length * 2 + 1);
});

test("every reference of the OpenAPI file leads somewhere", () => {
  for (const [, kind, name] of JSON.stringify(doc).matchAll(/"#\/components\/(\w+)\/(\w+)"/g))
    expect(doc.components[kind as string]?.[name as string]).toBeDefined();
});

test("a link is an id or its row, a constant has its names", () => {
  expect(doc.components.schemas?.Game?.properties?.genres).toMatchObject({
    type: "array",
    items: { oneOf: [{ type: "integer" }, { $ref: "#/components/schemas/Genre" }] },
  });
  expect(JSON.stringify(doc)).toContain('"x-enum-varnames"');
});
