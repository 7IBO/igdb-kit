// The files scripts/prebuild.ts writes in public/, as the build reads them:
// each from the disk once, with its type. The browser asks for its own over
// the network (lib/tables.ts).
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Entry } from "./functions";
import type { Consts } from "./query";
import type { RefRow } from "./tables";

const once = <T>(file: string) => {
  let read: Promise<T> | undefined;
  return () =>
    (read ??= readFile(path.join(process.cwd(), "public", file), "utf8").then((t) => JSON.parse(t) as T));
};

/** igdb-kit's enums, by reference table. */
export const constants = once<Consts>("consts.json");
/** The rows of the reference tables shipped with igdb-kit. */
export const refRows = once<Record<string, RefRow[] | undefined>>("ref.json");
/** What igdb-kit exports, with its comments. */
export const exported = once<Entry[]>("functions.json");
/** The day of each version on npm. */
export const published = once<Record<string, string>>("npm.json");
