"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { readCreds } from "@/lib/creds";
import type { Exchange } from "@/lib/exchanges";
import { UNREACHED } from "@/lib/relay";
import { fill } from "@/lib/same-rows";
import { requests } from "@/lib/summary";
import type { RequestLog } from "../../../packages/igdb-kit/src/index.ts";
import { JsonView } from "./json";
import { Seg } from "./seg";
import { SentList } from "./sent";

type Answer = {
  data?: unknown;
  error?: string | { name: string; message: string };
  calls: RequestLog[];
  sent: Exchange[];
  ms?: number;
};

/** One example's answer: the requests igdb-kit made, then what it returned, or what IGDB answered to each. */
function Out({ a, part }: { a: Answer | "busy"; part?: string }) {
  const [view, setView] = useState<"kit" | "raw">("kit");
  const [open, setOpen] = useState<number | null>(null);
  if (a === "busy") return <div className="px-4 py-3 text-sm text-muted-foreground">Running</div>;
  const raw = view === "raw";
  return (
    <div className="text-sm">
      {/* The same head and foot as on a reference page. */}
      {a.sent.length > 0 && (
        <div className="panel-head">
          <Seg
            label="Answer"
            options={[
              ["kit", "igdb-kit"],
              ["raw", "Raw API"],
            ]}
            value={view}
            onChange={setView}
          />
          <span className={a.error && !raw ? "status bad" : "status"} />
        </div>
      )}
      {part && (
        <p className="m-0 px-4 pt-3 text-muted-foreground">
          The answer to <code className="font-mono">{part}</code>, the first example of the block.
        </p>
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
          <span className="note">
            {requests(a.calls, a.sent.length)}
            {a.ms !== undefined ? ` · ${a.ms} ms` : ""}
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
          : { ...json, sent: fill(json.sent, json.data) };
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
