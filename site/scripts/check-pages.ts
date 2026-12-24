/**
 * What no unit test sees, on every page of the built site and on an answer:
 * an error in the console, a page or a table that scrolls sideways, a control
 * whose place a finger finds taken by its neighbour, a bubble that overflows,
 * a link to a page or an anchor that does not exist or stays folded. With the
 * site started: `bun run check [its address]`.
 */
import { type Browser, chromium, type Page } from "playwright";

const SITE = process.argv[2] ?? "http://localhost:3000";
const PHONE = { viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true };
const SCREEN = { viewport: { width: 1280, height: 900 } };
type Size = typeof PHONE | typeof SCREEN;
/** Pages read at the same time. */
const AT_ONCE = 4;

const problems: string[] = [];
/** Each page read, with its anchors and whether a folded part hides them, and each link met, with its page. */
const anchors = new Map<string, Map<string, boolean>>();
const links = new Map<string, string>();

/** An answer as the docs server gives it, so that the check needs no key and asks IGDB nothing. */
const row = {
  id: 1942,
  name: "The Witcher 3: Wild Hunt",
  cover: { id: 89386, image_id: "coaarl" },
  first_release_date: 1431993600,
  platforms: [6, 48, 49, 130, 167],
};
const sent = { path: "games", body: "fields *; limit 1;", status: 200, data: [row], rows: 1, total: 1 };
const call = { method: "POST", path: "games", blocks: 1, attempt: 1, durationMs: 90, bytes: 120 };
const ANSWER = {
  data: [row],
  sent: [{ ...sent, ms: 90, cached: false, grouped: false }],
  calls: [{ ...call, cached: false }],
  ms: 90,
};

/** The controls a finger does not get: another one answers at their centre. Run in the page. */
function covered() {
  const open = [...document.querySelectorAll('.sheet, [role="dialog"]')].at(-1) ?? document;
  const controls = open.querySelectorAll<HTMLElement>('a[href], button, input, summary, [tabindex="0"]');
  const name = (e: Element | null) =>
    `${e?.tagName.toLowerCase()} "${(e?.getAttribute("aria-label") || e?.textContent || "").trim().slice(0, 40)}"`;
  return [...controls].flatMap((e) => {
    if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return [];
    // What closes the phone menu fills the window, under the menu.
    if (e.closest('[aria-hidden="true"], [inert], .side-back') || (e as HTMLButtonElement).disabled)
      return [];
    e.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
    // A link over two lines has a box for each: the largest is the one aimed at.
    const [box] = [...e.getClientRects()].sort((a, b) => b.width * b.height - a.width * a.height);
    if (!box || box.width < 2 || box.height < 2) return [];
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return [];
    const met = document.elementFromPoint(x, y);
    return met && e.contains(met) ? [] : [`${name(e)} is under ${name(met)}`];
  });
}

/** What is wrong with the page as it stands. */
async function look(page: Page, where: string) {
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (wide > 0) problems.push(`${where}: scrolls ${wide} px sideways`);
  if (page.viewportSize()?.width !== PHONE.viewport.width) return;
  // A table stacks its cells on a phone: it scrolls only for a word wider than its cell.
  const tables = await page
    .locator(".prose .tw")
    .evaluateAll((all) => all.map((t) => t.scrollWidth - t.clientWidth).filter((px) => px > 1));
  for (const px of tables) problems.push(`${where}: a table scrolls ${px} px sideways`);
  for (const c of await page.evaluate(covered)) problems.push(`${where}: ${c}`);
}

/** Opens each bubble of the form, the code and the answer: it stands in the window, its text inside it. */
async function bubbles(page: Page, where: string) {
  let seen = 0;
  const told = ':is(.card, .panel) :is(.hv, button, [tabindex="0"]):not([aria-hidden])';
  for (const e of await page.locator(told).all()) {
    if (!(await e.isVisible())) continue;
    await e.hover({ force: true });
    const [open, out] = await page.evaluate(() => {
      const b = document.querySelector('[role="tooltip"]');
      if (!b) return [false, null];
      const { left, right, top, bottom } = b.getBoundingClientRect();
      const held = left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight;
      return [true, held && b.scrollWidth <= b.clientWidth + 1 ? null : (b.textContent ?? "")];
    });
    if (open) seen++;
    if (out !== null) problems.push(`${where}: the bubble "${out.slice(0, 60)}" overflows`);
  }
  if (seen < 10) problems.push(`${where}: ${seen} bubbles open, 10 expected at least`);
}

/** Opens each address in one kind of window, and looks at it. */
async function each(browser: Browser, paths: string[], size: Size) {
  const context = await browser.newContext({ ...size, reducedMotion: "reduce" });
  const left = [...paths];
  const reader = async () => {
    const page = await context.newPage();
    let path = "";
    page.on("pageerror", (e) => problems.push(`${path}: ${e.message}`));
    page.on("console", (m) => m.type() === "error" && problems.push(`${path}: ${m.text()}`));
    for (path = left.pop() ?? ""; path; path = left.pop() ?? "") {
      await page.goto(SITE + path, { waitUntil: "load" });
      await look(page, `${path} at ${size.viewport.width} px`);
      if (size !== SCREEN) continue;
      const found = await page.evaluate(() => ({
        ids: [...document.querySelectorAll("[id]")].map((e): [string, boolean] => [
          e.id,
          !e.closest("summary") && Boolean(e.parentElement?.closest("details:not([open])")),
        ]),
        links: [...document.querySelectorAll<HTMLAnchorElement>('a[href^="/"], a[href^="#"]')].map(
          (a) => new URL(a.href).pathname + new URL(a.href).hash,
        ),
      }));
      anchors.set(path, new Map(found.ids));
      for (const l of found.links) links.set(l, path);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, reader));
  await context.close();
}

