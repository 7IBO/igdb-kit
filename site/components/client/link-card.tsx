"use client";
import { useEffect, useState } from "react";
import { mainField } from "@/lib/links";
import { rowNames } from "@/lib/names";
import { setOf } from "@/lib/sets";
import { count } from "@/lib/summary";
import { constants, type RefRow, refTables, rowLabel } from "@/lib/tables";
import { Breaks } from "../breaks";
import { Cover, imageSize } from "./cover";
import type { LinkAt } from "./json";

/** Rows named in the card: a game's 279 keywords would fill three screens. */
const SHOWN = 30;

/** The names of rows of a table: from igdb-kit's own tables, or asked of IGDB once. */
function useRowNames(endpoint: string, ids: number[]) {
  const [names, setNames] = useState<Map<number, string | null> | null>(null);
  const [failed, setFailed] = useState(false);
  const list = ids.slice(0, SHOWN).join(",");
  useEffect(() => {
    let off = false;
    const wanted = list.split(",").map(Number);
    const read = async () => {
      const own = (await refTables())?.[endpoint] as RefRow[] | undefined;
      if (!own) return rowNames(endpoint, wanted);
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
  }, [endpoint, list]);
  return { names, failed };
}

/**
 * What an id of the answer stands for, and the way to have it in the answer.
 * A tap on an id asks "what is 24?": the menu of fields it opened before
 * answered another question, with the keyboard over it (23/12).
 */
export function LinkCard({
  link,
  endpoint,
  onAdd,
  onChoose,
}: {
  link: LinkAt;
  /** The table of the query. */
  endpoint: string;
  onAdd: (choice: string | readonly string[]) => void;
  /** Opens every field of the linked table. */
  onChoose: () => void;
}) {
  const { names, failed } = useRowNames(link.endpoint, link.ids);
  const [consts, setConsts] = useState<{ name: string; keys: Record<string, string> } | null>(null);
  useEffect(() => {
    constants().then((c) => setConsts(c?.[link.endpoint] ?? null));
  }, [link.endpoint]);
  const main = mainField(link.endpoint);
  const set = setOf(endpoint, link.field);
  const many = link.ids.length > 1;
  // The one touched comes first, so that it is read without scrolling.
  const ids = [...link.ids.slice(0, SHOWN)].sort((a, b) => Number(b === link.id) - Number(a === link.id));
  const last = main.split(".").pop() as string;
  const image = last === "image_id";
  const what = main === "name" || /\.name$/.test(main) ? (many ? "their names" : "the name") : last;
  return (
    <div className="lc">
      <p className="lc-say">
        {many ? "Rows" : "A row"} of{" "}
        <b className="mono">
          <Breaks>{link.endpoint}</Breaks>
        </b>
        . IGDB sends a linked row as its id until the query asks for one of its fields.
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
                  <span className="note">{failed ? "not read" : "no name"}</span>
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
      {image && !many && names?.get(link.ids[0] as number) && (
        <div className="lc-img">
          <Cover id={names.get(link.ids[0] as number) as string} size={imageSize(link.endpoint)} />
        </div>
      )}
      <div className="lc-do">
        <button
          type="button"
          className="btn primary"
          onClick={() => onAdd(set ? set.paths : `${link.field}.${main}`)}
        >
          {set ? "Add their details" : main === "*" ? "Add the rows" : `Add ${what}`}
        </button>
        <button type="button" className="btn" onClick={onChoose}>
          Other fields
        </button>
        <span className="note lc-code">
          Adds{" "}
          <span className="mono">
            <Breaks>{set ? set.call : `${link.field}.${main}`}</Breaks>
          </span>
          {" to select"}
          {set && `: ${set.gives}`}.
        </span>
      </div>
    </div>
  );
}
