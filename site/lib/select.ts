// The fields a query selects: one shape for each path, and igdb-kit's own
// lists held whole.
import type { QueryState } from "./query";
import { setsOf } from "./sets";

/**
 * What already brings a field, or null. IGDB gives a path one shape: with
 * forks.name or forks.* asked, forks is an object, and forks alone (its
 * ids) changes nothing in the answer; forks.* brings forks.name too.
 */
export function broughtBy(select: string[], path: string): string | null {
  const star = `${path.slice(0, path.lastIndexOf(".") + 1)}*`;
  if (path !== star && select.includes(star)) return star;
  return select.find((p) => p.startsWith(`${path}.`)) ?? null;
}

/** The fields of a query without those another one brings, each once. */
export const slim = (select: string[]) =>
  select.filter((p, i) => select.indexOf(p) === i && broughtBy(select, p) === null);

/**
 * A field chosen in the menu: out when it was in, else in the place of what
 * it brings. A link chosen for its ids alone takes the place of the fields
 * chosen inside it, since an answer cannot hold both.
 */
export function pickField(select: string[], path: string): string[] {
  if (select.includes(path)) return select.filter((p) => p !== path);
  const inside = (p: string) => p.startsWith(`${path}.`);
  const at = select.findIndex((p) => inside(p) || broughtBy([path], p) !== null);
  const rest = select.filter((p) => !inside(p));
  return slim(at < 0 ? [...rest, path] : [...rest.slice(0, at), path, ...rest.slice(at)]);
}

/** Whether a query asks for all of these, each by itself or by a field that brings it. */
export const asksAll = (select: string[], paths: readonly string[]) =>
  paths.every((p) => select.includes(p) || broughtBy(select, p) !== null);

/** Several fields brought in at once, never taking one out: igdb-kit's list for a link. */
const addFields = (select: string[], paths: readonly string[]) =>
  paths.reduce<string[]>(
    (have, p) => (have.includes(p) || broughtBy(have, p) ? have : pickField(have, p)),
    select,
  );

/** A choice of the form: one field, or a list (igdb-kit's for a link, a shortcut), in or out as a whole. */
export const choose = (select: string[], choice: string | readonly string[]) =>
  typeof choice === "string"
    ? pickField(select, choice)
    : asksAll(select, choice)
      ? select.filter((p) => !choice.includes(p))
      : addFields(select, choice);

/**
 * igdb-kit's field lists the query holds whole. The field of the row itself that a list reads too
 * (platforms, for multiplayerFields()) can come from another one: platforms.name.
 */
export const setsIn = (s: QueryState) =>
  setsOf(s.endpoint).filter((x) =>
    x.paths.every((p) => s.select.includes(p) || (!p.includes(".") && broughtBy(s.select, p) !== null)),
  );

/** The fields as the form shows them: a list igdb-kit ships is one pill, as it is one word of the code. */
export function pills(s: QueryState): { label: string; paths: readonly string[]; gives?: string }[] {
  const sets = setsIn(s);
  const out = new Map<string, { label: string; paths: readonly string[]; gives?: string }>();
  for (const p of s.select) {
    if (p === "id") continue;
    const set = sets.find((x) => x.paths.includes(p));
    if (set) out.set(set.call, { label: set.call, paths: set.paths, gives: set.gives });
    else out.set(p, { label: p, paths: [p] });
  }
  return [...out.values()];
}
