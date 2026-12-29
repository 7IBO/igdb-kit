import type { Browser, Locator, Page } from "playwright";
import { versions as offered, olders } from "../lib/older";
import { mdPath } from "../lib/site";
import { nameOf, pageOf, sameIn, type Version } from "../lib/versions";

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
/** How the header shows the version: its colour, and where the sections start after it. */
const header = () => ({
  colour: getComputedStyle(document.querySelector(".top .ver") as Element).color,
  sections: document.querySelector(".top nav")?.getBoundingClientRect().left,
});

/**
 * What is wrong between the docs of an earlier version and the latest. Its
 * reader stays on it: its search, a wrong address and the pages told once for
 * every version lead back to its own. Once the header offers it, the menu opens
 * each version on the part being read, or on its first page when it has not got
 * that page.
 */
export async function versions({ browser, site, size, look }: Check): Promise<string[]> {
  const problems: string[] = [];
  const all = await offered();
  const [latest, ...before] = all as [Version, ...Version[]];
  // The one kept before the next version is out is in no menu yet.
  const shown = all.filter((v) => !v.early);
  const older = shown[1] ?? before[0];
  if (!older) return problems;
  const page = await browser.newPage({ ...size, reducedMotion: "reduce" });
  const wrong = (what: string) => problems.push(`the versions at ${size.viewport.width} px${what}`);
  page.on("pageerror", (e) => wrong(`: ${page.url()} throws ${e.message}`));
  const opens = (address: string) => page.goto(site + address, { waitUntil: "networkidle" });
  /** Where a click leads, and that what stands around the page is of the version being read. */
  const arrives = async (how: string, to: string, at: Version) => {
    const [path = ""] = to.split("#");
    // The three sections of the menu: the changelog is a line of the guides, and the reference is led to as a whole.
    const section = /^\/(functions|reference)\b/.exec(pageOf(path, all))?.[1] ?? "guides";
    const own = section === "reference" ? "" : at.base;
    const right = JSON.stringify([to, nameOf(at), at.base || "/", `${own}/${section}`, path]);
    let said = "";
    for (let n = 0; said !== right && n < 50; n++) {
      if (n) await page.waitForTimeout(100);
      // From the page of a wrong address, Next.js loads the next one whole: there is no page for a moment.
      said = JSON.stringify(await page.evaluate(frame).catch(() => null));
    }
    if (said !== right) wrong(`, ${how}: ${said}, not ${right}`);
  };
  /** Presses where it stands: Playwright's own click first brings what is under the header to the middle of the page. */
  const press = async (what: Locator) => {
    let box = await what.boundingBox();
    for (let n = 0, was = ""; n < 40 && was !== JSON.stringify(box); n++) {
      was = JSON.stringify(box);
      await page.waitForTimeout(50);
      box = await what.boundingBox();
    }
    if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  };
  /** One of the sections: in the bar, or in the menu where a phone's bar has no room for them. */
  const section = async (name: string) => {
    const menu = page.getByRole("button", { name: "Menu", exact: true });
    const sections = page.getByRole("navigation", { name: "Sections" });
    if (await menu.isVisible()) await menu.click();
    await sections.waitFor();
    const link = sections.getByRole("link", { name });
    if (await link.count()) return link.click();
    // On a phone the changelog is a line of the guides' list.
    await sections.getByRole("link", { name: "Guides" }).click();
    await page.waitForURL("**/guides");
    await sections.waitFor({ state: "hidden" });
    await menu.click();
    await page.locator('.side a[href="/changelog"]').click();
  };
  /** The reference, on its first page or on its first table: the header has room for the shorter way. */
  const reference = async () => {
    await section("API reference");
    await page.waitForURL(`${site}/reference**`);
    return new URL(page.url()).pathname;
  };

  const { base } = older;
  const found = "/functions/releases#releaseDate";
  await opens(`${base}/guides/queries`);
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.locator(".dlg input").fill("releaseDate");
  await page.locator(`.dlg a[href="${base}${found}"]`).first().click();
  await arrives("its search", base + found, older);
  const own = await page.evaluate(header);
  await page.locator(".older a").first().click();
  await arrives("its way to the latest", "/functions/releases", latest);
  const now = await page.evaluate(header);
  if (own.colour === now.colour) wrong(": its number has the colour of the latest's");
  // The tenth fix of a version takes 6 px more than the room its number has.
  if (Math.abs((own.sections ?? 0) - (now.sections ?? 0)) > 8)
    wrong(`: the sections go from ${now.sections} to ${own.sections} px`);

  await opens(`${base}/guides/queries`);
  await arrives("the reference", await reference(), older);
  for (const to of ["/reference/games", "/reference/enums"]) {
    await page.locator(`.side a[href="${to}"]`).first().dispatchEvent("click");
    await arrives(`its way to ${to}`, to, older);
    const links = await page
      .locator("main a")
      .evaluateAll((of) => of.map((a) => a.getAttribute("href") ?? ""));
    const out = links.find((href) => (sameIn(older, href, all) ?? href) !== href);
    if (out) wrong(`: ${to} leads to the latest docs for ${out}`);
  }
  await section("Changelog");
  await arrives("the changelog", "/changelog", older);
  // It tells of the latest docs: its links lead there. A fold can hold this one.
  const told = page.locator("main article a:is([href^='/guides/'], [href^='/functions/'])").first();
  const to = (await told.getAttribute("href")) ?? "";
  await told.dispatchEvent("click");
  await arrives("a link of the changelog", to, latest);
  await page.goBack();
  await arrives("Back to the changelog", "/changelog", older);
  await page.reload({ waitUntil: "networkidle" });
  await arrives("the changelog loaded again", "/changelog", older);
  await section("Functions");
  await arrives("back from the changelog", `${base}/functions`, older);
  await opens(`${base}/guides/migratin`);
  await page.locator(".lost li a").first().click();
  await arrives("a wrong address", `${base}/guides/migrating`, older);

  const button = page.locator("button.ver");
  const lines = [...shown.map((v) => `v${v.minor}${v.base ? "" : "Latest"}`), "Changelog"].join(", ");
  const offers = (await button.count()) > 0;
  if (offers !== shown.length > 1) wrong(`: the header ${offers ? "has a" : "has no"} menu for ${lines}`);
  /** Chooses a version in the menu: nothing moves as it opens, nor when the page chosen is the one being read. */
  const choose = async (name: string, to: string, at: Version) => {
    const where = () => page.evaluate(() => ({ from: location.pathname + location.hash, top: scrollY }));
    const { from, top } = await where();
    await press(button);
    // Open once it has the focus, which can move the page.
    const menu = page.locator("[role=dialog]:focus-within");
    await menu.waitFor();
    const open = await where();
    if (open.top !== top) wrong(`: the menu moves ${from} from ${top} to ${open.top} px`);
    const has = (await menu.getByRole("link").allTextContents()).join(", ");
    if (has !== lines) wrong(`: the menu has ${has}, not ${lines}`);
    await look(page, `the versions at ${size.viewport.width} px, open`);
    await press(menu.getByRole("link", { name }));
    await menu.waitFor({ state: "detached" });
    await arrives(`${name} from ${from}`, to, at);
    if (to !== from) return;
    await page.waitForTimeout(300);
    const end = await where();
    if (end.top !== top) wrong(`: ${name} moves ${from} from ${top} to ${end.top} px`);
  };
  if (offers && shown.length > 1) {
    await opens(base + found);
    await choose("Latest", found, latest);
    await page.goBack();
    await arrives("Back from the latest", base + found, older);
    await section("Changelog");
    await arrives("the changelog after it", "/changelog", older);
    await opens("/guides/queries#filtering");
    await choose(nameOf(older), `${base}/guides/queries#filtering`, older);
    await opens("/reference/games");
    await choose(nameOf(older), base, older);
    await page.goBack();
    await arrives(`Back from ${nameOf(older)}`, "/reference/games", latest);
    await page.goForward();
    await arrives(`${nameOf(older)} again`, base, older);
    // Told once for both, the reference stays where it is.
    const table = await reference();
    await arrives("the reference", table, older);
    await page.evaluate(() => scrollTo(0, 400));
    await choose(nameOf(older), table, older);
    // Its text is written again for the other version, on the tab that was chosen.
    const enums = "/reference/enums";
    await page.locator(`.side a[href="${enums}"]`).first().dispatchEvent("click");
    await arrives(`its way to ${enums}`, enums, older);
    await page.locator('main [data-tab="fetch"]').first().click();
    await choose("Latest", enums, latest);
    const tab = page.locator('main [data-tab][aria-checked="true"]').first();
    if ((await tab.getAttribute("data-tab")) !== "fetch")
      wrong(`: ${enums} marks another tab than fetch, chosen`);
    // A part of a page has its own entry in the history: a version chosen there is this entry's alone.
    await page.goBack();
    const genres = "/reference/genres";
    await page.locator(`.side a[href="${genres}"]`).first().dispatchEvent("click");
    await arrives(`its way to ${genres}`, genres, older);
    await page.locator('main a[href="#fields"]').first().click();
    await choose("Latest", `${genres}#fields`, latest);
    await page.goBack();
    await arrives(`Back inside ${genres}`, genres, older);
  }
  await page.close();
  return problems;
}
