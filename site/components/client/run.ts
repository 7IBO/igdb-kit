"use client";
// The runs of a page's query: the answer on screen, the query it came from,
// and the place the reader has in it.
import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { Result } from "@/lib/answer";
import type { QueryState } from "@/lib/query";
import { runLive, TooHeavy } from "@/lib/relay";
import { isHeavy } from "./heavy";
import { type Place, placeIn } from "./json-place";
import { useQ } from "./store";

/**
 * The last answers, by table: coming back to a page with Back brought its
 * query and lost the answer it had. In memory only, five tables at most.
 */
const answers = new Map<string, { res: Result; at: QueryState }>();
const KEPT = 5;
const same = (q: QueryState) => JSON.stringify({ ...q, where: q.where.map(({ id: _id, ...c }) => c) });

/** `onAnswer` hears of each answer as it comes on screen, one brought back included. */
export function useRun(panel: React.RefObject<HTMLElement | null>, onAnswer: (r: Result) => void) {
  const { s, read, linked, ran, setBusy, setLastRun, blocked } = useQ();
  // Before Try it, the type the query returns, which follows the form: rows
  // captured at build time read as an answer the visitor did not ask for.
  const [res, setRes] = useState<Result | null>(null);
  // The query the answer on screen came from: once the query changes, the
  // panel says the answer is for the previous one.
  const [at, setAt] = useState<QueryState>(s);
  const [failed, setFailed] = useState<string | null>(null);
  const [heavy, setHeavy] = useState(false);
  // The link the next answer completes, whose line stays where the reader has it.
  const next = useRef<string | null>(null);
  const [waits, setWaits] = useState<string | null>(null);
  const [place, setPlace] = useState<Place | null>(null);
  const hold = (path: string | null) => {
    next.current = path;
    setPlace(placeIn(panel.current, path));
  };

  const show = (r: Result, q: QueryState) => {
    setRes(r);
    setAt(q);
    setLastRun({ for: JSON.stringify(q), sent: r.sent });
    onAnswer(r);
  };
  const go = useEffectEvent((opening = false) => {
    const q = s;
    setBusy(true);
    setFailed(null);
    setHeavy(false);
    setWaits(next.current);
    // Stacked under the form, the answer came below the screen, and Try it
    // seemed to do nothing. An id completed in place stays where it is.
    if (!opening && !next.current && matchMedia("(max-width: 900px)").matches)
      panel.current?.scrollIntoView({
        block: "start",
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      });
    runLive(q)
      .then((r) => {
        setPlace(placeIn(panel.current, next.current));
        next.current = null;
        answers.delete(q.endpoint);
        answers.set(q.endpoint, { res: r, at: q });
        if (answers.size > KEPT) answers.delete(answers.keys().next().value as string);
        show(r, q);
      })
      .catch((e: Error) => {
        next.current = null;
        setRes(null);
        setFailed(e.message || "The request failed.");
        setHeavy(e instanceof TooHeavy);
      })
      .finally(() => setBusy(false));
  });
  const asked = useRef(false);
  useEffect(() => {
    if (!ran) return;
    asked.current = true;
    go();
  }, [ran]);

  // Back on the page: the answer it had, when the query is still its own.
  // A link that holds a query was sent to show its answer, so it runs as the
  // page opens. Not when it cannot run, when the page warns that it is heavy,
  // or in a tab nobody looks at yet. A page opened on its own query still
  // waits for Try it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, for the query the page opens with
  useEffect(() => {
    if (!read || res) return;
    const kept = answers.get(s.endpoint);
    if (kept && same(kept.at) === same(s)) return show(kept.res, s);
    if (!linked || blocked) return;
    let off = false;
    const start = () => {
      if (off || asked.current || document.visibilityState !== "visible") return;
      stop();
      go(true);
    };
    const stop = () => {
      off = true;
      document.removeEventListener("visibilitychange", start);
    };
    isHeavy(s).then((heavy) => {
      if (off || heavy) return;
      document.addEventListener("visibilitychange", start);
      start();
    });
    return stop;
  }, [read]);

  return { res, at, failed, heavy, waits, place, hold };
}
