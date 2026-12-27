/**
 * What no unit test sees, on every page of the built site and on an answer:
 * an error in the console, a page or a table that scrolls sideways, a control
 * whose place a finger finds taken by its neighbour, a bubble that overflows,
 * a link to a page or an anchor that does not exist or stays folded, a page
 * that asks another site for something as it opens, a thing kept in the browser
 * that the privacy page does not name. And igdb-kit itself in a page. With the
 * site started: `bun run check [its address]`.
 */
import { type Browser, chromium, type Page } from "playwright";
import { olders } from "../lib/older";
import { WAY } from "../lib/way";
import { client } from "./check-client";
import { addresses, versions } from "./check-versions";

const SITE = process.argv[2] ?? "http://localhost:3000";
const PHONE = { viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true };
const SMALL = { ...PHONE, viewport: { width: 320, height: 568 } };
const SCREEN = { viewport: { width: 1280, height: 900 } };
/** Where a table has the least room: between the two side columns of a computer, and on the narrowest phone. */
const TIGHT = { screen: 1104, phone: SMALL.viewport.width };
/** A computer with a mouse, whose scrollbars take room, and an old browser. */
const OLD = { viewport: { width: 1280, height: 800 } };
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
  // Until Geist has come, a text that names no kind of font after it is drawn in a serif one.
  const fonts = await page.evaluate(() => [
    ...new Set([...document.body.querySelectorAll("*")].map((e) => getComputedStyle(e).fontFamily)),
  ]);
  for (const f of fonts)
    if (!/(^|[\s,])(sans-serif|monospace)$/.test(f))
      problems.push(`${where}: a text in ${f}, and no kind of font after`);
  await tables(page, where);
  if ((page.viewportSize()?.width ?? 0) > PHONE.viewport.width) return;
  for (const c of await page.evaluate(covered)) problems.push(`${where}: ${c}`);
}

const WIDE = ".prose :is(.tw, .both)";
/**
 * What a text holds that is wider than its frame: the last column of a table
 * is cut, or a word is wider than its cell on a phone.
 */
async function tables(page: Page, where: string) {
  const over = await page
    .locator(WIDE)
    .evaluateAll((all) => all.map((t) => t.scrollWidth - t.clientWidth).filter((px) => px > 1));
  for (const px of over) problems.push(`${where}: a table or a reading is ${px} px too wide`);
}

/** On paper nothing opens: a function folded on the screen is printed whole. */
async function onPaper(page: Page, where: string) {
  const folded = page.locator("details.fold > :not(summary)");
  if (!(await folded.count())) return;
  await page.emulateMedia({ media: "print" });
  const lost = await folded.evaluateAll((all) => all.filter((e) => !e.checkVisibility()).length);
  if (lost) problems.push(`${where} on paper: ${lost} parts stay folded`);
  await page.emulateMedia({ media: null });
}

/** Lets the page draw: its scroll events are sent, and what React changed is on the screen. */
const drawn = (page: Page) =>
  page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));

/**
 * Opens each bubble of the form, the code and the answer: it stands in the
 * window, its text inside it, and a screen reader does not say it after a
 * name that is the same.
 */
