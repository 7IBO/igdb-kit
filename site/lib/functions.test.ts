import { expect, test } from "bun:test";
import { appErrors, appFiles } from "../scripts/guide-app.ts";
import { topicText } from "./function-text";
import { guides, guideText, taught } from "./guides";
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
    const apps = all.filter(([, md]) => appFiles(md).size);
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

test("every page of functions leads to the guide that teaches it", async () => {
  const known = await taught();
  const read = TOPICS.flatMap((g) => g.topics.flatMap((t) => (t.read.length ? t.read : [`${t.slug}: none`])));
  expect(read.filter((at) => !known.has(`/guides/${at}`))).toEqual([]);
});
