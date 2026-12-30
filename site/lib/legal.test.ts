import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import path from "node:path";

const root = path.join(import.meta.dir, "../..");

/**
 * The legal notice leaves out its publisher's address, which French law allows to a site published on
 * a non-professional basis. A site joins this list when its link sells nothing for the publisher, asks
 * for nothing and leads to nothing else they make: otherwise the full notice goes in first (CLAUDE.md).
 * A site whose last link goes leaves the list.
 */
const LINKED = [
  "api-docs.igdb.com",
  "api.igdb.com",
  "dev.twitch.tv",
  "developers.cloudflare.com",
  "example.com",
  "github.com/7IBO/igdb-kit",
  "github.com/andshrew/PlayStation-Titles",
  "github.com/redis/ioredis",
  "i.ytimg.com",
  "id.twitch.tv",
  "igdb-kit.7ibo.dev",
  "images.igdb.com",
  "img.shields.io",
  "ja.wikipedia.org",
  "json-schema.org",
  "legal.twitch.com",
  "linear.app",
  "localhost",
  "modelcontextprotocol.io",
  "old.example.com",
  "opensource.org",
  "play.google.com",
  "schema.org",
  "store.playstation.com",
  "store.steampowered.com",
  "tanstack.com",
  "twitter.com",
  "upstash.com",
  "vercel.com",
  "www.anthropic.com",
  "www.cnil.fr",
  "www.databricks.com",
  "www.dataprivacyframework.gov",
  "www.gog.com",
  "www.igdb.com",
  "www.npmjs.com/package/@api-wrappers/igdb-wrapper",
  "www.npmjs.com/package/@carlosnc/igdb-sdk",
  "www.npmjs.com/package/@liry24/igdb",
  "www.npmjs.com/package/@phalcode/ts-igdb-client",
  "www.npmjs.com/package/igdb-api-node",
  "www.npmjs.com/package/igdb-kit",
  "www.spaceship.com",
  "www.thewitcher.com",
  "www.twitch.tv",
  "www.youtube.com",
];

/** What the docs' server calls and no page shows, in the one file that may name it: a tool that its author alone opens. */
const CALLED: Record<string, string> = { "console.7ibo.dev": "site/lib/console-errors.ts" };

/** What the docs and npm show: the texts, the changes to come, the comments of the functions, the site. */
const SHOWN = [
  "packages/igdb-kit/*.{md,txt,json}",
  "packages/igdb-kit/docs/*.md",
  "packages/igdb-kit/src/**/*.ts",
  ".changeset/*.md",
  "site/texts/*.md",
  "site/{app,components,lib}/**/*.{ts,tsx}",
];

/** On these two, the path says whose page it is. */
const SHARED = ["github.com", "www.npmjs.com"];
const LINK =
  /https?:\/\/([a-z0-9-]+(?:\.[a-z0-9-]+)*)((?:\/(?:@[\w-]+\/)?[\w-]+(?:\.[\w-]+)*){1,2})?([^\s)"'`<>\]]*)/gi;

test("the docs link to the sites of the list, and to no other", async () => {
  const found = new Set<string>();
  const paid: string[] = [];
  for (const pattern of SHOWN)
    for (const file of new Bun.Glob(pattern).scanSync({ cwd: root, dot: true })) {
      if (/\.(test|gen)\.tsx?$/.test(file)) continue;
      const text = await Bun.file(path.join(root, file)).text();
      for (const [link, host = "", page = "", rest = ""] of text.matchAll(LINK)) {
        if (CALLED[host] === file) continue;
        found.add(SHARED.includes(host) ? `${host}${page}`.replace(/\.git$/, "") : host);
        if (/[?&](ref|via|aff\w*|utm_\w+)=/i.test(rest)) paid.push(`${file}: ${link}`);
      }
    }
  expect([...found].sort()).toEqual(LINKED);
  expect(paid).toEqual([]);
});

test("nothing asks for money", async () => {
  expect(existsSync(path.join(root, ".github/FUNDING.yml"))).toBe(false);
  for (const file of ["package.json", "packages/igdb-kit/package.json", "site/package.json"])
    expect(Object.keys(await Bun.file(path.join(root, file)).json())).not.toContain("funding");
});
