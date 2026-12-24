"use client";
import { useEffect, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { glide } from "@/lib/motion";
import { type Answer, ask, Failure, traceOf } from "@/lib/relay";
import { plural, requests } from "@/lib/summary";
import { Facts, Sheet } from "../breaks";
import { KeyOffer } from "./answer-states";
import { callRows } from "./calls";
import { JsonView } from "./json";
import { Seg } from "./seg";
import { SentList } from "./sent";
import { useTip } from "./tip";

/** One example's last run; the answer before stays on screen while it runs again. */
type Run = { got?: Answer | Failure; busy: boolean };

/** The rows of an answer, then the requests it took. */
const facts = (a: Answer) =>
  [
    Array.isArray(a.data) ? plural(a.data.length, "row") : "",
    a.sent.length ? requests(a.calls, a.sent.length) : "",
  ].filter(Boolean);
const wrong = ({ error }: Answer) => error && `${error.name}: ${error.message}`;

/** The requests igdb-kit made, then what it returned, or what IGDB answered to each. */
function Out({ a, part }: { a: Answer; part?: string }) {
  const [view, setView] = useState<"kit" | "raw">("kit");
  const [open, setOpen] = useState<number | null>(null);
  const { el, hov } = useTip();
  const raw = view === "raw";
  const status = a.sent.at(-1)?.status ?? 200;
  const grouped = a.sent.some((e) => e.grouped);
  const details = (
    <Sheet
      of={[
        raw && ["By hand", a.sent.length === 1 ? "1 request" : `${a.sent.length} queries to send and join`],
        ...callRows(traceOf(a.calls)),
        grouped && ["Grouped", "several queries in one multiquery"],
      ]}
    />
  );
  return (
    <>
      {el}
      {/* The same head and foot as on a reference page. */}
      {a.sent.length > 0 && (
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
      {raw ? (
        <SentList sent={a.sent} open={open ?? a.sent.length - 1} onOpen={(i) => setOpen(i ?? -1)} />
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

function Shown({ run: { got, busy }, part }: { run: Run; part?: string }) {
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
        <Out a={got} part={part} />
      )}
    </div>
  );
}

/** Runs a guide's examples on a click of their Try it, and shows each answer under its code. */
export function Runs({ root }: { root: React.RefObject<HTMLElement | null> }) {
  const [runs, setRuns] = useState<Record<string, Run>>({});
  // Read out by a screen reader, as the answer opens away from the button.
  const [said, setSaid] = useState("");
  const boxOf = (demo: string) => root.current?.querySelector<HTMLElement>(`[data-out="${demo}"]`);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const click = async (e: MouseEvent) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>(".cb-run");
      const demo = b?.dataset.run;
      // Not disabled while it runs: a button that is loses the focus it had.
      if (!b || !demo || b.ariaDisabled === "true") return;
      b.ariaDisabled = "true";
      flushSync(() => {
        setSaid("Running");
        setRuns((all) => ({ ...all, [demo]: { got: all[demo]?.got, busy: true } }));
      });
      // Under a long example the answer opens below the window, and the click seems to do nothing.
      const top = el.querySelector(`[data-out="${demo}"]`)?.getBoundingClientRect().top ?? 0;
      if (top > innerHeight * 0.6) scrollBy({ top: top - innerHeight * 0.4, behavior: glide() });
      const got = await ask(`/api/run/${demo}`).catch((e) => (e instanceof Failure ? e : new Failure()));
      setRuns((all) => ({ ...all, [demo]: { got, busy: false } }));
      const problem = got instanceof Failure ? got.message : wrong(got);
      setSaid(problem ? `Failed: ${problem}` : `Answered: ${facts(got as Answer).join(", ") || "done"}`);
      b.ariaDisabled = "false";
      b.textContent = "Run again";
    };
    el.addEventListener("click", click);
    return () => el.removeEventListener("click", click);
  }, [root]);
  return (
    <>
      <span className="sr" aria-live="polite">
        {said}
      </span>
      {Object.entries(runs).map(([demo, run]) => {
        const box = boxOf(demo);
        return box ? createPortal(<Shown run={run} part={box.dataset.part} />, box, demo) : null;
      })}
    </>
  );
}
