import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { from, GROUPS, lf, releaseNotes, releasesOf, type Section, sections } from "./release-notes";

const root = join(import.meta.dir, "..");
const read = (path: string) => lf(readFileSync(join(root, path), "utf8"));
const docs = "https://docs.example";

const LOG = `# igdb-kit

## 0.14.0

### Major Changes

- 3c4d5e6: \`byGame()\` is gone.
  
  Breaking changes, it throws:
  
  - \`byGame()\`: it throws a \`TypeError\`. Write \`where()\`.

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
  
  Breaking changes, another error:
  
  - \`limit(NaN)\`: it now fails at the \`await\`. Before, it failed as you wrote it.
  
  Deprecated:
  
  - \`maxRows\`: it does nothing. Remove it.
- 5d6e7f8: The types refuse an enum of another table.
  
  Breaking changes, in types only:
  
  - \`g.platforms.any(Genre.Shooter)\`: it no longer compiles. Write \`g.genres\`.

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

Six changes can ask you to change your code, two of them with no error. Once upgraded, run your type check, then search your code for each call below, in this order.

## Breaking changes

### Results change, with no error

- \`match(game)\`: it now returns one game. Before, it returned three. For the others, write:

  \`\`\`ts
  await igdb.games.select("name").family(1942);
  \`\`\`
- \`cache()\` on a ranking: it now keeps the ranking too.

### The error changes

- \`limit(NaN)\`: it now fails at the \`await\`. Before, it failed as you wrote it.

### Now throws an error

- \`byGame()\`: it throws a \`TypeError\`. Write \`where()\`.
- \`search(undefined)\`: remove the call when there is no text.

### TypeScript only

- \`g.platforms.any(Genre.Shooter)\`: it no longer compiles. Write \`g.genres\`.

## Deprecated

- \`maxRows\`: it does nothing. Remove it.

## New and changed

- \`byGame()\` is gone.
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

test("one change that breaks code is said as one, and one of types is left to the type check", () => {
  // The space after the colon is one that an editor leaves.
  const notes = (title: string) =>
    `### Minor Changes\n\n- 1a2b3c4: A change.\n  \n  ${title}: \n  \n  - \`a()\`: it changes.`;
  const opening = (title: string) =>
    releaseNotes({ version: "1.2.0", notes: notes(title) }, docs).split("\n")[0];
  expect(opening("Breaking changes, no error")).toBe(
    "One change can ask you to change your code, with no error. Once upgraded, run your type check, then search your code for the call below.",
  );
  expect(opening("Breaking changes, in types only")).toBe(
    "One change can ask you to change your code, in types only: your type check shows where.",
  );
});

test("the releases already out keep their text, and the next ones have this form", () => {
  const out = releasesOf(from(join(root, "packages/igdb-kit")));
  const known = out.findIndex(({ version }) => version === "0.14.1");
  expect(known).toBeGreaterThan(-1);
  // 0.14.0 alone has a text of its own: the others say what the changelog says.
  expect(readdirSync(join(root, "packages/igdb-kit/releases"))).toEqual(["0.14.0.md"]);
  const changelog = sections(read("packages/igdb-kit/CHANGELOG.md"));
  const notes = new Map(changelog.map((section) => [section.version, section.notes]));
  notes.set("0.14.0", read("packages/igdb-kit/releases/0.14.0.md").trim());
  for (const { version, tag, title, body } of out.slice(0, known + 1)) {
    expect([tag, title]).toEqual([`igdb-kit@${version}`, `igdb-kit ${version}`]);
    expect(body).toBe(notes.get(version) || title);
  }

  const next = "### Patch Changes\n\n- 7c6b5a4: A fix.\n  \n  Its details.";
  const versions = ["0.14.2", "0.15.0", "1.0.0"];
  const files: Record<string, string> = {
    "package.json": JSON.stringify({ name: "igdb-kit", homepage: docs }),
    "CHANGELOG.md": versions.map((version) => `## ${version}\n\n${next}\n`).join("\n"),
  };
  const later = releasesOf((file) => files[file]);
  expect(later.map(({ body }) => body)).toEqual(
    versions.map((version) => releaseNotes({ version, notes: next }, docs)),
  );
  expect(() => releasesOf(from(root))).toThrow("No CHANGELOG.md");
});

test("the release job installs nothing, and the notes need nothing installed", () => {
  const seen = new Set<string>();
  const walk = (file: string) => {
    if (seen.has(file)) return;
    seen.add(file);
    for (const { path } of new Bun.Transpiler({ loader: "ts" }).scanImports(read(file)))
      if (path.startsWith(".")) walk(`${join(dirname(file), path)}.ts`);
      else expect(`${file}: ${path}`).toStartWith(`${file}: node:`);
  };
  walk("scripts/sync-releases.ts");
  expect([...seen]).toContain("site/lib/releases.ts");
});

