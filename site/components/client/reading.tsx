"use client";
import { usePathname } from "next/navigation";
import { createContext, useContext, useState, useSyncExternalStore } from "react";
import { isShared, sameIn, type Version, versionOf } from "@/lib/versions";

type Reading = {
  all: Version[];
  /** The version being read. */
  at: Version;
  /** Reads another one, on a page that is for all of them. */
  choose: (version: Version) => void;
  /** The same page in the version being read, when it has it. */
  hrefOf: (href: string) => string;
};
const Context = createContext<Reading | null>(null);

const never = () => () => {};
/**
 * The version being read, for the header and the menus. The address says it,
 * except on the reference, which is one for all: its reader stays on the
 * version they came from, or a look at a table would take them out of it. It is
 * kept in memory: a page opened alone is on the latest.
 */
export function ReadingProvider({ all, children }: { all: Version[]; children: React.ReactNode }) {
  const path = usePathname();
  const own = isShared(path) ? undefined : versionOf(path, all).base;
  // A wrong address gets a page written at build, for no address: the header says there what was written, then its own.
  const said = useSyncExternalStore(
    never,
    () => own,
    () =>
      typeof document === "undefined" ? own : document.querySelector<HTMLElement>(".top")?.dataset.version,
  );
  const [last, setLast] = useState(said ?? "");
  if (said !== undefined && said !== last) setLast(said);
  const at = all.find((v) => v.base === last) ?? (all[0] as Version);
  return (
    <Context
      value={{
        all,
        at,
        choose: (v) => setLast(v.base),
        hrefOf: (href) => sameIn(at, href, all) ?? href,
      }}
    >
      {children}
    </Context>
  );
}

export function useReading() {
  const reading = useContext(Context);
  if (!reading) throw new Error("useReading() is called outside the root layout");
  return reading;
}
