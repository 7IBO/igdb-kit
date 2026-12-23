"use client";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { linksOf, mainField, type Schema, starSize } from "@/lib/links";
import { broughtBy, type FieldInfo, KIT_FILTERS, singular } from "@/lib/query";
import { schema } from "@/lib/tables";
import { menu } from "../ui/menu";
import { Check, Chevron, Find } from "./icons";
import { useQ } from "./store";
import { useTip } from "./tip";

type Row = {
  key: string;
  /** What the row picks. */
  path: string;
  label: string;
  /** The end of the path, in grey: "platforms" picks platforms.name. */
  rest?: string;
  type: string;
  desc: string;
  /** Said under the description: what picking it gives, or why it is not needed. */
  more?: string;
  /** The linked table it opens. */
  into?: { prefix: string; endpoint: string };
};

const ids = (f: { endpoint?: string; array: boolean }) =>
  f.array ? `${f.endpoint} ids` : `${singular(f.endpoint ?? "")} id`;

/**
 * The fields of a table and, through its links, of every table it reaches:
 * for select, for a condition, and on an id of the answer. The content of a
 * popover, which places it and closes it on Escape or a click outside.
 *
 * In select a link offers the field that names its row first, then the
 * whole object, then the ids alone: one shape per link, side by side.
 */
