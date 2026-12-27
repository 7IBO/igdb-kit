"use client";
import { useEffect, useEffectEvent, useLayoutEffect, useRef } from "react";
import { anchorOf } from "@/lib/address";
import { toPart } from "@/lib/part";

const told = new Set<(back: boolean) => void>();
let traversed = false;
let due = false;
/** The address changed. Said a little later: React is still at work when the router writes it. */
function moved(back: boolean) {
  traversed ||= back;
  if (due) return;
  due = true;
  setTimeout(() => {
    const was = traversed;
    traversed = due = false;
    for (const tell of told) tell(was);
  }, 0);
}

let listening = false;
function listen() {
  if (listening) return;
  listening = true;
  const { navigation } = window as { navigation?: EventTarget };
  if (navigation) {
    navigation.addEventListener("currententrychange", (e) =>
      moved((e as { navigationType?: string }).navigationType === "traverse"),
    );
    return;
  }
  // Safari before 26.2 and Firefox before 147 say nothing of what a script
  // writes in the address, the router's links included: they are made to.
  for (const name of ["pushState", "replaceState"] as const) {
    const write = history[name].bind(history);
    history[name] = (...entry) => {
      write(...entry);
      moved(false);
    };
  }
  // A plain link makes a popstate as well, for an entry that holds nothing yet.
  window.addEventListener("popstate", ({ state }) => moved(state !== null));
}

/** Has the page's entry in the history keep the version being read, beside what the router wrote there. */
export const keepVersion = (version: string) => {
  if (history.state) history.replaceState({ ...history.state, version }, "");
};

/**
 * Fills the entry that a plain link to a part of the page makes in the
 * history with what the router wrote in the page's own. Next.js ignores an
 * entry that holds nothing: back to it from another page, the address changed
 * and that other page stayed on screen.
 *
 * Each entry also keeps the version being read, for useReading().
 */
export function useEntries(path: string, version: string) {
  const page = useRef<{ path: string; state: unknown }>({ path, state: null });
  // The router has written the entry of a page by the time the page is there.
  useLayoutEffect(() => {
    // One that Back or a reload opens has its own.
    if (history.state?.version === undefined) keepVersion(version);
    page.current = { path, state: history.state };
  }, [path, version]);
  useEffect(() => {
    const fill = () => {
      if (history.state !== null) return;
      if (location.pathname === page.current.path) history.replaceState(page.current.state, "");
      // Another page's, left by a link followed before any script ran: the browser alone can open it.
      else location.reload();
    };
    window.addEventListener("popstate", fill);
    return () => window.removeEventListener("popstate", fill);
  }, []);
}

/**
 * Puts a page that a link opens at the part its address names, or at its top.
 * The router does it too, but leaves the page where the one before was when a
 * long list folds that part. Back and Forward are left to the browser, which
 * has the place the page had.
 */
export function useArrival(path: string) {
  const page = useRef({ path, back: false });
  useLayoutEffect(() => {
    const followed = path !== page.current.path && !page.current.back;
    page.current = { path, back: false };
    if (followed) toPart(location);
  }, [path]);
  useEffect(() => {
    const back = () => {
      page.current.back = location.pathname !== page.current.path;
    };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);
}

/**
 * Looks at the address each time it changes, whoever changed it, and is told
 * when the reader went back or forward to it. A result of the search, or a
 * link, that leads to the page already open changes its address alone:
 * Next.js keeps the page as it is.
 */
export function useAddress(look: (back: boolean) => void) {
  const now = useEffectEvent(look);
  useEffect(() => {
    let seen = location.href;
    const tell = (back: boolean) => {
      if (location.href === seen) return;
      now(back);
      seen = location.href;
    };
    listen();
    told.add(tell);
    return () => void told.delete(tell);
  }, []);
}

/**
 * Told of a click on a link to a part of the page already open: the address
 * does not change when it names that part already.
 */
export function usePartAsked(look: (part: string) => void) {
  const now = useEffectEvent(look);
  useEffect(() => {
    const clicked = (e: MouseEvent) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return; // for another tab
      const link = e.target instanceof Element ? e.target.closest("a") : null;
      if (link?.hash && link.origin + link.pathname === location.origin + location.pathname)
        now(anchorOf(link));
    };
    document.addEventListener("click", clicked);
    return () => document.removeEventListener("click", clicked);
  }, []);
}

/** Told of the part that Back, Forward or an address typed by hand leads to, even when the address was the same. */
export function useBackTo(look: (part: string) => void) {
  const now = useEffectEvent(look);
  useEffect(() => {
    const came = () => now(anchorOf(location));
    window.addEventListener("popstate", came);
    return () => window.removeEventListener("popstate", came);
  }, []);
}
