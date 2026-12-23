"use client";
import { Popover as P } from "@base-ui/react/popover";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { article, broughtBy, type FieldInfo, singular } from "@/lib/query";
import { type RefRow, rowLabel, schema } from "@/lib/tables";
import { menu } from "../ui/menu";
import { surface } from "../ui/popover";
import { Check, Chevron, Close, Find } from "./icons";
import { useTip } from "./tip";

const fold = (t: string) =>
  t
    .trim()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC")
    .toLowerCase();

/** The names a row answers to, as igdb-kit matches them: name, abbreviation, the parts of "Name (ABBR)". */
function texts(r: RefRow) {
  const all = [rowLabel(r), ...(typeof r.abbreviation === "string" ? r.abbreviation.split(",") : [])].map(
    fold,
  );
  const parts = all.flatMap(
    (t) =>
      /^(.+?)\s*\((.+)\)$/
        .exec(t)
        ?.slice(1)
        .map((p) => p.trim()) ?? [],
  );
  return [...all, ...parts].filter(Boolean);
}

/** Same rule as igdb-kit's named(): a full match, then up to 5 close names that contain the text. */
export function resolve(rows: RefRow[], name: string) {
  const w = fold(name);
  const hit = rows.filter((r) => texts(r).includes(w));
  if (hit.length) return { ids: hit.map((r) => r.id), suggestions: [] as string[] };
  const suggestions = rows
    .filter((r) => texts(r).some((t) => t.includes(w)))
    .slice(0, 5)
    .map(rowLabel);
  return { ids: [] as number[], suggestions };
}

export function short(r: RefRow) {
  return (typeof r.abbreviation === "string" && r.abbreviation) || rowLabel(r);
}

export function RefPicker({
  rows,
  values,
  onChange,
  noun,
  onError,
}: {
  rows: RefRow[];
  values: string[];
  onChange: (v: string[]) => void;
  noun: string;
  onError: (e: string | null) => void;
}) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<{ name: string; suggestions: string[] } | null>(null);
  const [active, setActive] = useState(0);
  const w = fold(text);
  // Names that start with the text first, then a word that does, then the rest.
  const score = (r: RefRow) => {
    const t = texts(r);
    if (t.some((x) => x.startsWith(w))) return 0;
    if (t.some((x) => x.includes(` ${w}`))) return 1;
    return 2;
  };
  const matches = rows
    .filter((r) => !values.includes(String(r.id)) && (!w || texts(r).some((t) => t.includes(w))))
    .map((r) => ({ r, n: w ? score(r) : 0 }))
    .sort((a, b) => a.n - b.n)
    .map((x) => x.r)
    .slice(0, 30);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => onError(err ? `No ${noun} named "${err.name}"` : null), [err, noun, onError]);
  const add = (id: number) => {
    onChange([...values, String(id)]);
    setText("");
    setErr(null);
  };
  const commit = () => {
    if (!text.trim()) return;
    const r = resolve(rows, text);
    if (r.ids.length) {
      onChange([...values, ...r.ids.map(String).filter((id) => !values.includes(id))]);
      setText("");
      setErr(null);
    } else setErr({ name: text.trim(), suggestions: r.suggestions });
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
        {values.map((v) => {
          const r = rows.find((x) => x.id === Number(v));
          return (
            <span className="tag" key={v} title={r ? `${rowLabel(r)}, id ${v}` : `id ${v}`}>
              {r ? short(r) : v}
              <button
                type="button"
                aria-label={`Remove ${r ? rowLabel(r) : v}`}
                onClick={() => onChange(values.filter((x) => x !== v))}
              >
                <Close />
              </button>
            </span>
          );
        })}
        <input
          value={text}
          placeholder={values.length ? "" : `Type ${article(noun)} ${noun} name`}
          aria-label={`Add ${article(noun)} ${noun}`}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          role="combobox"
          spellCheck={false}
          autoComplete="off"
          aria-expanded={open && matches.length > 0}
          aria-controls={`rp-${noun}`}
          aria-activedescendant={open && matches[active] ? `rp-${noun}-${matches[active].id}` : undefined}
          onChange={(e) => {
            setText(e.target.value);
            setErr(null);
            setOpen(true);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setOpen(true);
              setActive((a) => Math.min(a + 1, matches.length - 1));
            }
            if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(a - 1, 0));
            }
            if (e.key === "Escape") {
              setOpen(false);
            }
            if (e.key === "Enter" && open && matches[active] && !text.trim()) {
              e.preventDefault();
              add(matches[active].id);
              return;
            }
            if (
              e.key === "Enter" &&
              open &&
              matches[active] &&
              text.trim() &&
              !resolve(rows, text).ids.length
            ) {
              e.preventDefault();
              add(matches[active].id);
              return;
            }
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
            }
            if (e.key === "Backspace" && !text && values.length) onChange(values.slice(0, -1));
          }}
        />
      </div>
      {err && (
        <div className="err-line" role="alert">
          No {noun} named &quot;{err.name}&quot;.{" "}
          {err.suggestions.length ? (
            <>
              Close names:{" "}
              {err.suggestions.map((s, i) => (
                <span key={s}>
                  {i ? ", " : ""}
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      const r = resolve(rows, s);
                      if (r.ids[0] !== undefined) add(r.ids[0]);
                    }}
                  >
                    {s}
                  </button>
                </span>
              ))}
            </>
          ) : (
            "Pick one from the list."
          )}
        </div>
      )}
      {/* Base UI places the list under the field, or above it when there is
          no room; the field keeps the focus while the arrows move in it. */}
      <P.Root
        open={open && matches.length > 0 && !err}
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
              <div
                className={cn(menu.list, "min-h-0 flex-1")}
                role="listbox"
                id={`rp-${noun}`}
                aria-label={`${noun} names`}
              >
                {matches.map((r, i) => (
                  <button
                    type="button"
                    tabIndex={-1}
                    role="option"
                    aria-selected={i === active}
                    id={`rp-${noun}-${r.id}`}
                    data-active={i === active ? "" : undefined}
                    className={menu.row}
                    key={r.id}
                    onMouseEnter={() => setActive(i)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      add(r.id);
                    }}
                  >
                    <span className={menu.label} title={rowLabel(r)}>
                      {rowLabel(r)}
                    </span>
                    {typeof r.abbreviation === "string" && r.abbreviation !== rowLabel(r) ? (
                      <small className={menu.hint}>{r.abbreviation}</small>
                    ) : null}
                  </button>
                ))}
              </div>
              {/* One line per name; the id, which the code uses, shows for the
                  row under the pointer or the arrows. */}
              {matches[active] && (
                <div className="flex-none border-t border-border px-3 py-2 text-xs text-secondary-foreground">
                  {rowLabel(matches[active])}, id <span className="font-mono">{matches[active].id}</span>.
                  Enter adds it.
                </div>
              )}
            </P.Popup>
          </P.Positioner>
        </P.Portal>
      </P.Root>
    </div>
  );
}

