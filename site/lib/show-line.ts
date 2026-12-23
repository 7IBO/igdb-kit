/**
 * Brings the line of the open page into sight in its menu, and moves nothing
 * when it is there already. The root layout writes this function in the page
 * too, to run before the first paint, so it calls nothing but the browser.
 */
export function showLine(menu: Element | null) {
  const line = menu?.querySelector(":scope > a[aria-current], details a[aria-current]");
  if (!menu || !line) return;
  // The lines pass under the filter, which stays at the top.
  const top = menu.querySelector(".side-top")?.getBoundingClientRect().bottom ?? 0;
  const { bottom } = menu.getBoundingClientRect();
  const own = line.getBoundingClientRect();
  if (own.top < top || own.bottom > bottom) menu.scrollTop += (own.top + own.bottom - top - bottom) / 2;
}
