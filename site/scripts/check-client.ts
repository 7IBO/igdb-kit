import { fileURLToPath } from "node:url";
import type { Browser } from "playwright";

const row = { id: 1942, name: "The Witcher 3: Wild Hunt" };

/**
 * What is wrong with igdb-kit itself in a page, where it asks through a proxy.
 * A browser refuses what Node.js and Bun let through, such as its `fetch`
 * called as another object's method.
 */
export async function client(browser: Browser, site: string): Promise<string[]> {
  const entry = fileURLToPath(new URL("../../packages/igdb-kit/src/index.ts", import.meta.url));
  const built = await Bun.build({ entrypoints: [entry], target: "browser" });
  // The site's own policy takes no script made in the page.
  const page = await browser.newPage({ bypassCSP: true });
  await page.route("**/api/igdb/games", (r) => r.fulfill({ json: [row] }));
  await page.goto(site);
  const found = await page.evaluate(
    async (code) => {
      const { createIGDB } = await import(URL.createObjectURL(new Blob([code], { type: "text/javascript" })));
      const igdb = createIGDB({ proxyUrl: "/api/igdb", retryTimeoutMs: 0 });
      return igdb.games
        .select("name")
        .findById(1942)
        .then((game: { name: string } | null) => game?.name, String);
    },
    await (built.outputs[0] as Blob).text(),
  );
  await page.close();
  return found === row.name ? [] : [`igdb-kit in a browser: ${found}`];
}
