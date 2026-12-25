"use client";
import { useEffect, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { glide } from "@/lib/motion";
import { type Answer, ask, Failure, traceOf } from "@/lib/relay";
import { plural, requests } from "@/lib/summary";
import { chosenWay } from "@/lib/way";
import { Facts, Sheet } from "../breaks";
import { KeyOffer } from "./answer-states";
import { callRows } from "./calls";
import { JsonView } from "./json";
import { Seg } from "./seg";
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

/** The rows of an answer, igdb-kit's or IGDB's to one request, then the requests it took. */
const facts = (a: Answer, { data, rows }: { data?: unknown; rows?: number } = a) =>
  [
    Array.isArray(data) ? plural(rows ?? data.length, "row") : "",
    a.sent.length ? requests(a.calls, a.sent.length) : "",
  ].filter(Boolean);
const wrong = ({ error }: Answer) => error && `${error.name}: ${error.message}`;

/**
 * What the code gave, or IGDB's answer to each request. Under an example with
 * tabs, the code shown says which: Apicalypse gives nothing but IGDB's answer,
 * drawn as the others' where one request has it all. Else the answer has tabs
 * of its own.
 */
function Out({ a, part, way }: { a: Answer; part?: string; way?: string }) {
  const [view, setView] = useState<"kit" | "raw">("kit");
  const [open, setOpen] = useState<number | null>(null);
  const { el, hov } = useTip();
  const raw = way ? way === "apicalypse" : view === "raw";
  const first = part && (
    <code className="note font-mono" {...hov("The answer to the first example of the block")}>
      {part}
    </code>
  );
  const listed = raw && a.sent.length > (way ? 1 : 0);
  const alone = raw && !listed ? a.sent[0] : undefined;
  const status = a.sent.at(-1)?.status ?? 200;
  const grouped = a.sent.some((e) => e.grouped);
  const details = (
    <Sheet
      of={[
        raw &&
          !way && [
            "By hand",
            a.sent.length === 1 ? "1 request" : `${a.sent.length} queries to send and join`,
          ],
        ...callRows(traceOf(a.calls)),
        grouped && ["Grouped", "several queries in one multiquery"],
      ]}
    />
  );
  return (
    <>
      {el}
      {/* The same head and foot as on a reference page. */}
      {a.sent.length > 0 && !way && (
        <div className="panel-head resp-head">
          <Seg
            label="Answer"
            options={[
              ["kit", "igdb-kit"],
              ["raw", "Raw API"],
            ]}
            value={view}
            onChange={setView}
          />
          {raw
            ? status >= 400 && <span className="status">{status}</span>
            : a.error && <span className="status">Error</span>}
          {first}
        </div>
      )}
      {listed ? (
        <SentList
          sent={a.sent}
          open={open ?? a.sent.length - 1}
          onOpen={(i) => setOpen(i ?? -1)}
          // Under its tab, the code above is the body of each.
          bodies={!way}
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
          {alone && status >= 400 && <span className="status">{status}</span>}
          <span className="note sum" {...hov(details)}>
            <Facts of={facts(a, status < 400 ? alone : undefined)} />
          </span>
          {way && first}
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
        <Out key={shown.run} a={shown.got} part={box.dataset.part} way={shown.way} />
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
  const demos = [...new Set(Object.keys(runs).map((run) => run.replace(HAND, "")))];
  const start = (run: string) => {
    setSaid("Running");
    setRuns((all) => ({ ...all, [run]: { got: all[run]?.got, busy: true } }));
  };
  const send = async (run: string) => {
    const got = await ask(`/api/run/${run}`).catch((e) => (e instanceof Failure ? e : new Failure()));
    setRuns((all) => ({ ...all, [run]: { got, busy: false } }));
    const problem = got instanceof Failure ? got.message : wrong(got);
    setSaid(problem ? `Failed: ${problem}` : `Answered: ${facts(got as Answer).join(", ") || "done"}`);
  };
  // An example that ran under one tab runs under the next one chosen, where that is another run.
  useEffect(() => {
    for (const demo of demos) {
      const block = boxOf(demo)?.closest<HTMLElement>(".codeblock") ?? null;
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
