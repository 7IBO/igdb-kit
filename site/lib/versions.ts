// The versions whose docs are here, as the header offers them. It runs in the browser: it reads no file.

export type Version = {
  /** Its number: 0.13.1. */
  number: string;
  /** What its addresses start with: /v0.13, nothing for the latest. */
  base: string;
  /** The guides and the pages of functions that another version has, and this one does not. */
  lacks: string[];
  /** Kept, while the version it makes way for is not out: its docs are still the latest. */
  early?: boolean;
};

/** The version a page is of. What only the latest docs have is of the latest. */
export const versionOf = (path: string, all: Version[]) =>
  all.find((v) => v.base && (path === v.base || path.startsWith(`${v.base}/`))) ?? (all[0] as Version);

/** Where a version tells what a page tells, or its first page when it does not. */
export function inVersion(to: Version, path: string, all: Version[]) {
  const from = versionOf(path, all);
  if (to === from) return path;
  const page = path.slice(from.base.length) || "/";
  // IGDB has one live version, so the latest docs alone have its reference, and the changelog.
  const told = /^\/(?:guides|functions)\b/.test(page) && !to.lacks.includes(page);
  return `${to.base}${told ? page : ""}` || "/";
}
