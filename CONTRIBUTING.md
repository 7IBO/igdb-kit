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

A method that sends several requests keeps its code in a file of its own, named in `Parts` and run by `later()` (`packages/igdb-kit/src/query/parts.ts`): `igdb-kit` holds them all, and `igdb-kit/browser` downloads one at its first call. What a page starts with has a limit, in `test/unit/browser.test.ts`.

A change that users will notice comes with a changeset (`bunx changeset`), which writes its line in the changelog and sets the next version. It opens on one sentence of about 20 words that says what changes for the reader, with no link nor bold in it, then an empty line, then the details. The docs site shows that sentence first, and a GitHub release shows it alone; a test checks it. The first `minor` changeset after a release also adds what the version brings, in two to five words, to `BROUGHT` in `site/lib/releases.ts`: the changelog's menu shows it, and the site's tests ask for it. It also [keeps the docs](#keeping-a-versions-docs) of the version it makes way for.

When code has to change, the changeset ends on one list or more, each under the line that says how the change shows to someone who runs no type check:

| Line | What the reader sees |
|---|---|
| `Breaking changes, no error:` | another answer, and nothing that says so: a default that changed, an option that no longer does anything |
| `Breaking changes, another error:` | an error where there was one already, of another class, with another `status` or at another moment |
| `Breaking changes, it throws:` | an error where the call worked: a field or a method that is gone, a version of Node.js no longer supported |
| `Breaking changes, in types only:` | nothing when the code runs: TypeScript alone refuses it |
| `Deprecated:` | nothing yet: the next minor version can take it away |

When two lines fit, the first one counts. A call that only gives what the docs said already is fixed, not broken: it stays a `patch`, with no list.

An item starts between backticks with what one would search code for, the call or, without one, a name such as `engines.node` or `NetworkError`, then says in whole sentences what it does now, what it did before, and what to write instead, with what to import: "`cache()` on a ranking: it now keeps the ranking too. Before, it asked for the ranking each time. To ask for both each time, leave `cache()` out." What belongs to an item, such as an example, is indented by two spaces. Nothing follows these lists but another of them: a test refuses the rest, which the release would lose. Each item stands on its own, and no changeset sums up the others: a version's GitHub release gathers these lists from all its changesets, in this order, before what is new and what is fixed (`scripts/release-notes.ts`). `bun scripts/release-notes.ts` prints the release that "Version packages" prepares, as GitHub has it: read it before the merge. 0.14.0 came out before its changesets had these lists: the text of its release is written by hand, in `packages/igdb-kit/releases/0.14.0.md`.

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

`check` opens every page at phone and computer widths, and an answer of Try it: it refuses an error in the console, a page that scrolls sideways, a button whose touch area covers its neighbour, a link that leads nowhere, a text with no kind of font after its own, a page that asks another site for something as it opens, a cookie, anything kept in the browser that the privacy page does not name, and igdb-kit itself when it gets no answer in a page, through a proxy. It needs Chromium (`bunx playwright install chromium`, or its path in `CHROMIUM`) and no key: the answer is a fixed one. CI runs the four commands on every pull request.

Over an example, the tabs fetch and Apicalypse show how the same answer is had without igdb-kit. Where one request gives that answer, the code is written from the request. The others are in `site/lib/by-hand.ts`, those of the functions that read a row in `site/lib/by-hand-rows.ts`, those of the calendar and the rankings in `site/lib/by-hand-rankings.ts`, and a note says what igdb-kit does more, such as reading on beyond 500 rows. Where a few lines cannot give the answer, there is no fetch, and Apicalypse shows igdb-kit's own requests, each with IGDB's answer. A request that is right for a day only is not shown. An example with igdb-kit alone is in `ALONE` (`site/lib/ways.ts`), with its reason.

Try it runs the code that the page shows: `site/scripts/prebuild.ts` writes it from the library's comments and from the guides, where `site/lib/demos.ts` names the blocks to run and says what their answer shows. Under the two other tabs, it runs the code by hand where that code asks IGDB for something else, or gives its answer in another shape. What the queries of the guides without Try it have in common is in `site/lib/demos.test.ts`.

`bun scripts/by-hand.ts`, in `site/` and with the Twitch credentials, runs each example on IGDB both ways, refuses two answers that differ, or a fetch tab that would go, and writes `site/data/by-hand.json`. Names after it run those examples alone (`bun scripts/by-hand.ts fn-Query.cache`). A test asks for another run when an example changes.

Under some functions that read a row, such as `releaseDate()`, the page shows what IGDB's field gives alone, then what the call gives: only where the two differ. The pairs and the words beside them are in `site/lib/both-ways.ts`, the queries of their rows in `site/lib/both-rows.ts`. `bun scripts/both-ways.ts`, in `site/` and with the Twitch credentials, reads the rows again into `site/data/both-ways.json`. The test runs both codes on them, and names each pair whose words no longer hold.

In a guide, codes that follow each other and open on `// With igdb-kit`, `// With fetch` and `// With igdb-api-node` go under tabs, igdb-kit's first; on GitHub they stand one after the other. The comparison page has them, with the figures of what they send and give. `bun scripts/compared.ts`, in `site/` and with the Twitch credentials, installs the other packages at the versions of `site/scripts/compared/packages.ts`, runs every code on IGDB, writes `site/data/compared.json`, then the tables and the date of the page. It takes seven minutes and some 1,500 requests. `site/lib/covers.ts` draws its two figures: the twenty covers, from the middle one of each code's three runs, and the first game that each search lists while a name is typed. What people type to find each of the twenty is in `site/scripts/compared/typed.ts`. The build asks IGDB for the pictures, without a key, and says how many it could not have: their frames are plain. A test asks for another run when a code changes, and names the figures of the two pages that no longer hold.

The page Frameworks gives the code of eight apps, and the guide Next.js that of a ninth. `bun scripts/frameworks.ts`, in `site/` and with the Twitch credentials, makes each one from that code and the latest version of its framework, checks its types, opens it in Chromium, in development and once built, then writes `site/data/frameworks.json`, and the versions and the date of the page. It takes three minutes; names after it run those apps alone (`bun scripts/frameworks.ts nuxt`). A test asks for another run when a code changes. A new version of a framework asks for one too, and no test sees it.

These two scripts take igdb-kit from npm, or from the package that `KIT` names, so that the figures of a version are true the day it is out. Write its number in `site/scripts/compared/packages.ts` first: both scripts refuse another. Then make the package in a folder of its own:

```sh
git worktree add --detach /tmp/next && cd /tmp/next && bun install
bunx changeset version && bun run build
cd packages/igdb-kit && bun pm pack --destination /tmp
```

Then, in `site/`, `KIT=/tmp/igdb-kit-0.14.0.tgz bun scripts/compared.ts`, and `git worktree remove --force /tmp/next`.

`site/texts` holds the legal notice and the privacy page. A change to what the site keeps about a visitor, for how long, or to who receives it changes the sentence and the date of `privacy.md` in the same pull request. The notice leaves out its publisher's postal address, which French law allows to a site published on a non-professional basis whose host holds its publisher's details. `site/lib/legal.test.ts` holds the list of the sites the docs may link to, and says when one may join it.

### Keeping a version's docs

Who stays on a version keeps its docs: the number in the header opens a menu, and those of 0.13 are under `/v0.13`. `site/older` holds the text of their guides and of their pages of functions, in Markdown, and the site draws them as its own: they follow its look. They show igdb-kit's code alone, with every part open: no Try it, which runs the latest igdb-kit, no figure under `cache()`, and no tab but where a guide writes both codes itself. Search engines are told to leave them out. The reference is told once, because IGDB has one version, and so are the changelog and the legal pages: whoever opens one from the docs of 0.13 is still on 0.13 in the header, the menus and the links of the reference. The comparison with the other packages is the latest docs' alone, since its figures are run again with each version.

The first `minor` or `major` changeset after a release makes the docs online those of an earlier version, so its pull request keeps them: the site's tests ask for it. `GET /api/health` says the commit they were built from:

```sh
git worktree add <folder> <that commit>
cd <folder> && bun install && cd site && bun install
bun run keep <your branch>/site/older   # writes 0.14/ there
```

`keep` refuses a checkout that holds changesets, whose docs tell of what is not out, and says the commit whose docs it kept. In the commands that install or run igdb-kit, it writes the version.

The header offers them once the next version is out; until then their pages have their address, and `check` reads them. It offers three earlier versions at most. When a fourth comes, the oldest goes: delete its folder, and add its number to `site/lib/retired.ts`, which leads its addresses to the same pages of the latest docs. A test names a link of theirs that a change of the latest docs breaks: correct it in `site/older`.

### Deploying it

On Vercel (project `igdb-kit`, root directory `site`, settings in `site/vercel.json`), a push deploys nothing: a deployment is started by hand, on a chosen commit. The build needs both installs, the repository's and `site/`'s.

The site describes the version of the package on npm, so it goes out with it: once "Version packages" is merged, wait until `npm view igdb-kit version` gives the new version, one to five minutes after the `publish` job of the Release workflow, then deploy `main`. The build reads the date of each version on npm, and shows none for one that it does not find: open `/changelog` afterwards, and deploy again if the new version has no date. Between two versions, a change of `site/` alone goes out only while `.changeset` is empty: past that, `main` describes what npm does not have yet. A fix that cannot wait, to a legal page or to `OPEN`, then goes out from a branch cut at the commit deployed last. The README of `main` leads to a new guide before the docs have it: that link answers 404 until the version goes out.

A run of that workflow writes "Version packages" again from its own commit. So merge that pull request only once the run of `main`'s last commit has ended: a changeset that it does not hold would keep its version from npm.

When the run of a merged "Version packages" fails, start its failed jobs again before the next version comes out: after that, npm refuses the older one. If `publish` answers that npm has the version already, the next run on `main` makes the GitHub release. Start the jobs of another commit again only while it is the last of `main`.

`GET /api/health` answers 503 when Twitch refuses the docs key, or when there is none: every page still opens then, and Try it answers only those who enter their own. It is what a probe reads. It says the commit online too. It answers 200 while IGDB or Twitch is down. An instance of the server asks again after five minutes, or thirty seconds after a refusal: a probe waits for a second refusal, a minute later, before it says so.

An error of the docs' server goes to a private console, from the docs online only (`site/lib/console-errors.ts`): one that nothing caught (`site/instrumentation.ts`), and one that a route caught when the docs have something to repair (`isOurs`), which is a bug, the docs key refused, or a query of the docs that IGDB refuses. A visitor's own query or key refused, IGDB down and a run past its time are told to the visitor alone. A message leaves with the words of `WORDS`, since any other could be a visitor's: where a "…" hides too much, add the words that the engine writes.

A line of its stack names a file of the build. Build the commit that its `version` gives, then ask the map beside that file for the source, with the line and the column that follow the file's name. In the answer, `originalLine` counts from 0:

```bash
node -e 'const [file, line, column] = process.argv.slice(1); const map = JSON.parse(fs.readFileSync(`${file}.map`, "utf8")); console.log(new (require("module").SourceMap)(map).findEntry(line - 1, column - 1))' <file> <line> <column>
```

An error that did not arrive leaves a line in the project's logs, in Vercel. "The console refused the error: 401" says that the console does not take this project's word, and "'x-vercel-oidc-token' header is missing" that Vercel gives the project none ("Secure backend access with OIDC federation", under Security in its settings). "The operation was aborted due to timeout" is a console that is slow or down. "No ping: these docs are not the ones at …" says that the project's production address (`VERCEL_PROJECT_PRODUCTION_URL`) is not the docs': no error leaves then either, and only the ping tells it.

`site/vercel.json` runs two jobs, in UTC. A schedule starts their function itself, which has no public address: nobody else can call it, and it needs no secret. `vercel schedules invoke <name>`, or the project's page in Vercel, runs one by hand. Their runs are in the project's logs, under `/jobs/console`, and one that answers 502 is one that the console did not take. `console-test` answers 500, as it should. The same error leaves once a minute, and ten of them a minute at most: the console can count fewer than the log.

| Job | Runs | Does |
|---|---|---|
| `console-ping` | every day at 10:23 | tells the console that an error of the docs would reach it: after a day without it, the console says so |
| `console-test` | on 30 December at 10:40 | throws an error on purpose, which must then be in the console |

The way back:

- A page or Try it is broken: roll back to the previous deployment in Vercel. Nothing is built, it takes a few seconds. The fixed deployment is then promoted by hand, or the domain stays on the old one. The jobs and the legal pages of that older deployment come back with it: a privacy page older than 30 December 2026 does not say the errors that the console keeps meanwhile.
- The docs must close: in Vercel, Deployment Protection goes from all but the custom domains to all deployments. To have search engines drop the pages as well, deploy with `OPEN` at `false` (`site/lib/site.ts`) first, and close once they have read it. The README, on npm and on GitHub, links to the docs, and each release since 0.14.2 sends there for its details: once they are closed, these links end on Vercel's sign-in page.
- A version on npm stays: a fix is the next version. Until it is there, `npm dist-tag add igdb-kit@<the one before> latest` gives new installs the version before, and `npm deprecate igdb-kit@<this one> "<why>"` warns whoever installs it. Both take the npm account of the owner.
