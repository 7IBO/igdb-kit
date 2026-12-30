"use client";
import { useEffect, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { glide } from "@/lib/motion";
import { type Answer, ask, Failure, traceOf } from "@/lib/relay";
import { opensOn, plural, requests } from "@/lib/summary";
import { chosenWay } from "@/lib/way";
import { Facts, Sheet } from "../breaks";
import { KeyOffer } from "./answer-states";
import { callRows } from "./calls";
import { JsonView } from "./json";
import { SentAnswer, SentList } from "./sent";
import { useTip } from "./tip";
import { useWay, wayOf } from "./ways";

type Got = Answer | Failure;
/** What an example gave, or its code by hand; the answer before stays on screen while it runs again. */
type Runs = Record<string, { got?: Got; busy: boolean }>;
const HAND = "?by=hand";
/** What the code shown runs: the example with igdb-kit, or without it where the two are not one answer. */
const runOf = (demo: string, block: HTMLElement | null, way?: string) =>
  way && way !== "kit" && block?.dataset.apart !== undefined ? demo + HAND : demo;

/** A multiquery written by hand holds several. */
const queries = ({ sent }: Answer) =>
  sent.reduce((n, { path, rows }) => n + (path === "multiquery" ? rows : 1), 0);
/** Whose rows are counted: in Apicalypse, where IGDB's answer is all there is, that of the one request. */
const counted = (a: Answer, way?: string): { data?: unknown; rows?: number } => {
  if (way !== "apicalypse") return a;
  // Several say theirs beside each. Those of a multiquery are not rows, nor is what tells an error.
  const [one, more] = a.sent;
  return !one || more || one.path === "multiquery" || one.status >= 400 ? {} : one;
};
/** The rows of the answer that the code shown gives, then the requests it took. */
const facts = (a: Answer, way?: string) => {
  const { data, rows } = counted(a, way);
  return [
    Array.isArray(data) ? plural(rows ?? data.length, "row") : "",
    a.sent.length ? requests(a.calls, queries(a)) : "",
  ].filter(Boolean);
};
const wrong = ({ error }: Answer) => error && `${error.name}: ${error.message}`;

/**
 * What the code shown gave. Apicalypse gives nothing but IGDB's answer to each
 * request, drawn as the others' where one request has it all.
 */
function Out({ a, of, way }: { a: Answer; of?: string; way?: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const { el, hov } = useTip();
  const raw = way === "apicalypse";
  const variable = of && (
    <code className="note font-mono" {...hov("What this variable holds")}>
      {of}
    </code>
  );
  const listed = raw && a.sent.length > 1;
  const alone = raw && !listed ? a.sent[0] : undefined;
  const grouped = a.sent.some((e) => e.grouped);
  const details = (
    <Sheet
      of={[...callRows(traceOf(a.calls)), grouped && ["Grouped", "several queries in one multiquery"]]}
    />
  );
  return (
    <>
      {el}
      {listed ? (
        // The one that says how it ended first, under the names of them all.
        <SentList
          sent={a.sent}
          open={open ?? opensOn(a.sent, Boolean(a.error))}
          onOpen={(i) => setOpen(i ?? -1)}
        />
      ) : a.error && !alone ? (
        <div className="px-4 py-3 text-destructive">{wrong(a)}</div>
      ) : (
        <div className="run-json">
          {alone ? <SentAnswer of={alone} /> : <JsonView data={a.data ?? null} />}
        </div>
      )}
      {a.sent.length > 0 && (
        <div className="panel-foot resp-foot">
          {alone && alone.status >= 400 && <span className="status">{alone.status}</span>}
          <span className="note sum" {...hov(details)}>
            <Facts of={facts(a, way)} />
          </span>
          {!raw && variable}
        </div>
      )}
    </>
  );
}

function Shown({ runs, demo, box }: { runs: Runs; demo: string; box: HTMLElement }) {
  const block = box.closest<HTMLElement>(".codeblock");
  const way = wayOf(block, useWay());
  const run = runOf(demo, block, way);
  const { got, busy } = runs[run] ?? { busy: true };
  // Under a tab whose answer is still to come, that of the tab before stays as it was.
  const [last, setLast] = useState<{ got: Got; way?: string; run: string }>();
  if (got && (got !== last?.got || way !== last.way)) setLast({ got, way, run });
  const shown = got ? { got, way, run } : last;
  if (!shown) return <div className="px-4 py-3 text-sm text-muted-foreground">Running</div>;
  return (
    <div className="text-sm" data-filling={busy ? "" : undefined}>
      {shown.got instanceof Failure ? (
        <div className="px-4 py-3">
          <p className="text-destructive">{shown.got.message}</p>
          {shown.got.offer === "key" && (
            <div className="retry">
              <KeyOffer />
            </div>
          )}
        </div>
      ) : (
        <Out key={shown.run} a={shown.got} of={box.dataset.of} way={shown.way} />
      )}
    </div>
  );
}

/** Runs a guide's examples from their Try it, and shows each answer under its code. */
export function useRuns(root: React.RefObject<HTMLElement | null>) {
  const [runs, setRuns] = useState<Runs>({});
  // Read out by a screen reader, as the answer opens away from the button.
  const [said, setSaid] = useState("");
  const way = useWay();
  const boxOf = (demo: string) => root.current?.querySelector<HTMLElement>(`[data-out="${demo}"]`);
  const blockOf = (demo: string) => boxOf(demo)?.closest<HTMLElement>(".codeblock") ?? null;
  const demos = [...new Set(Object.keys(runs).map((run) => run.replace(HAND, "")))];
  const start = (run: string) => {
    setSaid("Running");
    setRuns((all) => ({ ...all, [run]: { got: all[run]?.got, busy: true } }));
  };
  const send = async (run: string) => {
    const got = await ask(`/api/run/${run}`).catch((e) => (e instanceof Failure ? e : new Failure()));
    setRuns((all) => ({ ...all, [run]: { got, busy: false } }));
    const problem = got instanceof Failure ? got.message : wrong(got);
    const shown = wayOf(blockOf(run.replace(HAND, "")), chosenWay());
    setSaid(problem ? `Failed: ${problem}` : `Answered: ${facts(got as Answer, shown).join(", ") || "done"}`);
  };
  // An example that ran under one tab runs under the next one chosen, where that is another run.
  useEffect(() => {
    for (const demo of demos) {
      const block = blockOf(demo);
      const run = runOf(demo, block, wayOf(block, way));
      if (runs[run]) continue;
      start(run);
      send(run);
    }
  });
  const run = async (b: HTMLElement) => {
    const demo = b.dataset.run;
    // Not disabled while it runs: a button that is loses the focus it had.
    if (!demo || b.getAttribute("aria-busy") === "true") return;
    b.setAttribute("aria-busy", "true");
    const block = b.closest<HTMLElement>(".codeblock");
    const run = runOf(demo, block, wayOf(block, chosenWay()));
    flushSync(() => start(run));
    // Under a long example the answer opens below the window, and the click seems to do nothing.
    const top = boxOf(demo)?.getBoundingClientRect().top ?? 0;
    if (top > innerHeight * 0.6) scrollBy({ top: top - innerHeight * 0.4, behavior: glide() });
    await send(run);
    b.setAttribute("aria-busy", "false");
  };
  const answers = (
    <>
      <span className="sr" aria-live="polite">
        {said}
      </span>
      {demos.map((demo) => {
        const box = boxOf(demo);
        return box ? createPortal(<Shown runs={runs} demo={demo} box={box} />, box, demo) : null;
      })}
    </>
  );
  return { run, answers };
}
