"use client";
import { Drawer as D } from "@base-ui/react/drawer";
import { Popover as P } from "@base-ui/react/popover";
import { Fragment, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { usePhone } from "@/lib/phone";
import { article } from "@/lib/singular";
import { menu, sheet } from "../ui/menu";
import { SheetContent, surface } from "../ui/popover";
import { Clear } from "./clear";
import { saidBy } from "./error-line";
import { Check, Close, Find, Plus } from "./icons";

type Token = { value: string; label: string; title?: string };
type Choice = {
  value: string;
  label: string;
  hint?: string;
  on?: boolean;
  /** The heading it stands under: a name can stand under two, "Most used" and its place from A to Z. */
  group?: string;
};

const Head = ({ of, after }: { of: Choice; after?: Choice }) =>
  of.group && of.group !== after?.group ? (
    <div className={menu.head} role="presentation">
      {of.group}
    </div>
  ) : null;

/**
 * A field that holds several names, each a tag, chosen in a list that
 * follows what is typed. Beside the field on a wide screen; on a phone the
 * list and its find box fill a sheet, where names are ticked one after the
 * other: under a 32 px field, the keyboard left it no room.
 */
export function TokenField({
  id,
  noun,
  tags,
  text,
  onText,
  choices,
  onAdd,
  onRemove,
  onEnter,
  empty,
  foot,
  error,
}: {
  id: string;
  /** What a tag is: "platform". */
  noun: string;
  tags: Token[];
  text: string;
  onText: (t: string) => void;
  /** What the list proposes for the text, the chosen ones included. */
  choices: Choice[];
  onAdd: (value: string) => void;
  onRemove: (value: string) => void;
  /** Enter on a text the list was not used for; true when it was taken. */
  onEnter: () => boolean;
  /** Said when the list has nothing: what to type, or that nothing matches. */
  empty: string | null;
  /** Said of the highlighted row, under the list. */
  foot?: (c: Choice) => React.ReactNode;
  /** The id of the line under the field that says what is wrong with it. */
  error?: string;
}) {
  const phone = usePhone();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const label = `Add ${article(noun)} ${noun}`;
  const removable = tags.map((t) => (
    <span className="tag" key={t.value} title={t.title}>
      {t.label}
      <button type="button" aria-label={`Remove ${t.label}`} onClick={() => onRemove(t.value)}>
        <Close />
      </button>
    </span>
  ));

  if (phone)
    return (
      <div className="anchor">
        <D.Root
          open={open}
          onOpenChange={(o) => {
            setOpen(o);
            if (!o) onText("");
          }}
        >
          <div className="val">
            {removable}
            <D.Trigger className="val-add" aria-label={label} {...saidBy(error)}>
              {tags.length ? <Plus /> : `Choose ${article(noun)} ${noun}`}
            </D.Trigger>
          </div>
          <SheetContent title={`Choose ${article(noun)} ${noun}`} done="Done" tall>
            <div className={sheet.find}>
              <Find />
              <input
                type="search"
                enterKeyHint="done"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                value={text}
                placeholder={`Find ${article(noun)} ${noun}`}
                aria-label={`Find ${article(noun)} ${noun}`}
                onChange={(e) => onText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== "Enter") return;
                  e.preventDefault();
                  onEnter();
                }}
              />
              <Clear of={text} onClear={() => onText("")} />
            </div>
            <div className={sheet.list} role="listbox" aria-multiselectable aria-label={`${noun} names`}>
              {choices.map((c, i) => (
                <Fragment key={`${c.group}/${c.value}`}>
                  <Head of={c} after={choices[i - 1]} />
                  <button
                    type="button"
                    role="option"
                    aria-selected={Boolean(c.on)}
                    className={sheet.row}
                    onClick={() => (c.on ? onRemove(c.value) : onAdd(c.value))}
                  >
                    <span className={sheet.text}>
                      <span className="wrap-break-word">{c.label}</span>
                      {c.hint && <span className={sheet.desc}>{c.hint}</span>}
                    </span>
                    <span className={sheet.mark}>{c.on && <Check />}</span>
                  </button>
                </Fragment>
              ))}
              {choices.length === 0 && empty && <div className={sheet.empty}>{empty}</div>}
            </div>
          </SheetContent>
        </D.Root>
      </div>
    );

  const rows = choices.filter((c) => !c.on);
  const cur = rows[active];
  const add = (c: Choice) => {
    onAdd(c.value);
    setActive(0);
  };
  /** The arrows' row, brought into the list's view: the pointer's is there already. */
  const move = (to: number) => {
    const at = Math.max(0, Math.min(to, rows.length - 1));
    setActive(at);
    document.getElementById(`${id}-${at}`)?.scrollIntoView({ block: "nearest" });
  };
  return (
    <div className="anchor">
      {/* biome-ignore lint/a11y/noStaticElementInteractions: the input inside is the control */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: a click beside the tags reaches the input, which the keyboard reaches by Tab */}
      <div
        className="val"
        ref={box}
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.querySelector("input")?.focus();
        }}
      >
        {removable}
        <input
          value={text}
          placeholder={tags.length ? "" : `Type ${article(noun)} ${noun} name`}
          aria-label={label}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          role="combobox"
          spellCheck={false}
          autoComplete="off"
          aria-expanded={open && rows.length > 0}
          aria-controls={id}
          aria-activedescendant={open && cur ? `${id}-${active}` : undefined}
          {...saidBy(error)}
          onChange={(e) => {
            onText(e.target.value);
            setOpen(true);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setOpen(true);
              move(active + 1);
            }
            if (e.key === "ArrowUp") {
              e.preventDefault();
              move(active - 1);
            }
            if (e.key === "Escape") setOpen(false);
            if (e.key === "Enter") {
              e.preventDefault();
              // A name typed whole is taken as it is; else the highlighted one.
              if (text.trim() && (active === 0 || !open) && onEnter()) return;
              if (open && cur) add(cur);
            }
            if (e.key === "Backspace" && !text && tags.length) onRemove(tags[tags.length - 1]!.value);
          }}
        />
      </div>
      {/* Base UI places the list under the field, or above it when there is
          no room; the field keeps the focus while the arrows move in it. A
          name refused leaves the room to the line that says so. */}
      <P.Root
        open={open && !(error && text.trim()) && (rows.length > 0 || Boolean(empty && text.trim()))}
        onOpenChange={(o, d) => !o && d.reason === "escape-key" && setOpen(false)}
      >
        <P.Portal>
          <P.Positioner
            anchor={box}
            side="bottom"
            align="start"
            sideOffset={6}
            collisionPadding={{ top: 64, right: 8, bottom: 8, left: 8 }}
            className="z-50"
          >
            <P.Popup
              initialFocus={false}
              finalFocus={false}
              className={cn(
                surface,
                "flex max-h-[min(360px,var(--available-height))] w-[max(var(--anchor-width),260px)] max-w-[calc(100vw-16px)] flex-col overflow-hidden",
              )}
            >
              {rows.length === 0 && <div className={menu.empty}>{empty}</div>}
              {rows.length > 0 && (
                <div
                  className={cn(menu.list, "min-h-0 flex-1")}
                  role="listbox"
                  id={id}
                  aria-label={`${noun} names`}
                >
                  {rows.map((c, i) => (
                    <Fragment key={`${c.group}/${c.value}`}>
                      <Head of={c} after={rows[i - 1]} />
                      <button
                        type="button"
                        tabIndex={-1}
                        role="option"
                        aria-selected={i === active}
                        id={`${id}-${i}`}
                        data-active={i === active ? "" : undefined}
                        className={menu.row}
                        onMouseEnter={() => setActive(i)}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          add(c);
                        }}
                      >
                        <span className={menu.label} title={c.label}>
                          {c.label}
                        </span>
                        {c.hint && <small className={menu.hint}>{c.hint}</small>}
                      </button>
                    </Fragment>
                  ))}
                </div>
              )}
              {cur && foot && (
                <div className="flex-none border-t border-border px-3 py-2 text-xs text-secondary-foreground">
                  {foot(cur)}
                </div>
              )}
            </P.Popup>
          </P.Positioner>
        </P.Portal>
      </P.Root>
    </div>
  );
}