async function bubbles(page: Page, where: string) {
  let seen = 0;
  const told = ':is(.card, .panel) :is(.hv, button, [tabindex="0"]):not([aria-hidden])';
  for (const e of await page.locator(told).all()) {
    if (!(await e.isVisible())) continue;
    // A scroll closes the bubble that is open: the one that brings the word into view comes first.
    await e.scrollIntoViewIfNeeded();
    await drawn(page);
    await e.hover({ force: true });
    await drawn(page);
    const bubble = await page.evaluate(() => {
      const b = document.querySelector('[role="tooltip"]');
      if (!b) return null;
      const { left, right, top, bottom } = b.getBoundingClientRect();
      const held = left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight;
      const of = document.querySelector(`[aria-describedby~="${b.id}"]`);
      return {
        text: b.textContent ?? "",
        held: held && b.scrollWidth <= b.clientWidth + 1,
        twice: Boolean(b.textContent) && of?.getAttribute("aria-label") === b.textContent,
      };
    });
    if (!bubble) continue;
    seen++;
    const said = `${where}: the bubble "${bubble.text.slice(0, 60)}"`;
    if (!bubble.held) problems.push(`${said} overflows`);
    if (bubble.twice) problems.push(`${said} is said twice`);
  }
  if (seen < 8) problems.push(`${where}: ${seen} bubbles open, 8 expected at least`);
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
    page.on("request", (r) => {
      const { protocol, host } = new URL(r.url());
      if (protocol.startsWith("http") && host !== new URL(SITE).host)
        problems.push(`${path}: asks ${host} for something as it opens`);
    });
    for (path = left.pop() ?? ""; path; path = left.pop() ?? "") {
      await page.goto(SITE + path, { waitUntil: "load" });
      await look(page, `${path} at ${size.viewport.width} px`);
      if (await page.locator(WIDE).count()) {
        const width = size === SCREEN ? TIGHT.screen : TIGHT.phone;
        await page.setViewportSize({ ...size.viewport, width });
        await tables(page, `${path} at ${width} px`);
        await page.setViewportSize(size.viewport);
      }
      if (size !== SCREEN) continue;
      await onPaper(page, path);
      const found = await page.evaluate(() => ({
        ids: [...document.querySelectorAll("[id]")].map((e): [string, boolean] => [
          e.id,
          !e.closest("summary") && Boolean(e.closest("details:not([open])")),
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
  const head = page.locator(".resp-head");
  const height = async () => (await head.boundingBox())?.height;
  const empty = await height();
  // On a phone the answer is under the code, and has the button too.
  const near = page.getByRole("region", { name: size === SCREEN ? "Code" : "Answer" });
  await near.getByRole("button", { name: "Try it" }).click();
  await page.getByRole("button", { name: "Copy the answer" }).waitFor();
  if ((await height()) !== empty) problems.push(`an answer ${at}: its head changes height`);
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
  await page.keyboard.press("Escape");
  // The query changes: the answer says it is out of date, and nothing moves.
  await page.getByRole("button", { name: "More limit" }).click();
  await head.getByRole("button", { name: "Run again" }).waitFor();
  if ((await height()) !== empty) problems.push(`an answer out of date ${at}: its head changes height`);
  if (size !== SMALL && !(await head.getByText("igdb-kit's answer").isVisible()))
    problems.push(`an answer out of date ${at}: its head lost its name`);
  if (size === SCREEN) {
    await page.getByText("where", { exact: true }).first().hover();
    const words = await page.getByRole("tooltip").locator(".t-k").allTextContents();
    if (!words.includes("where"))
      problems.push("the bubble of where: its Apicalypse has another language's colours");
  }
  // An image's id has the longest word of all bubbles: the address it makes.
  await page.goto(`${SITE}/reference/covers`, { waitUntil: "load" });
  await bubbles(page, `the fields of covers ${at}`);
}

/** On a computer the answer stays beside the page: a request pressed there leaves the page where it is. */
async function besidePage(browser: Browser) {
  const page = await browser.newPage({ ...SCREEN, reducedMotion: "reduce" });
  const [one] = ANSWER.sent;
  await page.route("**/api/query", (r) => r.fulfill({ json: { ...ANSWER, sent: [one, one] } }));
  await page.goto(`${SITE}/reference/games`, { waitUntil: "networkidle" });
  await page.getByRole("radio", { name: "Apicalypse" }).click();
  await page.getByRole("button", { name: "Try it", exact: true }).first().click();
  const heads = page.locator(".sent-head");
  await heads.nth(1).waitFor();
  await page.evaluate(() => scrollTo({ top: 600, behavior: "instant" }));
  const at = () => page.evaluate(() => scrollY);
  const from = await at();
  // Each closes the other, which is as tall as an answer.
  for (const i of [0, 1, 0, 1]) await heads.nth(i).click();
  if (!from || (await at()) !== from)
    problems.push(`a request pressed beside the reference: the page goes from ${from} px to ${await at()}`);
  await page.close();
}

/** Holds the scripts and the fonts of a page back, until the call it returns. */
async function hold(page: Page) {
  const { promise, resolve } = Promise.withResolvers<void>();
  await page.route("**/_next/**/*.{js,woff2}", async (r) => {
    await promise;
    await r.continue();
  });
  return resolve;
}

/**
 * On a phone, what is pressed before the scripts of the page have come: it is
 * answered once they are there. React draws the button of the key again, as
 * it opens a sheet there.
 */
async function early(browser: Browser) {
  for (const [path, first, then, answer] of [
    // Twice, as one does when nothing comes.
    ["/guides/queries", "Menu", "Menu", ".side[data-open]"],
    ["/guides/queries", "Search", "Search", ".dlg input"],
    ["/guides/queries", "Try it", "Try it", ".cb-out .json"],
    ["/reference/games", "Key for Try it", "Key for Try it", ".sheet"],
    // A tab, then what it is chosen for.
    ["/guides/queries", "Apicalypse", "Try it", '[data-way="apicalypse"] .cb-out .json'],
  ] as const) {
    const page = await browser.newPage({ ...PHONE, reducedMotion: "reduce" });
    const release = await hold(page);
    await page.route("**/api/run/**", (r) => r.fulfill({ json: ANSWER }));
    await page.goto(SITE + path, { waitUntil: "commit" });
    for (const name of [first, then])
      await page.getByRole("button", { name }).or(page.getByRole("radio", { name })).first().click();
    release();
    await page
      .locator(answer)
      .first()
      .waitFor({ timeout: 5000 })
      .catch(() =>
        problems.push(`${path}: ${first} then ${then}, pressed before the scripts have come: one is lost`),
      );
    await page.close();
  }
}

/**
 * On a phone, one page of each kind keeps the height its HTML gives it, on
 * igdb-kit's code or on the one its reader chose: what loads later pushes
 * nothing down.
 */
async function still(browser: Browser, way?: string) {
  for (const path of [
    "/guides/queries",
    "/functions/conditions",
    "/reference/games",
    "/reference/platforms",
  ]) {
    const page = await browser.newPage(PHONE);
    if (way)
      await page.addInitScript(([name, value]) => localStorage.setItem(name, value), [WAY, way] as const);
    const release = await hold(page);
    await page.goto(SITE + path, { waitUntil: "domcontentloaded" });
    // The font it is painted with is the one it keeps: another load can have the other.
    await page.waitForFunction(() => performance.getEntriesByType("paint").length > 0);
    const height = () => page.evaluate(() => document.documentElement.scrollHeight);
    const words = () => page.locator("#main").textContent();
    const [first, said] = [await height(), await words()];
    release();
    await page.waitForLoadState("networkidle");
    const px = (await height()) - first;
    const on = way ? `${path} on ${way}` : path;
    if (Math.abs(px) > 1) problems.push(`${on}: its height changes by ${px} px once it is ready`);
    if ((await words()) !== said) problems.push(`${on}: its words change once it is ready`);
    await page.close();
  }
}

/** On a phone, an example of a guide that runs under its code, and the menu, which its page's own line closes. */
async function guide(browser: Browser) {
  const page = await browser.newPage({ ...PHONE, reducedMotion: "reduce" });
  await page.route("**/api/run/**", (r) => r.fulfill({ json: ANSWER }));
  await page.goto(`${SITE}/guides/queries`, { waitUntil: "load" });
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

/**
 * The tabs over an example: one press shows that code in every example that
 * has it, igdb-kit's in the others, and the one pressed stays under the
 * finger. Copy takes the code shown, Try it runs it, and an example that ran
 * shows what each tab chosen gives, with all that IGDB's own answer has to say.
 * The choice holds on the next page, after a reload, and on the reference.
 */
async function tabs(browser: Browser) {
  const page = await browser.newPage({
    ...PHONE,
    reducedMotion: "reduce",
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const asked: string[] = [];
  let sent: object[] = ANSWER.sent;
  await page.route("**/api/run/**", (r) => {
    const byHand = r.request().url().endsWith("?by=hand");
    asked.push(byHand ? "by hand" : "with igdb-kit");
    return r.fulfill({ json: { ...ANSWER, sent, data: [{ ...row, name: asked.at(-1) }] } });
  });
  /** The code each example shows, and the tab it marks. */
  const shown = () =>
    page.locator("[data-ways]").evaluateAll((all) =>
      all.map((block) => ({
        has: block.getAttribute("data-ways")?.split(" ") ?? [],
        codes: [...block.querySelectorAll<HTMLElement>(".way")]
          .filter((w) => w.offsetParent)
          .map((w) => w.dataset.way),
        marked: block.querySelector<HTMLElement>('[data-tab][aria-checked="true"]')?.dataset.tab,
      })),
    );
  const on = async (way: string, where: string) => {
    for (const { has, codes, marked } of await shown()) {
      const own = has.includes(way) ? way : has[0];
      if (codes.join() !== own || marked !== own)
        problems.push(`the tabs ${where}: ${way} chosen shows ${codes.join()}, marked ${marked}`);
    }
  };
  await page.goto(`${SITE}/functions/games`, { waitUntil: "networkidle" });
  // The page alone has to hold the tab in place: a browser that does it too would hide a fault.
  await page.addStyleTag({ content: "* { overflow-anchor: none }" });
  const block = page.locator('.codeblock[data-apart][data-ways~="apicalypse"]').nth(1);
  const tab = (name: string) => block.getByRole("radio", { name });
  await tab("fetch").scrollIntoViewIfNeeded();
  const top = async () => (await tab("fetch").boundingBox())?.y ?? 0;
  const before = await top();
  await tab("fetch").click();
  if (Math.abs((await top()) - before) > 1) problems.push("a tab leaves the finger that presses it");
  await on("fetch", "pressed");
  await tab("fetch").press("Alt+ArrowRight");
  await on("fetch", "after the browser's own arrows");
  await block.getByRole("button", { name: "Copy the code" }).click();
  if (!(await page.evaluate(() => navigator.clipboard.readText())).includes("await fetch("))
    problems.push("Copy under fetch does not copy its code");
  /** The answer shown is that code's, and nothing more was asked than what was missing. */
  const gives = async (whose: string, runs: string[]) => {
    await block
      .locator(".cb-out")
      .getByText(`"${whose}"`)
      .waitFor({ timeout: 5000 })
      .catch(() => problems.push(`an example that ran: its tab does not show what it gives ${whose}`));
    if (asked.join() !== runs.join()) problems.push(`an example asks for ${asked.join()}: ${runs} expected`);
  };
  await block.getByRole("button", { name: "Try it" }).click();
  await gives("by hand", ["by hand"]);
  await tab("igdb-kit").click();
  await gives("with igdb-kit", ["by hand", "with igdb-kit"]);
  await tab("fetch").click();
  await gives("by hand", ["by hand", "with igdb-kit"]);
  await tab("fetch").press("ArrowRight");
  await on("apicalypse", "after an arrow");
  await gives(row.name, ["by hand", "with igdb-kit"]);
  const own = block.locator(".cb-out");
  await own
    .locator(".hv", { hasText: "167" })
    .hover({ timeout: 5000 })
    .catch(() => problems.push("an answer under Apicalypse does not explain its ids"));
  const [one] = ANSWER.sent;
  const refused = { ...one, status: 400, rows: 0, data: [{ title: "Syntax Error", status: 400 }] };
  for (const [what, given, said] of [
    ["the rows it leaves out", [{ ...one, rows: 166 }], own.getByText("The first 1 of 166 rows.")],
    ["that IGDB refused", [refused], own.locator(".status", { hasText: "400" })],
    ["each request", [one, one], own.locator(".sent li").nth(1)],
  ] as const) {
    sent = [...given];
    await block.getByRole("button", { name: "Try it" }).click();
    await said
      .waitFor({ timeout: 5000 })
      .catch(() => problems.push(`an answer under Apicalypse does not say ${what}`));
  }
  // Of several requests, the last one's answer is shown first. Another one opens where it is pressed.
  const heads = own.locator(".sent-head");
  const opened = () => heads.evaluateAll((all) => all.map((h) => h.getAttribute("aria-expanded")).join());
  if ((await opened()) !== "false,true") problems.push(`of two requests, those shown: ${await opened()}`);
  await heads.nth(0).click();
  await heads.nth(1).scrollIntoViewIfNeeded();
  const pressed = async () => (await heads.nth(1).boundingBox())?.y ?? 0;
  const held = await pressed();
  await heads.nth(1).click();
  if ((await opened()) !== "false,true" || Math.abs((await pressed()) - held) > 1)
    problems.push("a request leaves the finger that presses it");
  await page.locator('a[href="/functions/query"]').first().dispatchEvent("click");
  await page.locator("h1", { hasText: "Building a query" }).waitFor();
  await on("apicalypse", "on the next page");
  await page.reload({ waitUntil: "networkidle" });
  await on("apicalypse", "after a reload");
  await page.goto(`${SITE}/reference/games`, { waitUntil: "networkidle" });
  await on("apicalypse", "on the reference");
  const answers = page.getByRole("region", { name: "Answer" });
  if (!(await answers.getByText("IGDB's answer").isVisible()))
    problems.push("the reference does not show IGDB's answer under its Apicalypse tab");
  await page.getByRole("radio", { name: "igdb-kit" }).click();
  if (!(await answers.getByText("igdb-kit's answer").isVisible()))
    problems.push("the reference does not show igdb-kit's answer under its tab");
  await page.getByRole("radio", { name: "Apicalypse" }).click();
  // Another package's tab stands on one page: its next visit opens on the tab chosen before.
  await page.goto(`${SITE}/guides/compared`, { waitUntil: "networkidle" });
  await page.getByRole("radio", { name: "igdb-api-node" }).first().click();
  await on("igdb-api-node", "of the comparison");
  await page.getByRole("button", { name: "Copy the code" }).first().click();
  if (!(await page.evaluate(() => navigator.clipboard.readText())).startsWith("const { data: games } ="))
    problems.push("Copy under igdb-api-node does not copy its code alone");
  await page.reload({ waitUntil: "networkidle" });
  await on("apicalypse", "on the comparison's next visit");
  // A count of every row has no body, and IGDB refuses a comment in its place.
  await page.goto(`${SITE}/reference/games?q={"returns":"count"}`, { waitUntil: "networkidle" });
  const code = page.locator(".panel[data-ways]").first();
  if (!(await code.getByText("No body").isVisible()))
    problems.push("a count of every row does not say that it has no body");
  if (await code.getByRole("button", { name: "Copy the code" }).isEnabled())
    problems.push("a count of every row lets copy a body that it has not");
  await page.close();
}

/** What a run, a key that Twitch refuses, a language and a tab leave in the browser: what the privacy page names, and no cookie. */
async function kept(browser: Browser) {
  const context = await browser.newContext({ ...SCREEN, reducedMotion: "reduce" });
  const page = await context.newPage();
  let json: object = ANSWER;
  await page.route("**/api/query", (r) => r.fulfill({ json }));
  await page.route("**/api/key", (r) => r.fulfill({ json: { ok: true } }));
  await page.goto(`${SITE}/reference/genres`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /^Key for Try it/ }).click();
  await page.getByLabel("Client ID").fill("an id");
  await page.getByLabel("Client secret").fill("a secret");
  await page.getByRole("button", { name: "Use my key" }).click();
  await page.getByRole("button", { name: /: your key$/ }).waitFor();
  await page.keyboard.press("Escape");
  await page.getByLabel(/^Language of the names/).click();
  await page.getByRole("option", { name: /^Fran/ }).click();
  await page.locator('td[lang="fr"]').first().waitFor();
  // The one over the code: the answer takes the place of the other.
  const run = page.getByRole("button", { name: "Try it", exact: true }).first();
  await run.click();
  await page.getByRole("button", { name: "Copy the answer" }).waitFor();
  json = { ...ANSWER, error: { name: "AuthError", message: "invalid client secret" } };
  await run.click();
  await page.getByRole("button", { name: /refused by Twitch$/ }).waitFor();
  await page.getByRole("radio", { name: "curl" }).click();
  const names = await page.evaluate(() => [...Object.keys(sessionStorage), ...Object.keys(localStorage)]);
  if (names.length < 4)
    problems.push(
      `the browser keeps ${names.length} things: a key, its refusal, a language and a tab expected`,
    );
  const told = await (await fetch(`${SITE}/privacy.md`)).text();
  for (const name of names)
    if (!told.includes(`\`${name}\``))
      problems.push(`the browser keeps ${name}, which /privacy does not name`);
  for (const c of await context.cookies()) problems.push(`the cookie ${c.name}: /privacy says there is none`);
  await context.close();
}

/**
 * A reader's page. But for SCREEN, their browser lacks what the oldest ones
 * Next.js supports do, Safari 16.4 and Firefox 111. The docs and Base UI do
 * without the Navigation API; a call to toSorted(), theirs or that of a
 * dependency, stops the page.
 */
async function reader(browser: Browser, size: Size) {
  const page = await browser.newPage({ ...size, reducedMotion: "reduce" });
  if (size !== SCREEN)
    await page.addInitScript(() => {
      const lacks: [object, string[]][] = [
        [window, ["navigation", "CloseWatcher"]],
        [Element.prototype, ["checkVisibility"]],
        [Array.prototype, ["toSorted", "toReversed", "toSpliced", "with"]],
        [Set.prototype, ["union", "intersection", "difference", "symmetricDifference"]],
        [Set.prototype, ["isSubsetOf", "isSupersetOf", "isDisjointFrom"]],
        [Object, ["groupBy"]],
        [Map, ["groupBy"]],
        [Promise, ["withResolvers"]],
        [AbortSignal, ["any"]],
      ];
      for (const [holder, names] of lacks)
        for (const name of names) Object.defineProperty(holder, name, { value: undefined });
      const supports = CSS.supports.bind(CSS) as (...asked: string[]) => boolean;
      CSS.supports = (...asked: string[]) => asked[0] !== "scrollbar-gutter" && supports(...asked);
    });
  const at = size === OLD ? "in an old browser" : `at ${size.viewport.width} px`;
  const choose = async (words: string, result: string) => {
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await page.locator(".dlg input").fill(words);
    await page
      .locator(`.dlg a[href${result.endsWith("=") ? "^" : ""}="${result}"]`)
      .first()
      .click();
  };
  const search = async (words: string, result: string) => {
    await choose(words, result);
    await page
      .locator(".dlg")
      .waitFor({ state: "detached", timeout: 3000 })
      .catch(() => problems.push(`the search ${at} stays open on ${result}`));
    await page.waitForTimeout(300);
  };
  // Clicked where it is: a pointer would first bring it on screen.
  const press = (link: string) => page.locator(`a[href="${link}"]`).first().dispatchEvent("click");
  const inView = async (id: string) => {
    const box = await page
      .locator(`#${id}`)
      .boundingBox({ timeout: 3000 })
      .catch(() => null);
    return box !== null && box.y >= 0 && box.y < size.viewport.height;
  };
  return { page, at, choose, search, press, inView };
}

/**
 * What a reader asks of the page already open: a field of a folded group, a
 * game by its name, a part of the page while the form holds a query of their
 * own, a field while it is on a value, a value while it is on the page's own
 * table or behind the words typed in the list, the page itself.
 */
async function samePage(browser: Browser, size: Size) {
  const { page, at, search, press, inView } = await reader(browser, size);
  let runs = 0;
  await page.route("**/api/query", (r) => {
    runs++;
    return r.fulfill({ json: ANSWER });
  });
  const code = page.locator("pre.code").first();
  await page.goto(`${SITE}/reference/games`, { waitUntil: "networkidle" });
  const row = page.locator("details:not([open]) .frow").first();
  const id = (await row.getAttribute("id")) ?? "";
  const field = page.locator(`#${id}`);
  const group = page.locator("details").filter({ has: field });
  for (const time of ["once", "folded again", "scrolled away"]) {
    if (time === "folded again" && (await field.isVisible())) await group.locator("summary").click();
    if (time === "scrolled away") await page.evaluate(() => window.scrollTo(0, 0));
    await search(id.replace("field-", ""), `/reference/games#${id}`);
    if (!(await inView(id))) problems.push(`the search ${at}: ${id} is not shown, ${time}`);
  }
  await search("majora mask zelda", "/reference/games?q=");
  if (!(await code.textContent())?.includes("majora mask zelda"))
    problems.push(`the search ${at}: the form does not take the game's name`);

  await page.goto(`${SITE}/reference/genres#Fighting`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "More limit" }).click();
  await page.waitForURL(/\?q=/);
  const before = await code.textContent();
  runs = 0;
  await press("#fields");
  await page.waitForTimeout(300);
  if (!before?.includes("Fighting") || (await code.textContent()) !== before || runs)
    problems.push(`/reference/genres ${at}: a link of the page changes the query`);
  await page.goto(`${SITE}/reference/genres#Fighting`, { waitUntil: "networkidle" });
  await search("slug", "/reference/genres#field-slug");
  if (!(await inView("field-slug"))) problems.push(`the search ${at}: a field is not shown past a value`);

  await page.goto(`${SITE}/reference/platforms?q={"endpoint":"platforms"}`, { waitUntil: "networkidle" });
  await page.evaluate(() => window.scrollTo(0, 1500));
  await search("dreamcast", "/reference/platforms#Dreamcast");
  if (!(await inView("Dreamcast")) || !(await code.textContent())?.includes("Platform.Dreamcast"))
    problems.push(`the search ${at}: Dreamcast is not asked for on its own table`);
  const typed = page.getByRole("textbox", { name: "Find a value of Platform" });
  await typed.fill("nintendo");
  await search("dreamcast", "/reference/platforms#Dreamcast");
  if (!(await inView("Dreamcast"))) problems.push(`the search ${at}: Dreamcast stays behind the words typed`);
  await search("xbox one", "/reference/platforms#XboxOne");
  await typed.fill("nintendo");
  await page.goBack();
  await page.waitForTimeout(300);
  if (!(await page.locator("#Dreamcast").isVisible()))
    problems.push(`/reference/platforms ${at}: Back leaves Dreamcast behind the words typed`);
  await typed.fill("nintendo");
  for (const table of [/^platforms\b/, /^games\b/]) {
    await page.getByLabel(/^Endpoint: /).click();
    await page.getByRole("option", { name: table }).click();
  }
  if ((await typed.inputValue()) !== "nintendo")
    problems.push(`/reference/platforms ${at}: another table in the form drops the words typed`);
  await page.getByRole("radio", { name: "All" }).click();
  await page.evaluate(() => window.scrollTo(0, 3000));
  await search("platforms", "/reference/platforms");
  if (await page.evaluate(() => scrollY))
    problems.push(`the search ${at}: the page already open does not go to its top`);

  await page.goto(`${SITE}/changelog`, { waitUntil: "networkidle" });
  await press("#v0.10.0");
  await page.waitForTimeout(100);
  await press("/changelog");
  await page.waitForTimeout(300);
  if (await page.evaluate(() => scrollY))
    problems.push(`/changelog ${at}: its own link leaves it in its middle`);
  await page.close();
}

/**
 * What a part of the page asked for leaves to the other pages: the next one
 * opens at its top, Back shows the page of the part, and one that is slow to
 * come does not come under the address of a part asked for meanwhile. Then a
 * value that a long list folds and a field of a closed group, asked from the
 * middle of another page.
 */
async function otherPages(browser: Browser, size: Size) {
  const { page, at, choose, search, press, inView } = await reader(browser, size);
  const [path, part] = ["/guides/queries", "#order-and-number"];
  const title = page.locator("h1", { hasText: "Queries" });
  await page.goto(SITE + path, { waitUntil: "networkidle" });
  for (const way of ["found twice", "of its contents"]) {
    if (way === "of its contents") await press("#filtering");
    else
      for (let n = 0; n < 2; n++) {
        await page.evaluate(() => window.scrollTo(0, 0));
        await search("order and number", path + part);
      }
    await press("/guides/releases");
    await title.waitFor({ state: "detached" });
    if (await page.evaluate(() => scrollY))
      problems.push(`the page after a part ${way} ${at}: opens in its middle`);
    await page.goBack();
    await title
      .waitFor({ timeout: 3000 })
      .catch(() => problems.push(`${path} ${at}: Back to a part ${way} leaves the other page on screen`));
  }

  for (const [words, result] of [
    ["dreamcast", "/reference/platforms#Dreamcast"],
    ["tags", "/reference/games#field-tags"],
  ] as const) {
    await page.goto(SITE + path, { waitUntil: "networkidle" });
    await page.evaluate(() => window.scrollTo(0, 1500));
    await search(words, result);
    if (!(await inView(result.split("#")[1] ?? "")))
      problems.push(`the search ${at}: ${result} is not shown from ${path}`);
  }

  await page.goto(SITE + path, { waitUntil: "networkidle" });
  await page.route(/_rsc=/, async (r) => {
    await new Promise((come) => setTimeout(come, 500));
    await r.continue();
  });
  // Asked for under the pointer, a page is known to the router before its text has come.
  const known = page.waitForResponse(/_rsc=/);
  await page.locator('a[href="/guides/display"]').first().dispatchEvent("pointerover");
  await known;
  await page.waitForTimeout(50);
  await press("/guides/display");
  await page.waitForTimeout(100);
  await press(part);
  await page.waitForTimeout(1200);
  // Read at once: on a slow machine the page can come between two readings.
  const agree = (all: Element[], here: string) =>
    (location.pathname === here) === all.some((e) => e.getClientRects().length > 0);
  if (!(await title.evaluateAll(agree, path)))
    problems.push(`${path} ${at}: a page slow to come shows under the address of this one`);

  await page.goto(SITE + path, { waitUntil: "networkidle" });
  await page.evaluate(() => window.scrollTo(0, 1500));
  await choose("dreamcast", "/reference/platforms#Dreamcast");
  await page.keyboard.press("Escape");
  await title.waitFor({ state: "detached" });
  await page.waitForTimeout(300);
  if (!(await inView("Dreamcast"))) problems.push(`the search ${at}: closed early, it loses Dreamcast`);
  // Asked for again, after a reload, a page comes back at the place it was left.
  await page.goto(SITE + path, { waitUntil: "networkidle" });
  await page.evaluate(() => window.scrollTo(0, 1500));
  await press("/guides/releases");
  await title.waitFor({ state: "detached" });
  await page.reload({ waitUntil: "networkidle" });
  await page.goBack();
  await title.waitFor();
  await page.waitForTimeout(300);
  const place = await page.evaluate(() => scrollY);
  if (place !== 1500) problems.push(`${path} ${at}: Back leads to ${place}, not to the place it was left`);
  // Given up before its page comes, a result leaves nothing to the plain link that leads there.
  // The page waits for that link: come before it, the link would only change the address.
  await page.goto(`${SITE}/guides/releases`, { waitUntil: "networkidle" });
  let come = () => {};
  const pressed = new Promise<void>((done) => {
    come = done;
  });
  await page.route(/_rsc=/, async (r) => {
    await pressed;
    await r.continue();
  });
  await choose("order and number", path + part);
  await page.keyboard.press("Escape");
  await press(path);
  come();
  await title.waitFor();
  await page.waitForTimeout(300);
  if (await page.evaluate(() => scrollY)) problems.push(`${path} ${at}: opens on a result that was given up`);
  await page.close();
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

/** A click on a link to a folded part opens it, and brings it on screen. So does its address, opened alone. */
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
    // A line that opens stands at the top of the screen, or as near as the end of the page lets it come.
    const end = scrollY + innerHeight > document.documentElement.scrollHeight - 2;
    const most = e?.matches(".fold") && !end ? 160 : innerHeight;
    return Boolean(e?.checkVisibility()) && !e?.matches("details:not([open])") && top >= 0 && top < most;
  };
  const opens = (how: string) =>
    page
      .waitForFunction(seen, decodeURIComponent(link.split("#")[1] ?? ""), { timeout: 5000 })
      .catch(() => problems.push(`${how}: ${link} stays folded, or low on the screen`));
  if (clicked) await opens(from);
  await page.goto("about:blank");
  await page.goto(SITE + link, { waitUntil: "load" });
  await opens("opened alone");
  await page.close();
}

const map = await (await fetch(`${SITE}/sitemap.xml`)).text();
const listed = [...map.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1] as string).pathname);
if (!listed.length) throw new Error(`${SITE}/sitemap.xml lists no page`);
// The docs of an earlier version are kept out of it.
const paths = [...listed, ...(await olders()).flatMap((v) => [...v.pages.keys()])];
// A session whose Playwright has another version than its browser gives the browser's path.
const executablePath = process.env.CHROMIUM;
const browser = await chromium.launch({ executablePath });
const old = await chromium.launch({ executablePath, ignoreDefaultArgs: ["--hide-scrollbars"] });
const walks = await Promise.allSettled([
  each(browser, paths, SCREEN),
  each(browser, paths, PHONE),
  answer(browser, SMALL),
  answer(browser, PHONE),
  answer(browser, SCREEN),
  besidePage(browser),
  samePage(browser, PHONE),
  samePage(browser, SCREEN),
  samePage(old, OLD),
  otherPages(browser, PHONE),
  otherPages(browser, SCREEN),
  otherPages(old, OLD),
  early(browser),
  still(browser),
  still(browser, "fetch"),
  tabs(browser),
  guide(browser),
  kept(browser),
  client(browser, SITE).then((found) => problems.push(...found)),
  addresses(SITE).then((found) => problems.push(...found)),
  ...[PHONE, SCREEN].map((size) =>
    versions({ browser, site: SITE, size, look }).then((found) => problems.push(...found)),
  ),
]);
for (const w of walks) if (w.status === "rejected") problems.push(`a walk stopped: ${w.reason.stack}`);
const folded: [link: string, from: string][] = [];
await Promise.all([...links].map(async (l) => (await follow(...l)) && folded.push(l)));
const tried = folded.length;
await Promise.all(
  Array.from({ length: AT_ONCE }, async () => {
    for (let l = folded.pop(); l; l = folded.pop()) await unfold(browser, ...l);
  }),
);
await Promise.all([browser.close(), old.close()]);

for (const p of [...new Set(problems)].sort()) console.log(p);
const n = new Set(problems).size;
console.log(`${paths.length} pages, ${links.size} links, ${tried} to a folded part, ${n} problems`);
if (problems.length) process.exit(1);
