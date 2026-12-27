import type { Browser, Page } from "playwright";
import { versions as offered, olders } from "../lib/older";
import { mdPath } from "../lib/site";
import { nameOf, pageOf, type Version } from "../lib/versions";

type Check = {
  browser: Browser;
  site: string;
  size: { viewport: { width: number; height: number } };
  /** Says what is wrong with a page as it stands. */
  look: (page: Page, where: string) => Promise<void>;
};

/** What the pages of the earlier versions answer: no search engine lists them, and an assistant knows what it reads. */
export async function addresses(site: string): Promise<string[]> {
  const problems: string[] = [];
  const markdown = { headers: { accept: "text/markdown" } };
  const read = async (address: string, how?: RequestInit) => {
    const r = await fetch(site + address, how);
    if (!r.ok) problems.push(`${address} answers ${r.status}${how ? " when asked for Markdown" : ""}`);
    return { text: await r.text(), hidden: r.headers.get("x-robots-tag") === "noindex" };
  };
  for (const v of await olders()) {
    await read(`${v.base}/search.json`, markdown);
    const functions = v.functions.flatMap((g) => g.topics.map((t) => t.path));
    await Promise.all(
      [...v.pages.keys()].map(async (page) => {
        const file = mdPath(page);
        const [html, own, ...asked] = await Promise.all([
          read(page),
          read(file),
          read(file, markdown),
          read(page, markdown),
        ]);
        const wrong = (what: string) => problems.push(`${page} ${what}`);
        if (!html.text.includes('<meta name="robots" content="noindex')) wrong("can be listed");
        if (!own.hidden) wrong("can be listed as Markdown");
        if (html.text.includes("data-run=")) wrong("runs an example, on the latest igdb-kit");
        if (html.text.split("<h2 ").length > 2 && !html.text.includes('aria-label="On this page"'))
          wrong("does not list its sections");
        // Its note alone leads to the latest docs from what this version has too.
        const out = [...html.text.matchAll(/ href="(\/(?:guides|functions)\b[^"#]*)/g)]
          .map(([, to = ""]) => v.base + to)
          .find((to) => to !== page && v.pages.has(to));
        if (out) wrong(`leads to the latest docs for ${out}`);
        const at = functions.indexOf(page);
        for (const [rel, to] of [
          ["prev", functions[at - 1]],
          ["next", functions[at + 1]],
        ] as const) {
          const link = html.text.match(new RegExp(`<a\\b[^>]*\\brel="${rel}"[^>]*>`))?.[0] ?? "";
          const href = /\bhref="([^"]*)"/.exec(link)?.[1];
          if (at >= 0 && href !== to) wrong(`has ${href} as its ${rel}, not ${to}`);
        }
        if (!own.text.includes(`> From the docs of igdb-kit ${v.minor}, an earlier version.`))
          wrong("does not say its version as Markdown");
        if (asked.some((a) => a.text !== own.text)) wrong(`asked for as Markdown is not ${file}`);
      }),
    );
  }
  return problems;
}

/** What stands around a page: the version, then where its name, its section and its line in the menu lead. */
const frame = () => [
  location.pathname + location.hash,
  document.querySelector(".top .ver")?.textContent,
  ...[".brand", ".side-nav [aria-current]", ".side a[aria-current]:not(.side-nav a)"].map((marked) =>
    document.querySelector(marked)?.getAttribute("href"),
  ),
];

/**
 * What is wrong between the docs of an earlier version and the latest. Its
 * reader stays on it: its search, the reference and a wrong address lead back
 * to its own pages. Once the header offers it, the menu opens each version on
 * the part being read, or on its first page when it has not got that page.
 */
export async function versions({ browser, site, size, look }: Check): Promise<string[]> {
  const problems: string[] = [];
  const all = await offered();
  const [latest, ...before] = all as [Version, ...Version[]];
  // The one kept before the next version is out is in no menu yet.
  const older = before.find((v) => !v.early) ?? before[0];
  if (!older) return problems;
  const page = await browser.newPage({ ...size, reducedMotion: "reduce" });
  const where = `the versions at ${size.viewport.width} px`;
  page.on("pageerror", (e) => problems.push(`${where}: ${page.url()} throws ${e.message}`));
  const opens = (address: string) => page.goto(site + address, { waitUntil: "networkidle" });
  /** Where a click leads, and that what stands around the page is of the version being read. */
  const arrives = async (how: string, to: string, at: Version) => {
    const [path = ""] = to.split("#");
    const section = /^\/(functions|reference)\b/.exec(pageOf(path, all))?.[1] ?? "guides";
    const own = section === "reference" ? "" : at.base;
    const right = JSON.stringify([to, nameOf(at), at.base || "/", `${own}/${section}`, path]);
    let said = "";
    for (let n = 0; said !== right && n < 50; n++) {
      if (n) await page.waitForTimeout(100);
      // From the page of a wrong address, Next.js loads the next one whole: there is no page for a moment.
      said = JSON.stringify(await page.evaluate(frame).catch(() => null));
    }
    if (said !== right) problems.push(`${where}, ${how}: ${said}, not ${right}`);
  };
  /** One of the four sections: in the bar, or in the menu where it has no room for them. */
  const section = async (name: string) => {
    const menu = page.getByRole("button", { name: "Menu", exact: true });
    if (await menu.isVisible()) await menu.click();
    await page.getByRole("navigation", { name: "Sections" }).getByRole("link", { name }).click();
  };

  const { base } = older;
  const found = "/functions/releases#releaseDate";
  await opens(`${base}/guides/queries`);
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.locator(".dlg input").fill("releaseDate");
  await page.locator(`.dlg a[href="${base}${found}"]`).first().click();
  await arrives("its search", base + found, older);
  await page.locator(".older a").first().click();
  await arrives("its way to the latest", "/functions/releases", latest);

  await opens(`${base}/guides/queries`);
  await section("API reference");
  await page.waitForURL(`${site}/reference**`);
  await arrives("the reference", new URL(page.url()).pathname, older);
  await section("Functions");
  await arrives("back from the reference", `${base}/functions`, older);
  await opens(`${base}/guides/migratin`);
  await page.locator(".lost li a").first().click();
  await arrives("a wrong address", `${base}/guides/migrating`, older);

  if (await page.locator("button.ver").count())
    for (const [from, name, to, at] of [
      [base + found, "Latest", found, latest],
      ["/guides/queries#filtering", nameOf(older), `${base}/guides/queries#filtering`, older],
      ["/reference/games", nameOf(older), base, older],
    ] as const) {
      await opens(from);
      await page.locator(".top .ver").click();
      const menu = page.getByRole("dialog");
      await menu.waitFor();
      await look(page, `${where}, open`);
      await menu.getByRole("link", { name }).click();
      await menu.waitFor({ state: "detached" });
      await arrives(`${name} from ${from}`, to, at);
    }
  await page.close();
  return problems;
}
