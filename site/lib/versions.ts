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

/** What a version tells for itself. IGDB's tables, which are live, the changelog and the legal pages are told once for all. */
const isOwn = (page: string) => /^\/(?:$|guides\b|functions\b)/.test(page);

/** Of no version: who comes there from the docs of one is still reading that one. */
export const isShared = (path: string, all: Version[]) => !versionOf(path, all).base && !isOwn(path);

/** The address of the same page, and of the same part of it, in another version, when that one has the page. */
export function sameIn(to: Version, address: string, all: Version[]) {
  const [path = "", part = ""] = address.split(/(?=#)/);
  const page = pageOf(path, all);
  if (isOwn(page) ? to.lacks.includes(page) : to.base) return;
  return (page === "/" ? to.base || "/" : to.base + page) + part;
}

/** The same page in another version, or its first one when it has not got it. */
export const inVersion = (to: Version, path: string, all: Version[]) =>
  sameIn(to, path, all) ?? (to.base || "/");
