declare global {
  interface Window {
    /** Presses the button that `holdClicks` kept, and lets the next ones through. */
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
  let held: HTMLElement | null = null;
  const stop = new AbortController();
  const hold = (e: Event) => {
    const button = (e.target as Element).closest?.("button");
    if (!button) return;
    // Pressed twice, it is answered once.
    held = e.type === "click" ? button : null;
    if (held) e.stopImmediatePropagation();
  };
  addEventListener("pointerdown", hold, { capture: true, signal: stop.signal });
  addEventListener("click", hold, { capture: true, signal: stop.signal });
  const name = (b: HTMLElement | null) => b?.getAttribute("aria-label") || b?.textContent;
  window.releaseClicks = () => {
    stop.abort();
    // On a phone, React has drawn again the buttons that open a sheet.
    if (held && !held.isConnected)
      held = [...document.querySelectorAll("button")].find((b) => name(b) === name(held)) ?? null;
    held?.click();
    held = null;
  };
}
