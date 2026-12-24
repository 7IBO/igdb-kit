"use client";
import { Popover as P } from "@base-ui/react/popover";
import { useEffect, useId, useState } from "react";
import { cn } from "@/lib/cn";
import { usePhone } from "@/lib/phone";
import { surface } from "../ui/popover";

type Tip = { at: Element; html: React.ReactNode } | null;

/**
 * The bubble of the reference: centred on what it explains, above it when
 * there is room under the top bar (so it hides no line under the pointer),
 * else below, kept inside the window by Base UI, its arrow on the target.
 * It opens on a mouse hover, a tap or the keyboard's focus; a scroll, a
 * tap elsewhere, Escape or the pointer leaving closes it.
 */
export function useTip(where: "top" | "right" | "row" = "top") {
  // "row" is beside a row of a menu, "right" beside any other word: over it on
  // a phone, where nothing holds beside it.
  const phone = usePhone();
  const side = where === "top" || (where === "right" && phone) ? "top" : "right";
  const [tip, setTip] = useState<Tip>(null);
  // A screen reader says it with what it explains, but for an icon's button: its bubble is its name.
  const id = useId();
  useEffect(() => {
    if (!tip || tip.html === tip.at.getAttribute("aria-label")) return;
    const own = tip.at.getAttribute("aria-describedby");
    tip.at.setAttribute("aria-describedby", own ? `${own} ${id}` : id);
    return () => {
      if (own) tip.at.setAttribute("aria-describedby", own);
      else tip.at.removeAttribute("aria-describedby");
    };
  }, [tip, id]);
  useEffect(() => {
    if (!tip) return;
    const close = () => setTip(null);
    // A list that scrolls under its own bubble keeps it: Base UI follows the row.
    const scrolled = (e: Event) => {
      if (!(e.target instanceof Element && e.target.closest("[data-keep-tip]"))) close();
    };
    window.addEventListener("scroll", scrolled, { passive: true, capture: true });
    document.addEventListener("click", close);
    return () => {
      window.removeEventListener("scroll", scrolled, { capture: true });
      document.removeEventListener("click", close);
    };
  }, [tip]);
  const show = (e: { currentTarget: EventTarget }, html: React.ReactNode) =>
    setTip({ at: e.currentTarget as Element, html });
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
  const el = (
    <P.Root open={!!tip} onOpenChange={(o) => !o && setTip(null)}>
      <P.Portal>
        <P.Positioner
          anchor={tip?.at}
          side={side}
          sideOffset={side === "right" ? 12 : 10}
          // Beside a menu row, Base UI's shift along the row reads the menu's
          // own layer and leaves the bubble 9 px low: it stays on the row.
          // Elsewhere it shifts, or a wide bubble leaves the screen.
          collisionAvoidance={where === "row" ? { side: "flip", align: "none" } : undefined}
          collisionPadding={{ top: 64, right: 8, bottom: 8, left: 8 }}
          className="z-50"
        >
          <P.Popup
            initialFocus={false}
            finalFocus={false}
            id={id}
            role="tooltip"
            className={cn(
              surface,
              "tip pointer-events-none w-max max-w-[min(340px,calc(100vw-16px))] has-[.snip]:max-w-[min(384px,calc(100vw-16px))] rounded-lg px-3 py-2 text-xs leading-normal text-secondary-foreground",
            )}
          >
            <P.Arrow className="tip-arrow" />
            {tip?.html}
          </P.Popup>
        </P.Positioner>
      </P.Portal>
    </P.Root>
  );
  return { hov, show, el, close: () => setTip(null) };
}

/** What opens the bubble from an element: its handlers, given the text. */
export type Hov = ReturnType<typeof useTip>["hov"];
