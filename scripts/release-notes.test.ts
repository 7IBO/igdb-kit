import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { GROUPS, lf, listUnder, notesOf, releaseNotes, type Section, sections } from "./release-notes";

const root = join(import.meta.dir, "..");
const read = (path: string) => lf(readFileSync(join(root, path), "utf8"));
const docs = "https://docs.example";

const LOG = `# igdb-kit

## 0.14.0

### Minor Changes

- 1a2b3c4: \`match()\` takes a title alone.
  
  The longer form stays.
  
  Breaking changes, it throws:
  
  - \`search(undefined)\`: remove the call when there is no text.
  
  Breaking changes, no error:
  
  - \`match(game)\`: it now returns one game. Before, it returned three. For the others, write:
  
    \`\`\`ts
    await igdb.games.select("name").family(1942);
    \`\`\`
  - \`cache()\` on a ranking: it now keeps the ranking too.
  
  Each has its details above.
  
  Deprecated:
  
  - \`maxRows\` does nothing: remove it.
- 5d6e7f8: The types refuse an enum of another table.
  
  Breaking changes, in types only:
  
  - \`g.platforms.any(Genre.Shooter)\` no longer compiles: write \`g.genres\`.

### Patch Changes

- 9a8b7c6: \`cache()\` works in a page opened over http.
  
  It threw there.
- 0f1e2d3: An error names its field.

## 0.13.1

### Patch Changes

- 7c6b5a4: A fix.
`;

test("a release opens on what can break, what gives no error first, then on what is new and fixed", () => {
  const [newest] = sections(LOG) as [Section];
  expect(releaseNotes(newest, docs)).toBe(`Better search, fewer requests.

Four changes can ask you to change your code, two of them with no error. Search your code for each call below, in this order.

## Breaking changes

### Results change, with no error

- \`match(game)\`: it now returns one game. Before, it returned three. For the others, write:

  \`\`\`ts
  await igdb.games.select("name").family(1942);
  \`\`\`
- \`cache()\` on a ranking: it now keeps the ranking too.

### Now throws an error

- \`search(undefined)\`: remove the call when there is no text.

### TypeScript only

- \`g.platforms.any(Genre.Shooter)\` no longer compiles: write \`g.genres\`.

## Deprecated

- \`maxRows\` does nothing: remove it.

## New

- \`match()\` takes a title alone.
- The types refuse an enum of another table.

## Fixes and small changes

- \`cache()\` works in a page opened over http.
- An error names its field.

Every detail: [changelog](https://docs.example/changelog#v0.14.0).`);
});

test("a release of fixes alone says them, and where the details are", () => {
  const [, fix] = sections(LOG) as [Section, Section];
  expect(releaseNotes(fix, docs)).toBe(
    "## Fixes and small changes\n\n- A fix.\n\nEvery detail: [changelog](https://docs.example/changelog#v0.13.1).",
  );
});

test("one change that breaks code is said as one", () => {
  const notes =
    "### Minor Changes\n\n- 1a2b3c4: A change.\n  \n  Breaking changes, no error:\n  \n  - `a()`: it changes.";
  expect(releaseNotes({ version: "1.2.0", notes }, docs)).toStartWith(
    "One change can ask you to change your code, with no error. Search your code for the call below.\n\n## Breaking changes\n\n### Results change, with no error\n\n- `a()`: it changes.\n\n## New",
  );
});

test("the releases already out keep their text", () => {
  const out = sections(read("packages/igdb-kit/CHANGELOG.md"));
  const known = out.findIndex((section) => section.version === "0.14.1");
  expect(known).toBeGreaterThan(-1);
  for (const section of out.slice(known)) expect(notesOf(section, "igdb-kit", docs)).toBe(section.notes);
});

/** The lines of a changeset about code to change that its release would lose, or that a fix cannot bring. */
function unclear(changeset: string): string[] {
  const titles = [...Object.keys(GROUPS), "Deprecated"].filter((title) => listUnder(title, changeset).length);
  const sorted = /^"igdb-kit": patch$/m.test(changeset) ? [] : titles.map((title) => `${title}:`);
  return changeset
    .split("\n")
    .filter((line) => /\bbreaking\b|^deprecated\b/i.test(line) && !sorted.includes(line));
}

test("a changeset says how each change that breaks code shows, and asks for more than a fix", () => {
  const changeset = (kind: string, said: string) => `---\n"igdb-kit": ${kind}\n---\n\nA change.\n\n${said}\n`;
  expect(unclear(changeset("minor", "Breaking changes, no error:\n\n- `a()`: it changes."))).toEqual([]);
  expect(unclear(changeset("minor", "Deprecated:\n\n- `a()`: write `b()`."))).toEqual([]);
  for (const wrong of [
    changeset("patch", "Breaking changes, no error:\n\n- `a()`: it changes."),
    changeset("minor", "Breaking changes:\n\n- `a()`: it changes."),
    changeset("minor", "Breaking changes, no error: `a()` changes."),
    changeset("minor", "Breaking changes, no error:\n\n`a()` changes."),
    changeset("minor", "Deprecated: `a()`."),
  ])
    expect(unclear(wrong)).toHaveLength(1);

  const waiting = readdirSync(join(root, ".changeset")).filter((f) => f.endsWith(".md") && f !== "README.md");
  expect(waiting.flatMap((file) => unclear(read(`.changeset/${file}`)))).toEqual([]);
});
