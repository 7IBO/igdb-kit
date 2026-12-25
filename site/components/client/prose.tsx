"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { anchorOf } from "@/lib/address";
import { reveal } from "@/lib/part";
import { isFile } from "./page-link";
import { useRuns } from "./runs";
import { useTip } from "./tip";
import { useAddress, usePartAsked } from "./use-address";
import { useWays } from "./ways";

/** The other page of the docs that a link of the text leads to, if it does. */
function pageOf(at: EventTarget) {
  const a = (at as HTMLElement).closest("a");
  if (!a || a.target || a.origin !== location.origin || isFile(a.pathname)) return null;
  return a.pathname === location.pathname && a.hash ? null : a.pathname + a.search + a.hash;
}

/** Copies an example's code, and says on its button whether it could: a browser can refuse. */
async function copyCode(button: HTMLElement) {
  const block = button.closest<HTMLElement>(".codeblock");
  // Under tabs, the one that is shown.
  const ways = [...(block?.querySelectorAll<HTMLElement>(".way") ?? [])];
  const code = (ways.find((w) => w.offsetParent) ?? block)?.dataset.code ?? "";
  const say = (word: string, copied?: "yes" | "no") => {
    button.setAttribute("aria-label", word);
    if (copied) button.dataset.copied = copied;
    else delete button.dataset.copied;
  };
  try {
    await navigator.clipboard.writeText(code);
    say("Copied", "yes");
  } catch {
    say("Not copied", "no");
  }
  setTimeout(() => say("Copy the code"), 1500);
}
/** The button under the pointer or the focus that is a sign alone: a bubble says what it does. */
const signOf = (at: EventTarget) => (at as HTMLElement).closest<HTMLElement>(".cb-copy");

/**
 * A guide's text, written as Markdown: its links to other pages of the site
 * go through the router, so a click swaps the page without reloading it.
 */
export function Prose({ html }: { html: string }) {
  const router = useRouter();
  const ref = useRef<HTMLElement>(null);
  const { run, answers } = useRuns(ref);
  const { choose, move } = useWays();
  const { el: bubble, show, close } = useTip();
  const tell = (e: { target: EventTarget }) => {
    const sign = signOf(e.target);
    if (sign) show({ currentTarget: sign }, sign.getAttribute("aria-label"));
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: another text has other lines to open
  useEffect(() => reveal(anchorOf(location)), [html]);
  useAddress(() => reveal(anchorOf(location)));
  usePartAsked(reveal);
  const click = (e: React.MouseEvent) => {
    const tab = (e.target as HTMLElement).closest<HTMLElement>("[data-tab]");
    if (tab) return choose(tab);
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
      <article
        ref={ref}
        className="prose"
        // The code chosen is marked over each example before React comes.
        suppressHydrationWarning
        onClick={click}
        onKeyDown={move}
        onPointerOver={(e) => {
          const page = pageOf(e.target);
          if (page) router.prefetch(page);
          if (e.pointerType === "mouse") tell(e);
        }}
        onPointerOut={(e) => signOf(e.target) && close()}
        onFocus={(e) => e.target.matches(":focus-visible") && tell(e)}
        onBlur={(e) => signOf(e.target) && close()}
        // biome-ignore lint/security/noDangerouslySetInnerHtml: built from the package's own Markdown
        dangerouslySetInnerHTML={{ __html: html }}
      />
      {answers}
      {bubble}
    </>
  );
}
