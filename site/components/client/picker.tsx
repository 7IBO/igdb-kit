"use client";
import { Popover as P } from "@base-ui/react/popover";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { article } from "@/lib/query";
import { type RefRow, rowLabel } from "@/lib/tables";
import { menu } from "../ui/menu";
import { surface } from "../ui/popover";
import { Close } from "./icons";

const fold = (t: string) =>
  t
    .trim()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC")
    .toLowerCase();

/** The names a row answers to, as igdb-kit matches them: name, abbreviation, the parts of "Name (ABBR)". */
function texts(r: RefRow) {
  const all = [rowLabel(r), ...(typeof r.abbreviation === "string" ? r.abbreviation.split(",") : [])].map(
    fold,
  );
  const parts = all.flatMap(
    (t) =>
      /^(.+?)\s*\((.+)\)$/
        .exec(t)
        ?.slice(1)
        .map((p) => p.trim()) ?? [],
  );
  return [...all, ...parts].filter(Boolean);
}

/** Same rule as igdb-kit's named(): a full match, then up to 5 close names that contain the text. */
export function resolve(rows: RefRow[], name: string) {
  const w = fold(name);
  const hit = rows.filter((r) => texts(r).includes(w));
  if (hit.length) return { ids: hit.map((r) => r.id), suggestions: [] as string[] };
  const suggestions = rows
    .filter((r) => texts(r).some((t) => t.includes(w)))
    .slice(0, 5)
    .map(rowLabel);
  return { ids: [] as number[], suggestions };
}

export function short(r: RefRow) {
  return (typeof r.abbreviation === "string" && r.abbreviation) || rowLabel(r);
}