const LABELS = [...Object.keys(GROUPS), "Deprecated"].map((title) => `${title}:`);
/** A line that announces a list as an older changeset did, or by its title in a release. */
const ANNOUNCES = new RegExp(
  `^\\W*(?:breaking|deprecated|behaviou?r changes?)\\b|^\\W*(?:another error|${Object.values(GROUPS).join("|")})\\W*$`,
  "i",
);

/** The lines of a changeset that its release would lose, or whose place in it would be wrong. */
function unclear(changeset: string): string[] {
  const lines = changeset.split("\n").map((line) => line.trimEnd());
  const start = lines.findIndex((line) => LABELS.includes(line));
  if (start === -1)
    return lines.filter(
      (line) =>
        ANNOUNCES.test(line) ||
        /(?<!\bnot a |\bno |\bnon-)\bbreaking change|\b(?:is|are) (?:now )?deprecated\b/i.test(line),
    );
  const lists = lines.slice(start);
  return [
    // A fix asks for no change of code.
    ...lines.filter((line) => /^["']?igdb-kit["']?: *["']?patch\b/.test(line)),
    ...lines.slice(0, start).filter((line) => ANNOUNCES.test(line)),
    // A label starts at the margin: indented, it is a line of the item above.
    ...lists.filter((line) => LABELS.includes(line.trim()) && !LABELS.includes(line)),
    // It has items under it, and nothing but items and what is indented under them comes after.
    ...lists.filter(
      (line, i) =>
        LABELS.includes(line) &&
        !lists
          .slice(i + 1)
          .find(Boolean)
          ?.startsWith("- "),
    ),
    ...lists.filter((line) => line && !LABELS.includes(line) && !/^- `|^ {2}/.test(line)),
  ];
}

test("a changeset that asks for a change of code ends on lists that its release keeps whole", () => {
  const changeset = (said: string, kind = '"igdb-kit": minor') =>
    `---\n${kind}\n---\n\nA change.\n\n${said}\n`;
  const list = "Breaking changes, no error:\n\n- `a()`: it changes.";
  for (const right of [
    list,
    `${list}\n- \`b()\`: it changes. Write:\n\n  \`\`\`ts\n  c();\n\n  d();\n  \`\`\`\n  \n  - one\n\nDeprecated:\n\n- \`e()\`: write \`f()\`.`,
    `The deprecated \`a()\` is gone, a breaking change.\n\n${list}`,
    `${list}\n\n  \`\`\`ts\n  \tb();\n  \`\`\``,
    "This is not a breaking change: there is no breaking change. It works without breaking the order.",
    "The fields that IGDB calls deprecated are read again.",
  ])
    expect(unclear(changeset(right))).toEqual([]);
  for (const wrong of [
    "Breaking changes:\n\n- `a()`: it changes.",
    "Breaking changes, no error: `a()` changes.",
    "Breaking changes, no error:\n\n`a()` changes.",
    "Breaking: `a()` changes.",
    "Behavior change: `a()` changes.",
    "Deprecated: `a()`.",
    "`a()` is deprecated.",
    `Breaking changes:\n\n${list}`,
    `${list}\nIt wraps.\n- \`b()\`: it changes.`,
    `${list}\n\nAnother error:\n\n- \`b()\`: it changes.`,
    `${list}\n\n  Breaking changes, it throws:\n\n- \`b()\`: it throws.`,
    `${list}\n\n  Deprecated:\n\n- \`b()\`: write \`a()\`.`,
    `Now throws an error:\n\n- \`b()\`: it throws.\n\n${list}`,
    "Results change, with no error:\n\n- `a()`: it changes.",
    "### TypeScript only\n\n- `a()`: it changes.",
    `${list}\n* \`b()\`: it changes.`,
    `${list}\n- After \`b()\`, it changes.`,
    `${list}\n\nEach has its details above.`,
    `${list}\n\nDeprecated:`,
  ])
    expect(unclear(changeset(wrong))).not.toEqual([]);
  for (const kind of ['"igdb-kit": patch', "'igdb-kit': patch", 'igdb-kit: "patch"'])
    expect(unclear(changeset(list, kind))).toEqual([kind]);

  const waiting = readdirSync(join(root, ".changeset")).filter((f) => f.endsWith(".md") && f !== "README.md");
  expect(
    waiting.flatMap((file) => unclear(read(`.changeset/${file}`))),
    "A release would lose these lines or misplace them: CONTRIBUTING.md says how to write a changeset",
  ).toEqual([]);
});
