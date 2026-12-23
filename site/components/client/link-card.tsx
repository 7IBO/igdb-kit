"use client";
import { useEffect, useState } from "react";
import { mainField } from "@/lib/links";
import { rowNames, sizeNamed } from "@/lib/names";
import { usePhone } from "@/lib/phone";
import { setOf } from "@/lib/sets";
import { count, plural } from "@/lib/summary";
import { constants, type RefRow, refTables, rowLabel } from "@/lib/tables";
import { Breaks } from "../breaks";
import { Cover } from "./cover";
import type { LinkAt } from "./json-value";
import { Ink, Snippet } from "./snippet";

/** Rows named in the card: a game's 279 keywords would fill three screens. */
const SHOWN = 30;

/** What a list adds, said after its link: "award_entries: award_category.name, winner". */
const short = (paths: readonly string[], link: string) =>
  `${link}: ${paths.map((p) => p.slice(link.length + 1)).join(", ")}`;

/** The names of rows of a table: from igdb-kit's own tables, or asked of IGDB once. */
function useRowNames(endpoint: string, field: string, ids: number[]) {
  const [names, setNames] = useState<Map<number, string | null> | null>(null);
  const [failed, setFailed] = useState(false);
  const list = ids.slice(0, SHOWN).join(",");
  useEffect(() => {
    let off = false;
    const wanted = list.split(",").map(Number);
    const read = async () => {
      const own = (await refTables())?.[endpoint] as RefRow[] | undefined;
      if (!own) return rowNames(endpoint, field, wanted);
      return new Map(
        wanted.map((id) => {
          const row = own.find((r) => r.id === id);
          return [id, row ? rowLabel(row) : null];
        }),
      );
    };
    read()
      .then((m) => !off && setNames(m))
      .catch(() => {
        if (off) return;
        setFailed(true);
        setNames(new Map());
      });
    return () => {
      off = true;
    };
  }, [endpoint, field, list]);
  return { names, failed };
}

/**
 * What an id of the answer stands for, and the way to have it in the answer.
 * A tap on an id asks "what is 24?": the menu of fields it opened before
 * answered another question, with the keyboard over it (23/12).
 */
export function LinkCard({
  link,
  onAdd,
  onChoose,
}: {
  link: LinkAt;
  onAdd: (choice: string | readonly string[]) => void;
  /** Opens every field of the linked table. */
  onChoose: () => void;
}) {
  const main = mainField(link.endpoint, link.via);
  const { names, failed } = useRowNames(link.endpoint, main, link.ids);
  const phone = usePhone();
  const [consts, setConsts] = useState<{ name: string; keys: Record<string, string> } | null>(null);
  useEffect(() => {
    constants().then((c) => setConsts(c?.[link.endpoint] ?? null));
  }, [link.endpoint]);
  const [table, name] = link.via.split(".") as [string, string];
  const set = setOf(table, name, link.field.slice(0, -name.length));
  const many = link.ids.length > 1;
  // The one touched comes first, so that it is read without scrolling; those
  // IGDB deleted come last, once their names are back.
  const place = (id: number) => (id === link.id ? 0 : names && !failed && names.get(id) === null ? 2 : 1);
  const ids = link.ids.slice(0, SHOWN).toSorted((a, b) => place(a) - place(b));
  const last = main.split(".").pop() as string;
  const image = last === "image_id";
  const what = main === "name" || /\.name$/.test(main) ? (many ? "their names" : "the name") : last;
  const picture = names && (names.get(link.ids[0] as number) ?? "");
  const gone = names && !failed ? ids.filter((id) => names.get(id) === null).length : 0;
  const added = set ? (set.call ?? short(set.paths, link.field)) : `${link.field}.${main}`;
  return (
    <div className="lc">
      {/* On a phone the sheet's title names the field: this says its table. */}
      <p className="lc-say">
        {!(phone && name === link.endpoint) && (
          <b className="mono">
            <Breaks>{link.endpoint}</Breaks>
          </b>
        )}
        {many && <span className="note">{plural(link.ids.length, "id")}</span>}
        {gone > 0 && <span className="note">{many ? `${gone} deleted by IGDB` : "deleted by IGDB"}</span>}
      </p>
      <ul className="lc-rows" aria-label={`What ${many ? "these ids are" : "this id is"}`}>
        {ids.map((id) => {
          const name = names?.get(id);
          const key = consts?.keys[id];
          return (
            <li key={id} data-on={many && id === link.id ? "" : undefined}>
              <span className="mono lc-id">{id}</span>
              <span className="lc-name">
                {!names ? (
                  <span className="sk lc-sk" />
                ) : name ? (
                  image ? (
                    <span className="mono">{name}</span>
                  ) : (
                    name
                  )
                ) : (
                  <span className="note">{failed ? "not read" : name === null ? "deleted" : "no name"}</span>
                )}
                {key && consts && (
                  <small className="mono">
                    <Breaks>{`${consts.name}.${key}`}</Breaks>
                  </small>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      {link.ids.length > SHOWN && <p className="note lc-more">and {count(link.ids.length - SHOWN)} more</p>}
      {image && !many && (
        <div className="lc-img">
          <Cover id={picture} table={link.endpoint} size={sizeNamed(picture)} />
        </div>
      )}
      <div className="lc-do">
        <button
          type="button"
          className="btn primary"
          onClick={() => onAdd(set ? set.paths : `${link.field}.${main}`)}
        >
          {set ? `Add ${many ? "their" : "its"} details` : `Add ${what}`}
        </button>
        <button type="button" className="btn" onClick={onChoose}>
          Other fields
        </button>
        <div className="note lc-code">
          {set && (
            <>
              {set.gives.replace(/^./, (c) => c.toUpperCase())}.
              {set.reader && (
                <>
                  {" "}
                  <Ink code={set.reader} /> {set.reads}.
                </>
              )}
            </>
          )}
          <Snippet of={[["Adds", added]]} />
        </div>
      </div>
    </div>
  );
}
