"use client";
// How much of an answer is drawn: a screen of it on a phone, and of a long
// one the lines near the screen.
import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import type { JsonLine } from "@/lib/json-lines";

/** Lines drawn together: a block is drawn when it, or the one next to it, is on screen. */
export const BLOCK = 60;
/** Up to this many lines everything is drawn, and a mouse selection takes it all. */
export const WHOLE = 400;
/** Lines a phone shows of a long answer before the rest is asked for: about a screen. */
export const FIRST = 24;

/**
 * The blocks of a long answer to draw: those on screen and one on each
 * side. The rest keeps its height as an empty box, so the scroll bar is the
 * answer's own.
 */
export function useBlocks(box: React.RefObject<HTMLDivElement | null>, blocks: number, lines: JsonLine[]) {
  const [near, setNear] = useState<[number, number]>([0, 1]);
  // On a phone a long value takes several lines: a block drawn once keeps
  // the height it had, or the answer moves as it leaves the screen.
  // biome-ignore lint/correctness/useExhaustiveDependencies: other lines have other heights
  const tall = useMemo(() => new Map<number, number>(), [lines]);
  const [height, setHeight] = useState(20.8);
  useEffect(() => {
    const root = box.current;
    if (!root || !blocks) return;
    const on = new Set<number>();
    const io = new IntersectionObserver((seen) => {
      for (const e of seen) {
        const i = Number((e.target as HTMLElement).dataset.block);
        if (e.isIntersecting) on.add(i);
        else on.delete(i);
      }
      if (!on.size) return;
      const from = Math.min(...on) - 1;
      const to = Math.max(...on) + 1;
      setNear((n) => (n[0] === from && n[1] === to ? n : [from, to]));
    });
    for (const el of root.querySelectorAll("[data-block]")) io.observe(el);
    return () => io.disconnect();
  }, [box, blocks]);
  // The first line is a bracket: the height of a line that does not wrap.
  useLayoutEffect(() => {
    const h = box.current?.querySelector('[data-block="0"] .ln')?.getBoundingClientRect().height;
    if (!h) return;
    setHeight((x) => (Math.abs(x - h) > 0.01 ? h : x));
    for (const el of box.current?.querySelectorAll<HTMLElement>("[data-block]") ?? [])
      if (el.childElementCount) tall.set(Number(el.dataset.block), el.getBoundingClientRect().height);
  });
  return { near, height, tall };
}
