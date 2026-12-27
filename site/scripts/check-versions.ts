import type { Browser, Page } from "playwright";
import { olders } from "../lib/older";

type Check = {
  browser: Browser;
  site: string;
  size: { viewport: { width: number; height: number } };
  /** Says what is wrong with a page as it stands. */
  look: (page: Page, where: string) => Promise<void>;
};

/**
 * What is wrong between the docs of an earlier version and the latest. The
 * search there leads to its own functions. Once the header offers it, the menu
 * opens each version on the page being read, or on its first page when it has
 * not got that one.
 */
export async function versions({ browser, site, size, look }: Check): Promise<string[]> {
  const problems: string[] = [];
  const [older] = await olders();
  if (!older) return problems;
  const page = await browser.newPage({ ...size, reducedMotion: "reduce" });
  const where = `the versions at ${size.viewport.width} px`;
  const arrives = async (to: string, how: string) => {
    await page
      .waitForURL(site + to, { timeout: 5000 })
      .catch(() => problems.push(`${where}: ${how} leads to ${page.url()}, ${to} expected`));
    const number = await page.locator(".top .ver").textContent();
    if ((number === `v${older.version}`) !== to.startsWith(older.base))
      problems.push(`${where}: the header says ${number} on ${to}`);
  };

  const result = `${older.base}/functions/releases#releaseDate`;
  await page.goto(`${site}${older.base}/guides/queries`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.locator(".dlg input").fill("releaseDate");
  await page.locator(`.dlg a[href="${result}"]`).first().click();
  await arrives(result, "its search");

  const number = page.locator(".top button.ver");
  if (!(await number.count())) return problems;
  for (const [from, version, to] of [
    [`${older.base}/functions/releases`, "Latest", "/functions/releases"],
    ["/guides/queries", older.version, `${older.base}/guides/queries`],
    ["/reference/games", older.version, older.base],
  ] as const) {
    await page.goto(site + from, { waitUntil: "networkidle" });
    await number.click();
    const menu = page.getByRole("dialog");
    await menu.waitFor();
    await look(page, `${where}, open`);
    await menu.getByRole("link", { name: version }).click();
    await menu.waitFor({ state: "detached" });
    await arrives(to, `${version} from ${from}`);
  }
  await page.close();
  return problems;
}
