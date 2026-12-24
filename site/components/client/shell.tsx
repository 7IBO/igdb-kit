"use client";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useBackCloses } from "@/lib/phone";
import type { Item } from "@/lib/search";
import { showLine } from "@/lib/show-line";
import { Hub, Menu } from "./icons";
import { KeyButton } from "./key";
import { PageLink } from "./page-link";
import { Search } from "./search";
import { Sections } from "./sections";
import { useArrival, useEntries } from "./use-address";

export function TopBar({ version, items }: { version: string; items: Item[] }) {
  const path = usePathname();
  useEntries(path);
  useArrival(path);
  useEffect(() => {
    // A task later, every part of the page has run its effects too.
    const ready = setTimeout(() => window.releaseClicks?.());
    return () => clearTimeout(ready);
  }, []);
  const [side, setSide] = useState(false);
  const burger = useRef<HTMLButtonElement>(null);
  // The phone menu is the page's sidebar, opened in place: a backdrop under
  // it closes it, as do Escape, Android's Back and a page change. The page
  // behind stays still and out of the keyboard's way while it is open.
  useEffect(() => {
    const s = document.querySelector<HTMLElement>(".side");
    if (!side || !s) return;
    const main = document.getElementById("main");
    s.setAttribute("data-open", "");
    document.documentElement.setAttribute("data-side", "");
    main?.setAttribute("inert", "");
    s.tabIndex = -1;
    s.focus({ preventScroll: true });
    showLine(s);
    // The line of the page already open changes no page: it closes the menu itself.
    const chosen = (e: MouseEvent) => {
      if ((e.target as Element).closest("a")?.pathname === location.pathname) setSide(false);
    };
    s.addEventListener("click", chosen);
    return () => {
      s.removeEventListener("click", chosen);
      s.removeAttribute("data-open");
      document.documentElement.removeAttribute("data-side");
      main?.removeAttribute("inert");
      // The body has the focus when what held it is gone: the backdrop, or a line of the filter.
      const at = document.activeElement;
      if (at === document.body || s.contains(at)) burger.current?.focus({ preventScroll: true });
    };
  }, [side]);
  const closeSide = useCallback(() => setSide(false), []);
  useBackCloses(side, closeSide);
  // A page change closes the phone menu, which stays mounted across client
  // navigations.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the page is what it waits for
  useEffect(() => {
    setSide(false);
  }, [path]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSide(false);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  return (
    <header className="top">
      <button
        type="button"
        className="icon-btn menu-btn"
        ref={burger}
        aria-label="Menu"
        aria-expanded={side}
        onClick={() => setSide((x) => !x)}
      >
        <Menu />
      </button>
      {side &&
        createPortal(
          <button
            type="button"
            className="side-back"
            aria-label="Close the menu"
            tabIndex={-1}
            onClick={() => setSide(false)}
          />,
          document.body,
        )}
      <PageLink className="brand" href="/">
        igdb-kit
      </PageLink>
      {/* One set of docs, the latest: the version leads to what it changed. It
          becomes a menu with the second one, a line per minor and no more. */}
      <PageLink className="ver" href="/changelog" aria-label={`v${version}, changelog`}>
        v{version}
      </PageLink>
      <Sections reference="/reference/games" />
      <span className="grow" />
      {/* Drawn on every page and shown by the styles where a table can be
          tried: the page of a wrong address does not know it at build. */}
      <KeyButton />
      <Search items={items} onOpen={closeSide} />
      <a className="icon-btn gh" href="https://github.com/7IBO/igdb-kit" aria-label="igdb-kit on GitHub">
        <Hub />
      </a>
    </header>
  );
}
