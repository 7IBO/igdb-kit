declare global {
  interface Window {
    /** Presses what `holdClicks` kept, in the same order, and lets the next clicks through. */
    releaseClicks?: () => void;
  }
}

/**
 * Keeps a click on a button until the page can answer it: on a slow phone
 * network the text is there 1.7 s before the scripts, and a tap on Menu would
 * do nothing. The root layout writes this function in the page, so it calls
 * nothing but the browser.
 */
export function holdClicks() {
  // The last button pressed, and the last tab of each group: Apicalypse, then Try it, are both answered.
  const held = new Map<Element | null, { button: HTMLElement; at: number; rank: number }>();
  const name = (b: HTMLElement) => b.getAttribute("aria-label") || b.textContent;
  const alike = (b: HTMLElement) =>
    [...document.querySelectorAll("button")].filter((other) => name(other) === name(b));
  const stop = new AbortController();
  const hold = (e: Event) => {
    const button = (e.target as Element).closest?.("button");
    if (!button) return;
    const group = button.getAttribute("role") === "radio" ? button.parentElement : null;
    // Pressed twice, it is answered once.
    held.delete(group);
    if (e.type !== "click") return;
    e.stopImmediatePropagation();
    held.set(group, { button, at: e.timeStamp, rank: alike(button).indexOf(button) });
  };
  addEventListener("pointerdown", hold, { capture: true, signal: stop.signal });
  addEventListener("click", hold, { capture: true, signal: stop.signal });
  window.releaseClicks = () => {
    stop.abort();
    const last = Math.max(...[...held.values()].map(({ at }) => at));
    for (const [group, { button, at, rank }] of held) {
      // Five seconds later the reader has gone on: a menu that opens then is a
      // surprise. A tab counts from the last press, which it was chosen for.
      if (performance.now() - (group ? last : at) > 5000) continue;
      // On a phone, React has drawn again the buttons that open a sheet.
      (button.isConnected ? button : alike(button)[rank])?.click();
    }
    held.clear();
  };
}
