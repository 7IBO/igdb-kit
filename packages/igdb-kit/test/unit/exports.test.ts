import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// Every value the package exports is named in the README or a guide, so that a feature added without
// its docs fails here rather than staying unknown. What is left out on purpose says why.
const root = join(import.meta.dir, "../..");
const docs = ["README.md", ...readdirSync(join(root, "docs")).map((f) => `docs/${f}`)]
  .map((f) => readFileSync(join(root, f), "utf8"))
  .join("\n");

const ENTRIES: Record<string, string> = {
  "igdb-kit": "src/index.ts",
  "igdb-kit/game": "src/game/index.ts",
  "igdb-kit/i18n": "src/i18n/index.ts",
  "igdb-kit/webhooks": "src/webhooks/index.ts",
  "igdb-kit/redis": "src/redis/index.ts",
  "igdb-kit/proxy": "src/proxy/index.ts",
  "igdb-kit/schema": "src/schema/index.ts",
  "igdb-kit/mcp": "src/mcp/index.ts",
};

const LEFT_OUT: Record<string, string> = {
  AgeRatingContentDescriptionCategoryEnum: "a legacy enum IGDB replaced by a reference table",
  AwardCategoryVotingTypeEnum: "an enum of the generated schema, read through its type",
  GameVersionFeatureCategoryEnum: "the same",
  GameVersionFeatureValueIncludedFeatureEnum: "the same",
  Condition: "the type a filter returns, never written by hand",
  Count: "a result type, inferred",
  Single: "the same",
  SingleOrThrow: "the same",
  WithCount: "the same",
  View: "the type of a view, made by igdb.view()",
  MAX_BLOCKS: "IGDB's limit, said in words in the Client guide",
  MAX_LIMIT: "IGDB's limit, said in words in the Queries guide",
  REFERENCE_TTL_MS: "the day reference tables stay cached, said in words",
  SEARCH_KINDS: "the kinds of searchAll(), listed in Finding games",
  errorFromResponse: "for a custom transport, which the guides do not cover",
  removedFields: "what throws on a replaced field, said in Queries",
  timestampFields: "what takes a date, said in Queries",
  listKinds: "the fields whose lists are written in another form, said in Queries",
  WebhookRouter: "the class behind webhookRouter(), which the guide shows",
  MCP_PROTOCOL_VERSIONS: "the protocol versions the MCP server answers, for its tests",
};

for (const [entry, file] of Object.entries(ENTRIES)) {
  test(`${entry}: every export is in the docs`, async () => {
    const names = Object.keys(await import(join(root, file)));
    expect(names.length).toBeGreaterThan(0);
    const missing = names.filter((n) => !LEFT_OUT[n] && !new RegExp(`\\b${n}\\b`).test(docs));
    expect(missing).toEqual([]);
  });
}

test("what is left out is still exported", async () => {
  const all = new Set(
    (await Promise.all(Object.values(ENTRIES).map((f) => import(join(root, f))))).flatMap((m) =>
      Object.keys(m),
    ),
  );
  for (const n of Object.keys(LEFT_OUT)) expect(all.has(n)).toBe(true);
});
