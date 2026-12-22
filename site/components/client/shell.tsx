"use client";
import { IX } from "@/lib/base";
import { BASE } from "@/lib/engine";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Find, Hub, Menu } from "./icons";

type Item = { title: string; href: string; kind: string };

export function TopBar({ base, version, items }: { base: string; version: string; items: Item[] }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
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
  const w = text.toLowerCase();
  const found = items.filter((i) => !w || i.title.toLowerCase().includes(w)).slice(0, 12);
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
      <a className="brand" href={`${BASE}/${IX}`}>igdb-kit</a>
      <span className="ver">{version}</span>
      <nav aria-label="Sections">
        <a href={`${BASE}/${IX}`} aria-current={!ref && !log ? "page" : undefined}>Guides</a>
        <a href={`${BASE}/reference/games/${IX}`} aria-current={ref ? "page" : undefined}>API reference</a>
        <a href={`${BASE}/changelog/${IX}`} aria-current={log ? "page" : undefined}>Changelog</a>
      </nav>
      <span className="grow" />
      <button type="button" className="search-btn" onClick={() => setOpen(true)} aria-label="Search"><Find /><span>Search</span><kbd>Ctrl K</kbd></button>
      <a className="icon-btn" href="https://github.com/7IBO/igdb-kit" aria-label="igdb-kit on GitHub"><Hub /></a>
      {open && (
        // biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes it too
        <div className="dlg-back" onClick={() => setOpen(false)}>
          {/* biome-ignore lint/a11y/useKeyWithClickEvents: stops the backdrop's click */}
          <div className="dlg" role="dialog" aria-label="Search" onClick={(e) => e.stopPropagation()}>
            <input autoFocus placeholder="Search pages and endpoints" value={text} onChange={(e) => { setText(e.target.value); setActive(0); }} onKeyDown={(e) => {
              if (e.key === "ArrowDown") setActive((a) => Math.min(a + 1, found.length - 1));
              if (e.key === "ArrowUp") setActive((a) => Math.max(a - 1, 0));
              if (e.key === "Enter" && found[active]) location.href = found[active].href;
            }} />
            <div className="res">
              {found.map((i, n) => (
                <a key={i.href} href={i.href} data-active={n === active ? "" : undefined}><span>{i.title}</span><small>{i.kind}</small></a>
              ))}
              {found.length === 0 && <div className="empty">Nothing matches “{text}”.</div>}
            </div>
          </div>
        </div>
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
