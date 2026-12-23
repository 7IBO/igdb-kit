/**
 * What no unit test sees, on every page of the built site and on an answer:
 * an error in the console, a page that scrolls sideways, a control whose
 * place a finger finds taken by its neighbour, a link to a page or an anchor
 * that does not exist. With the site started: `bun run check [its address]`.
 */
import { type Browser, chromium, type Page } from "playwright";

const SITE = process.argv[2] ?? "http://localhost:3000";
const PHONE = { viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true };
const SCREEN = { viewport: { width: 1280, height: 900 } };
/** Pages read at the same time. */
const AT_ONCE = 4;

const problems: string[] = [];
/** Each page read, with its anchors, and each link met, with the page it was met on. */
const anchors = new Map<string, Set<string>>();
const links = new Map<string, string>();

/** An answer as the docs server gives it, so that the check needs no key and asks IGDB nothing. */
const row = { id: 1942, name: "The Witcher 3: Wild Hunt", cover: 89386, platforms: [6, 48, 49, 130, 167] };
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
    if (e.closest('[aria-hidden="true"], [inert]') || (e as HTMLButtonElement).disabled) return [];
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
  if (page.viewportSize()?.width === PHONE.viewport.width)
    for (const c of await page.evaluate(covered)) problems.push(`${where}: ${c}`);
}

/** Opens each address in one kind of window, and looks at it. */
async function each(browser: Browser, paths: string[], size: typeof PHONE | typeof SCREEN) {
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
        ids: [...document.querySelectorAll("[id]")].map((e) => e.id),
        links: [...document.querySelectorAll<HTMLAnchorElement>('a[href^="/"], a[href^="#"]')].map(
          (a) => new URL(a.href).pathname + new URL(a.href).hash,
        ),
      }));
      anchors.set(path, new Set(found.ids));
      for (const l of found.links) links.set(l, path);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, reader));
  await context.close();
}

/** The form, its answer, the card of an id and the menu of fields, on a phone. */
async function answer(browser: Browser) {
  const page = await browser.newPage({ ...PHONE, reducedMotion: "reduce" });
  await page.route("**/api/query", (r) => r.fulfill({ json: ANSWER }));
  await page.goto(`${SITE}/reference/games`, { waitUntil: "load" });
  await page.getByRole("region", { name: "Response" }).getByRole("button", { name: "Try it" }).click();
  await page.getByRole("button", { name: "Copy the response" }).waitFor();
  await look(page, "an answer");
  await page.locator(".json .hv-link").first().click();
  await page.getByRole("dialog").waitFor();
  await look(page, "the card of an id");
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "detached" });
  await page.getByRole("button", { name: "Field", exact: true }).click();
  await page.getByRole("dialog").waitFor();
  await look(page, "the menu of fields");
}

/** A link leads to a page that was read, or to a file, and to an anchor the page has. */
async function follow(link: string, from: string) {
  const [path = "", hash] = link.split("#");
  const ids = anchors.get(path);
  if (ids ? !hash || ids.has(decodeURIComponent(hash)) : (await fetch(SITE + path)).ok) return;
  problems.push(`${from}: ${link} leads nowhere`);
}

const map = await (await fetch(`${SITE}/sitemap.xml`)).text();
const paths = [...map.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1] as string).pathname);
if (!paths.length) throw new Error(`${SITE}/sitemap.xml lists no page`);
// A session whose Playwright has another version than its browser gives the browser's path.
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
await Promise.all([each(browser, paths, SCREEN), each(browser, paths, PHONE), answer(browser)]);
await browser.close();
await Promise.all([...links].map(([link, from]) => follow(link, from)));

for (const p of [...new Set(problems)].sort()) console.log(p);
console.log(`${paths.length} pages, ${links.size} links, ${new Set(problems).size} problems`);
if (problems.length) process.exit(1);
