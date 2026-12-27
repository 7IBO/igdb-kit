"use client";
import { usePathname } from "next/navigation";
import { createContext, useContext, useState, useSyncExternalStore } from "react";
import { isShared, sameIn, type Version, versionOf } from "@/lib/versions";
import { keepVersion } from "./use-address";

type Reading = {
  all: Version[];
  /** The version being read. */
  at: Version;
  /** Reads another one, on a page that is told once for all. The others say theirs by their address. */
  choose: (version: Version) => void;
  /** The same page in the version being read, when it has it. */
  hrefOf: (href: string) => string;
};
const Context = createContext<Reading | null>(null);

/** Back inside one page: its entries can be of two versions. */
const onBack = (tell: () => void) => {
  window.addEventListener("popstate", tell);
  return () => window.removeEventListener("popstate", tell);
};
/**
 * The version being read, for the header, the menus and the links of the
 * reference. The address says it, except on the pages told once for all: their
 * reader stays on the version they came from, or a look at a table would take
 * them out of it. Their entry in the history keeps it, for Back and a reload:
 * such a page opened alone is on the latest.
 */
export function ReadingProvider({ all, children }: { all: Version[]; children: React.ReactNode }) {
  const path = usePathname();
  const own = isShared(path, all) ? undefined : versionOf(path, all).base;
  // A wrong address gets a page written at build, for no address: the header says there what was written, then its own.
  const said = useSyncExternalStore(
    onBack,
    () => own ?? (history.state?.version as string | undefined),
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
        choose: (v) => {
          keepVersion(v.base);
          setLast(v.base);
        },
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
