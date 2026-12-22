"use client";
import { useEffect, useId, useRef, useState } from "react";
import { Check, Down, Find } from "./icons";
import { usePlace } from "./place";
import { useTip } from "./tip";

export type Option = { value: string; label: string; hint?: string; mono?: boolean; desc?: string };

/**
 * The design system's select: a button that opens a list under it. Arrows
 * move, Enter picks, Escape closes, typing filters a long list.
 */
export function Select({
  value,
  options,
  onChange,
  label,
  mono,
  className,
}: {
  value: string;
  options: Option[];
  onChange: (v: string) => void;
  label: string;
  mono?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const list = useId();
  const long = options.length > 10;
  const w = text.toLowerCase();
  const shown = options.filter(
    (o) => !w || o.label.toLowerCase().includes(w) || o.hint?.toLowerCase().includes(w),
  );
  const current = options.find((o) => o.value === value);
  // Fields carry IGDB's description: the one under the pointer or the
  // arrows shows under the list, so the rows stay one line each.
  const described = options.some((o) => o.desc);

  const popRef = useRef<HTMLDivElement>(null);
  // A field's select says what the chosen field is when the pointer rests
  // on it, as the chips and the field menu do.
  const { show, el, close } = useTip();
  usePlace(popRef, open);
  useEffect(() => {
    if (!open) return;
    setActive(
      Math.max(
        0,
        shown.findIndex((o) => o.value === value),
      ),
    );
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  useEffect(() => {
    root.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const pick = (o: Option | undefined) => {
    if (o) onChange(o.value);
    setOpen(false);
    setText("");
    root.current?.querySelector("button")?.focus();
  };
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) setOpen(true);
      else setActive((a) => Math.min(a + 1, shown.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter" && open) {
      e.preventDefault();
      pick(shown[active]);
    } else if (e.key === "Escape" && open) {
      e.stopPropagation();
      setOpen(false);
      setText("");
      root.current?.querySelector("button")?.focus();
    }
  };
  return (
    <div className={`sel ${className ?? ""}`} ref={root} onKeyDown={keys}>
      <button
        type="button"
        className="ctl sel-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={list}
        aria-label={`${label}: ${current?.label ?? "none"}`}
        onClick={() => {
          close();
          setOpen((o) => !o);
        }}
        onPointerEnter={(e) => {
          if (e.pointerType === "mouse" && !open && current?.desc)
            show(e, <>
              {current.hint && <span className="tip-k">{current.hint}</span>}
              {current.desc}
            </>);
        }}
        onPointerLeave={close}
      >
        <span className={(current?.mono ?? mono) ? "mono" : undefined}>{current?.label ?? "None"}</span>
        <Down />
      </button>
      {el}
      {open && (
        <div className="pop menu sel-pop" ref={popRef}>
          {long && (
            <div className="menu-find">
              <Find />
              <input
                autoFocus
                placeholder={`Find a ${label.toLowerCase()}`}
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  setActive(0);
                }}
                aria-label={`Find a ${label.toLowerCase()}`}
              />
            </div>
          )}
          <div className="menu-list" role="listbox" id={list} aria-label={label} tabIndex={-1}>
            {shown.map((o, i) => (
              <button
                type="button"
                role="option"
                tabIndex={-1}
                key={o.value}
                data-i={i}
                aria-selected={o.value === value}
                data-active={i === active ? "" : undefined}
                className="opt"
                onMouseEnter={() => setActive(i)}
                onClick={() => pick(o)}
              >
                <span className="opt-mark">{o.value === value && <Check />}</span>
                <span className={`opt-label${(o.mono ?? mono) ? " mono" : ""}`}>{o.label}</span>
                {o.hint && <small className="opt-hint">{o.hint}</small>}
              </button>
            ))}
            {shown.length === 0 && <div className="menu-empty">Nothing matches “{text}”.</div>}
          </div>
          {described && <div className="menu-desc">{shown[active]?.desc || "No description in IGDB's docs."}</div>}
        </div>
      )}
    </div>
  );
}