export function FieldMenu({
  mode = "select",
  endpoint,
  fields,
  taken,
  start = "",
  note,
  onPick,
  onClose,
}: {
  mode?: "select" | "where";
  endpoint: string;
  fields: FieldInfo[];
  /** The paths chosen already, checked in the list. */
  taken: string[];
  /** Opens on the table of this link: "cover.image_type". */
  start?: string;
  /** What the id it was opened from stands for. */
  note?: React.ReactNode;
  onPick: (path: string) => void;
  /** Escape closes the menu even while a row's bubble is open. */
  onClose: () => void;
}) {
  const { refs } = useQ();
  const [text, setText] = useState("");
  const [all, setAll] = useState<Schema | null>(null);
  // Null until the reader moves: then it is the table `start` names.
  const [moved, setMoved] = useState<{ prefix: string; endpoint: string }[] | null>(null);
  const [active, setActive] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const find = useRef<HTMLInputElement>(null);
  // The highlighted field says what it is in a bubble beside its row, so
  // the list keeps one line per field and no footer.
  const { show, el, close } = useTip("right");
  useEffect(() => {
    schema().then(setAll);
  }, []);
  const path = moved ?? (all && start ? linksOf(all, endpoint, start) : []);
  const waiting = !all && (path.length > 0 || Boolean(start));
  const here = path.at(-1) ?? { prefix: "", endpoint };
  const inside = path.length > 0;
  const link = here.prefix.slice(0, -1);
  const select = mode === "select";
  const list = (inside ? (all?.[here.endpoint] ?? []) : fields).filter(
    // The id of a linked row is the link itself, offered above its fields.
    (f) => (f.name !== "id" || (!inside && !select)) && !f.deprecated,
  );
  const w = text.trim().toLowerCase();
  // A typo still finds its field: "relese" is in first_release_date, letter
  // by letter. Those come after the plain matches.
  const loose = (name: string) => {
    if (w.length < 4) return false;
    let at = 0;
    for (const ch of name) if (ch === w[at]) at++;
    return at === w.length;
  };
  // A name that starts with the text, then one that holds it, then a description that does.
  const rank = (f: { name: string; description: string }) => {
    const n = f.name.toLowerCase();
    if (n === w) return 0;
    if (n.startsWith(w)) return 1;
    if (n.includes(w)) return 2;
    if (f.description.toLowerCase().includes(w)) return 3;
    return loose(n) ? 4 : 5;
  };

  const rowOf = (f: FieldInfo): Row => {
    const own = `${here.prefix}${f.name}`;
    const base = { key: f.name, label: f.name, desc: f.description };
    if (f.type === "kit") return { ...base, path: own, label: `${f.name}()`, type: "igdb-kit filter" };
    if (!f.endpoint) return { ...base, path: own, type: `${f.type}${f.array ? "[]" : ""}` };
    const into = { prefix: `${own}.`, endpoint: f.endpoint };
    if (!select) return { ...base, path: own, type: ids(f), into };
    const main = mainField(f.endpoint);
    return {
      ...base,
      path: `${own}.${main}`,
      rest: `.${main}`,
      type: f.endpoint,
      into,
      more: `Picks ${own}.${main}. Open it (›) for its other fields, or its ${f.array ? "ids" : "id"} alone.`,
    };
  };
  // At the top of a linked table: what is wanted of it as a whole.
  const wholes = (): Row[] => {
    if (!inside) return [];
    const f = (path.length > 1 ? all?.[path.at(-2)?.endpoint ?? ""] : fields)?.find(
      (x) => x.name === link.split(".").pop(),
    );
    const many = f?.array ?? false;
    if (!select)
      return [
        {
          key: "=link",
          path: link,
          label: link.split(".").pop() ?? link,
          rest: " itself",
          type: ids(f ?? { endpoint: here.endpoint, array: false }),
          desc: "Whether it is set, or the ids it holds.",
        },
      ];
    const size = all ? starSize(all, here.endpoint) : { fields: 0, ids: 0 };
    return [
      {
        key: "*",
        path: `${here.prefix}*`,
        label: "*",
        rest: " every field",
        type: many ? "whole objects" : "the whole object",
        desc: `The ${size.fields} fields of ${here.endpoint}${size.ids ? `. ${size.ids} of them link to other tables and stay ids` : ""}.`,
      },
      {
        key: "=ids",
        path: link,
        label: many ? "ids" : "id",
        rest: " alone",
        type: many ? "number[]" : "number",
        desc: many
          ? "The ids, like [12, 34], with no object around them."
          : "The id, like 12, with no object.",
        more: taken.some((t) => t.startsWith(here.prefix))
          ? "Takes the place of the fields chosen here."
          : "",
      },
    ];
  };
  const main = inside && select ? mainField(here.endpoint) : "";
  const kit = !inside && !select ? (KIT_FILTERS[endpoint] ?? []) : [];
  const found = [...kit, ...list]
    .map((f, i) => ({ f, i, n: w ? rank(f) : f.name === main.split(".")[0] ? 0 : 1 }))
    .filter((x) => !w || x.n < 5)
    .sort((a, b) => a.n - b.n || a.i - b.i)
    .map((x) => rowOf(x.f));
  const rows: Row[] =
    waiting || w
      ? waiting
        ? []
        : found
      : main && main !== "*"
        ? [...found.slice(0, 1), ...wholes(), ...found.slice(1)]
        : [...wholes(), ...found];
  const cur = rows[Math.min(active, rows.length - 1)];

  /** Chosen, brought by another choice, or a link with something chosen inside. */
  const state = (r: Row) => {
    if (taken.includes(r.path)) return "on";
    if (!select) return "off";
    if (r.key !== "=ids" && broughtBy(taken, r.path)) return "brought";
    if (r.into && taken.some((t) => `${t}.` === r.into?.prefix || t.startsWith(r.into?.prefix ?? "")))
      return "part";
    return "off";
  };
  const by = cur && select && state(cur) === "brought" ? broughtBy(taken, cur.path) : null;
  const move = (to: { prefix: string; endpoint: string }[]) => {
    setMoved(to);
    setText("");
    setActive(0);
    find.current?.focus();
  };
  const open = (r: Row) => r.into && move([...path, r.into]);
  const back = () => move(path.slice(0, -1));
  const pick = (r: Row) => {
    // A table with neither names nor constants is no value to choose: a
    // condition is on one of its fields.
    const named = r.into && (refs?.[r.into.endpoint] || list.find((f) => f.name === r.key)?.named);
    const bare = r.into && !select && !named;
    if (bare || state(r) === "brought") open(r);
    else onPick(r.path);
  };

  const curKey = cur?.key;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the bubble follows the highlighted row only
  useEffect(() => {
    const row = ref.current?.querySelector(`[data-i="${active}"]`);
    row?.scrollIntoView({ block: "nearest" });
    // On a phone the bubble would sit over the list it describes.
    if (!row || !cur || matchMedia("(max-width: 760px)").matches) return close();
    const more = by
      ? `Already in the answer with ${by}${cur.into ? ": open it (›) for its rows in full." : "."}`
      : cur.more;
    show(
      { currentTarget: row },
      <>
        <span className="tip-k">{cur.type}</span>
        {cur.desc || "No description in IGDB's docs."}
        {more && <span className="tip-k mt-1.5 block">{more}</span>}
      </>,
    );
  }, [active, curKey, here.prefix, by, rows.length]);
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
      pick(cur);
    } else if (
      e.key === "ArrowRight" &&
      cur?.into &&
      (e.target as HTMLInputElement).selectionStart === text.length
    ) {
      e.preventDefault();
      open(cur);
    } else if ((e.key === "ArrowLeft" || e.key === "Backspace") && !text && inside) {
      e.preventDefault();
      back();
    }
  };
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the keys act on the list from its search field
    <div className="flex min-h-0 flex-1 flex-col" ref={ref} onKeyDown={keys}>
      {note && (
        <div className="flex-none border-b border-border px-3 py-2 text-xs text-secondary-foreground">
          {note}
        </div>
      )}
      {inside && (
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
          placeholder={`Fields of ${here.endpoint}`}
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
          const at = state(r);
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
                aria-selected={at === "on" || at === "brought"}
                aria-label={`${r.label}${r.rest ?? ""}`}
                className={cn(menu.row, "flex-1 hover:bg-transparent data-highlighted:bg-transparent")}
                tabIndex={-1}
                onClick={() => pick(r)}
              >
                {/* One anatomy for every row: the name, then a fixed column for
                    the check, then the way into a linked table. Its type or
                    table and what it holds are in the bubble beside the row. A
                    click on a chosen field takes it out again. */}
                <span className={cn(menu.label, "font-mono font-normal")}>
                  {r.label}
                  {r.rest && (
                    <span
                      className={cn("text-muted-foreground", r.rest.startsWith(" ") && "font-sans text-xs")}
                    >
                      {r.rest}
                    </span>
                  )}
                </span>
                <span className={cn(menu.mark, at !== "on" && "opacity-40")}>
                  {at !== "off" && <Check />}
                </span>
              </button>
              {r.into ? (
                <button
                  type="button"
                  className="mr-0.5 inline-flex size-7 flex-none cursor-pointer items-center justify-center rounded-md border-0 bg-transparent text-muted-foreground hover:text-foreground"
                  tabIndex={-1}
                  aria-label={`Fields of ${r.label}`}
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
          <div className={menu.empty}>{waiting ? "Loading the fields" : `No field matches “${text}”.`}</div>
        )}
      </div>
      {el}
    </div>
  );
}
