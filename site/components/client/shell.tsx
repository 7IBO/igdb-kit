"use client";
import { Dialog } from "@base-ui/react/dialog";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { followKeyboard, useBackCloses, usePhone } from "@/lib/phone";
import { Clear } from "./clear";
import { Find, Hub, Menu } from "./icons";
import { KeyButton } from "./key";

type Item = { title: string; href: string; kind: string; name?: string; in?: string; also?: string };
const KINDS = ["Start", "Guide", "Function", "Method", "Endpoint", "Constant", "Field", "Section", "Text"];
const HEAD: Record<string, string> = {
  Start: "Start",
  Guide: "Guides",
  Endpoint: "API reference",
  Function: "Functions",
  Method: "Methods",
  Constant: "Constants",
  Field: "Fields",
  Section: "In the guides",
  Text: "In the text of the guides",
};
const SAID: Record<string, string[]> = {
  pagination: ["offset", "withcount", "iterate"],
  paginate: ["offset", "withcount", "iterate"],
  page: ["offset", "withcount"],
  "total count": ["withcount"],
  migrate: ["moving to igdb-kit"],
  migration: ["moving to igdb-kit"],
  enum: ["constant"],
  enums: ["constant"],
};
/** Letter by letter, for a typo: "relese" is in first_release_date. */
const loose = (name: string, w: string) => {
  let at = 0;
  for (const ch of name) if (ch === w[at]) at++;
  return at === w.length;
};
const MONO = new Set(["Function", "Method", "Constant", "Field"]);
// The full index (methods, fields, constants, the guides' words) is fetched
// once, when the search first opens: the pages carry only their titles.
let index: Promise<Item[]> | null = null;
const loadIndex = () => {
  index ??= fetch("/search.json")
    .then((r) => (r.ok ? r.json() : []))
    .catch(() => {
      index = null;
      return [];
    });
  return index;
};
/** Words around the match in a section's text, so a result says why it came. */
function around(text: string, w: string) {
  const i = text.toLowerCase().indexOf(w);
  if (i < 0) return "";
  const from = Math.max(0, text.lastIndexOf(" ", Math.max(0, i - 40)) + 1);
  const to = text.indexOf(" ", i + w.length + 60);
  return `${from ? "…" : ""}${text.slice(from, to < 0 ? undefined : to)}${to < 0 ? "" : "…"}`;
}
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
  const closeSearch = useCallback(() => {
    setOpen(false);
    setText("");
  }, []);
  useBackCloses(open, closeSearch);
  // A page change closes the search and the phone menu, which stay mounted
  // across client navigations.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the page is what it waits for
  useEffect(() => {
    setOpen(false);
    setText("");
    setSide(false);
  }, [path]);
  const [text, setText] = useState("");
  const [more, setMore] = useState<Item[]>([]);
  useEffect(() => {
    if (open) loadIndex().then((all) => setMore(all));
  }, [open]);
  const input = useRef<HTMLInputElement>(null);
  const phone = usePhone();
  const [active, setActive] = useState(0);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen(true);
      }
      if (e.key === "Escape") setSide(false);
    };
    const asked = (e: Event) => {
      setText((e as CustomEvent<string>).detail);
      setActive(0);
      setSide(false);
      setOpen(true);
    };
    window.addEventListener("keydown", key);
    window.addEventListener(ASKED, asked);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener(ASKED, asked);
    };
  }, []);
  const w = text.toLowerCase();
  // An exact name first, then names that start with the text, then the rest;
  // the endpoint's own name (release_dates) matches as well as its title.
  const rank = (i: Item) => {
    // "count" is count() exactly: the brackets do not count.
    const t = i.title.toLowerCase().replace(/\(\)$/, "");
    // A field by its own name: "franchise" is games.franchise before it is
    // every field of the table franchises.
    const n = i.kind === "Field" ? t.slice(t.indexOf(".") + 1) : (i.name ?? "");
    if (i.kind === "Field") {
      const main = t.startsWith("games.") ? 0 : 0.5;
      if (n === w) return main;
      return n.startsWith(w) ? 1 + main : t.startsWith(w) ? 2 : 3;
    }
    if (t === w || n === w || n === `${w}s`) return 0;
    if (t.startsWith(w) || n.startsWith(w)) return 1;
    return 2;
  };
  const names = new Set(items.map((i) => i.title));
  const pool = [...items, ...more.filter((m) => !(m.kind === "Method" && names.has(m.title)))];
  // Words a developer types that the docs say otherwise.
  const said = SAID[w];
  const matches = (i: Item): boolean => {
    if (said?.some((x) => matchesWord(i, x))) return true;
    return matchesWord(i, w);
  };
  const matchesWord = (i: Item, w: string): boolean => {
    const under = w.replace(/ /g, "_");
    if (!w)
      return (
        i.kind === "Start" || i.kind === "Guide" || (i.kind === "Endpoint" && TOP.includes(i.name ?? ""))
      );
    const t = i.title.toLowerCase();
    if (i.kind === "Text") return Boolean(i.also?.toLowerCase().includes(w));
    // "rating" is no word of the guide named migrating.
    if (i.kind === "Guide") return ` ${t} ${i.name ?? ""}`.replace(/-/g, " ").includes(` ${w}`);
    if (t.includes(w) || t.includes(under) || i.name?.toLowerCase().includes(under)) return true;
    // A constant by its name in IGDB or its abbreviation (PS5); a field by
    // its description only once the text is a real word.
    if (i.kind === "Constant") return Boolean(i.also?.toLowerCase().includes(w));
    if (i.kind === "Field" && w.length > 3) return Boolean(i.also?.toLowerCase().includes(w));
    return false;
  };
  let found = KINDS.flatMap((k) =>
    pool
      .filter((i) => i.kind === k && matches(i))
      .sort((a, b) => rank(a) - rank(b) || a.title.length - b.title.length)
      .slice(0, w ? (k === "Text" ? 4 : PER) : 8),
  );
  // Nothing found: a typo, matched letter by letter on names.
  if (!found.length && w.length > 3)
    found = KINDS.flatMap((k) =>
      pool
        .filter((i) => i.kind === k && k !== "Text" && loose((i.name ?? i.title).toLowerCase(), w))
        .sort((a, b) => a.title.length - b.title.length)
        .slice(0, PER),
    );
  const [mac, setMac] = useState(false);
  useEffect(() => setMac(/Mac|iPhone|iPad/.test(navigator.platform)), []);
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
        <Link href="/guides" aria-current={!ref && !fns && !log ? "page" : undefined}>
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
      <button type="button" className="search-btn" onClick={() => setOpen(true)} aria-label="Search">
        <Find />
        <span>Search</span>
        <kbd>{mac ? "⌘ K" : "Ctrl K"}</kbd>
      </button>
      <a className="icon-btn gh" href="https://github.com/7IBO/igdb-kit" aria-label="igdb-kit on GitHub">
        <Hub />
      </a>
      {/* Base UI's dialog: the page under it takes no click, focus or
          scroll, Escape and the backdrop close it, focus comes back. */}
      <Dialog.Root
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) setText("");
        }}
      >
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-[60] bg-[var(--veil)]" />
          <Dialog.Popup
            initialFocus={input}
            ref={followKeyboard}
            aria-label="Search"
            className="dlg fixed top-[12vh] left-1/2 z-[61] -translate-x-1/2 outline-none max-[760px]:top-0"
          >
            <div className="dlg-in">
              <Find />
              <input
                ref={input}
                type="search"
                enterKeyHint="go"
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder={phone ? "Search the docs" : "Search guides, tables, fields, methods, constants"}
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
              <Clear
                of={text}
                onClear={() => {
                  setText("");
                  setActive(0);
                }}
              />
              <Dialog.Close className="btn dlg-x">Cancel</Dialog.Close>
            </div>
            <div className="res" id="search-res" role="listbox" aria-label="Results">
              {KINDS.map((k) => {
                const list = found.map((i, n) => ({ i, n })).filter((x) => x.i.kind === k);
                if (!list.length) return null;
                return (
                  // biome-ignore lint/a11y/useSemanticElements: a group of a listbox, where a fieldset has no place
                  <div key={k} role="group" aria-label={k}>
                    <div className="res-h">{HEAD[k]}</div>
                    {list.map(({ i, n }) => (
                      <Link
                        key={i.href}
                        id={`sr-${n}`}
                        role="option"
                        aria-selected={n === active}
                        href={i.href}
                        data-active={n === active && (w || !phone) ? "" : undefined}
                        onMouseMove={() => setActive(n)}
                        ref={n === active ? (el) => el?.scrollIntoView({ block: "nearest" }) : undefined}
                      >
                        <span className={MONO.has(i.kind) ? "mono" : undefined}>{hit(i.title, text)}</span>
                        {i.kind === "Endpoint" && i.name && <small className="mono">{i.name}</small>}
                        {i.in && <small>{i.in}</small>}
                        {i.kind === "Text" && i.also && (
                          <small className="res-snip">{hit(around(i.also, w), text)}</small>
                        )}
                        {i.kind === "Constant" && i.also && <small>{i.also}</small>}
                      </Link>
                    ))}
                  </div>
                );
              })}
              {found.length === 0 && (
                <div className="empty">
                  Nothing matches “{text}”. Try a table, a field or a method, like covers, first_release_date
                  or withCount.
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
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </header>
  );
}

const ASKED = "igdb-kit-docs-search";
/** Opens the search with these words: the side menu's filter looks in its own section only. */
const searchFor = (words: string) => window.dispatchEvent(new CustomEvent(ASKED, { detail: words }));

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
