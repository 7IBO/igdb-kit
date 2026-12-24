/**
 * A file of the docs, read on demand and kept. One that cannot be read
 * answers null, and is asked for again the next time.
 */
export function once<Raw, T = Raw>(file: string, shape?: (raw: Raw) => T): () => Promise<T | null> {
  let kept: Promise<T | null> | null = null;
  const read = async () => {
    const raw = await fetch(`/${file}`)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
    if (raw) return shape ? shape(raw) : (raw as T);
    kept = null;
    return null;
  };
  return () => {
    kept ??= read();
    return kept;
  };
}
