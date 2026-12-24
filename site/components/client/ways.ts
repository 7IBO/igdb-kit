"use client";
import { useLayoutEffect, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { chooseWay, chosenWay, markWays, watchWay } from "@/lib/way";

/** The code the reader chose, kept from page to page. */
export const useWay = () => useSyncExternalStore(watchWay, chosenWay, () => "kit");

/** Among the codes of an example: igdb-kit's where it has not the one chosen, nothing where it has no tabs. */
export const wayOf = (block: HTMLElement | null, way: string) =>
  block?.dataset.ways && (block.dataset.ways.split(" ").includes(way) ? way : "kit");

/** The tabs over the examples of a page, written with its text: a click or an arrow on one changes them all. */
export function useWays() {
  const way = useWay();
  // biome-ignore lint/correctness/useExhaustiveDependencies: the choice is read on the page's root
  useLayoutEffect(markWays, [way]);
  const choose = (tab: HTMLElement) => {
    // The examples above change too: the one under the pointer stays where it is.
    const { top } = tab.getBoundingClientRect();
    flushSync(() => chooseWay(tab.dataset.tab ?? "kit"));
    scrollBy({ top: tab.getBoundingClientRect().top - top, behavior: "instant" });
  };
  const move = (e: React.KeyboardEvent) => {
    // Alt and an arrow is the browser's way back.
    const step =
      !e.altKey && !e.ctrlKey && !e.metaKey
        ? { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
        : undefined;
    const tabs = [...((e.target as HTMLElement).parentElement?.children ?? [])] as HTMLElement[];
    const at = tabs.indexOf(e.target as HTMLElement);
    if (!step || !tabs[at]?.dataset.tab) return;
    e.preventDefault();
    const next = tabs[(at + step + tabs.length) % tabs.length] as HTMLElement;
    choose(next);
    next.focus();
  };
  return { choose, move };
}
