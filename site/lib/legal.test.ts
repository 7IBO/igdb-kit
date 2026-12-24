import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import path from "node:path";

const root = path.join(import.meta.dir, "../..");

/**
 * The legal notice shows no address, which French law allows to a site that belongs to no business.
 * A host joins this list when its link sells nothing for the publisher, asks for nothing and leads to
 * nothing else they make. Otherwise the notice changes first: CLAUDE.md says how.
 */
const LINKED = [
  "api-docs.igdb.com",
  "api.igdb.com",
  "dev.twitch.tv",
  "example.com",
  "github.com/7IBO/igdb-kit",
  "github.com/andshrew/PlayStation-Titles",
  "github.com/redis/ioredis",
  "id.twitch.tv",
  "igdb-kit.7ibo.dev",
  "images.igdb.com",
  "img.shields.io",
  "legal.twitch.com",
  "localhost",
  "modelcontextprotocol.io",
  "opensource.org",
  "schema.org",
  "store.playstation.com",
  "store.steampowered.com",
  "upstash.com",
  "vercel.com",
  "www.anthropic.com",
  "www.cnil.fr",
  "www.dataprivacyframework.gov",
  "www.igdb.com",
  "www.npmjs.com",
  "www.spaceship.com",
  "www.twitch.tv",
  "www.youtube.com",
];

/** What the docs serve: the package's own texts, the changes to come, the site's texts and code. */
const SERVED = [
  "packages/igdb-kit/*.{md,txt,json}",
  "packages/igdb-kit/docs/*.md",
  ".changeset/*.md",
  "site/texts/*.md",
  "site/{app,components,lib}/**/*.{ts,tsx}",
];

test("the docs link to no site that the legal notice does not allow for", async () => {
  const found = new Set<string>();
  for (const pattern of SERVED)
    for (const file of new Bun.Glob(pattern).scanSync({ cwd: root, dot: true })) {
      if (/\.(test|gen)\.tsx?$/.test(file)) continue;
      const text = await Bun.file(path.join(root, file)).text();
      for (const [, host, repo] of text.matchAll(/https?:\/\/([a-z0-9.-]+)((?:\/[\w.-]+){2})?/gi))
        found.add(host === "github.com" ? `${host}${repo ?? ""}`.replace(/\.git$/, "") : (host ?? ""));
    }
  expect([...found].sort()).toEqual(LINKED);
});

test("nothing asks for money", async () => {
  expect(existsSync(path.join(root, ".github/FUNDING.yml"))).toBe(false);
  for (const file of ["package.json", "packages/igdb-kit/package.json", "site/package.json"])
    expect(Object.keys(await Bun.file(path.join(root, file)).json())).not.toContain("funding");
});
