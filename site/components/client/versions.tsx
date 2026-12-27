"use client";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { usePhone } from "@/lib/phone";
import { nameOf, sameIn, type Version } from "@/lib/versions";
import { menu, sheet } from "../ui/menu";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { Check, Down } from "./icons";
import { PageLink } from "./page-link";
import { useReading } from "./reading";

/**
 * The version whose docs are read. A line for each one kept, which opens the
 * same part of the same page there: a fix has the docs of what it fixes, so
 * there is one a minor. Alone, the version leads to what it changed.
 */
export function Versions({ path }: { path: string }) {
  const { all, at, choose } = useReading();
  const [open, setOpen] = useState(false);
  // What the browser alone knows, read as the menu opens: the part being read, and that no page is there.
  const [now, setNow] = useState({ part: "", lost: false });
  const turn = (on: boolean) => {
    if (on) setNow({ part: location.hash, lost: document.querySelector(".lost") !== null });
    setOpen(on);
  };
  const phone = usePhone();
  const offered = all.filter((v) => !v.early);
  // Amber on an earlier one: opened at a part, a page has its note out of sight.
  const name = { className: "ver", "data-older": at.base ? "" : undefined };
  if (offered.length < 2)
    return (
      <PageLink {...name} href="/changelog" aria-label={`${nameOf(at)}, changelog`}>
        {nameOf(at)}
      </PageLink>
    );
  const { row, label } = { ...menu, ...(phone && sheet) };
  // The page keeps 72 px clear at its top, and the first line is at 54: the focus it takes moved the page.
  const line = cn(
    row,
    "-scroll-mt-5 hover:bg-accent focus-visible:outline-solid focus-visible:-outline-offset-2",
  );
  const close = () => setOpen(false);
  const read = (v: Version) => {
    choose(v);
    close();
  };
  return (
    <Popover open={open} onOpenChange={turn}>
      <PopoverTrigger {...name} aria-label={`${nameOf(at)}, choose a version of the docs`}>
        {nameOf(at)}
        <Down />
      </PopoverTrigger>
      <PopoverContent title="Version of the docs" className="w-48">
        <div className={phone ? "px-2 py-1" : "p-1"}>
          {offered.map((v) => {
            const same = now.lost ? undefined : v === at ? path : sameIn(v, path, all);
            return (
              <PageLink
                key={v.minor}
                className={line}
                href={same ? same + now.part : v.base || "/"}
                aria-current={v === at ? "true" : undefined}
                onClick={(e) => {
                  if (same !== path || e.metaKey || e.ctrlKey || e.shiftKey) return;
                  // The page is the one open: it stays where it is.
                  e.preventDefault();
                  read(v);
                }}
                onNavigate={() => read(v)}
              >
                <span className={label}>v{v.minor}</span>
                {!v.base && <span className={menu.hint}>Latest</span>}
                <span className={(phone ? sheet : menu).mark}>{v === at && <Check />}</span>
              </PageLink>
            );
          })}
        </div>
        <div className={cn("border-t border-border", phone ? "px-2 py-1" : "p-1")}>
          <PageLink className={line} href="/changelog" onNavigate={close}>
            Changelog
          </PageLink>
        </div>
      </PopoverContent>
    </Popover>
  );
}
