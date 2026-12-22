"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BASE, HOME, IX } from "@/lib/base";
import { Find, Hub, Menu } from "./icons";
import { KeyButton } from "./key";

type Item = { title: string; href: string; kind: string; name?: string; in?: string };
const KINDS = ["Start", "Guide", "Endpoint", "Function", "Section"];
const HEAD: Record<string, string> = {
  Start: "Start",
  Guide: "Guides",
  Endpoint: "API reference",
  Function: "Functions",
  Section: "In the guides",
};
// With no text, the list shows the pages; sections and functions come with
// a search, a few of each kind so that one kind never fills the list.
const PER = 6;
const TOP = ["games", "platforms", "genres", "companies", "covers", "release_dates"];

function hit(t: string, w: string) {
  const i = w ? t.toLowerCase().indexOf(w.toLowerCase()) : -1;
  if (i < 0) return t;
  return (
    <>
      {t.slice(0, i)}
      <mark>{t.slice(i, i + w.length)}</mark>
      {t.slice(i + w.length)}
    </>
  );
}

export function TopBar({ version, items }: { version: string; items: Item[] }) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [side, setSide] = useState(false);
  // The phone menu is the page's sidebar, opened in place: a backdrop under
  // it closes it, as do Escape and a page change.
  useEffect(() => {
    const s = document.querySelector(".side");
    if (side) s?.setAttribute("data-open", "");
    else s?.removeAttribute("data-open");
    document.documentElement.toggleAttribute("data-side", side);
  }, [side]);
  // A page change closes the search and the phone menu, which stay mounted
  // across client navigations.
  useEffect(() => {
    setOpen(false);
    setText("");
    setSide(false);
  }, [path]);
  const [text, setText] = useState("");
  const [active, setActive] = useState(0);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen(true);
      }
      if (e.key === "Escape") {
        setOpen(false);
        setSide(false);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  // While the search is open, the page under it takes no click, focus or
  // scroll: the dialog sits above everything, on the body.
  useEffect(() => {
    const page = document.querySelectorAll<HTMLElement>("body > *:not(.dlg-back)");
    for (const el of page) el.inert = open;
    document.documentElement.style.overflow = open ? "hidden" : "";
    return () => {
      for (const el of page) el.inert = false;
      document.documentElement.style.overflow = "";
    };
  }, [open]);
  const w = text.toLowerCase();
  // An exact name first, then names that start with the text, then the rest;
  // the endpoint's own name (release_dates) matches as well as its title.
  const rank = (i: Item) => {
    const t = i.title.toLowerCase();
    const n = i.name ?? "";
    if (t === w || n === w || n === `${w}s`) return 0;
    if (t.startsWith(w) || n.startsWith(w)) return 1;
    return 2;
  };
  const found = KINDS.flatMap((k) =>
    items
      .filter(
        (i) =>
          i.kind === k &&
          (w
            ? i.title.toLowerCase().includes(w) || i.name?.toLowerCase().includes(w.replace(/ /g, "_"))
            : k === "Start" || k === "Guide" || (k === "Endpoint" && i.name && TOP.includes(i.name))),
      )
      .sort((a, b) => rank(a) - rank(b) || a.title.length - b.title.length)
      .slice(0, w ? PER : 8),
  );
  const [mac, setMac] = useState(false);
  useEffect(() => setMac(/Mac|iPhone|iPad/.test(navigator.platform)), []);
  const ref = path?.includes("/reference/");
  const log = path?.includes("/changelog");
  return (
    <header className="top">
      <button
        type="button"
        className="icon-btn menu-btn"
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
      <Link className="brand" href={HOME}>
        igdb-kit
      </Link>
      <span className="ver">{version}</span>
      <nav aria-label="Sections">
        <Link href={HOME} aria-current={!ref && !log ? "page" : undefined}>
          Guides
        </Link>
        <Link href={`${BASE}/reference/games${IX}`} aria-current={ref ? "page" : undefined}>
          API reference
        </Link>
        <Link href={`${BASE}/changelog${IX}`} aria-current={log ? "page" : undefined}>
          Changelog
        </Link>
      </nav>
      <span className="grow" />
      {ref && <KeyButton />}
      <button type="button" className="search-btn" onClick={() => setOpen(true)} aria-label="Search">
        <Find />
        <span>Search</span>
        <kbd>{mac ? "⌘ K" : "Ctrl K"}</kbd>
      </button>
      <a className="icon-btn" href="https://github.com/7IBO/igdb-kit" aria-label="igdb-kit on GitHub">
        <Hub />
      </a>
      {open &&
        createPortal(
          // biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes it too
          <div className="dlg-back" onClick={() => setOpen(false)}>
            {/* biome-ignore lint/a11y/useKeyWithClickEvents: stops the backdrop's click */}
            <div
              className="dlg"
              role="dialog"
              aria-modal="true"
              aria-label="Search"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="dlg-in">
                <Find />
                <input
                  autoFocus
                  placeholder="Search guides, endpoints and functions"
                  value={text}
                  aria-controls="search-res"
                  aria-activedescendant={found[active] ? `sr-${active}` : undefined}
                  onChange={(e) => {
                    setText(e.target.value);
                    setActive(0);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowDown") {
                      e.preventDefault();
                      setActive((a) => Math.min(a + 1, found.length - 1));
                    }
                    if (e.key === "ArrowUp") {
                      e.preventDefault();
                      setActive((a) => Math.max(a - 1, 0));
                    }
                    if (e.key === "Enter" && found[active]) router.push(found[active].href);
                  }}
                />
                <kbd>Esc</kbd>
              </div>
              <div className="res" id="search-res" role="listbox" aria-label="Results">
                {KINDS.map((k) => {
                  const list = found.map((i, n) => ({ i, n })).filter((x) => x.i.kind === k);
                  if (!list.length) return null;
                  return (
                    <div key={k} role="group" aria-label={k}>
                      <div className="res-h">{HEAD[k]}</div>
                      {list.map(({ i, n }) => (
                        <Link
                          key={i.href}
                          id={`sr-${n}`}
                          role="option"
                          aria-selected={n === active}
                          href={i.href}
                          data-active={n === active ? "" : undefined}
                          onMouseMove={() => setActive(n)}
                          ref={n === active ? (el) => el?.scrollIntoView({ block: "nearest" }) : undefined}
                        >
                          <span className={i.kind === "Function" ? "mono" : undefined}>
                            {hit(i.title, text)}
                          </span>
                          {i.kind === "Endpoint" && i.name && <small className="mono">{i.name}</small>}
                          {i.in && <small>{i.in}</small>}
                        </Link>
                      ))}
                    </div>
                  );
                })}
                {found.length === 0 && (
                  <div className="empty">
                    Nothing matches “{text}”. Try a table name, like covers or release_dates.
                  </div>
                )}
              </div>
              <div className="dlg-foot">
                <span>
                  <kbd>↑</kbd>
                  <kbd>↓</kbd> to move
                </span>
                <span>
                  <kbd>Enter</kbd> to open
                </span>
                <span>
                  <kbd>Esc</kbd> to close
                </span>
              </div>
            </div>
          </div>,
          document.body,
        )}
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
    for (const a of document.querySelectorAll<HTMLElement>(".side [data-name]")) {
      const hit = !w || a.dataset.name!.includes(w);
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
      {none && (
        <p className="side-none">
          Nothing matches “{t}”.{" "}
          <button type="button" className="link-btn" onClick={() => setT("")}>
            Clear
          </button>
        </p>
      )}
    </div>
  );
}
