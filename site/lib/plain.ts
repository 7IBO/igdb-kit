/** An answer as JSON can hold it, a Map as an object, at its own level or under a key: JSON writes it empty. */
export const plain = (v: unknown): unknown =>
  v instanceof Map
    ? Object.fromEntries(v)
    : v && Object.getPrototypeOf(v) === Object.prototype
      ? Object.fromEntries(
          Object.entries(v).map(([k, x]) => [k, x instanceof Map ? Object.fromEntries(x) : x]),
        )
      : v;
