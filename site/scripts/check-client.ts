import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Browser } from "playwright";

const row = { id: 1942, name: "The Witcher 3: Wild Hunt" };
const src = fileURLToPath(new URL("../../packages/igdb-kit/src/", import.meta.url));

/**
 * What is wrong with igdb-kit itself in a page, where it asks through a proxy.
 * A browser refuses what Node.js and Bun let through, such as its `fetch`
 * called as another object's method.
 */
export async function client(browser: Browser, site: string): Promise<string[]> {
  const problems: string[] = [];
  for (const entry of ["index", "browser"]) {
    const { outputs } = await Bun.build({
      entrypoints: [`${src}${entry}.ts`],
      target: "browser",
      splitting: true,
    });
    const files = new Map(outputs.map((file) => [path.basename(file.path), file]));
    // The site's own policy takes no script that is not its own.
    const page = await browser.newPage({ bypassCSP: true });
    await page.route("**/api/igdb/games", (r) => r.fulfill({ json: [row] }));
    await page.route("**/kit/*", async (r) => {
      const file = files.get(path.basename(r.request().url()));
      await r.fulfill({ contentType: "text/javascript", body: await file?.text() });
    });
    await page.goto(site);
    const found = await page.evaluate(async (file) => {
      const { createIGDB } = await import(file);
      const igdb = createIGDB({ proxyUrl: "/api/igdb", retryTimeoutMs: 0 });
      try {
        const game = await igdb.games.select("name").findById(1942);
        // The code of removed() comes at this call, in `igdb-kit/browser`.
        return `${game?.name}, ${(await igdb.games.removed([1942])).length} removed`;
      } catch (error) {
        return String(error);
      }
    }, `/kit/${entry}.js`);
    await page.close();
    if (found !== `${row.name}, 0 removed`) problems.push(`igdb-kit's ${entry} in a browser: ${found}`);
  }
  return problems;
}
