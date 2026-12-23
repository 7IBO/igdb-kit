// The requests of a run in the bubble of an answer's foot: how long each
// took, its size, and whether IGDB or the cache answered it.
import type { Trace } from "@/lib/answer";

export function Calls({ trace }: { trace: Trace[] }) {
  return (
    <>
      {trace.map((t, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: two calls can be the same, and their order never moves
        <span key={`${t.name}${i}`} className="block">
          <b className="mono">{t.name}</b> {t.cached ? "from cache" : `${t.ms} ms`}, {t.size}
          <span className="tip-k">{t.detail}</span>
        </span>
      ))}
    </>
  );
}
