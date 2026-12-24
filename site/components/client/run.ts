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
 * The last answers, by query: Back gives a page its query again, and this its
 * answer. In memory only, five at most.
 */
const answers = new Map<string, Result>();
const KEPT = 5;
const keyOf = (q: QueryState) => JSON.stringify({ ...q, where: q.where.map(({ id: _id, ...c }) => c) });

/** `onAnswer` hears of each answer as it comes on screen, one brought back included. */
export function useRun(panel: React.RefObject<HTMLElement | null>, onAnswer: (r: Result) => void) {
  const { s, rev, linked, ran, setBusy, setLastRun, blocked } = useQ();
  // Null before Try it, when the panel shows the type the query returns: rows
  // kept from the build would read as an answer the visitor did not ask for.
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

  // Runs are numbered: an answer that comes after another run began is left aside.
  const turn = useRef(0);
  /** The query being asked, which is not asked twice. */
  const asking = useRef<string | null>(null);

  const show = (r: Result, q: QueryState) => {
    setRes(r);
    setAt(q);
    setFailed(null);
    setHeavy(false);
    setLastRun({ for: JSON.stringify(q), sent: r.sent });
    onAnswer(r);
  };
  const go = useEffectEvent((opening = false) => {
    const q = s;
    const key = keyOf(q);
    if (blocked || asking.current === key) return;
    const n = ++turn.current;
    const late = () => n !== turn.current;
    asking.current = key;
    setBusy(true);
    setFailed(null);
    setHeavy(false);
    setWaits(next.current);
    // Stacked under the form, the answer comes below the screen, and Try it
    // seems to do nothing. An id completed in place stays where it is.
    if (!opening && !next.current && matchMedia("(max-width: 900px)").matches)
      panel.current?.scrollIntoView({
        block: "start",
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      });
    runLive(q)
      .then((r) => {
        answers.delete(key);
        answers.set(key, r);
        if (answers.size > KEPT) answers.delete(answers.keys().next().value as string);
        if (late()) return;
        setPlace(placeIn(panel.current, next.current));
        next.current = null;
        show(r, q);
      })
      .catch((e: Error) => {
        if (late()) return;
        next.current = null;
        setRes(null);
        setFailed(e.message || "The request failed.");
        setHeavy(e instanceof TooHeavy);
      })
      .finally(() => {
        if (late()) return;
        asking.current = null;
        setBusy(false);
      });
  });
  useEffect(() => {
    if (ran) go();
  }, [ran]);

  // Back to a query: the answer it had. A link that holds a query was sent to
  // show its answer, so it runs by itself. Not when it cannot run, when the
  // page warns that it is heavy, or in a tab nobody looks at yet. A page
  // opened on its own query still waits for Try it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once for each query that takes the place of the form's
  useEffect(() => {
    if (!rev) return;
    const kept = answers.get(keyOf(s));
    if (kept) {
      turn.current++;
      asking.current = null;
      next.current = null;
      setBusy(false);
      setPlace(placeIn(panel.current, null));
      return show(kept, s);
    }
    if (!linked || blocked) return;
    const before = turn.current;
    let off = false;
    const start = () => {
      // Try it was pressed in the meantime: its answer is on its way, or there.
      if (off || turn.current !== before || document.visibilityState !== "visible") return;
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
  }, [rev]);

  return { res, at, failed, heavy, waits, place, hold };
}
