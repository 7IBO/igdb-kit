"use client";
import { useState } from "react";
import { count } from "@/lib/summary";
import { Check, Copy, Find, Fold } from "./icons";
import type { JsonTools } from "./json";
import type { Hov } from "./tip";

/** The buttons of an answer's JSON (find, fold, copy), and what they ask of the viewer. */
export function useTools(shown: unknown, hov: Hov) {
  const [find, setFind] = useState<string | null>(null);
  const [match, setMatch] = useState(0);
  const [found, setFound] = useState(0);
  const [collapse, setCollapse] = useState(0);
  const [copied, setCopied] = useState(false);
  // Another answer to look in: from its first match.
  const [seen, setSeen] = useState(shown);
  if (seen !== shown) {
    setSeen(shown);
    setMatch(0);
  }
  const copy = () =>
    navigator.clipboard
      ?.writeText(JSON.stringify(shown, null, 2))
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      })
      .catch(() => {});
  const closeFind = () => {
    setFind(null);
    setMatch(0);
  };
  const buttons = (
    <>
      {find !== null ? (
        <span className="find-box">
          <input
            // biome-ignore lint/a11y/noAutofocus: opened by the find button, to type at once
            autoFocus
            className="ctl sm find"
            placeholder="Find in response"
            aria-label="Find in response"
            value={find}
            onChange={(e) => {
              setFind(e.target.value);
              setMatch(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") closeFind();
              else if (e.key === "Enter" && !e.ctrlKey && !e.metaKey && found)
                setMatch((n) => (n + (e.shiftKey ? found - 1 : 1)) % found);
            }}
            onBlur={() => !find && closeFind()}
          />
          {find && (
            <span className="note" role="status" {...hov("Enter: next. Shift Enter: previous", false)}>
              {found ? `${count(match + 1)}/${count(found)}` : "none"}
            </span>
          )}
        </span>
      ) : (
        <button
          type="button"
          className="icon-btn"
          aria-label="Find in response"
          {...hov("Find in response", false)}
          onClick={() => setFind("")}
        >
          <Find />
        </button>
      )}
      <button
        type="button"
        className="icon-btn"
        aria-label={collapse % 2 ? "Expand" : "Collapse all"}
        {...hov(collapse % 2 ? "Expand" : "Collapse all", false)}
        onClick={() => setCollapse((n) => n + 1)}
      >
        <Fold open={collapse % 2 === 1} />
      </button>
      <button
        type="button"
        className="icon-btn"
        aria-label={copied ? "Copied" : "Copy the response"}
        {...hov(copied ? "Copied" : "Copy the response", false)}
        onClick={copy}
      >
        {copied ? <Check /> : <Copy />}
      </button>
    </>
  );
  const json: JsonTools = { find: find ?? "", at: match, onFound: setFound, collapse };
  return { buttons, json };
}
