# CLAUDE.md, igdb-kit

A fully typed IGDB API client for Node.js and Bun, published on npm as
`igdb-kit` (MIT, public repository). Koleko is its first user; its Linear
issues live in the Koleko project (team THI). This file stands alone:
nothing outside this repository is needed to work here.

## Map

| Path | What |
|---|---|
| `packages/igdb-kit/src` | The library: client, queries, batching, `game` helpers, `webhooks`, `redis`, `proxy`, `schema`, `mcp`, `i18n` |
| `packages/igdb-kit/src/generated` | Written by `bun run codegen` from `codegen/`: never edited by hand |
| `packages/igdb-kit/igdb.md`, `functions.md` | Written by `bun run codegen` too: IGDB's whole API in one file, and every function in a line, from the comments of the source and `scripts/functions/topics.ts` |
| `packages/igdb-kit/codegen` | IGDB's proto and reference tables, the docs' field descriptions (`docs-fields.json`, sorted by endpoint), our notes for undocumented fields and our words where a description is wrong, the blog articles seen before they became `igdb-blog` issues |
| `packages/igdb-kit/docs` | The guides, shipped in the npm package and listed in `llms.txt` (a test checks both) |
| `packages/igdb-kit/README.md` | What npm shows: links to the guides are the docs' full addresses (a test follows them) |
| `.github/schema-update.md` | How to finish the weekly « Update IGDB schema » pull request |
| `site/` | The docs site, https://igdb-kit.7ibo.dev: Next.js 16, Tailwind 4, Base UI. It goes out with each version ([CONTRIBUTING.md](CONTRIBUTING.md), Deploying it). Its guides are `packages/igdb-kit/docs` and its reference pages come from the library's schema; Try it calls IGDB through the library. Next.js changes between versions: read `site/node_modules/next/dist/docs` before using one of its APIs |
| `site/older` | The docs of the versions before the latest, written by `bun run keep` ([CONTRIBUTING.md](CONTRIBUTING.md), Keeping a version's docs) |
| `scripts/` | Repository scripts: GitHub releases from the changelog, commit and PR checks |

Commands are in [CONTRIBUTING.md](CONTRIBUTING.md). Before a pull request:
`bun run lint`, `bun run typecheck`, `bun run test`, `bun test scripts/`,
`bun run build`, then `bun run typecheck` and `bun run test` in `site/`,
which read the guides, the README, the changesets and the comments too.

## Rules

- **Every field comes from IGDB.** The proto says which fields exist and
  their types; IGDB's API docs give the descriptions. A field the docs
  leave empty gets a note in `codegen/field-notes.json`, one they describe
  wrong a line in `codegen/field-corrections.json`, never a hand edit of
  `src/generated`.
- **A change users notice carries a changeset** (`bunx changeset`): it
  writes the CHANGELOG line and the next version. Docs and CI alone do not.
- **A version is published without asking Thibault** (his standing go of
  27/12), once his remarks on it are corrected and the version is checked.
  Merging the « Version packages » pull request publishes to npm, which
  cannot be undone, so before it: two agents that wrote none of the
  version read it whole (for a patch, the reviews of its pull requests
  are enough), the release is rehearsed in a worktree (`changeset
  version`, the build, `bun run check` on the docs), its GitHub release
  is read (`bun scripts/release-notes.ts` prints it), and CI is green on
  the pull request's last commit. The docs go online once npm serves the
  version ([CONTRIBUTING.md](CONTRIBUTING.md), Deploying it), and he is
  told what went out. Merging anything else publishes nothing.
  `release.yml` runs the whole CI on main first and publishes only when
  it is green; the npm credential lives in a job that runs no repository
  code.
- **Versions are grouped**: the « Version packages » pull request
  gathers every pending changeset, so it is merged when a set of changes
  is worth a release, not after each pull request, except for an urgent
  fix (settled on 15/12, Thibault can reopen it).
- **A new guide** goes in `docs/`, in the README's table, in
  `llms.txt` and in a group of the menu (`site/lib/guides.ts`).
- **The privacy page stays true** (`site/texts/privacy.md`): a change to
  what the docs keep about a visitor, or to who receives it, changes it
  in the same pull request. A legal text goes out without Thibault's word
  once two independent reviews are answered, one against the code, one as
  a visitor and against the law's own texts; he is then shown what
  changed, and where (his rule of 29/12). Money and the full notice below
  still wait for that word, and so does any legal text during a freeze.
- **The docs are not a business** (`site/texts/legal.md`). The notice
  leaves out its publisher's postal address, which French law allows to a
  site published on a non-professional basis whose host holds its
  publisher's details (law no. 2004-575 of 21 June 2004, article 1-1, II).
  An advert, a donation, a sponsor or affiliate link, a paid offer, or
  another product or service of the publisher named in `site/`, the guides,
  the README, the changelog or `package.json` ends that: the full notice
  (postal address, phone, registration number) goes in first, on
  Thibault's written word. A new host is given the details before the docs
  move, and the two legal pages name it. `site/lib/legal.test.ts` holds
  the list of the sites the docs link to. The console that receives the
  docs' errors is no such product: a private tool, named in the server's
  code alone (settled on 30/12, Thibault can reopen it).
- **No secret in the repository**: the Twitch credentials are GitHub
  secrets (`TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET`), npm publishes
  through trusted publishing with no token.

## Commits and pull requests

- No credit to an AI assistant anywhere: no `Co-Authored-By` or
  `Claude-Session` trailer, no « Generated with » footer, no session link.
  `.githooks/commit-msg` (installed by `bun install`, outside CI) and the
  « Pull request title » workflow refuse them.
- Commits in English, `type(scope): summary`, 72 characters at most,
  signed `Thibault <71017357+7IBO@users.noreply.github.com>`.
- A branch is its Linear issue's `gitBranchName` (`<user>/thi-NN-…`),
  never `claude/…`. A pull request's title ends with its issue, as in
  `(THI-NN)`, and becomes the squash commit. The pull requests
  github-actions opens keep their own branch and title.
