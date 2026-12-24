"use client";
import { useEffect, useSyncExternalStore } from "react";

const QUERY = "(max-width: 760px)";
/** The width under which the menu beside a page is a drawer, as in app/styles/menu.css. */
export const DRAWER = "(max-width: 1100px)";
const watch = (on: () => void) => {
  const m = matchMedia(QUERY);
  m.addEventListener("change", on);
  return () => m.removeEventListener("change", on);
};

/** Whether the screen is a phone's: its menus are sheets, and nothing explains itself on hover. */
export const usePhone = () =>
  useSyncExternalStore(
    watch,
    () => matchMedia(QUERY).matches,
    () => false,
  );

type Watcher = EventTarget & { destroy: () => void };

/**
 * Android's Back closes what is open over the page, as it does in an app:
 * without it, Back left the page with its query. Base UI's sheets do it on
 * their own; the page's menu and the search ask for it here. A browser
 * without CloseWatcher (Safari) keeps its own Back.
 */
export function useBackCloses(open: boolean, close: () => void) {
  useEffect(() => {
    const Made = (window as unknown as { CloseWatcher?: new () => Watcher }).CloseWatcher;
    if (!open || !Made || !matchMedia("(pointer: coarse)").matches) return;
    const w = new Made();
    w.addEventListener("close", close);
    return () => {
      w.removeEventListener("close", close);
      w.destroy();
    };
  }, [open, close]);
}

/**
 * Tells an element the room a phone's keyboard leaves, as --kb (the height
 * it covers) and --room (what is left above it): browsers slide the
 * keyboard over the page without changing the page's own height.
 */
export function followKeyboard(el: HTMLElement | null) {
  const vv = window.visualViewport;
  if (!el || !vv) return;
  const set = () => {
    // Zoomed in with two fingers, the visible part is small with no keyboard.
    const zoomed = vv.scale > 1.05;
    const kb = zoomed ? 0 : Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
    el.style.setProperty("--kb", `${kb}px`);
    el.style.setProperty("--room", `${zoomed ? window.innerHeight : Math.round(vv.height)}px`);
    // Under 100 px it is the browser's own bar coming and going.
    el.toggleAttribute("data-typing", kb > 100);
  };
  set();
  vv.addEventListener("resize", set);
  vv.addEventListener("scroll", set);
  return () => {
    vv.removeEventListener("resize", set);
    vv.removeEventListener("scroll", set);
  };
}
