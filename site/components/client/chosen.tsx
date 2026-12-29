"use client";
import { useRef, useState } from "react";
import { told } from "@/lib/advice";
import { typeHint } from "@/lib/query";
import { asksAll, choose, pills } from "@/lib/select";
import { Breaks } from "../breaks";
import { fieldMenu } from "../ui/menu";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { FieldMenu } from "./field-menu";
import { Check, Close, Plus } from "./icons";
import { useQ } from "./store";
import type { Hov } from "./tip";

/** A bubble on hover and focus only, for a button whose click does something else. */
const tipOf = ({ onClick: _click, tabIndex: _tab, ...rest }: ReturnType<Hov>) => rest;

/** Fields often asked together, in or out in one click: the others chosen stay. */
const SHORTCUTS: Record<string, [string, string[]][]> = {
  games: [
    [
      "Display fields",
      ["name", "cover.image_id", "first_release_date", "platforms.abbreviation", "total_rating"],
    ],
    ["Localized names", ["game_localizations.name", "game_localizations.region"]],
    ["Family", ["parent_game", "version_parent", "dlcs", "expansions", "remakes", "remasters"]],
  ],
};

/** What the pill of an igdb-kit list holds: its fields, those of the link by their name under it. */
function Listed({ gives, paths, link }: { gives: string; paths: readonly string[]; link: string }) {
  const names = paths.map((p) => (p.startsWith(`${link}.`) ? p.slice(link.length + 1) : p));
  return (
    <>
      {gives.replace(/^./, (c) => c.toUpperCase())}
      <span className="mono mt-1.5 block">{names.join(", ")}</span>
      <span className="tip-k mt-1.5 block">Click to choose other fields of {link}.</span>
    </>
  );
}

/** The fields a query selects, each with its bubble and its way out, and the menu that adds others. */
export function Chosen({ hov }: { hov: Hov }) {
  const { s, set, fields, field } = useQ();
  // The field menu, open on the table's own fields ("") or on a chip's table.
  const [menu, setMenu] = useState<string | null>(null);
  const shortcuts = SHORTCUTS[s.endpoint] ?? [];
  // Each picked field says what it is on hover, as in the field menu.
  const about = (p: string) => {
    const link = p.endsWith(".*") ? field(p.slice(0, -2)) : undefined;
    const f = field(p);
    return (
      <>
        {link ? (
          `Every field of ${link.endpoint}.`
        ) : f ? (
          <>
            <span className="tip-k">{typeHint(f)}</span>
            {told(f.description, f.advice) || "No description in IGDB's docs."}
          </>
        ) : (
          p
        )}
        {/* The table a chip can change its choice in. */}
        {linkOf(p) && (
          <span className="tip-k mt-1.5 block">Click to choose other fields of {linkOf(p)}.</span>
        )}
      </>
    );
  };
  /** The link a chip is about: cover of cover.image_id, platforms of platforms. */
  const linkOf = (p: string) =>
    field(p)?.endpoint ? p : p.includes(".") ? p.slice(0, p.lastIndexOf(".")) : "";
  const chips = useRef<HTMLDivElement>(null);
  return (
    <div className="qf-c">
      <div className="chips anchor" ref={chips}>
        <span className="chip locked" title="Always returned">
          id
        </span>
        {pills(s).map(({ label, paths, gives }) => {
          const [p = ""] = paths;
          // The link a list reads: involved_companies of companyFields().
          const link = gives ? p.slice(0, p.indexOf(".")) : linkOf(p);
          const tip = hov(gives ? <Listed gives={gives} paths={paths} link={link} /> : about(p));
          return (
            <span className="chip" key={label}>
              {link ? (
                <button
                  type="button"
                  className="chip-name"
                  aria-label={`${label}: choose other fields of ${link}`}
                  {...tipOf(tip)}
                  onClick={() => setMenu(link)}
                >
                  <Breaks>{label}</Breaks>
                </button>
              ) : (
                <span className="chip-name" {...tip}>
                  <Breaks>{label}</Breaks>
                </span>
              )}
              <button
                type="button"
                aria-label={`Remove ${label}`}
                onClick={(e) => {
                  // The focus goes to the next chip's ×, or to "+ Field",
                  // rather than back to the top of the page.
                  const box = e.currentTarget.closest(".chips");
                  const all = [
                    ...(box?.querySelectorAll<HTMLElement>(".chip button:not(.chip-name), .add") ?? []),
                  ];
                  const next = all[all.indexOf(e.currentTarget) + 1];
                  set((q) => ({ ...q, select: q.select.filter((x) => !paths.includes(x)) }));
                  setTimeout(() => next?.focus(), 0);
                }}
              >
                <Close />
              </button>
            </span>
          );
        })}
        <Popover open={menu !== null} onOpenChange={(o) => setMenu(o ? "" : null)}>
          <PopoverTrigger className="add">
            <Plus /> Field
          </PopoverTrigger>
          {/* Placed on the box: "+ Field" and the chips move as fields
              come and go, and the menu stays still. */}
          <PopoverContent
            anchor={chips}
            title={menu ? `Fields of ${menu.split(".").pop()}` : "Add a field"}
            done="Done"
            tall
            className={fieldMenu}
          >
            {menu !== null && (
              <FieldMenu
                key={menu}
                start={menu}
                endpoint={s.endpoint}
                fields={fields}
                taken={s.select}
                onClose={() => setMenu(null)}
                // A chosen field picked again comes out: the menu toggles, as its checks say.
                onPick={(p) => set((q) => ({ ...q, select: choose(q.select, p) }))}
              />
            )}
          </PopoverContent>
        </Popover>
      </div>
      {shortcuts.length > 0 && (
        <div className="shortcuts">
          {shortcuts.map(([l, list]) => {
            const all = asksAll(s.select, list);
            return (
              <button
                key={l}
                type="button"
                className="btn ghost sm"
                aria-pressed={all}
                {...tipOf(hov(<span className="mono">{list.join(", ")}</span>))}
                onClick={() => set((q) => ({ ...q, select: choose(q.select, list) }))}
              >
                {all ? <Check /> : <Plus />} {l}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
