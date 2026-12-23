"use client";
import { useRef, useState } from "react";

/** Copies the name a button inside carries: one listener for the hundreds of a page. */
export function CopyNames({ children }: { children: React.ReactNode }) {
  const [said, setSaid] = useState("");
  const last = useRef<{ el: HTMLElement; timer: ReturnType<typeof setTimeout> } | null>(null);
  const clear = () => {
    if (!last.current) return;
    clearTimeout(last.current.timer);
    delete last.current.el.dataset.copied;
    last.current = null;
  };
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the buttons inside are the controls
    // biome-ignore lint/a11y/useKeyWithClickEvents: a button's Enter and Space arrive as clicks
    <div
      onClick={(e) => {
        const el = (e.target as HTMLElement).closest<HTMLElement>("[data-copy]");
        const name = el?.dataset.copy;
        if (!el || !name) return;
        navigator.clipboard
          ?.writeText(name)
          .then(() => {
            clear();
            el.dataset.copied = "";
            setSaid(`${name} copied`);
            last.current = { el, timer: setTimeout(clear, 1500) };
          })
          .catch(() => {});
      }}
    >
      {children}
      <span className="sr" aria-live="polite">
        {said}
      </span>
    </div>
  );
}
