"use client";
import { useEffect, useEffectEvent, useLayoutEffect, useRef } from "react";
import { anchorOf } from "@/lib/address";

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

/**
 * Fills the entry that a plain link to a part of the page makes in the
 * history with what the router wrote in the page's own. Next.js ignores an
 * entry that holds nothing: back to it from another page, the address changed
 * and that other page stayed on screen.
 */
export function useEntries(path: string) {
  const page = useRef<{ path: string; state: unknown }>({ path, state: null });
  // The router has written the entry of a page by the time the page is there.
  useLayoutEffect(() => {
    page.current = { path, state: history.state };
  }, [path]);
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
