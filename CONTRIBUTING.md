# Contributing

igdb-kit is a Bun workspace; the package is in `packages/igdb-kit`.

```sh
bun install
bun run codegen          # regenerate src/generated, igdb.md, functions.md and the replaced fields of docs/raw-api.md (--fetch downloads the latest proto and reference tables, with Twitch credentials)
bun run --filter igdb-kit docs-fields   # refresh codegen/docs-fields.json from https://api-docs.igdb.com, before codegen
bun run --filter igdb-kit audit   # check every field against the live API (types, unknown fields), with Twitch credentials
bun run test             # unit tests
bun run test:types       # compile-time inference tests
bun run bench:types      # type-checking cost per query on each TypeScript version
TWITCH_CLIENT_ID=… TWITCH_CLIENT_SECRET=… bun run --filter igdb-kit test:integration
REDIS_URL=redis://localhost:6379 bun run --filter igdb-kit test:redis
```

The generated types take their descriptions from `codegen/docs-fields.json` (IGDB's API docs). A field the docs leave without a description gets one from `codegen/field-notes.json`, by entity (`"InvolvedCompany": { "developer": "…" }`) or for every entity (`"*"`); codegen warns about a note on a field that no entity has any more. Where the docs describe another field or mislead (`url` is "The website address of the item", even for an image), `codegen/field-corrections.json` holds our words, under the line of IGDB's they replace: when IGDB changes that line, ours is dropped and codegen says so.

A function's comment is its documentation: its first sentence is its line in `functions.md` (`bun run codegen` writes it), and its example has to compile. An export that is new goes under a topic of `packages/igdb-kit/scripts/functions/topics.ts`. The unit tests check all three.

A change that users will notice comes with a changeset (`bunx changeset`), which writes its line in the changelog and sets the next version. It opens on one sentence of about 20 words that says what changes for the reader, then an empty line, then the details, with a "Breaking changes:" list when code has to change. The GitHub releases show the sentence first; a test checks it.

The weekly "Update IGDB schema" pull request is finished the same day by following [`.github/schema-update.md`](.github/schema-update.md).
