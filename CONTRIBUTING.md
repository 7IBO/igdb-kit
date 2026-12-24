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

A function's comment is its documentation: its first sentence is its line in `functions.md` (`bun run codegen` writes it), the rest is its place on the docs site, and its example has to compile. An export that is new goes under a topic of `packages/igdb-kit/scripts/functions/topics.ts`. The unit tests check all three.

A change that users will notice comes with a changeset (`bunx changeset`), which writes its line in the changelog and sets the next version. It opens on one sentence of about 20 words that says what changes for the reader, then an empty line, then the details, with a "Breaking changes:" list when code has to change. The docs site and the GitHub releases show the sentence first; a test checks it. The first `minor` changeset after a release also adds what the version brings, in two to five words, to `BROUGHT` in `site/lib/releases.ts`: the site's menu of versions shows it, and the site's tests ask for it.

The weekly "Update IGDB schema" pull request is finished the same day by following [`.github/schema-update.md`](.github/schema-update.md).

## The docs site

`site/` is the docs site, built from the guides in `packages/igdb-kit/docs` and the library's schema. Try it runs the query on IGDB through igdb-kit, on the server, with the Twitch credentials `TWITCH_CLIENT_ID` and `TWITCH_CLIENT_SECRET` (or `CLIENT_ID` and `CLIENT_SECRET`) from the environment or `site/.env`; a visitor may give their own key instead.

```sh
bun install                         # the library's packages
cd site
bun install                         # the site's own
bun run build
bun run start                       # http://localhost:3000
bun run typecheck                   # the app, its scripts and its tests
bun run test                        # the site's unit tests
bun run check                       # every page in a browser, once the site is started
```

`check` opens every page at phone and computer widths, and an answer of Try it: it refuses an error in the console, a page that scrolls sideways, a button whose touch area covers its neighbour and a link that leads nowhere. It needs Chromium (`bunx playwright install chromium`, or its path in `CHROMIUM`) and no key: the answer is a fixed one. CI runs the four commands on every pull request.

On Vercel (project `igdb-kit`, root directory `site`, settings in `site/vercel.json`), a push deploys nothing: a preview or a release is started by hand, on a chosen commit. The build needs both installs, the repository's and `site/`'s.

### Opening it to the public

The site describes the version of the package on npm, and that version's guides link to the site: both go out the same day, in this order.

1. Merge the pull request that sets `OPEN` in `site/lib/site.ts`, then "Version packages": the second publishes to npm.
2. Deploy `main`. The address still asks for Vercel's sign-in: open the home page, a reference page, the search and one Try it there.
3. In Vercel, Deployment Protection goes from all deployments to all but the custom domains (`all_except_custom_domains`). The docs are public from there.

The way back:

- A page or Try it is broken: roll back to the previous deployment in Vercel. Nothing is built, it takes a few seconds. The fixed deployment is then promoted by hand, or the domain stays on the old one.
- The docs must close: Deployment Protection back on all deployments.
- A version on npm stays: a fix is the next version.
