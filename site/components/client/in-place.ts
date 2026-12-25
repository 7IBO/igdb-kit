import { flushSync } from "react-dom";

/**
 * Makes the change that a press asks for, and leaves what was pressed under
 * the finger, whatever is now shorter or taller over it: `box` scrolls as far
 * as it can, the page the rest. Of a head that sticks to the top, `row` is what
 * it stands on when nothing holds it there. A column that stays beside the page
 * does not go with it: there, the page is left where it was.
 */
export function inPlace(
  pressed: Element,
  change: () => void,
  { row = pressed, box }: { row?: Element | null; box?: Element | null } = {},
) {
  const { top } = pressed.getBoundingClientRect();
  flushSync(change);
  const away = () => (row ?? pressed).getBoundingClientRect().top - top;
  box?.scrollBy({ top: away(), behavior: "instant" });
  const [rest, from] = [away(), window.scrollY];
  window.scrollBy({ top: rest, behavior: "instant" });
  const went = Math.abs(rest - away() - (window.scrollY - from)) <= 1;
  if (!went) window.scrollTo({ top: from, behavior: "instant" });
}
