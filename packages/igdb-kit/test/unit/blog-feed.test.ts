import { describe, expect, test } from "bun:test";
import { articleText, idsIn, issueOf, newArticles, parseFeed } from "../../scripts/blog-feed";

// Two items as Medium's feed sends them: CDATA titles, a tracking query on each link; the second
// lacks its date.
const FEED = `<?xml version="1.0" encoding="UTF-8"?><rss><channel><title>IGDB</title>
<item><title><![CDATA[API v4: image_type replaces artwork_type]]></title><link>https://medium.com/igdb/api-v4-b2?source=rss----1</link><guid isPermaLink="false">https://medium.com/p/b2</guid><pubDate>Tue, 24 Nov 2026 10:00:00 GMT</pubDate></item>
<item><title><![CDATA[Webhooks & popularity]]></title><link>https://medium.com/igdb/webhooks-a1?source=rss----1</link><guid isPermaLink="false">https://medium.com/p/a1</guid></item>
</channel></rss>`;

describe("blog feed", () => {
  test("reads each item's guid, title, link without its query, and day (empty when missing)", () => {
    expect(parseFeed(FEED)).toEqual([
      {
        id: "https://medium.com/p/b2",
        title: "API v4: image_type replaces artwork_type",
        link: "https://medium.com/igdb/api-v4-b2",
        published: "2026-11-24",
        text: "",
      },
      {
        id: "https://medium.com/p/a1",
        title: "Webhooks & popularity",
        link: "https://medium.com/igdb/webhooks-a1",
        published: "",
        text: "",
      },
    ]);
  });

  test("keeps the articles not seen yet, oldest first", () => {
    expect(newArticles(parseFeed(FEED), ["https://medium.com/p/a1"]).map((a) => a.id)).toEqual([
      "https://medium.com/p/b2",
    ]);
    expect(newArticles(parseFeed(FEED), []).map((a) => a.id)).toEqual([
      "https://medium.com/p/a1",
      "https://medium.com/p/b2",
    ]);
    expect(newArticles(parseFeed(FEED), ["https://medium.com/p/a1", "https://medium.com/p/b2"])).toEqual([]);
  });

  test("puts the article's text in its issue, and reads the article back from the issue's first line", () => {
    const [article] = parseFeed(FEED);
    if (!article) throw new Error("no article");
    const issue = issueOf({ ...article, text: "First.\n\nSee https://medium.com/p/ffff for more." });
    expect(issue.title).toBe("IGDB blog: API v4: image_type replaces artwork_type");
    expect(issue.body).toContain("First.\n\nSee https://medium.com/p/ffff");
    expect(idsIn(issue.body)).toEqual(["https://medium.com/p/b2"]);
    const noGuid = issueOf({
      ...article,
      id: "https://medium.com/igdb/x-1",
      title: "Thanks @someone, see #12",
    });
    expect(idsIn(noGuid.body)).toEqual(["https://medium.com/igdb/x-1"]);
    expect(noGuid.body.split("\n")[0]).toContain("Thanks @\u200bsomeone, see #\u200b12");
    expect(noGuid.title).toBe("IGDB blog: Thanks @\u200bsomeone, see #\u200b12");
    expect(parseFeed("<item><title>Two\n lines</title><guid>g</guid></item>")[0]?.title).toBe("Two lines");
  });

  test("turns an article into paragraphs that mention nobody and link no issue", () => {
    expect(articleText("<h3>New</h3><p>Ask @igdb about #12 or a/b#3.</p><p>Second<br>line</p>")).toBe(
      "New\n\nAsk @\u200bigdb about #\u200b12 or a/b#\u200b3.\n\nSecond\n\nline",
    );
    expect(articleText("<p>See https://github.com/a/b/issues/3</p>")).toBe(
      "See https://github\u200b.com/a/b/issues/3",
    );
  });

  test("reads Medium's spaced layout, with spaces inside CDATA and other tags in each item", () => {
    const spaced = `<rss><channel><title>
<![CDATA[ IGDB - Medium ]]>
</title><item>
<title>
<![CDATA[ Every Cover Tells a Story: Expanded Cover & Logo Data on IGDB ]]>
</title>
<link>https://medium.com/igdb/every-cover-tells-a-story-830a0faa9841?source=rss----6cd72f534b46---4</link>
<guid isPermaLink="false">https://medium.com/p/830a0faa9841</guid>
<category>
<![CDATA[ api ]]>
</category>
<pubDate>Fri, 07 Aug 2026 08:49:07 GMT</pubDate>
<content:encoded>
<![CDATA[ <p>The existing artwork_type field is now going to be deprecated.</p> ]]>
</content:encoded>
</item></channel></rss>`;
    expect(parseFeed(spaced)).toEqual([
      {
        id: "https://medium.com/p/830a0faa9841",
        title: "Every Cover Tells a Story: Expanded Cover & Logo Data on IGDB",
        link: "https://medium.com/igdb/every-cover-tells-a-story-830a0faa9841",
        published: "2026-08-07",
        text: "The existing artwork_type field is now going to be deprecated.",
      },
    ]);
  });

  test("finds no article in a page that is not a feed", () => {
    expect(parseFeed("<html><title>Just a moment...</title></html>")).toEqual([]);
  });
});

describe("blog feed run", () => {
  test("opens one issue per article not seen in the frozen list or an igdb-blog issue", async () => {
    const calls: { url: string; method: string; body?: string }[] = [];
    const realFetch = globalThis.fetch;
    const env = { token: process.env.GITHUB_TOKEN, repo: process.env.GITHUB_REPOSITORY };
    process.env.GITHUB_TOKEN = "t";
    process.env.GITHUB_REPOSITORY = "o/r";
    const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      calls.push({ url, method, ...(typeof init?.body === "string" ? { body: init.body } : {}) });
      if (url.includes("medium.com")) return new Response(FEED);
      if (url.includes("/issues?")) return json([{ body: "Published x: (https://medium.com/p/a1)." }]);
      if (url.endsWith("/labels")) return json({}, 422);
      return json({ number: 7 }, 201);
    }) as typeof fetch;
    const logs: string[] = [];
    const log = console.log;
    console.log = (line: string) => logs.push(line);
    try {
      const { main } = await import("../../scripts/blog-feed");
      expect(await main()).toBe(0);
    } finally {
      globalThis.fetch = realFetch;
      console.log = log;
      if (env.token === undefined) delete process.env.GITHUB_TOKEN;
      else process.env.GITHUB_TOKEN = env.token;
      if (env.repo === undefined) delete process.env.GITHUB_REPOSITORY;
      else process.env.GITHUB_REPOSITORY = env.repo;
    }
    const created = calls.filter((c) => c.method === "POST" && c.url.endsWith("/issues"));
    expect(created.map((c) => JSON.parse(c.body ?? "{}").title)).toEqual([
      "IGDB blog: API v4: image_type replaces artwork_type",
    ]);
    expect(JSON.parse(created[0]?.body ?? "{}").labels).toEqual(["igdb-blog"]);
    expect(logs.join("\n")).toContain(
      "[API v4: image_type replaces artwork_type](https://medium.com/igdb/api-v4-b2), #7",
    );
  });
});
