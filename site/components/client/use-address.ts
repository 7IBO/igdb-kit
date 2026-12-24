"use client";
import { useEffect, useEffectEvent } from "react";
import { anchorOf } from "@/lib/address";

/** The browser's word that the address changed. Safari has it since 26.2, Firefox since 147. */
const moves = () => (window as { navigation?: EventTarget }).navigation;

/**
 * Whether the reader went back or forward. A plain link to a part of the page
 * makes a `popstate` as well: without the browser's own word, that one is
 * known by its entry, which holds nothing of the router's.
 */
const wentBack = (e: Event) =>
  moves()
    ? (e as { navigationType?: string }).navigationType === "traverse"
    : e.type === "popstate" && (e as PopStateEvent).state !== null;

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
    let back = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // One change makes up to three events, and React is still at work when the router writes the address.
    const later = (e: Event) => {
      back ||= wentBack(e);
      timer ??= setTimeout(() => {
        const was = back;
        timer = undefined;
        back = false;
        if (location.href === seen) return;
        now(was);
        seen = location.href;
      }, 0);
    };
    window.addEventListener("hashchange", later);
    window.addEventListener("popstate", later);
    moves()?.addEventListener("currententrychange", later);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("hashchange", later);
      window.removeEventListener("popstate", later);
      moves()?.removeEventListener("currententrychange", later);
    };
  }, []);
}

/**
 * Told of a click on a link to a part of the page already open. The address
 * does not say it when it names that part already, nor, without the browser's
 * own word, when the router writes it.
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
