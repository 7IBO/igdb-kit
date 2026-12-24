"use client";
import { useState } from "react";
import { mdPath } from "@/lib/site";
import { Check, Copy } from "./icons";

/** The page's Markdown, asked for once: as a pointer reaches the button, so that the click has it. */
const texts = new Map<string, Promise<string>>();
function read(href: string) {
  const known = texts.get(href);
  if (known) return known;
  const text = fetch(href).then((r) => (r.ok ? r.text() : Promise.reject(new Error(`${r.status}`))));
  texts.set(href, text);
  // A text that did not come is asked for again at the next click.
  text.catch(() => texts.delete(href));
  return text;
}

/** Safari copies only what a click hands it at once: the item goes first, its text follows. */
async function copy(href: string) {
  const text = read(href);
  if (typeof ClipboardItem === "undefined") return navigator.clipboard.writeText(await text);
  const blob = text.then((t) => new Blob([t], { type: "text/plain" }));
  return navigator.clipboard.write([new ClipboardItem({ "text/plain": blob })]);
}

const SAID = { copied: "Copied", failed: "Not copied" };

/** Copies the page as Markdown, the form an assistant reads best, or opens it. */
export function AsMarkdown({ path }: { path: string }) {
  const [done, setDone] = useState<keyof typeof SAID>();
  const href = mdPath(path);
  const say = (what: keyof typeof SAID) => {
    setDone(what);
    setTimeout(() => setDone(undefined), 1500);
  };
  return (
    <span className="as-md">
      <button
        type="button"
        className="btn ghost sm"
        onPointerEnter={() => read(href).catch(() => {})}
        onClick={() =>
          copy(href).then(
            () => say("copied"),
            () => say("failed"),
          )
        }
      >
        {done === "copied" ? <Check /> : <Copy />} {done ? SAID[done] : "Copy page"}
      </button>
      <a className="btn ghost sm" href={href} target="_blank" rel="noreferrer">
        Markdown<span className="sr"> (opens in a new tab)</span>
      </a>
    </span>
  );
}
