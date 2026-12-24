// The code a reader chose over an example, igdb-kit's, fetch or Apicalypse: it
// holds for every example of the docs and for the reference, and stays in
// their browser. The page's root says it (`data-way`), and the styles show the
// code of that name: nothing waits for React.

/** Its name in the browser: the privacy page says it. */
export const WAY = "igdb-kit-docs-code";

/**
 * Says the code chosen on the page's root. The root layout writes this function
 * in the page, to run before the first paint, so it calls nothing but the browser.
 */
export function openWay(name: string) {
  try {
    const way = localStorage.getItem(name);
    if (way) document.documentElement.dataset.way = way;
  } catch {}
}

/**
 * Marks the tab of the code shown. What has tabs names its codes in `data-ways`:
 * the first is shown where it has not the one chosen. In the page too, once its
 * text is there.
 */
export function markWays() {
  const way = document.documentElement.dataset.way ?? "kit";
  for (const block of document.querySelectorAll<HTMLElement>("[data-ways]")) {
    const ways = block.dataset.ways?.split(" ") ?? [];
    const shown = ways.includes(way) ? way : ways[0];
    for (const tab of block.querySelectorAll<HTMLElement>("[data-tab]")) {
      const on = tab.dataset.tab === shown;
      tab.setAttribute("aria-checked", String(on));
      tab.tabIndex = on ? 0 : -1;
    }
  }
}

const readers = new Set<() => void>();
export function watchWay(tell: () => void) {
  readers.add(tell);
  return () => {
    readers.delete(tell);
  };
}
export const chosenWay = () => document.documentElement.dataset.way ?? "kit";

export function chooseWay(way: string) {
  document.documentElement.dataset.way = way;
  try {
    // igdb-kit's is the one shown to whoever never chose: nothing to keep.
    if (way === "kit") localStorage.removeItem(WAY);
    else localStorage.setItem(WAY, way);
  } catch {}
  for (const tell of readers) tell();
}
