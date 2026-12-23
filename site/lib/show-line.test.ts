import { expect, test } from "bun:test";
import { Glob } from "bun";
import { showLine } from "./show-line";

const box = (top: number, bottom: number) => ({ getBoundingClientRect: () => ({ top, bottom }) });
/** A menu from 56 to 900 px whose filter ends at 112, scrolled by 500, with the page's line at y. */
const menuWith = (y: number) => ({
  scrollTop: 500,
  ...box(56, 900),
  querySelector: (s: string) => (s === ".side-top" ? box(56, 112) : box(y, y + 32)),
});
// From its text alone, as the root layout writes it in the page: a name from outside would stop it there.
const alone = new Function(`return (${showLine})`)() as typeof showLine;

test.each([
  ["in sight: the menu stays where the reader left it", 300, 500],
  ["at the edges too", 112, 500],
  ["far below: it comes to the middle", 1000, 1010],
  ["under the filter: the same", 90, 100],
])("the line of the page %s", (_, y, top) => {
  const menu = menuWith(y);
  alone(menu as unknown as Element);
  expect(menu.scrollTop).toBe(top);
});

test("no page draws its menu: the layout of its section holds it", async () => {
  // Drawn by the page, it was a new one at each click: back at its top, its groups folded, its filter empty.
  const app = `${import.meta.dir}/../app`;
  const pages = [...new Glob("**/page.tsx").scanSync(app)];
  const texts = await Promise.all(pages.map((p) => Bun.file(`${app}/${p}`).text()));
  expect(pages.length).toBeGreaterThan(8);
  expect(
    pages.filter((_, i) => /components\/(sidebar|client\/side-menu)|className="lay"/.test(texts[i] ?? "")),
  ).toEqual([]);
});
