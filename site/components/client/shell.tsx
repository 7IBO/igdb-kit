"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useBackCloses } from "@/lib/phone";
import type { Item } from "@/lib/search";
import { Clear } from "./clear";
import { Hub, Menu } from "./icons";
import { KeyButton } from "./key";
import { Search, searchFor } from "./search";

export function TopBar({ version, items }: { version: string; items: Item[] }) {
  const path = usePathname();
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
    s.querySelector(".side-nav ~ a[aria-current], details a[aria-current]")?.scrollIntoView({
      block: "center",
    });
    return () => {
      s.removeAttribute("data-open");
      document.documentElement.removeAttribute("data-side");
      main?.removeAttribute("inert");
      if (s.contains(document.activeElement)) burger.current?.focus({ preventScroll: true });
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
  // None is marked on a wrong address, which belongs to no section.
  const guide = path === "/" || path?.startsWith("/guides");
  const ref = path?.startsWith("/reference");
  const fns = path?.startsWith("/functions");
  const log = path?.includes("/changelog");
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
      <Link className="brand" href="/">
        igdb-kit
      </Link>
      {/* One set of docs, the latest: the version leads to what it changed. It
          becomes a menu with the second one, a line per minor and no more. */}
      <Link className="ver" href="/changelog" aria-label={`v${version}, changelog`}>
        v{version}
      </Link>
      <nav aria-label="Sections">
        <Link href="/guides" aria-current={guide ? "page" : undefined}>
          Guides
        </Link>
        <Link href="/functions" aria-current={fns ? "page" : undefined}>
          Functions
        </Link>
        <Link href="/reference/games" aria-current={ref ? "page" : undefined}>
          API reference
        </Link>
        <Link href="/changelog" aria-current={log ? "page" : undefined}>
          Changelog
        </Link>
      </nav>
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

export function SideFilter() {
  const [t, setT] = useState("");
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // "/" puts the cursor in the filter, as in most docs, unless one is typing.
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.key === "/" && !/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && !el.isContentEditable) {
        e.preventDefault();
        box.current?.focus();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const [none, setNone] = useState(false);
  useEffect(() => {
    const w = t.toLowerCase();
    let seen = 0;
    for (const a of document.querySelectorAll<HTMLElement>(".side [data-name]:not(.side-most *)")) {
      const hit = !w || a.dataset.name?.includes(w);
      a.style.display = hit ? "" : "none";
      if (hit) seen++;
    }
    // A group with no match hides; once the filter is cleared, every group
    // shows again and only the one holding the current page stays open.
    for (const d of document.querySelectorAll<HTMLDetailsElement>(".side details")) {
      const any = [...d.querySelectorAll<HTMLElement>("[data-name]")].some((a) => a.style.display !== "none");
      d.style.display = any ? "" : "none";
      d.open = w ? any : !!d.querySelector("[aria-current]");
    }
    document.querySelector(".side")?.toggleAttribute("data-filtering", !!w);
    setNone(!!w && seen === 0);
  }, [t]);
  return (
    <div className="filter-box">
      <input
        ref={box}
        className="filter"
        placeholder="Filter"
        aria-label="Filter the menu"
        value={t}
        onChange={(e) => setT(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && setT("")}
      />
      {!t && <kbd>/</kbd>}
      <Clear of={t} onClear={() => setT("")} />
      {none && (
        <p className="side-none">
          Nothing here matches “{t}”.{" "}
          <button type="button" className="link-btn" onClick={() => searchFor(t)}>
            Search all the docs
          </button>
        </p>
      )}
    </div>
  );
}
