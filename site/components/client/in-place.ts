import { flushSync } from "react-dom";

/**
 * Makes the change that a press asks for, and leaves what was pressed under
 * the finger, whatever is now shorter or taller over it: `box` scrolls as far
 * as it can, the page the rest. Of a head that sticks to the top, `row` is what
 * it stands on when nothing holds it there.
 */
export function inPlace(
  pressed: Element,
  change: () => void,
  { row = pressed, box }: { row?: Element | null; box?: Element | null } = {},
) {
  const { top } = pressed.getBoundingClientRect();
  flushSync(change);
  for (const around of [box, window])
    around?.scrollBy({ top: (row ?? pressed).getBoundingClientRect().top - top, behavior: "instant" });
}
