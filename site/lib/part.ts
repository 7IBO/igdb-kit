import { anchorOf } from "./address";

/** Whether a part of the page can be seen: a folded group hides its own. Safari says it since 17.4. */
export const isShown = (e: Element | null) =>
  e !== null && (e.checkVisibility?.() ?? !e.closest("details:not([open]), [hidden]"));

/**
 * Puts the page at the part an address names, or at its top. A value that a
 * long list folds comes back at the head of the list, near the top as well.
 */
export function toPart(address: { hash: string }) {
  const part = document.getElementById(anchorOf(address));
  if (part && isShown(part)) part.scrollIntoView();
  else window.scrollTo(0, 0);
}
