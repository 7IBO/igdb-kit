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
import { Calls } from "./calls";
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
  const details = (
    <>
      <span className="mb-1 block">
        {raw
          ? a.sent.length === 1
            ? "The request to write and send by hand without igdb-kit, and IGDB's answer to it."
            : `The ${a.sent.length} queries to write, send and join by hand without igdb-kit.`
          : "What the example's code gets."}
        {a.sent.some((e) => e.grouped) &&
          " igdb-kit grouped some into multiqueries, which count as one request each."}
      </span>
      <Calls trace={a.trace ?? []} />
      {a.ms !== undefined && a.calls.length > 1 && <span className="block">{a.ms} ms in all.</span>}
    </>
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
            <code
              className="note font-mono"
              {...hov("The block holds several examples: this is the answer to the first one.")}
            >
              {part}
            </code>
          )}
        </div>
      )}
      {raw ? (
        <SentList
          sent={a.sent}
          endpoint={a.sent[0]?.path ?? ""}
          open={open ?? a.sent.length - 1}
          onOpen={(i) => setOpen(i ?? -1)}
        />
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
            {[rows, requests(a.calls, a.sent.length)].filter(Boolean).join(" · ")}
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
          : { ...json, sent: fill(json.sent, json.data), trace: traceOf(json.calls, creds !== null) };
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
