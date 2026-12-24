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
  let [at, rank] = [0, 0];
  const name = (b: HTMLElement) => b.getAttribute("aria-label") || b.textContent;
  const alike = (b: HTMLElement) =>
    [...document.querySelectorAll("button")].filter((other) => name(other) === name(b));
  const stop = new AbortController();
  const hold = (e: Event) => {
    const button = (e.target as Element).closest?.("button");
    if (!button) return;
    // Pressed twice, it is answered once.
    held = e.type === "click" ? button : null;
    if (!held) return;
    e.stopImmediatePropagation();
    at = e.timeStamp;
    rank = alike(held).indexOf(button);
  };
  addEventListener("pointerdown", hold, { capture: true, signal: stop.signal });
  addEventListener("click", hold, { capture: true, signal: stop.signal });
  window.releaseClicks = () => {
    stop.abort();
    // Five seconds later the reader has gone on: a menu that opens then is a surprise.
    if (!held || performance.now() - at > 5000) return;
    // On a phone, React has drawn again the buttons that open a sheet.
    const button = held.isConnected ? held : alike(held)[rank];
    held = null;
    button?.click();
  };
}
