// Stands for igdb-kit's own rows in an exchange, so they travel once.
export const SAME_ROWS = "$rows";

/** Puts igdb-kit's rows back in the exchanges that stand for them. */
export function fill<E extends { data: unknown }>(sent: E[] | undefined, kit: unknown): E[] {
  const own = Array.isArray(kit) ? kit : ((kit as { data?: unknown[] } | null)?.data ?? null);
  return (sent ?? []).map((e) => (e.data === SAME_ROWS ? { ...e, data: own } : e));
}
