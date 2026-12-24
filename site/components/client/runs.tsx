"use client";
import { useState } from "react";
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
import { SentList } from "./sent";
import { useTip } from "./tip";
import { useWay, wayOf } from "./ways";

/** The last run of an example, or of its code by hand; the answer before stays on screen while it runs again. */
type Run = { got?: Answer | Failure; busy: boolean };
type Runs = Record<string, Run>;
/** What the code shown runs: the example with igdb-kit, and without it where the two send other requests. */
const runOf = (demo: string, block: HTMLElement | null, way?: string) =>
  way && way !== "kit" && block?.dataset.apart !== undefined ? `${demo}?by=hand` : demo;

/** The rows of an answer, then the requests it took. */
const facts = (a: Answer) =>
  [
    Array.isArray(a.data) ? plural(a.data.length, "row") : "",
    a.sent.length ? requests(a.calls, a.sent.length) : "",
  ].filter(Boolean);
const wrong = ({ error }: Answer) => error && `${error.name}: ${error.message}`;

/**
 * What igdb-kit returned, or the requests with IGDB's answer to each. Under
 * an example with tabs, the code shown says which; else the answer has its own.
 */
function Out({ a, part, way }: { a: Answer; part?: string; way?: string }) {
  const [own, setView] = useState<"kit" | "raw">("kit");
  const [open, setOpen] = useState<number | null>(null);
  const { el, hov } = useTip();
  const view = way ? (way === "kit" ? "kit" : "raw") : own;
  const raw = view === "raw";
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
          {part && (
            <code className="note font-mono" {...hov("The answer to the first example of the block")}>
              {part}
            </code>
          )}
        </div>
      )}
      {raw && a.sent.length ? (
        <SentList
          sent={a.sent}
          open={open ?? a.sent.length - 1}
          onOpen={(i) => setOpen(i ?? -1)}
          // The code above shows the body of one request; of several, a part comes from the answer before.
          bodies={!way || a.sent.length > 1}
        />
      ) : a.error ? (
        <div className="px-4 py-3 text-destructive">{wrong(a)}</div>
      ) : (
        <div className="run-json">
          <JsonView data={a.data ?? null} />
        </div>
      )}
      {a.sent.length > 0 && (
        <div className="panel-foot resp-foot">
          <span className="note sum" {...hov(details)}>
            <Facts of={facts(a)} />
          </span>
        </div>
      )}
    </>
  );
}

function Shown({ runs, demo, box }: { runs: Runs; demo: string; box: HTMLElement }) {
  const block = box.closest<HTMLElement>(".codeblock");
  const way = wayOf(block, useWay());
  const { got, busy } = runs[runOf(demo, block, way)] ?? {};
  if (!got) return <div className="px-4 py-3 text-sm text-muted-foreground">Running</div>;
  return (
    <div className="text-sm" data-filling={busy ? "" : undefined}>
      {got instanceof Failure ? (
        <div className="px-4 py-3">
          <p className="text-destructive">{got.message}</p>
          {got.offer === "key" && (
            <div className="retry">
              <KeyOffer />
            </div>
          )}
        </div>
      ) : (
        <Out a={got} part={box.dataset.part} way={way} />
      )}
    </div>
  );
}

/** Runs a guide's examples from their Try it, and shows each answer under its code. */
export function useRuns(root: React.RefObject<HTMLElement | null>) {
  const [runs, setRuns] = useState<Runs>({});
  // Read out by a screen reader, as the answer opens away from the button.
  const [said, setSaid] = useState("");
  const boxOf = (demo: string) => root.current?.querySelector<HTMLElement>(`[data-out="${demo}"]`);
  const run = async (b: HTMLElement) => {
    const demo = b.dataset.run;
    // Not disabled while it runs: a button that is loses the focus it had.
    if (!demo || b.ariaDisabled === "true") return;
    b.ariaDisabled = "true";
    const block = b.closest<HTMLElement>(".codeblock");
    // Both at once: a change of tab then finds its answer.
    const asked = [...new Set([demo, runOf(demo, block, "fetch")])];
    flushSync(() => {
      setSaid("Running");
      setRuns((all) => ({
        ...all,
        ...Object.fromEntries(asked.map((run) => [run, { got: all[run]?.got, busy: true }])),
      }));
    });
    // Under a long example the answer opens below the window, and the click seems to do nothing.
    const top = boxOf(demo)?.getBoundingClientRect().top ?? 0;
    if (top > innerHeight * 0.6) scrollBy({ top: top - innerHeight * 0.4, behavior: glide() });
    await Promise.all(
      asked.map(async (run) => {
        const got = await ask(`/api/run/${run}`).catch((e) => (e instanceof Failure ? e : new Failure()));
        setRuns((all) => ({ ...all, [run]: { got, busy: false } }));
        if (run !== runOf(demo, block, wayOf(block, chosenWay()))) return;
        const problem = got instanceof Failure ? got.message : wrong(got);
        setSaid(problem ? `Failed: ${problem}` : `Answered: ${facts(got as Answer).join(", ") || "done"}`);
      }),
    );
    b.ariaDisabled = "false";
    (b.firstElementChild as HTMLElement).textContent = "Run again";
  };
  const answers = (
    <>
      <span className="sr" aria-live="polite">
        {said}
      </span>
      {Object.keys(runs).map((demo) => {
        // The run of a code by hand has no box of its own: it is shown in its example's.
        const box = boxOf(demo);
        return box ? createPortal(<Shown runs={runs} demo={demo} box={box} />, box, demo) : null;
      })}
    </>
  );
  return { run, answers };
}
