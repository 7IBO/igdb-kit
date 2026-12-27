import { expect, test } from "bun:test";
import { exampleErrors } from "../../packages/igdb-kit/scripts/functions/examples.ts";
import { packageFile, slugOf } from "./guides";
import { igdbText, llmsFullText, llmsText, markdownPages } from "./markdown";
import { render } from "./md";
import { olders } from "./older";
import { mdPath, SITE } from "./site";

const pages = await Promise.all(
  (await markdownPages()).map(async (p) => [mdPath(p.path), await p.text()] as const),
);
const files = [
  ["/llms.txt", await llmsText()],
  ["/llms-full.txt", await llmsFullText()],
  ["/igdb.md", await igdbText()],
  ["/openapi.json", ""],
] as const;
const texts = new Map<string, string>([...pages, ...files]);

/** A text without its code, whose brackets are not links. */
const prose = (md: string) =>
  md.replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]*`/g, (c) => c.replace(/[[\]()]/g, "_"));
const heads = (md: string) => new Set([...prose(md).matchAll(/^#+ (.+)$/gm)].map(([, h = ""]) => slugOf(h)));

test("every page has its Markdown, under one title and the way to the others", async () => {
  expect(pages.length).toBeGreaterThan(125);
  const before = await olders();
  for (const [at, md] of pages) {
    expect([at, prose(md).match(/^# /gm)?.length]).toEqual([at, 1]);
    // llms.txt lists the latest docs: a page of an earlier version leads to the lists of its own.
    const own = before.find((v) => at.replace(/\.md$/, "/").startsWith(`${v.base}/`));
    const others = own ? `${SITE}${own.base}/functions.md` : `${SITE}/llms.txt`;
    expect([at, md.split("\n")[2]]).toEqual([at, expect.stringContaining(others)]);
  }
});

test("a link in the Markdown is whole, and leads to a page and a section that exist", () => {
  const lost: string[] = [];
  for (const [at, md] of texts)
    for (const [, href = ""] of prose(md).matchAll(/\]\(([^)\s]+)\)/g)) {
      const [address = "", hash] = href.split("#");
      if (address && !address.startsWith(SITE)) {
        if (!/^(https:\/\/|mailto:)/.test(address)) lost.push(`${at}: ${href}`);
        continue;
      }
      const to = address ? address.slice(SITE.length) : at;
      const text = texts.get(to);
      // A query ready to run opens on the site itself.
      if (text === undefined && !to.includes("?q=")) lost.push(`${at}: ${href}`);
      // A function's own place is an anchor of the page: its name is in the text.
      const named = /^fn-(\w+)$/.exec(hash ?? "")?.[1];
      if (text && hash && !(named ? text.includes(named) : heads(text).has(slugOf(hash))))
        lost.push(`${at}: ${href}`);
    }
  expect(lost).toEqual([]);
});

test("the calls of llms.txt compile", async () => {
  const text = await packageFile("llms.txt");
  const calls = [
    ...text.replace(/```[\s\S]*?```/g, "").matchAll(/`((?:for await|igdb\.|localizedName\().+?)`/g),
  ]
    .map(([, code = ""]) => (code.startsWith("for") ? `${code} {}` : code))
    .filter((code) => /[({]/.test(code));
  expect(calls.length).toBeGreaterThan(8);
  const blocks = [...calls.map((c) => `\`\`\`ts\n${c}\n\`\`\``), ...(text.match(/```ts[\s\S]*?```/g) ?? [])];
  expect(exampleErrors(blocks.map((doc) => ({ key: "llms.txt", doc })))).toEqual([]);
});

test("a page read as text keeps the lines of its code, and its comments as comments", async () => {
  const code =
    "const game = await igdb.games.first(); // one row\n// The name can be missing.\nshow(game?.name);\n";
  const html = await render(`\`\`\`ts\n${code}\`\`\`\n`);
  const text = (/<pre[^>]*>([\s\S]*?)<\/pre>/.exec(html)?.[1] ?? "").replace(/<[^>]+>/g, "");
  expect(text.replace(/&quot;/g, '"')).toBe(code);
});
