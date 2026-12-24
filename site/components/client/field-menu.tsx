"use client";
import { Fragment, useEffect, useRef, useState } from "react";
import { counts, RARE, share, told } from "@/lib/advice";
import { cn } from "@/lib/cn";
import { gameGroups } from "@/lib/groups";
import { linksOf, mainField, type Schema, starSize } from "@/lib/links";
import { KIT_FILTERS } from "@/lib/ops";
import { usePhone } from "@/lib/phone";
import type { FieldInfo } from "@/lib/query";
import { broughtBy } from "@/lib/select";
import { setOf } from "@/lib/sets";
import { singular } from "@/lib/singular";
import { schema } from "@/lib/tables";
import { Breaks } from "../breaks";
import { menu, sheet } from "../ui/menu";
import { Clear } from "./clear";
import { Check, Chevron, Find } from "./icons";
import { PointsHere } from "./points-here";
import { useQ } from "./store";
import { useTip } from "./tip";

type Row = {
  key: string;
  /** What the row picks: a field, or the fields of igdb-kit's list for a link. */
  path: string;
  all?: readonly string[];
  label: string;
  /** The end of the path, in grey: "platforms" picks platforms.name. */
  rest?: string;
  type: string;
  desc: string;
  /** Said under the description: what picking it gives, or why it is not needed. */
  more?: string;
  /** The linked table it opens. */
  into?: { prefix: string; endpoint: string };
  /** What its counts say before it is chosen: "On 0.3% of games." */
  counts?: string | null;
  /** The part of the rows that hold it, when it is small. */
  rare?: string;
  /** The heading it stands under. */
  group?: string;
};

