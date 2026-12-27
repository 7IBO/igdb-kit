"use client";
import { Dialog } from "@base-ui/react/dialog";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { once } from "@/lib/once";
import { toPart } from "@/lib/part";
import { followKeyboard, useBackCloses, usePhone } from "@/lib/phone";
import { find, type Item, marked } from "@/lib/search";
import { Clear } from "./clear";
import { Check, Copy, Find } from "./icons";
import { PageLink } from "./page-link";

const HEAD: Record<string, string> = {
  Start: "Start",
  Guide: "Guides",
  Endpoint: "API reference",
  Function: "Functions",
  Method: "Methods",
  Enum: "Enums",
  Field: "Fields",
  Section: "In the guides",
  About: "About these docs",
  Text: "In the text of the guides",
  Game: "On IGDB",
};
/** What says why it came when its title does not: a guide's text, a description. */
const TOLD = new Set(["Text", "Function", "Field"]);
const hits = (t: string, marks: string[]) => marks.some((m) => t.toLowerCase().includes(m));
const MONO = new Set(["Function", "Method", "Enum", "Field"]);
// The full index (methods, fields, enums, the guides' words) is fetched
// once, when the search first opens: the pages carry only their titles.
const indexes = new Map<string, () => Promise<Item[] | null>>();
/** The index of a version's docs, by what their addresses start with. */
function indexOf(base: string) {
  const read = indexes.get(base) ?? once<Item[]>(`${base}/search.json`.slice(1));
  indexes.set(base, read);
  return read();
}
/** Words around the first match in a text, so a result says why it came. */
function around(text: string, marks: string[]) {
  const t = text.toLowerCase();
  const w = marks.find((m) => t.includes(m));
  if (!w) return "";
  const i = t.indexOf(w);
  const from = Math.max(0, text.lastIndexOf(" ", Math.max(0, i - 40)) + 1);
  const to = text.indexOf(" ", i + w.length + 60);
  return `${from ? "…" : ""}${text.slice(from, to < 0 ? undefined : to)}${to < 0 ? "" : "…"}`.replace(
    /[….]+…$/,
    "…",
  );
}
function hit(t: string, marks: string[]) {
  if (!marks.length) return t;
  const any = new RegExp(`(${marks.map((m) => m.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
  // Every second piece is a match.
  // biome-ignore lint/suspicious/noArrayIndexKey: the pieces of one text, in order
  return t.split(any).map((x, i) => (i % 2 ? <mark key={i}>{x}</mark> : x));
}

const ASKED = "igdb-kit-docs-search";
/** Opens the search with these words: the side menu's filter looks in its own section only. */
export const searchFor = (words: string) => window.dispatchEvent(new CustomEvent(ASKED, { detail: words }));

/** The search: its button in the header and its window, on every page. */
export function Search({ items, base, onOpen }: { items: Item[]; base: string; onOpen: () => void }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [active, setActive] = useState(0);
  // The rest of each version's index, by what its addresses start with: null once it could not be read.
  const [read, setRead] = useState<Record<string, Item[] | null | undefined>>({});
  const more = read[base];
  const lost = more === null;
  const input = useRef<HTMLInputElement>(null);
  const phone = usePhone();
  const close = useCallback(() => {
    setOpen(false);
    setText("");
  }, []);
  useBackCloses(open, close);
  // The page of a result closes the window, which stays mounted across navigations.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the page is what it waits for
  useEffect(close, [path]);
  // The result chosen, until the window is closed: the page then goes to it once more. Safari before
  // 18.2, with a mouse, puts it back where it was, and the row of a value that the list folds has
  // come since.
  const chosen = useRef<URL | null>(null);
  const goToIt = () => {
    const to = chosen.current;
    chosen.current = null;
    // Later than the timer with which Base UI puts the page back.
    if (to?.pathname === location.pathname) setTimeout(() => toPart(to));
  };
  const load = useCallback(() => {
    setRead((of) => (of[base] === null ? { ...of, [base]: undefined } : of));
    indexOf(base).then((all) => setRead((of) => ({ ...of, [base]: all })));
  }, [base]);
  useEffect(() => {
    if (open) load();
  }, [open, load]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen(true);
      }
    };
    const asked = (e: Event) => {
      setText((e as CustomEvent<string>).detail);
      setActive(0);
      onOpen();
      setOpen(true);
    };
    window.addEventListener("keydown", key);
    window.addEventListener(ASKED, asked);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener(ASKED, asked);
    };
  }, [onOpen]);
  const [mac, setMac] = useState(false);
  useEffect(() => setMac(/Mac|iPhone|iPad/.test(navigator.platform)), []);
  // The id of a value is what many come for: it is copied from the list, with no page to open.
  const [copied, setCopied] = useState<Item | null>(null);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(null), 1500);
    return () => clearTimeout(t);
  }, [copied]);
  const copy = (i: Item) =>
    navigator.clipboard
      ?.writeText(String(i.id))
      .then(() => setCopied(i))
      .catch(() => {});
  const marks = marked(text);
  const names = new Set(items.map((i) => i.title));
  const rest = more?.filter((m) => !(m.kind === "Method" && names.has(m.title))) ?? [];
  const { list: held, game } = find([...items, ...rest], text);
  // While the rest loads, a function not found yet is no game.
  const found = game && (more || lost) ? [...held, game] : held;
  // In the order found: the kind that holds the closest name is the first.
  const kinds = [...new Set(found.map((i) => i.kind))];
  return (
    <>
      <button type="button" className="search-btn" onClick={() => setOpen(true)} aria-label="Search">
        <Find />
        <span>Search</span>
        <kbd>{mac ? "⌘ K" : "Ctrl K"}</kbd>
      </button>
      {/* Base UI's dialog: the page under it takes no click, focus or
          scroll, Escape and the backdrop close it, focus comes back. */}
      <Dialog.Root
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) setText("");
        }}
        onOpenChangeComplete={(o) => !o && goToIt()}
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
                placeholder={phone ? "Search the docs" : "Search guides, endpoints, fields, functions, enums"}
                value={text}
                role="combobox"
                aria-expanded={found.length > 0}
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
                  // The same way as a pointer: a click on the result.
                  if (e.key === "Enter") document.getElementById(`sr-${active}`)?.click();
                  // With no word selected in the field, there is nothing else to copy.
                  const { selectionStart: from, selectionEnd: to } = e.currentTarget;
                  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "c" && from === to)
                    if (found[active]?.id !== undefined) {
                      e.preventDefault();
                      copy(found[active]);
                    }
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
            <div className="res">
              <div role="status">
                {lost ? (
                  <p className="empty">
                    {items.length
                      ? "The functions, the fields and the values could not be read: only the pages are searched."
                      : "The search of these docs could not be read."}{" "}
                    <button type="button" className="link-btn" onClick={load}>
                      Try again
                    </button>
                  </p>
                ) : !more && (marks.length || !items.length) ? (
                  <p className="empty">Loading the functions, the fields and the values</p>
                ) : held.length === 0 ? (
                  <p className="empty">
                    Nothing in the docs matches “{text.trim()}”. Try an endpoint, a field or a method, like
                    covers, first_release_date or withCount.
                  </p>
                ) : null}
              </div>
              <div id="search-res" role="listbox" aria-label="Results">
                {kinds.map((k) => {
                  const list = found.map((i, n) => ({ i, n })).filter((x) => x.i.kind === k);
                  return (
                    // biome-ignore lint/a11y/useSemanticElements: a group of a listbox, where a fieldset has no place
                    <div key={k} role="group" aria-label={HEAD[k]}>
                      <div className="res-h">{HEAD[k]}</div>
                      {list.map(({ i, n }) => (
                        <div
                          // Nine operators open one part: by its address alone, a result of the letter before stays.
                          key={`${i.title} ${i.href}`}
                          role="none"
                          className="res-row"
                          data-active={n === active && (marks.length || !phone) ? "" : undefined}
                          onMouseMove={() => setActive(n)}
                          ref={n === active ? (el) => el?.scrollIntoView({ block: "nearest" }) : undefined}
                        >
                          <PageLink
                            id={`sr-${n}`}
                            role="option"
                            aria-selected={n === active}
                            href={i.href}
                            onNavigate={() => {
                              chosen.current = new URL(i.href, location.href);
                              // No other page comes to close the window.
                              if (chosen.current.pathname === path) close();
                            }}
                          >
                            <span className={MONO.has(i.kind) ? "mono" : undefined}>
                              {hit(i.title, marks)}
                            </span>
                            {i.kind === "Endpoint" && i.name && <small className="mono">{i.name}</small>}
                            {i.in && <small>{i.kind === "Enum" ? hit(i.in, marks) : i.in}</small>}
                            {i.id !== undefined && <span className="sr">, id {i.id}</span>}
                            {TOLD.has(i.kind) && i.also && (i.kind === "Text" || !hits(i.title, marks)) && (
                              <small className="res-snip">{hit(around(i.also, marks), marks)}</small>
                            )}
                          </PageLink>
                          {i.id !== undefined && (
                            // Beside the link, for a pointer: the keyboard has Ctrl C, and the option says the id.
                            <button
                              type="button"
                              className="res-id mono"
                              tabIndex={-1}
                              aria-hidden="true"
                              title="Copy the id"
                              data-copied={copied === i ? "" : undefined}
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => copy(i)}
                            >
                              <span>
                                {i.id}
                                {copied === i ? <Check /> : <Copy />}
                              </span>
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="dlg-foot">
              <span>
                <kbd>↑</kbd>
                <kbd>↓</kbd> to move
              </span>
              <span>
                <kbd>Enter</kbd> to open
              </span>
              {found[active]?.id === undefined ? (
                <span>
                  <kbd>Esc</kbd> to close
                </span>
              ) : (
                <span>
                  <kbd>{mac ? "⌘ C" : "Ctrl C"}</kbd> to copy the id
                </span>
              )}
            </div>
            <span className="sr" aria-live="polite">
              {copied ? `${copied.id} copied` : ""}
            </span>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
