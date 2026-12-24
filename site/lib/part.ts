import { anchorOf } from "./address";

/** Whether a part of the page can be seen: a folded group hides its own. Safari says it since 17.4. */
export const isShown = (e: Element | null) =>
  e !== null && (e.checkVisibility?.() ?? !e.closest("details:not([open]), [hidden]"));

/**
 * Opens the line of a text that holds the part named: a link to a function few
 * readers need asks for all of it. The root layout writes this function in the
 * page too, to run before the first paint, so it calls nothing but the browser:
 * opened later, the line would stand low on the screen and push what follows it.
 */
export function reveal(id: string) {
  const fold = document.getElementById(id)?.closest<HTMLDetailsElement>("details.fold");
  if (fold) fold.open = true;
}

/**
 * Puts the page at the part an address names, or at its top. A value that a
 * long list folds comes back at the head of the list, near the top as well.
 */
export function toPart(address: { hash: string }) {
  const id = anchorOf(address);
  // First: open, the page has room to bring the line to its top.
  reveal(id);
  const part = document.getElementById(id);
  if (part && isShown(part)) part.scrollIntoView();
  else window.scrollTo(0, 0);
}
