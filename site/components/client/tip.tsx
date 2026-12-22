"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

type Tip = { r: DOMRect; html: React.ReactNode; at: EventTarget } | null;
type Pos = { left: number; top: number; ax: number; side: "above" | "below" } | null;

/**
 * The bubble of the reference: centred on what it explains, above it when
 * there is room under the top bar (so it hides no line under the pointer),
 * kept inside the window, its arrow on the target. It opens on a mouse hover, a tap or the keyboard's focus; a
 * scroll, a tap elsewhere or the pointer leaving closes it.
 */
export function useTip() {
  const [tip, setTip] = useState<Tip>(null);
  const [pos, setPos] = useState<Pos>(null);
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!tip || !box.current) return setPos(null);
    const { width: w, height: h } = box.current.getBoundingClientRect();
    const c = tip.r.left + tip.r.width / 2;
    const left = Math.min(Math.max(c - w / 2, 8), window.innerWidth - w - 8);
    const above = tip.r.top - h - 10 > 64;
    setPos({ left, top: above ? tip.r.top - h - 10 : tip.r.bottom + 10, ax: c - left, side: above ? "above" : "below" });
  }, [tip]);
  useEffect(() => {
    if (!tip) return;
    const close = () => setTip(null);
    window.addEventListener("scroll", close, { passive: true, capture: true });
    document.addEventListener("click", close);
    return () => {
      window.removeEventListener("scroll", close, { capture: true });
      document.removeEventListener("click", close);
    };
  }, [tip]);
  const show = (e: { currentTarget: EventTarget }, html: React.ReactNode) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setTip({ r, html, at: e.currentTarget });
  };
  const hov = (html: React.ReactNode, focusable = true) => ({
    tabIndex: focusable ? 0 : undefined,
    onPointerEnter: (e: React.PointerEvent) => {
      if (e.pointerType === "mouse") show(e, html);
    },
    onPointerLeave: (e: React.PointerEvent) => {
      if (e.pointerType === "mouse") setTip(null);
    },
    // A second tap on the same value closes its bubble.
    onClick: (e: React.MouseEvent) => {
      if (e.currentTarget.tagName === "A") return;
      e.stopPropagation();
      if (tip?.at === e.currentTarget) setTip(null);
      else show(e, html);
    },
    // Only a keyboard focus opens it: a tap focuses first, then clicks.
    onFocus: (e: React.FocusEvent) => {
      if ((e.currentTarget as HTMLElement).matches(":focus-visible")) show(e, html);
    },
    onBlur: () => setTip(null),
  });
  const el = tip ? (
    <div
      ref={box}
      className="tip"
      role="tooltip"
      data-side={pos?.side}
      style={
        pos
          ? ({ left: pos.left, top: pos.top, "--ax": `${pos.ax}px` } as React.CSSProperties)
          : { left: 0, top: 0, visibility: "hidden" }
      }
    >
      {tip.html}
    </div>
  ) : null;
  return { hov, show, el, close: () => setTip(null) };
}
