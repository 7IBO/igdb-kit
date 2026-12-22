// Try it on the real site: the Apicalypse body goes to the docs relay
// (app/api/igdb), which asks IGDB with the docs key or the visitor's own.
import { readCreds } from "./creds";
import type { Result } from "./engine";
import { apicalypse, type FieldInfo, type QueryState } from "./query";

export async function runLive(s: QueryState, field: (n: string) => FieldInfo | undefined): Promise<Result> {
  const path = s.returns === "count" ? `${s.endpoint}/count` : s.endpoint;
  const creds = readCreds();
  const t0 = performance.now();
  const res = await fetch(`/api/igdb/${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "text/plain",
      ...(creds ? { "x-igdb-client-id": creds.id, "x-igdb-client-secret": creds.secret } : {}),
    },
    body: apicalypse(s, field),
  });
  const ms = Math.round(performance.now() - t0);
  const text = await res.text();
  const json = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const e = Array.isArray(json) ? json[0] : json;
    throw new Error(
      `${res.status} ${e?.title ?? "Error"}: ${e?.cause ?? e?.message ?? "IGDB refused the query."}`,
    );
  }
  const total = Number(res.headers.get("x-count") ?? (Array.isArray(json) ? json.length : 0));
  const bytes = text.length;
  const who = creds ? "your key" : "the docs key";
  if (s.returns === "count") {
    return {
      data: json,
      count: 1,
      total: json?.count ?? 0,
      missing: [],
      bytes,
      trace: [{ name: `POST /${path}`, detail: `With ${who}.`, ms, ok: true }],
    };
  }
  const list = (json ?? []) as unknown[];
  const data =
    s.returns === "first" ? (list[0] ?? null) : s.returns === "total" ? { data: list, total } : list;
  return {
    data,
    count: list.length,
    total,
    missing: [],
    bytes,
    trace: [
      {
        name: `POST /${path}`,
        detail: `Asked IGDB with ${who}${s.returns === "total" ? `, ${total} match in all` : ""}.`,
        ms,
        ok: true,
      },
    ],
  };
}
