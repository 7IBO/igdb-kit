"use client";
import { useRouter } from "next/navigation";
import { useRef } from "react";
import { isFile } from "./page-link";
import { useRuns } from "./runs";

/** The other page of the docs that a link of the text leads to, if it does. */
function pageOf(at: EventTarget) {
  const a = (at as HTMLElement).closest("a");
  if (!a || a.target || a.origin !== location.origin || isFile(a.pathname)) return null;
  return a.pathname === location.pathname && a.hash ? null : a.pathname + a.search + a.hash;
}

/** Copies an example's code, and says on its button whether it could: a browser can refuse. */
async function copyCode(button: HTMLElement) {
  try {
    await navigator.clipboard.writeText(button.closest<HTMLElement>(".codeblock")?.dataset.code ?? "");
    button.textContent = "Copied";
  } catch {
    button.textContent = "Not copied";
  }
  setTimeout(() => {
    button.textContent = "Copy";
  }, 1500);
}

/**
 * A guide's text, written as Markdown: its links to other pages of the site
 * go through the router, so a click swaps the page without reloading it.
 */
export function Prose({ html }: { html: string }) {
  const router = useRouter();
  const ref = useRef<HTMLElement>(null);
  const { run, answers } = useRuns(ref);
  const click = (e: React.MouseEvent) => {
    const example = (e.target as HTMLElement).closest<HTMLElement>(".cb-run");
    if (example) return void run(example);
    const copy = (e.target as HTMLElement).closest<HTMLElement>(".cb-copy");
    if (copy) return void copyCode(copy);
    const page = pageOf(e.target);
    if (!page || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    router.push(page);
  };
  return (
    <>
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: links and buttons keep their own keyboard behaviour */}
      <article
        ref={ref}
        className="prose"
        onClick={click}
        onPointerOver={(e) => {
          const page = pageOf(e.target);
          if (page) router.prefetch(page);
        }}
        // biome-ignore lint/security/noDangerouslySetInnerHtml: built from the package's own Markdown
        dangerouslySetInnerHTML={{ __html: html }}
      />
      {answers}
    </>
  );
}
