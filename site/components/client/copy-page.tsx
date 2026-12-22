"use client";
import { useState } from "react";
import { Check, Copy } from "./icons";

/** Copies the page's Markdown, the form an assistant reads best. */
export function CopyPage({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  const copy = () => {
    navigator.clipboard
      ?.writeText(text)
      .then(() => {
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      })
      .catch(() => {});
  };
  return (
    <button type="button" className="btn ghost sm" onClick={copy}>
      {done ? <Check /> : <Copy />} {done ? "Copied" : "Copy page"}
    </button>
  );
}
