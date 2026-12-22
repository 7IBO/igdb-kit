"use client";
import { useLayoutEffect } from "react";

/**
 * Keeps an open popover inside the window: under its anchor when it fits,
 * above it when there is more room there, and never taller than the room
 * it has. Every menu of the site goes through it.
 */
export function usePlace(pop: React.RefObject<HTMLElement | null>, open: boolean) {
  useLayoutEffect(() => {
    const el = pop.current;
    if (!open || !el) return;
    const place = () => {
      const anchor = el.parentElement?.getBoundingClientRect();
      if (!anchor) return;
      el.removeAttribute("data-up");
      el.style.maxHeight = "";
      const h = el.scrollHeight;
      const below = window.innerHeight - anchor.bottom - 12;
      const above = anchor.top - 64;
      const up = h > below && above > below;
      if (up) el.setAttribute("data-up", "");
      el.style.maxHeight = `${Math.max(160, up ? above : below)}px`;
      // Never past the right edge: shift left by what overflows.
      el.style.translate = "";
      const r = el.getBoundingClientRect();
      const over = r.right - (window.innerWidth - 8);
      if (over > 0) el.style.translate = `${-over}px 0`;
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [pop, open]);
}
