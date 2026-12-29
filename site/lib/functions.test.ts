import { expect, test } from "bun:test";
import { appErrors, appFiles } from "../scripts/guide-app.ts";
import { asPage, topicText } from "./function-text";
import { guides, guideText, taught } from "./guides";
import { functionTopic } from "./md";
import { TOPICS } from "./topics";

// Which function goes under which topic, and what each comment says, are held by igdb-kit's own tests.

/** TypeScript reads Next.js and the library: close to Bun's five seconds alone, over them on a busy machine. */
const COMPILED_MS = 60_000;

test(
  "the files a guide gives make an app that compiles",
  async () => {
    const all = await Promise.all(
      (await guides()).map(async (g) => [g.slug, await guideText(g.slug)] as const),
    );
    // Those of Frameworks make an app for each: lib/frameworks.test.ts holds them.
    const apps = all.filter(([slug, md]) => slug !== "frameworks" && appFiles(md).size);
    expect(apps.map(([slug]) => slug)).toContain("nextjs");
    expect(apps.flatMap(([slug, md]) => appErrors(md).map((e) => `${slug}: ${e}`))).toEqual([]);
    // It reads the files together: a field one of them no longer selects is missed by the other.
    const nextjs = all.find(([slug]) => slug === "nextjs")?.[1] ?? "";
    expect(appErrors(nextjs.replace(/"summary",\s*/, ""))).toEqual([
      expect.stringMatching(/^app\/games\/\[slug\]\/page\.tsx:\d+ Property 'summary' does not exist/),
    ]);
  },
  COMPILED_MS,
);

test("a page of functions is written whole: no empty type, no internal name", async () => {
  for (const t of TOPICS.flatMap((g) => g.topics)) {
    const text = (await topicText(t.slug, false)).replace(/```[\s\S]*?```/g, "");
    const page = await topicText(t.slug, true);
    expect(page).not.toMatch(/\bundefined<|\[object/);
    expect(text).not.toMatch(/undefined\b(?! |`|,|\.)|(?<!`)``(?!`)|Requires<|\[object/);
  }
});

test("a page says where each of its functions is imported from, the few of another module by name", async () => {
  expect(await topicText("stores", false)).toContain(
    "Imported from `igdb-kit`, but `redisCache()`, `redisTokenStore()`, `redisLimiter()`, `RedisLimiter` and `redisCommand()` from `igdb-kit/redis`.",
  );
});

test("an option has its default beside its name, and in the Markdown that a kept page is drawn from", async () => {
  const names = (page: string) => [...page.matchAll(/<div><dt>(.*?)<\/dt>/gs)].map(([, name = ""]) => name);
  let defaults = 0;
  for (const t of TOPICS.flatMap((g) => g.topics)) {
    const own = names(await topicText(t.slug, true));
    expect(names(asPage(await topicText(t.slug, false)).text)).toEqual(own);
    defaults += own.filter((name) => name.includes('<span class="by">= ')).length;
  }
  expect(defaults).toBeGreaterThan(60);
  const said = names(await topicText("releases", true)).join("\n");
  expect(said).toContain('<code>fallback <span class="by">= true</span></code>');
  expect(said).toContain("<code>locale?</code>");
  expect(await topicText("query", true)).toContain(
    '<code>sort(field, direction: "asc" | "desc" = "asc")</code>',
  );
  // The call says those of the options too, and one is never read as HTML.
  expect(await topicText("images", true)).toContain('size = "thumb", { retina = false, format = "jpg" })');
  const kept =
    '| Option | Type | Default | |\n|---|---|---|---|\n| `join` | `string` | `"<br>"` | Between two. |';
  expect(names(asPage(kept).text)).toEqual([
    '<code>join <span class="by">= "&lt;br>"</span></code> <span class="ty"><span>string</span></span>',
  ]);
});

test("a sentence that announces a list has it under it, before the options and what a click shows", async () => {
  for (const t of TOPICS.flatMap((g) => g.topics)) {
    const announced = (await topicText(t.slug, true)).matchAll(
      /^(?!\*\*Returns\*\*).*:\n\n<(?:dl|details)\b/gm,
    );
    expect([...announced].map(([line]) => line)).toEqual([]);
  }
});

test("where() shows the function it takes, not the text it takes too", async () => {
  expect(await topicText("query", true)).toContain("<code>where((fields) => condition)</code>");
  expect(await topicText("query", false)).toContain("where((fields) => condition)");
});

test("what few readers need is a line each at the end of its page, whole in its Markdown", async () => {
  const topics = TOPICS.flatMap((g) => g.topics).filter((t) => t.rare);
  expect(topics.length).toBeGreaterThan(0);
  for (const { slug, rare = [] } of topics) {
    const html = await functionTopic(slug);
    const last = html.slice(html.lastIndexOf("<h2"));
    expect(last).toStartWith('<h2 id="rarely-needed"');
    // Its address is that of the line, which nothing hides.
    expect([...last.matchAll(/<(?:li|details class="fold") id="([^"]+)"/g)].map(([, id]) => id)).toEqual(
      rare,
    );
    const text = await topicText(slug, false);
    expect([...text.matchAll(/^## (\w+)/gm)].map(([, name]) => name).slice(-rare.length)).toEqual(rare);
  }
});

test("every page of functions leads to the guide that teaches it", async () => {
  const known = await taught();
  const read = TOPICS.flatMap((g) => g.topics.flatMap((t) => (t.read.length ? t.read : [`${t.slug}: none`])));
  expect(read.filter((at) => !known.has(`/guides/${at}`))).toEqual([]);
});
