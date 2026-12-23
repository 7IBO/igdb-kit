"use client";
import Link from "next/link";
import { useState } from "react";
import type { Release, Versions } from "@/lib/releases";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { Down } from "./icons";
import { Ink } from "./snippet";

const out = (name: string, href: string) => (
  <a className="ext" href={href} target="_blank" rel="noreferrer">
    {name}
    <span className="sr"> (opens in a new tab)</span>
  </a>
);

/** A change as its changeset words it, its code in colour. */
const said = (text: string) =>
  text.split(/`([^`]+)`/).map((part, i) => (i % 2 ? <Ink key={part} code={part} /> : part));

/**
 * The version of these docs, in the bar. One set of docs exists, the latest:
 * the menu says what it is built from, what it describes ahead of npm, and
 * opens the notes of the releases before it.
 */
export function VersionMenu({ current, next, earlier }: Versions) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const row = (r: Release) => (
    <Link key={r.version} className="ver-row" href={`/changelog#v${r.version}`} onClick={close}>
      <span className="mono">{r.version}</span>
      <span>{r.kind}</span>
      <span>{r.date}</span>
    </Link>
  );
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger className="ver" aria-label={`Version ${current.version}: releases`}>
        {current.version}
        <Down />
      </PopoverTrigger>
      <PopoverContent title="Versions" className="w-80">
        <div className="ver-pop">
          <h3>These docs</h3>
          {row(current)}
          {next && (
            <>
              <h3>Next, not on npm yet</h3>
              <div className="ver-next">
                <span className="mono">{next.version}</span>
                <ul>
                  {next.changes.map((c) => (
                    <li key={c}>{said(c)}</li>
                  ))}
                </ul>
              </div>
            </>
          )}
          <h3>Earlier releases</h3>
          {earlier.map(row)}
          <p className="ver-all">
            <Link href="/changelog" onClick={close}>
              All releases
            </Link>
            {out("npm", "https://www.npmjs.com/package/igdb-kit")}
            {out("GitHub", "https://github.com/7IBO/igdb-kit")}
          </p>
        </div>
      </PopoverContent>
    </Popover>
  );
}