/**
 * "Add field": the endpoint's fields, and through a linked field, the
 * fields of its table. The content of a popover (builder.tsx), which
 * places it and closes it on Escape or a click outside.
 */
export function FieldMenu({
  endpoint,
  fields,
  taken,
  onPick,
  onClose,
}: {
  endpoint: string;
  fields: FieldInfo[];
  taken: string[];
  onPick: (path: string) => void;
  /** Escape closes the menu even while a row's bubble is open. */
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const [path, setPath] = useState<{ prefix: string; endpoint: string }[]>([]);
  const [all, setAll] = useState<Record<string, FieldInfo[]> | null>(null);
  const [active, setActive] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const find = useRef<HTMLInputElement>(null);
  // The highlighted field says what it is in a bubble beside its row, so
  // the list keeps one line per field and no footer.
  const { show, el, close } = useTip("right");
  useEffect(() => {
    schema().then(setAll);
  }, []);
  const here = path.length ? path[path.length - 1] : { prefix: "", endpoint };
  const list = (path.length ? (all?.[here.endpoint] ?? []) : fields).filter(
    (f) => (f.name !== "id" || path.length) && !f.deprecated,
  );
  const w = text.toLowerCase();
  // A typo still finds its field: "relese" is in first_release_date, letter
  // by letter. Those come after the plain matches.
  const loose = (name: string) => {
    if (w.length < 4) return false;
    let at = 0;
    for (const ch of name) if (ch === w[at]) at++;
    return at === w.length;
  };
  const plain = (f: { name: string; description: string }) =>
    !w || f.name.includes(w) || f.description.toLowerCase().includes(w);
  const rows: {
    key: string;
    path: string;
    label: string;
    hint: string;
    desc: string;
    into?: string;
    many?: boolean;
  }[] = [
    ...(path.length && !w
      ? [
          {
            key: "*",
            path: `${here.prefix}*`,
            label: `${here.prefix}*`,
            hint: "whole objects",
            desc: `Every field of each ${here.endpoint} row: objects in the answer, where ${here.prefix.slice(0, -1)} alone gives ids.`,
          },
        ]
      : []),
    ...[...list.filter(plain), ...list.filter((f) => !plain(f) && loose(f.name))].map((f) => ({
      key: f.name,
      path: `${here.prefix}${f.name}`,
      label: f.name,
      hint: f.endpoint ? f.endpoint : `${f.type}${f.array ? "[]" : ""}`,
      desc: f.description,
      into: f.endpoint,
      many: f.array,
    })),
  ];
  const cur = rows[Math.min(active, rows.length - 1)];
  // With franchises.* chosen, every field of a franchise is in the answer
  // already, and franchises is an object there: picking its ids too adds
  // nothing. Its linked table still opens, for franchises.games.* (the
  // games in full).
  const covered = (r: (typeof rows)[number]) => broughtBy(taken, r.path);
  const open = (r: (typeof rows)[number]) => {
    if (!r.into) return;
    setPath([...path, { prefix: `${r.path}.`, endpoint: r.into }]);
    setText("");
    setActive(0);
    find.current?.focus();
  };
  const back = () => {
    setPath(path.slice(0, -1));
    setText("");
    setActive(0);
    find.current?.focus();
  };
  const curKey = cur?.key;
  const by = cur ? covered(cur) : null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the bubble follows the highlighted row only
  useEffect(() => {
    const row = ref.current?.querySelector(`[data-i="${active}"]`);
    row?.scrollIntoView({ block: "nearest" });
    // On a phone the bubble would sit over the list it describes.
    if (!row || !cur || matchMedia("(max-width: 760px)").matches) return close();
    show(
      { currentTarget: row },
      <>
        <span className="tip-k">
          {cur.into ? (cur.many ? `${cur.into} ids` : `${singular(cur.into)} id`) : cur.hint}
        </span>
        {cur.desc || "No description in IGDB's docs."}
        {by && (
          <span className="tip-k mt-1.5 block">
            {by.startsWith(`${cur.path}.`)
              ? `Already in the answer as ${cur.many ? "objects" : "an object"}, with ${by}. For the ${cur.many ? "ids" : "id"} alone, remove it.`
              : `Already in the answer with ${by}${cur.into ? ": open it (›) for its rows in full." : "."}`}
          </span>
        )}
        {cur.into && !by && (
          <span className="tip-k mt-1.5 block">
            {cur.many
              ? "Picked alone it returns ids, like [12, 34]."
              : "Picked alone it returns one id, like 12."}{" "}
            For the {cur.many ? cur.into : singular(cur.into)} themselves, open it (› or arrow right) and pick
            {cur.many ? " their" : " its"} fields, or {cur.label}.* for all of them.
          </span>
        )}
      </>,
    );
  }, [active, curKey, path.length, by]);
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
      onClose();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, rows.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter" && cur) {
      e.preventDefault();
      if (!by) onPick(cur.path);
      else if (cur.into) open(cur);
    } else if (
      e.key === "ArrowRight" &&
      cur?.into &&
      (e.target as HTMLInputElement).selectionStart === text.length
    ) {
      e.preventDefault();
      open(cur);
    } else if ((e.key === "ArrowLeft" || e.key === "Backspace") && !text && path.length) {
      e.preventDefault();
      back();
    }
  };
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the keys act on the list from its search field
    <div className="flex min-h-0 flex-1 flex-col" ref={ref} onKeyDown={keys}>
      {path.length > 0 && (
        <div className="flex h-9 flex-none items-center gap-1.5 border-b border-border px-2 text-xs text-secondary-foreground">
          <button
            type="button"
            className="inline-flex size-6 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent text-secondary-foreground hover:bg-secondary hover:text-foreground"
            onClick={back}
            aria-label="Back"
          >
            <Chevron back />
          </button>
          <span className="truncate font-mono">
            {endpoint}
            {path.map((p) => ` / ${p.prefix.slice(0, -1).split(".").pop()}`)}
          </span>
        </div>
      )}
      <div className={menu.find}>
        <Find />
        <input
          ref={find}
          placeholder={path.length ? `Fields of ${here.endpoint}` : `Fields of ${endpoint}`}
          aria-label="Find a field"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setActive(0);
          }}
        />
      </div>
      <div className={cn(menu.list, "min-h-0 flex-1")} role="listbox" aria-label="Fields" data-keep-tip>
        {rows.map((r, i) => {
          const has = taken.includes(r.path);
          const brought = covered(r) !== null;
          return (
            // biome-ignore lint/a11y/noStaticElementInteractions: the pointer only moves the highlight; the row's button is the control
            <div
              key={r.key}
              className="flex items-center rounded-md data-[active]:bg-accent"
              data-i={i}
              data-active={i === active ? "" : undefined}
              onMouseEnter={() => setActive(i)}
            >
              <button
                type="button"
                role="option"
                aria-selected={has || brought}
                aria-disabled={brought || undefined}
                className={cn(menu.row, "flex-1 hover:bg-transparent data-highlighted:bg-transparent")}
                tabIndex={-1}
                onClick={() => {
                  if (!brought) onPick(r.path);
                }}
              >
                {/* One anatomy for every row: the name, then a fixed column for
                    the check, then the way into a linked table. Its type or
                    table and what it holds are in the bubble beside the row. A
                    click on a chosen field takes it out again. */}
                <span className={cn(menu.label, "font-mono font-normal")}>{r.label}</span>
                <span className={cn(menu.mark, brought && "opacity-40")}>
                  {(has || brought) && <Check />}
                </span>
              </button>
              {r.into ? (
                <button
                  type="button"
                  className="mr-0.5 inline-flex size-7 flex-none cursor-pointer items-center justify-center rounded-md border-0 bg-transparent text-muted-foreground hover:text-foreground"
                  tabIndex={-1}
                  aria-label={`Fields of ${r.into}`}
                  title={`Fields of ${r.into}`}
                  onClick={() => open(r)}
                >
                  <Chevron />
                </button>
              ) : (
                <span className="mr-0.5 size-7 flex-none" aria-hidden />
              )}
            </div>
          );
        })}
        {rows.length === 0 && (
          <div className={menu.empty}>
            {all || !path.length ? `No field matches “${text}”.` : "Loading the fields"}
          </div>
        )}
      </div>
      {el}
    </div>
  );
}