const GROUP = new Map(
  gameGroups.flatMap(([label, names], g) => names.map((n, i) => [n, { label, at: g * 100 + i }])),
);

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
  onPick: (choice: string | readonly string[]) => void;
  /** Escape closes the menu even while a row's bubble is open. */
  onClose: () => void;
}) {
  const { refs, pointing } = useQ();
  const phone = usePhone();
  const [text, setText] = useState("");
  const [all, setAll] = useState<Schema | null>(null);
  const [lost, setLost] = useState(false);
  // Null until the reader moves: then it is the table `start` names.
  const [moved, setMoved] = useState<{ prefix: string; endpoint: string }[] | null>(null);
  const [active, setActive] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const find = useRef<HTMLInputElement>(null);
  // The highlighted field says what it is in a bubble beside its row, so
  // the list keeps one line per field and no footer.
  const { show, el, close } = useTip("row");
  const load = () => {
    setLost(false);
    schema().then((x) => (x ? setAll(x) : setLost(true)));
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, as the menu opens
  useEffect(load, []);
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

  // The list for the link the menu is in, or for one of the fields.
  const before = path.at(-2) ?? { prefix: "", endpoint };
  const via = `${before.endpoint}.${link.slice(before.prefix.length)}`;
  const set =
    select && inside ? setOf(before.endpoint, link.slice(before.prefix.length), before.prefix) : undefined;
  const grouped = here.endpoint === "games" && !w;
  const rowOf = (f: FieldInfo): Row => {
    const own = `${here.prefix}${f.name}`;
    const rare = f.filled && f.filled[0] / f.filled[1] < RARE ? share(...f.filled) : undefined;
    const base = {
      key: f.name,
      label: f.name,
      desc: told(f.description, f.advice),
      counts: counts(f, here.endpoint),
      rare: f.empty ? "never filled" : rare && `${rare} of ${here.endpoint.replace(/_/g, " ")}`,
      group: grouped ? (GROUP.get(f.name)?.label ?? "Common fields") : undefined,
    };
    if (f.type === "kit")
      return {
        ...base,
        path: own,
        label: `${f.name}()`,
        type: "igdb-kit filter",
        group: grouped ? "igdb-kit's filters" : undefined,
      };
    if (!f.endpoint) return { ...base, path: own, type: `${f.type}${f.array ? "[]" : ""}` };
    const into = { prefix: `${own}.`, endpoint: f.endpoint };
    if (!select) return { ...base, path: own, type: ids(f), into };
    const list = setOf(here.endpoint, f.name, here.prefix);
    // Through a table of its own, one field says little: eighteen languages,
    // and no word of which are spoken. The list says what each row is.
    if (list)
      return {
        ...base,
        path: own,
        all: list.paths,
        rest: ` ${list.paths.length} fields`,
        desc: told(
          list.gives.replace(/^./, (c) => c.toUpperCase()),
          f.advice,
        ),
        type: f.endpoint,
        into,
        more: list.call
          ? `${list.reader} ${list.reads}`
          : list.paths.map((p) => p.slice(own.length + 1)).join(", "),
      };
    const main = mainField(f.endpoint, `${here.endpoint}.${f.name}`);
    return {
      ...base,
      path: `${own}.${main}`,
      rest: `.${main}`,
      type: f.endpoint,
      into,
      more: "› opens its other fields",
    };
  };
  // At the top of a linked table: what is wanted of it as a whole.
  const wholes = (): Row[] => {
    const size = starSize(inside ? all?.[here.endpoint] : fields);
    const every = {
      key: "*",
      path: `${here.prefix}*`,
      label: "*",
      rest: " every field",
      desc: `${size.fields} fields${size.ids ? `, ${size.ids} of them as ids` : ""}`,
    };
    // The whole row of the page's own table, as inside a link.
    if (!inside)
      return select ? [{ ...every, type: `the whole ${singular(endpoint).replace(/_/g, " ")}` }] : [];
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
          desc: "Set or empty, or by id",
        },
      ];
    return [
      ...(set
        ? [
            {
              key: "=set",
              path: link,
              all: set.paths,
              label: set.call ?? set.paths.map((p) => p.slice(here.prefix.length)).join(", "),
              type: set.call ? "igdb-kit's list" : `${set.paths.length} fields`,
              desc: set.gives.replace(/^./, (c) => c.toUpperCase()),
              more: set.reader ? `${set.reader} ${set.reads}` : "",
            },
          ]
        : []),
      { ...every, type: many ? "whole objects" : "the whole object" },
      {
        key: "=ids",
        path: link,
        label: many ? "ids" : "id",
        rest: " alone",
        type: many ? "number[]" : "number",
        desc: many ? "[12, 34], with no object around" : "12, with no object around",
        more: taken.some((t) => t.startsWith(here.prefix)) ? "Replaces the fields chosen here" : "",
      },
    ];
  };
  const main = inside && select ? mainField(here.endpoint, via) : "";
  const kit = !inside && !select ? (KIT_FILTERS[endpoint] ?? []) : [];
  // The id first in a condition, where it is what is asked most, and the
  // field that names the row; then the order of the table (lib/order).
  const named = mainField(here.endpoint, inside ? via : "").split(".")[0];
  const place = (f: FieldInfo, i: number) => {
    if (kit.includes(f)) return i - 100;
    if (grouped) return GROUP.get(f.name)?.at ?? 10_000 + i;
    return f.name === "id" ? 0 : f.name === named ? 1 : 2 + i;
  };
  const found = [...kit, ...list]
    // Typed "franchise", the field everyone wants is franchises: the one it
    // advises against comes after it.
    .map((f, i) => ({
      f,
      i: place(f, i),
      n: w ? rank(f) + (f.use && rank(f) < 5 ? 1.5 : 0) : inside && f.name === named ? 0 : 1,
    }))
    .filter((x) => !w || rank(x.f) < 5)
    .sort((a, b) => a.n - b.n || a.i - b.i)
    .map((x) => rowOf(x.f));
  const rows: Row[] =
    waiting || w
      ? waiting
        ? []
        : found
      : main && !set
        ? [...found.slice(0, 1), ...wholes(), ...found.slice(1)]
        : [...wholes(), ...found];
  const cur = rows[Math.min(active, rows.length - 1)];

  /** Chosen, brought by another choice, or a link with something chosen inside. */
  const state = (r: Row) => {
    if (r.all?.every((p) => taken.includes(p))) return "on";
    if (!r.all && taken.includes(r.path)) return "on";
    if (r.key === "=set") return "off";
    if (!select) return "off";
    if (!r.all && r.key !== "=ids" && broughtBy(taken, r.path)) return "brought";
    if (r.into && taken.some((t) => `${t}.` === r.into?.prefix || t.startsWith(r.into?.prefix ?? "")))
      return "part";
    return "off";
  };
  const by = cur && select && state(cur) === "brought" ? broughtBy(taken, cur.path) : null;
  const move = (to: { prefix: string; endpoint: string }[]) => {
    setMoved(to);
    setText("");
    setActive(0);
    // On a phone the focus opens the keyboard, over the fields just asked for.
    if (!phone) find.current?.focus();
    ref.current?.querySelector("[role=listbox]")?.scrollTo(0, 0);
  };
  const open = (r: Row) => r.into && move([...path, r.into]);
  const back = () => move(path.slice(0, -1));
  const pick = (r: Row) => {
    // A table with neither names nor an enum is no value to choose: a
    // condition is on one of its fields.
    const named = r.into && (refs?.[r.into.endpoint] || list.find((f) => f.name === r.key)?.named);
    const bare = r.into && !select && !named;
    if (bare || state(r) === "brought") open(r);
    else onPick(r.all ?? r.path);
  };

  const curKey = cur?.key;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the bubble follows the highlighted row only
  useEffect(() => {
    const row = ref.current?.querySelector(`[data-i="${active}"]`);
    row?.scrollIntoView({ block: "nearest" });
    // On a phone the bubble would sit over the list it describes.
    if (!row || !cur || phone) return close();
    const more = by ? `Already in, with ${by}` : cur.more;
    show(
      { currentTarget: row },
      <>
        <span className="tip-k">{cur.type}</span>
        {cur.desc || "Not described by IGDB"}
        {cur.counts && <span className="mt-1.5 block">{cur.counts}</span>}
        {more && <span className="tip-k mt-1.5 block">{more}</span>}
      </>,
    );
  }, [active, curKey, here.prefix, by, rows.length, phone]);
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
      {inside && (
        <div
          className={cn(
            "crumb flex flex-none items-center gap-1.5 border-b border-border text-secondary-foreground",
            phone ? "h-11 pr-4 pl-px text-sm" : "h-9 px-2 text-xs",
          )}
        >
          <button
            type="button"
            className="inline-flex size-6 max-[760px]:size-11 flex-none cursor-pointer items-center justify-center rounded-md border-0 bg-transparent text-secondary-foreground hover:bg-secondary hover:text-foreground"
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
      <div className={phone ? sheet.find : menu.find}>
        <Find />
        <input
          ref={find}
          type="search"
          enterKeyHint="done"
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder="Find a field"
          aria-label="Find a field"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setActive(0);
          }}
        />
        <Clear
          of={text}
          onClear={() => {
            setText("");
            setActive(0);
          }}
        />
      </div>
      <div
        className={phone ? sheet.list : cn(menu.list, "min-h-0 flex-1")}
        role="listbox"
        aria-label="Fields"
        data-keep-tip
      >
        {rows.map((r, i) => {
          const at = state(r);
          return (
            <Fragment key={r.key}>
              {r.group && r.group !== rows[i - 1]?.group && (
                <div className={menu.head} role="presentation">
                  {r.group}
                </div>
              )}
              {/* biome-ignore lint/a11y/noStaticElementInteractions: the pointer only moves the highlight; the row's button is the control */}
              <div
                className="flex items-center rounded-md data-[active]:bg-accent"
                data-i={i}
                data-active={i === active && !phone ? "" : undefined}
                onMouseEnter={() => setActive(i)}
              >
                <button
                  type="button"
                  role="option"
                  aria-selected={at === "on" || at === "brought"}
                  aria-label={`${r.label}${r.rest ?? ""}`}
                  className={
                    phone
                      ? sheet.row
                      : cn(menu.row, "flex-1 hover:bg-transparent data-highlighted:bg-transparent")
                  }
                  tabIndex={-1}
                  onClick={() => pick(r)}
                >
                  {/* One anatomy for every row: the name, then a fixed column
                      for the check, then the way into a linked table. What it
                      holds is in the bubble beside the row, or under the name
                      on a phone. A click on a chosen field takes it out. */}
                  <span className={phone ? sheet.text : menu.label}>
                    <span className={cn("font-mono font-normal", phone && "wrap-break-word")}>
                      {phone ? <Breaks>{r.label}</Breaks> : r.label}
                      {r.rest && (
                        <span
                          className={cn(
                            "text-muted-foreground",
                            r.rest.startsWith(" ") && "font-sans text-xs",
                          )}
                        >
                          {r.rest}
                        </span>
                      )}
                    </span>
                    {phone && (r.counts || r.desc) && (
                      <span className={sheet.desc}>
                        {r.counts && <span className="text-secondary-foreground">{r.counts} </span>}
                        {r.desc}
                      </span>
                    )}
                  </span>
                  {r.rare && !phone && <small className={menu.hint}>{r.rare}</small>}
                  <span className={cn(phone ? sheet.mark : menu.mark, at !== "on" && "opacity-40")}>
                    {at !== "off" && <Check />}
                  </span>
                </button>
                {r.into ? (
                  <button
                    type="button"
                    className={cn(
                      "inline-flex flex-none cursor-pointer items-center justify-center rounded-md border-0 bg-transparent text-muted-foreground hover:text-foreground",
                      phone ? "size-11 self-stretch" : "mr-0.5 size-7",
                    )}
                    tabIndex={-1}
                    aria-label={`Fields of ${r.label}`}
                    onClick={() => open(r)}
                  >
                    <Chevron />
                  </button>
                ) : (
                  !phone && <span className="mr-0.5 size-7 flex-none" aria-hidden />
                )}
              </div>
            </Fragment>
          );
        })}
        {rows.length === 0 && (
          <div className={phone ? sheet.empty : menu.empty}>
            {!waiting ? (
              `No field matches “${text}”.`
            ) : lost ? (
              <>
                The fields could not be read.{" "}
                <button type="button" className="link-btn" onClick={load}>
                  Try again
                </button>
              </>
            ) : (
              "Loading the fields"
            )}
          </div>
        )}
      </div>
      {!inside && (
        <PointsHere endpoint={endpoint} pointing={pointing} className={phone ? sheet.foot : menu.foot} />
      )}
      {el}
    </div>
  );
}
