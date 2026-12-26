"use client";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useBackCloses } from "@/lib/phone";
import type { Item } from "@/lib/search";
import { showLine } from "@/lib/show-line";
import { type Version, versionOf } from "@/lib/versions";
import { Hub, Menu } from "./icons";
import { KeyButton } from "./key";
import { PageLink } from "./page-link";
import { Search } from "./search";
import { Sections } from "./sections";
import { useArrival, useEntries } from "./use-address";
import { Versions } from "./versions";

const NONE: Item[] = [];

export function TopBar({ versions, items }: { versions: Version[]; items: Item[] }) {
  const path = usePathname();
  const at = versionOf(path, versions);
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
    const page = document.querySelector(".page");
    s.setAttribute("data-open", "");
    document.documentElement.setAttribute("data-side", "");
    page?.setAttribute("inert", "");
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
      page?.removeAttribute("inert");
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
      <PageLink className="brand" href={at.base || "/"}>
        igdb-kit
      </PageLink>
      <Versions all={versions} at={at} path={path} />
      <Sections reference="/reference/games" base={at.base} />
      <span className="grow" />
      {/* Drawn on every page and shown by the styles where a table can be
          tried: the page of a wrong address does not know it at build. */}
      <KeyButton />
      {/* The pages of the latest docs come with every page; an earlier version's, with the rest of its index. */}
      <Search key={at.base} base={at.base} items={at.base ? NONE : items} onOpen={closeSide} />
      <a className="icon-btn gh" href="https://github.com/7IBO/igdb-kit" aria-label="igdb-kit on GitHub">
        <Hub />
      </a>
    </header>
  );
}
