"use client";
import { useRouter } from "next/navigation";
import { useRef } from "react";
import { Runs } from "./runs";
import { useTip } from "./tip";

/**
 * A guide's text, written as Markdown: its links to other pages of the site
 * go through the router, so a click swaps the page without reloading it.
 */
export function Prose({ html }: { html: string }) {
  const router = useRouter();
  const ref = useRef<HTMLElement>(null);
  const { show, el, close } = useTip();
  // The notes of the code open in the site's bubble, which no scrolling box
  // can clip: on hover with a mouse, on a tap, or on focus.
  const note = (e: React.SyntheticEvent) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>(".ann");
    // A note that is a value ({ … }, "…", 42) reads as code.
    const t = b?.dataset.tip ?? "";
    if (b) show({ currentTarget: b }, /^\s*([{["'`\d-]|null|true|false)/.test(t) ? <code>{t}</code> : t);
    return Boolean(b);
  };
  const click = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest(".ann")) {
      e.stopPropagation();
      note(e);
      return;
    }
    const copy = (e.target as HTMLElement).closest<HTMLButtonElement>(".cb-copy");
    if (copy) {
      const code = copy.closest<HTMLElement>(".codeblock")?.dataset.code ?? "";
      navigator.clipboard
        ?.writeText(code)
        .then(() => {
          copy.textContent = "Copied";
          setTimeout(() => {
            copy.textContent = "Copy";
          }, 1500);
        })
        .catch(() => {});
      return;
    }
    const a = (e.target as HTMLElement).closest("a");
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || a.target) return;
    const url = new URL(a.href, location.href);
    if (url.origin !== location.origin || (url.pathname === location.pathname && url.hash)) return;
    e.preventDefault();
    router.push(url.pathname + url.search + url.hash);
  };
  return (
    <>
      {/* biome-ignore lint/security/noDangerouslySetInnerHtml: built from the package's own Markdown */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: links and notes keep their own keyboard behaviour */}
      <article
        ref={ref}
        className="prose"
        onClick={click}
        onFocus={(e) => {
          if ((e.target as HTMLElement).matches(":focus-visible")) note(e);
        }}
        onBlur={close}
        onPointerOver={(e) => {
          if (e.pointerType === "mouse") note(e);
        }}
        onPointerOut={(e) => {
          if (e.pointerType === "mouse" && (e.target as HTMLElement).closest(".ann")) close();
        }}
        dangerouslySetInnerHTML={{ __html: html }}
      />
      {el}
      <Runs root={ref} />
    </>
  );
}
