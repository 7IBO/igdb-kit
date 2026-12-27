// The versions whose docs are here, as the header offers them. It runs in the browser: it reads no file.

export type Version = {
  /** Its number on npm: 0.13.1. */
  number: string;
  /** What its docs are for, fixes included: 0.13. */
  minor: string;
  /** What its addresses start with: /v0.13, nothing for the latest. */
  base: string;
  /** The guides and the pages of functions that another version has, and this one does not. */
  lacks: string[];
  /** Kept, while the version it makes way for is not out: its docs are still the latest. */
  early?: boolean;
};

/** The latest is called by its number on npm, another by the one its addresses say. */
export const nameOf = (v: Version) => `v${v.base ? v.minor : v.number}`;

/** The version a page is of. What only the latest docs have is of the latest. */
export const versionOf = (path: string, all: Version[]) =>
  all.find((v) => v.base && (path === v.base || path.startsWith(`${v.base}/`))) ?? (all[0] as Version);

/** A page's address less its version. */
export const pageOf = (path: string, all: Version[]) => path.slice(versionOf(path, all).base.length) || "/";

/** Told once for every version: IGDB has one that is live. Who comes from a version's docs is still reading that one. */
export const isShared = (path: string) => /^\/reference\b/.test(path);

/** The address of the same page in another version, when that one has it. */
export function sameIn(to: Version, path: string, all: Version[]) {
  const page = pageOf(path, all);
  // The reference, the changelog and the legal pages are the latest docs' alone.
  const everywhere = /^\/(?:$|guides\b|functions\b)/.test(page);
  if (everywhere ? to.lacks.includes(page) : to.base) return;
  return page === "/" ? to.base || "/" : to.base + page;
}

/** The same page in another version, or its first one when it has not got it. */
export const inVersion = (to: Version, path: string, all: Version[]) =>
  sameIn(to, path, all) ?? (to.base || "/");
