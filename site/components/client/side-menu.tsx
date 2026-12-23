"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { DRAWER } from "@/lib/phone";
import { showLine } from "@/lib/show-line";
import { Clear } from "./clear";
import { searchFor } from "./search";
import { Sections } from "./sections";

/** A page of the menu; `also`: what the filter finds it by, its label aside. */
export type SideLink = { href: string; label: string; also?: string };
export type SideGroup = { label: string; links: SideLink[] };
/** What stands under a heading: pages, groups that fold, or shortcuts to pages a group holds too. */
export type SidePart = SideGroup & { groups?: SideGroup[]; again?: boolean };

/** Where a section's menu was when its reader went to another: they find it there on the way back. */
const opened = new Map<string, string[]>();
const tops = new Map<string, number>();

/**
 * The menu beside a page. The layout of its section holds it, so it stays from
 * a page to the next with its place, its open groups and its filter: it was
 * the page's own, and started again at each click (23/12). It moves only when
 * the line of the page is out of sight.
 */
export function SideMenu({ kind, parts }: { kind: string; parts: SidePart[] }) {
  const path = usePathname();
  const router = useRouter();
  const menu = useRef<HTMLElement>(null);
  const box = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const word = text.trim().toLowerCase();

  // A page opens its group, and folds no other.
  const here = parts.flatMap((p) => p.groups ?? []).find((g) => g.links.some((l) => l.href === path))?.label;
  const [open, setOpen] = useState(() => [...(opened.get(kind) ?? []), ...(here ? [here] : [])]);
  const [at, setAt] = useState(path);
  if (at !== path) {
    setAt(path);
    if (here && !open.includes(here)) setOpen([...open, here]);
  }
  // A group that a page opened says so too. It must set no state then: React keeps an update that
  // changes nothing for later, and takes it back up from before the group the next page opens.
  const turn = (label: string, on: boolean) => {
    if (open.includes(label) !== on) setOpen((o) => (on ? [...o, label] : o.filter((x) => x !== label)));
  };
  useEffect(() => {
    opened.set(kind, open);
  }, [kind, open]);

  useLayoutEffect(() => {
    const el = menu.current;
    if (!el) return;
    const top = tops.get(kind);
    if (top !== undefined) el.scrollTop = top;
    return () => {
      tops.set(kind, el.scrollTop);
    };
  }, [kind]);
  // Nothing moves under the pointer: a page chosen here was in sight, if only as a shortcut.
  const chosen = useRef<string>(null);
  useLayoutEffect(() => {
    if (chosen.current !== path) showLine(menu.current);
    chosen.current = null;
  }, [path]);
  // What the filter finds is read from its first line; once empty, the menu is back on the page's.
  useLayoutEffect(() => {
    if (word) menu.current?.scrollTo(0, 0);
    else showLine(menu.current);
  }, [word]);

  // A drawer closes on the page chosen, and opens next on the whole list.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the page is what it waits for
  useEffect(() => {
    if (matchMedia(DRAWER).matches) setText("");
  }, [path]);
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

  const kept = (links: SideLink[]) =>
    links.filter((l) => !word || `${l.label} ${l.also ?? ""}`.toLowerCase().includes(word));
  const line = (l: SideLink, again?: boolean) => {
    // A page is asked for when the pointer or the focus comes on its line. Next.js asks for every line
    // in sight otherwise: some forty requests a page seen, each one counted by the host.
    const ahead = () => {
      if (l.href !== path) router.prefetch(l.href);
    };
    return (
      <Link
        key={l.href}
        href={l.href}
        prefetch={false}
        aria-current={l.href === path && !again ? "page" : undefined}
        onPointerEnter={ahead}
        onFocus={ahead}
        onNavigate={() => {
          chosen.current = l.href;
          if (l.href === path) window.scrollTo(0, 0);
        }}
      >
        {l.label}
      </Link>
    );
  };
  const none = !parts.some((p) => !p.again && [p, ...(p.groups ?? [])].some((g) => kept(g.links).length));
  return (
    <aside className="side" aria-label="Pages" ref={menu} data-filtering={word ? "" : undefined}>
      <div className="side-top">
        <Sections className="side-nav" reference="/reference" />
        <div className="filter-box">
          <input
            ref={box}
            className="filter"
            placeholder="Filter"
            aria-label="Filter the menu"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setText("")}
          />
          {!text && <kbd>/</kbd>}
          <Clear of={text} onClear={() => setText("")} />
          {none && (
            <p className="side-none">
              Nothing here matches “{text}”.{" "}
              <button type="button" className="link-btn" onClick={() => searchFor(text)}>
                Search all the docs
              </button>
            </p>
          )}
        </div>
      </div>
      {parts.map((p) =>
        p.again ? (
          // Each is in its own group too, where the open page is marked, once and among its
          // neighbours. The filter searches the groups alone.
          <div className="side-most" key={p.label}>
            <h4>{p.label}</h4>
            {p.links.map((l) => line(l, true))}
          </div>
        ) : (
          <Fragment key={p.label}>
            <h4>{p.label}</h4>
            {kept(p.links).map((l) => line(l))}
            {p.groups
              ?.filter((g) => kept(g.links).length)
              .map((g) => (
                // Another element while the filter is on: a group folded by hand then is open again after.
                <details
                  key={word ? `${g.label}, filtered` : g.label}
                  open={!!word || open.includes(g.label)}
                  onToggle={(e) => !word && turn(g.label, e.currentTarget.open)}
                >
                  <summary>{g.label}</summary>
                  {kept(g.links).map((l) => line(l))}
                </details>
              ))}
          </Fragment>
        ),
      )}
    </aside>
  );
}
