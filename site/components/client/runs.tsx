"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { Trace } from "@/lib/answer";
import { readCreds } from "@/lib/creds";
import type { Exchange } from "@/lib/exchanges";
import { traceOf, UNREACHED } from "@/lib/relay";
import { fill } from "@/lib/same-rows";
import { plural, requests } from "@/lib/summary";
import type { RequestLog } from "../../../packages/igdb-kit/src/index.ts";
import { Facts, Sheet } from "../breaks";
import { callRows } from "./calls";
import { JsonView } from "./json";
import { Seg } from "./seg";
import { SentList } from "./sent";
import { useTip } from "./tip";

type Answer = {
  data?: unknown;
  error?: string | { name: string; message: string };
  calls: RequestLog[];
  sent: Exchange[];
  trace?: Trace[];
  ms?: number;
};

/** One example's answer: the requests igdb-kit made, then what it returned, or what IGDB answered to each. */
function Out({ a, part }: { a: Answer | "busy"; part?: string }) {
  const [view, setView] = useState<"kit" | "raw">("kit");
  const [open, setOpen] = useState<number | null>(null);
  const { el, hov } = useTip();
  if (a === "busy") return <div className="px-4 py-3 text-sm text-muted-foreground">Running</div>;
  const raw = view === "raw";
  const status = a.sent.at(-1)?.status ?? 200;
  const rows = Array.isArray(a.data) ? plural(a.data.length, "row") : "";
  const grouped = a.sent.some((e) => e.grouped);
  const details = (
    <Sheet
      of={[
        raw && ["By hand", a.sent.length === 1 ? "1 request" : `${a.sent.length} queries to send and join`],
        ...callRows(a.trace ?? []),
        grouped && ["Grouped", "several queries in one multiquery"],
      ]}
    />
  );
  return (
    <div className="text-sm">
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
        <div className="px-4 py-3 text-destructive">
          {typeof a.error === "string" ? a.error : `${a.error.name}: ${a.error.message}`}
        </div>
      ) : (
        <div className="run-json">
          <JsonView data={a.data ?? null} />
        </div>
      )}
      {a.sent.length > 0 && (
        <div className="panel-foot resp-foot">
          <span className="note sum" {...hov(details)}>
            <Facts of={[rows, requests(a.calls, a.sent.length)].filter(Boolean)} />
          </span>
        </div>
      )}
    </div>
  );
}

/** Runs a guide's examples on a click of their Try it, and shows each answer under its code. */
export function Runs({ root }: { root: React.RefObject<HTMLElement | null> }) {
  const [answers, setAnswers] = useState<Record<string, Answer | "busy">>({});
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const click = async (e: MouseEvent) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>(".cb-run");
      const demo = b?.dataset.run;
      if (!b || !demo) return;
      b.disabled = true;
      setAnswers((x) => ({ ...x, [demo]: "busy" }));
      const creds = readCreds();
      try {
        const res = await fetch(`/api/run/${demo}`, {
          method: "POST",
          headers: creds ? { "x-igdb-client-id": creds.id, "x-igdb-client-secret": creds.secret } : {},
        });
        const json = await res.json();
        const a: Answer = Array.isArray(json)
          ? { error: json[0]?.cause, calls: [], sent: [] }
          : { ...json, sent: fill(json.sent, json.data), trace: traceOf(json.calls) };
        setAnswers((x) => ({ ...x, [demo]: a }));
      } catch {
        setAnswers((x) => ({ ...x, [demo]: { error: UNREACHED, calls: [], sent: [] } }));
      } finally {
        b.disabled = false;
        b.textContent = "Run again";
      }
    };
    el.addEventListener("click", click);
    return () => el.removeEventListener("click", click);
  }, [root]);
  return (
    <>
      {Object.entries(answers).map(([demo, a]) => {
        const box = root.current?.querySelector(`[data-out="${demo}"]`);
        return box ? createPortal(<Out a={a} part={(box as HTMLElement).dataset.part} />, box, demo) : null;
      })}
    </>
  );
}
