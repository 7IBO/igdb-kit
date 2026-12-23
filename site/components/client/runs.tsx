"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { readCreds } from "@/lib/creds";
import type { Exchange } from "@/lib/exchanges";
import type { RequestLog } from "../../../packages/igdb-kit/src/index.ts";
import { Seg } from "./seg";
import { SentList } from "./sent";

type Answer = {
  data?: unknown;
  error?: string | { name: string; message: string };
  calls: RequestLog[];
  sent?: Exchange[];
  ms?: number;
};

const ROWS = 40;

/** One example's answer: the requests igdb-kit made, then what it returned. */
function Out({ a, part }: { a: Answer | "busy"; part?: string }) {
  const [all, setAll] = useState(false);
  const [view, setView] = useState<"kit" | "raw">("kit");
  if (a === "busy") return <div className="px-4 py-3 text-sm text-muted-foreground">Running on IGDB…</div>;
  const lines = a.data === undefined ? [] : JSON.stringify(a.data, null, 2).split("\n");
  const shown = all ? lines : lines.slice(0, ROWS);
  const asked = a.calls.filter((c) => !c.cached).length;
  return (
    <div className="text-sm">
      <div className="border-b border-border px-4 py-3">
        <div className="mb-1.5 text-muted-foreground">
          {a.calls.length === 1 ? "1 request" : `${a.calls.length} requests`}
          {a.calls.length > asked ? `, ${a.calls.length - asked} from igdb-kit's cache` : ""}
          {a.ms !== undefined ? ` · ${a.ms} ms in all` : ""}
          {part && (
            <>
              {" · runs "}
              <code className="font-mono">{part}</code>, the first example of the block
            </>
          )}
        </div>
        <ol className="m-0 list-none p-0 font-mono text-xs leading-6">
          {a.calls.map((c, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the requests come in order and never move
            <li key={i} className="flex gap-3">
              <span className="w-5 text-right text-muted-foreground">{i + 1}</span>
              <span className={c.status >= 400 || c.status === 0 ? "text-destructive" : "text-ok"}>
                {c.cached ? "cache" : c.status}
              </span>
              <span className="min-w-0 flex-1 truncate">
                {c.method} /{c.path}
                {c.blocks > 1 ? ` (${c.blocks} queries)` : ""}
                {c.attempt > 1 ? `, try ${c.attempt}` : ""}
              </span>
              <span className="text-muted-foreground">
                {(c.bytes / 1024).toFixed(1)} kB · {c.durationMs} ms
              </span>
            </li>
          ))}
        </ol>
      </div>
      {a.sent && a.sent.length > 0 && !a.error && (
        <div className="flex items-center gap-3 border-b border-border px-4 py-2">
          <Seg
            label="Answer"
            options={[
              ["kit", "igdb-kit"],
              ["raw", "Without igdb-kit"],
            ]}
            value={view}
            onChange={setView}
          />
          <span className="text-muted-foreground">
            {view === "kit" ? "What your code gets." : "Each request you would write and join by hand."}
          </span>
        </div>
      )}
      {view === "raw" && a.sent && !a.error ? (
        <SentList sent={a.sent} endpoint={a.sent[0]?.path ?? ""} />
      ) : a.error ? (
        <div className="px-4 py-3 text-destructive">
          {typeof a.error === "string" ? a.error : `${a.error.name}: ${a.error.message}`}
        </div>
      ) : (
        <>
          <pre className="m-0 max-h-[420px] overflow-auto px-4 py-3 font-mono text-xs leading-5">
            {shown.join("\n")}
          </pre>
          {lines.length > ROWS && (
            <button
              type="button"
              className="mb-2 ml-2 h-8 border-0 bg-transparent px-2 text-sm text-link"
              onClick={() => setAll(!all)}
            >
              {all ? "Show less" : `Show all ${lines.length} lines`}
            </button>
          )}
        </>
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
          ? { error: `${json[0]?.status} ${json[0]?.title}: ${json[0]?.cause}`, calls: [] }
          : json;
        setAnswers((x) => ({ ...x, [demo]: a }));
      } catch {
        setAnswers((x) => ({ ...x, [demo]: { error: "The docs could not be reached.", calls: [] } }));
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
