"use client";
// Where the reader stands in an answer, kept when the same rows come back
// with more in them.

/** Where the reader was in an answer asked again: a line and how far down the window it stood. */
export type Place = {
  line: string;
  top: number;
  /** The link just completed: opened. */
  path: string | null;
};

/** The line of the link being completed if it is on screen, else the first one that is. */
export function placeIn(panel: Element | null, path: string | null): Place | null {
  const box = panel?.querySelector(".json");
  if (!box) return null;
  const r = box.getBoundingClientRect();
  // Under the top bar, and inside the answer when it scrolls on its own.
  const [from, to] = [Math.max(r.top, 56), Math.min(r.bottom, window.innerHeight)];
  const seen = [...box.querySelectorAll<HTMLElement>(".ln[data-p]")]
    .map((el) => ({ line: el.dataset.p as string, top: el.getBoundingClientRect().top }))
    .filter((l) => l.top >= from - 1 && l.top < to);
  const at = seen.find((l) => l.line === path) ?? seen[0];
  return at ? { ...at, path } : null;
}

/** Puts the reader's line back where it stood in the window, or at the edge of an answer that moved past it. */
function hold(root: HTMLElement, place: Place) {
  const line = [...root.querySelectorAll<HTMLElement>(".ln")].find((l) => l.dataset.p === place.line);
  if (!line) return;
  const own = root.scrollHeight > root.clientHeight + 1;
  const r = root.getBoundingClientRect();
  const to = own ? Math.min(Math.max(place.top, r.top + 4), r.bottom - 28) : place.top;
  const off = line.getBoundingClientRect().top - to;
  if (Math.abs(off) < 1) return;
  const was = root.scrollTop;
  root.scrollTop += off;
  const left = off - (root.scrollTop - was);
  if (!own && Math.abs(left) >= 1) window.scrollBy({ top: left, behavior: "instant" });
}

/** Again on the next frames, as what is above the line is drawn: long values and long code wrap. */
export function holdFor(frames: number, root: HTMLElement, place: Place) {
  let frame = 0;
  let n = 0;
  const next = () => {
    hold(root, place);
    if (++n < frames) frame = requestAnimationFrame(next);
  };
  next();
  return () => cancelAnimationFrame(frame);
}
