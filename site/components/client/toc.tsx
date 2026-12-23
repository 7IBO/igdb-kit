"use client";
import { useEffect, useRef, useState } from "react";
import { Breaks } from "../breaks";

export type Section = {
  id: string;
  title: string;
  /** Beside the title, at the end of its line: the month of a version. */
  note?: string;
  /** What a reader must not miss there. */
  mark?: string;
  /** The headings this line stands for, when it holds several: a version's patches. */
  covers?: string[];
};

const Lines = ({ of, at }: { of: Section[]; at?: string }) =>
  of.map((s) => (
    <a key={s.id} href={`#${s.id}`} aria-current={at === s.id ? "location" : undefined}>
      <span>
        <Breaks>{s.title}</Breaks>
      </span>
      {s.mark && <span className="toc-mark">{s.mark}</span>}
      {s.note && <span className="toc-note">{s.note}</span>}
    </a>
  ));

/** The same list on a narrow screen, folded under the page's title. */
export const FoldedToc = ({ label, of }: { label: string; of: Section[] }) => (
  <details className="toc-m">
    <summary>{label}</summary>
    <Lines of={of} />
  </details>
);

/** The page's sections beside its text, the one being read marked. */
export function Toc({ label, of }: { label: string; of: Section[] }) {
  const [at, setAt] = useState<string>();
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const heads = of.flatMap((s) =>
      (s.covers ?? [s.id]).map((id) => ({ section: s.id, el: document.getElementById(id) })),
    );
    let frame = 0;
    const read = () => {
      frame = 0;
      if (!nav.current?.offsetParent) return;
      // At the foot of the page the last sections cannot come up to the bar:
      // the one the address names is the one being read, else the last.
      const end = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      const named = end && heads.find((h) => h.el?.id === decodeURIComponent(location.hash.slice(1)));
      const last = named
        ? named
        : end
          ? heads.at(-1)
          : heads.findLast((h) => h.el && h.el.getBoundingClientRect().top <= 120);
      setAt((last || heads[0])?.section);
    };
    const later = () => {
      frame ||= requestAnimationFrame(read);
    };
    later();
    window.addEventListener("scroll", later, { passive: true });
    window.addEventListener("resize", later);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", later);
      window.removeEventListener("resize", later);
    };
  }, [of]);
  // A list longer than the screen follows the reading, in its own box.
  useEffect(() => {
    const box = nav.current;
    const line = box?.querySelector<HTMLElement>(`a[href="#${CSS.escape(at ?? "")}"]`);
    if (!box || !line || box.scrollHeight <= box.clientHeight) return;
    const top = line.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
    if (top < box.scrollTop + 32 || top > box.scrollTop + box.clientHeight - 64)
      box.scrollTop = top - box.clientHeight / 2;
  }, [at]);
  return (
    <nav className="toc" aria-label={label} ref={nav}>
      <div className="h">{label}</div>
      <Lines of={of} at={at} />
    </nav>
  );
}
