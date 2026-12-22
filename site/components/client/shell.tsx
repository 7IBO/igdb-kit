"use client";
import Link from "next/link";
import { HOME, IX } from "@/lib/base";
import { BASE } from "@/lib/engine";
import { usePathname, useRouter } from "next/navigation";
import { KeyButton } from "./key";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Find, Hub, Menu } from "./icons";

type Item = { title: string; href: string; kind: string; name?: string };
const KINDS = ["Start", "Guide", "Endpoint"];

function hit(t: string, w: string) {
  const i = w ? t.toLowerCase().indexOf(w.toLowerCase()) : -1;
  if (i < 0) return t;
  return <>{t.slice(0, i)}<mark>{t.slice(i, i + w.length)}</mark>{t.slice(i + w.length)}</>;
}

export function TopBar({ base, version, items }: { base: string; version: string; items: Item[] }) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  // A page change closes the search and the phone menu, which stay mounted
  // across client navigations.
  useEffect(() => {
    setOpen(false);
    setText("");
    document.querySelector(".side")?.removeAttribute("data-open");
  }, [path]);
  const [text, setText] = useState("");
  const [active, setActive] = useState(0);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen(true); }
      if (e.key === "Escape") setOpen(false);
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
    return () => { for (const el of page) el.inert = false; document.documentElement.style.overflow = ""; };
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
  const found = items
    .filter((i) => !w || i.title.toLowerCase().includes(w) || i.name?.includes(w.replace(/ /g, "_")))
    .sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || rank(a) - rank(b) || a.title.length - b.title.length)
    .slice(0, 14);
  const toggleSide = () => {
    const s = document.querySelector(".side");
    if (s?.hasAttribute("data-open")) s.removeAttribute("data-open");
    else s?.setAttribute("data-open", "");
  };
  const ref = path?.includes("/reference/");
  const log = path?.includes("/changelog");
  return (
    <header className="top">
      <button type="button" className="icon-btn menu-btn" aria-label="Menu" onClick={toggleSide}><Menu /></button>
      <Link className="brand" href={HOME}>igdb-kit</Link>
      <span className="ver">{version}</span>
      <nav aria-label="Sections">
        <Link href={HOME} aria-current={!ref && !log ? "page" : undefined}>Guides</Link>
        <Link href={`${BASE}/reference/games${IX}`} aria-current={ref ? "page" : undefined}>API reference</Link>
        <Link href={`${BASE}/changelog${IX}`} aria-current={log ? "page" : undefined}>Changelog</Link>
      </nav>
      <span className="grow" />
      {ref && <KeyButton />}
      <button type="button" className="search-btn" onClick={() => setOpen(true)} aria-label="Search"><Find /><span>Search</span><kbd>Ctrl K</kbd></button>
      <a className="icon-btn" href="https://github.com/7IBO/igdb-kit" aria-label="igdb-kit on GitHub"><Hub /></a>
      {open && createPortal(
        // biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes it too
        <div className="dlg-back" onClick={() => setOpen(false)}>
          {/* biome-ignore lint/a11y/useKeyWithClickEvents: stops the backdrop's click */}
          <div className="dlg" role="dialog" aria-modal="true" aria-label="Search" onClick={(e) => e.stopPropagation()}>
            <div className="dlg-in">
              <Find />
              <input autoFocus placeholder="Search guides and endpoints" value={text} aria-controls="search-res" aria-activedescendant={found[active] ? `sr-${active}` : undefined} onChange={(e) => { setText(e.target.value); setActive(0); }} onKeyDown={(e) => {
                if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, found.length - 1)); }
                if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
                if (e.key === "Enter" && found[active]) router.push(found[active].href);
              }} />
              <kbd>Esc</kbd>
            </div>
            <div className="res" id="search-res" role="listbox" aria-label="Results">
              {KINDS.map((k) => {
                const list = found.map((i, n) => ({ i, n })).filter((x) => x.i.kind === k);
                if (!list.length) return null;
                return (
                  <div key={k} role="group" aria-label={k}>
                    <div className="res-h">{k === "Endpoint" ? "API reference" : k === "Start" ? "Start" : "Guides"}</div>
                    {list.map(({ i, n }) => (
                      <Link key={i.href} id={`sr-${n}`} role="option" aria-selected={n === active} href={i.href} data-active={n === active ? "" : undefined} onMouseMove={() => setActive(n)} ref={n === active ? (el) => el?.scrollIntoView({ block: "nearest" }) : undefined}>
                        <span>{hit(i.title, text)}</span>{i.name && <small className="mono">{i.name}</small>}
                      </Link>
                    ))}
                  </div>
                );
              })}
              {found.length === 0 && <div className="empty">Nothing matches “{text}”. Try a table name, like covers or release_dates.</div>}
            </div>
            <div className="dlg-foot"><span><kbd>↑</kbd><kbd>↓</kbd> to move</span><span><kbd>Enter</kbd> to open</span><span><kbd>Esc</kbd> to close</span></div>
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
      if (e.key === "/" && !/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && !el.isContentEditable) { e.preventDefault(); box.current?.focus(); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    const w = t.toLowerCase();
    for (const a of document.querySelectorAll<HTMLElement>(".side [data-name]")) a.style.display = !w || a.dataset.name!.includes(w) ? "" : "none";
    for (const d of document.querySelectorAll<HTMLDetailsElement>(".side details")) {
      if (w) d.open = [...d.querySelectorAll<HTMLElement>("[data-name]")].some((a) => a.style.display !== "none");
    }
  }, [t]);
  return (
    <div className="filter-box">
      <input ref={box} className="filter" placeholder="Filter" aria-label="Filter the menu" value={t} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setT("")} />
      {!t && <kbd>/</kbd>}
    </div>
  );
}