/** The form, its answer, the card of an id and the menu of fields. */
async function answer(browser: Browser, size: Size) {
  const page = await browser.newPage({ ...size, reducedMotion: "reduce" });
  const at = `at ${size.viewport.width} px`;
  await page.route("**/api/query", (r) => r.fulfill({ json: ANSWER }));
  await page.goto(`${SITE}/reference/games`, { waitUntil: "load" });
  await page.getByRole("region", { name: "Answer" }).getByRole("button", { name: "Try it" }).click();
  await page.getByRole("button", { name: "Copy the answer" }).waitFor();
  await look(page, `an answer ${at}`);
  await bubbles(page, `an answer ${at}`);
  await page.locator(".json .hv-link").first().click();
  await page.getByRole("dialog").waitFor();
  await look(page, `the card of an id ${at}`);
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "detached" });
  await page.getByRole("button", { name: "Field", exact: true }).click();
  await page.getByRole("dialog").waitFor();
  await look(page, `the menu of fields ${at}`);
  // An image's id has the longest word of all bubbles: the address it makes.
  await page.goto(`${SITE}/reference/covers`, { waitUntil: "load" });
  await bubbles(page, `the fields of covers ${at}`);
}

/** On a phone, an example of a guide that runs under its code, and the menu, which its page's own line closes. */
async function guide(browser: Browser) {
  const page = await browser.newPage({ ...PHONE, reducedMotion: "reduce" });
  await page.route("**/api/run/**", (r) => r.fulfill({ json: ANSWER }));
  await page.goto(`${SITE}/guides/queries`, { waitUntil: "networkidle" });
  const run = page.locator(".cb-run").first();
  // From the foot of the window, where the code itself is still to come.
  await run.evaluate((e) => scrollBy(0, e.getBoundingClientRect().bottom - innerHeight + 20));
  await run.click();
  const shown = page.locator(".cb-out .json").first();
  await shown.waitFor();
  if (!(await shown.evaluate((e) => e.getBoundingClientRect().top < innerHeight)))
    problems.push("the answer of a guide's example is below the screen");
  await look(page, "an example of a guide that ran");
  await page.getByRole("button", { name: "Menu" }).click();
  await look(page, "the menu");
  await page.locator('.side[data-open] a[aria-current="page"]:visible').last().click();
  if (await page.locator(".side[data-open]").count())
    problems.push("the menu stays open on the line of its own page");
}

/** A link leads to a page that was read, or to a file, and to an anchor the page has. True when that one is folded. */
async function follow(link: string, from: string) {
  const [path = "", hash] = link.split("#");
  const ids = anchors.get(path);
  const id = decodeURIComponent(hash ?? "");
  const found = ids ? !hash || ids.has(id) : (await fetch(SITE + path)).ok;
  if (!found) problems.push(`${from}: ${link} leads nowhere`);
  return ids?.get(id) === true;
}

/** A click on a link to a folded part opens it, and brings it on screen. */
async function unfold(browser: Browser, link: string, from: string) {
  const page = await browser.newPage({ ...SCREEN, reducedMotion: "reduce" });
  // A click before React has the page would be the browser's own, which unfolds by itself.
  await page.goto(SITE + from, { waitUntil: "networkidle" });
  const clicked = await page.evaluate((to) => {
    const all = [...document.querySelectorAll<HTMLAnchorElement>("a[href]")];
    const at = all.find((a) => a.pathname + a.hash === to && a.checkVisibility());
    at?.click();
    return Boolean(at);
  }, link);
  const seen = (id: string) => {
    const e = document.getElementById(id);
    const top = e?.getBoundingClientRect().top ?? -1;
    return Boolean(e?.checkVisibility()) && top >= 0 && top < innerHeight;
  };
  if (clicked)
    await page
      .waitForFunction(seen, decodeURIComponent(link.split("#")[1] ?? ""), { timeout: 5000 })
      .catch(() => problems.push(`${from}: ${link} stays folded`));
  await page.close();
}

const map = await (await fetch(`${SITE}/sitemap.xml`)).text();
const paths = [...map.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1] as string).pathname);
if (!paths.length) throw new Error(`${SITE}/sitemap.xml lists no page`);
// A session whose Playwright has another version than its browser gives the browser's path.
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
await Promise.all([
  each(browser, paths, SCREEN),
  each(browser, paths, PHONE),
  answer(browser, PHONE),
  answer(browser, SCREEN),
  guide(browser),
]);
const folded: [link: string, from: string][] = [];
await Promise.all([...links].map(async (l) => (await follow(...l)) && folded.push(l)));
const tried = folded.length;
await Promise.all(
  Array.from({ length: AT_ONCE }, async () => {
    for (let l = folded.pop(); l; l = folded.pop()) await unfold(browser, ...l);
  }),
);
await browser.close();

for (const p of [...new Set(problems)].sort()) console.log(p);
const n = new Set(problems).size;
console.log(`${paths.length} pages, ${links.size} links, ${tried} to a folded part, ${n} problems`);
if (problems.length) process.exit(1);
