"use client";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { usePhone } from "@/lib/phone";
import { inVersion, type Version } from "@/lib/versions";
import { menu, sheet } from "../ui/menu";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { Check, Down } from "./icons";
import { PageLink } from "./page-link";

/**
 * The version whose docs are read. A line for each one kept, which opens the
 * same page there: a fix has the docs of what it fixes, so there is one a
 * minor. Alone, the version leads to what it changed.
 */
export function Versions({ all, at, path }: { all: Version[]; at: Version; path: string }) {
  const [open, setOpen] = useState(false);
  const phone = usePhone();
  const offered = all.filter((v) => !v.early);
  if (offered.length < 2)
    return (
      <PageLink className="ver" href="/changelog" aria-label={`v${at.number}, changelog`}>
        v{at.number}
      </PageLink>
    );
  const { row, label } = { ...menu, ...(phone && sheet) };
  const line = cn(row, "hover:bg-accent");
  const close = () => setOpen(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger className="ver" aria-label={`v${at.number}, choose a version of the docs`}>
        v{at.number}
        <Down />
      </PopoverTrigger>
      <PopoverContent title="Version of the docs" className="w-48">
        <div className={phone ? "px-2 py-1" : "p-1"}>
          {offered.map((v) => (
            <PageLink
              key={v.number}
              className={line}
              href={inVersion(v, path, all)}
              aria-current={v === at ? "true" : undefined}
              onNavigate={close}
            >
              <span className={label}>v{v.number}</span>
              {!v.base && <span className={menu.hint}>Latest</span>}
              <span className={(phone ? sheet : menu).mark}>{v === at && <Check />}</span>
            </PageLink>
          ))}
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
