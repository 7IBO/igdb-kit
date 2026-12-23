"use client";
import { useRouter } from "next/navigation";
import { useRef } from "react";
import { Runs } from "./runs";

/**
 * A guide's text, written as Markdown: its links to other pages of the site
 * go through the router, so a click swaps the page without reloading it.
 */
export function Prose({ html }: { html: string }) {
  const router = useRouter();
  const ref = useRef<HTMLElement>(null);
  const click = (e: React.MouseEvent) => {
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
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: links and buttons keep their own keyboard behaviour */}
      <article
        ref={ref}
        className="prose"
        onClick={click}
        // biome-ignore lint/security/noDangerouslySetInnerHtml: built from the package's own Markdown
        dangerouslySetInnerHTML={{ __html: html }}
      />
      <Runs root={ref} />
    </>
  );
}