export function RefPicker({
  rows,
  values,
  onChange,
  noun,
  onError,
}: {
  rows: RefRow[];
  values: string[];
  onChange: (v: string[]) => void;
  noun: string;
  onError: (e: string | null) => void;
}) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<{ name: string; suggestions: string[] } | null>(null);
  const [active, setActive] = useState(0);
  const w = fold(text);
  // Names that start with the text first, then a word that does, then the rest.
  const score = (r: RefRow) => {
    const t = texts(r);
    if (t.some((x) => x.startsWith(w))) return 0;
    if (t.some((x) => x.includes(` ${w}`))) return 1;
    return 2;
  };
  const matches = rows
    .filter((r) => !values.includes(String(r.id)) && (!w || texts(r).some((t) => t.includes(w))))
    .map((r) => ({ r, n: w ? score(r) : 0 }))
    .sort((a, b) => a.n - b.n)
    .map((x) => x.r)
    .slice(0, 30);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => onError(err ? `No ${noun} named "${err.name}"` : null), [err, noun, onError]);
  const add = (id: number) => {
    onChange([...values, String(id)]);
    setText("");
    setErr(null);
  };
  const commit = () => {
    if (!text.trim()) return;
    const r = resolve(rows, text);
    if (r.ids.length) {
      onChange([...values, ...r.ids.map(String).filter((id) => !values.includes(id))]);
      setText("");
      setErr(null);
    } else setErr({ name: text.trim(), suggestions: r.suggestions });
  };
  return (
    <div className="anchor">
      {/* biome-ignore lint/a11y/noStaticElementInteractions: the input inside is the control */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: a click beside the tags reaches the input, which the keyboard reaches by Tab */}
      <div
        className="val"
        ref={box}
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.querySelector("input")?.focus();
        }}
      >
        {values.map((v) => {
          const r = rows.find((x) => x.id === Number(v));
          return (
            <span className="tag" key={v} title={r ? `${rowLabel(r)}, id ${v}` : `id ${v}`}>
              {r ? short(r) : v}
              <button
                type="button"
                aria-label={`Remove ${r ? rowLabel(r) : v}`}
                onClick={() => onChange(values.filter((x) => x !== v))}
              >
                <Close />
              </button>
            </span>
          );
        })}
        <input
          value={text}
          placeholder={values.length ? "" : `Type ${article(noun)} ${noun} name`}
          aria-label={`Add ${article(noun)} ${noun}`}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          role="combobox"
          spellCheck={false}
          autoComplete="off"
          aria-expanded={open && matches.length > 0}
          aria-controls={`rp-${noun}`}
          aria-activedescendant={open && matches[active] ? `rp-${noun}-${matches[active].id}` : undefined}
          onChange={(e) => {
            setText(e.target.value);
            setErr(null);
            setOpen(true);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setOpen(true);
              setActive((a) => Math.min(a + 1, matches.length - 1));
            }
            if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(a - 1, 0));
            }
            if (e.key === "Escape") {
              setOpen(false);
            }
            if (e.key === "Enter" && open && matches[active] && !text.trim()) {
              e.preventDefault();
              add(matches[active].id);
              return;
            }
            if (
              e.key === "Enter" &&
              open &&
              matches[active] &&
              text.trim() &&
              !resolve(rows, text).ids.length
            ) {
              e.preventDefault();
              add(matches[active].id);
              return;
            }
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
            }
            if (e.key === "Backspace" && !text && values.length) onChange(values.slice(0, -1));
          }}
        />
      </div>
      {err && (
        <div className="err-line" role="alert">
          No {noun} named &quot;{err.name}&quot;.{" "}
          {err.suggestions.length ? (
            <>
              Close names:{" "}
              {err.suggestions.map((s, i) => (
                <span key={s}>
                  {i ? ", " : ""}
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      const r = resolve(rows, s);
                      if (r.ids[0] !== undefined) add(r.ids[0]);
                    }}
                  >
                    {s}
                  </button>
                </span>
              ))}
            </>
          ) : (
            "Pick one from the list."
          )}
        </div>
      )}
      {/* Base UI places the list under the field, or above it when there is
          no room; the field keeps the focus while the arrows move in it. */}
      <P.Root
        open={open && matches.length > 0 && !err}
        onOpenChange={(o, d) => !o && d.reason === "escape-key" && setOpen(false)}
      >
        <P.Portal>
          <P.Positioner
            anchor={box}
            side="bottom"
            align="start"
            sideOffset={6}
            collisionPadding={{ top: 64, right: 8, bottom: 8, left: 8 }}
            className="z-50"
          >
            <P.Popup
              initialFocus={false}
              finalFocus={false}
              className={cn(
                surface,
                "flex max-h-[min(360px,var(--available-height))] w-[max(var(--anchor-width),260px)] max-w-[calc(100vw-16px)] flex-col overflow-hidden",
              )}
            >
              <div
                className={cn(menu.list, "min-h-0 flex-1")}
                role="listbox"
                id={`rp-${noun}`}
                aria-label={`${noun} names`}
              >
                {matches.map((r, i) => (
                  <button
                    type="button"
                    tabIndex={-1}
                    role="option"
                    aria-selected={i === active}
                    id={`rp-${noun}-${r.id}`}
                    data-active={i === active ? "" : undefined}
                    className={menu.row}
                    key={r.id}
                    onMouseEnter={() => setActive(i)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      add(r.id);
                    }}
                  >
                    <span className={menu.label} title={rowLabel(r)}>
                      {rowLabel(r)}
                    </span>
                    {typeof r.abbreviation === "string" && r.abbreviation !== rowLabel(r) ? (
                      <small className={menu.hint}>{r.abbreviation}</small>
                    ) : null}
                  </button>
                ))}
              </div>
              {/* One line per name; the id, which the code uses, shows for the
                  row under the pointer or the arrows. */}
              {matches[active] && (
                <div className="flex-none border-t border-border px-3 py-2 text-xs text-secondary-foreground">
                  {rowLabel(matches[active])}, id <span className="font-mono">{matches[active].id}</span>.
                  Enter adds it.
                </div>
              )}
            </P.Popup>
          </P.Positioner>
        </P.Portal>
      </P.Root>
    </div>
  );
}
