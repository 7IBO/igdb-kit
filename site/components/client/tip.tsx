"use client";
import { useEffect, useState } from "react";

type Tip = { x: number; y: number; html: React.ReactNode; at: EventTarget } | null;

/**
 * The bubble of the reference: centred under what it explains, kept inside
 * the window. It opens on a mouse hover, a tap or the keyboard's focus; a
 * scroll, a tap elsewhere or the pointer leaving closes it.
 */
export function useTip() {
  const [tip, setTip] = useState<Tip>(null);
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
    const half = Math.min(160, window.innerWidth / 2 - 8);
    const x = Math.min(Math.max(r.left + r.width / 2, half + 8), window.innerWidth - half - 8);
    setTip({ x, y: r.bottom + 6, html, at: e.currentTarget });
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
    <div className="tip" role="tooltip" style={{ left: tip.x, top: tip.y }}>
      {tip.html}
    </div>
  ) : null;
  return { hov, show, el, close: () => setTip(null) };
}
