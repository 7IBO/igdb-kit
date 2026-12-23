"use client";
import type { FieldInfo, QueryState } from "@/lib/query";
import { QueryCard } from "./client/builder";
import { CodePanel } from "./client/code";
import { FieldsCard } from "./client/fields";
import { ResponsePanel } from "./client/response";
import { type Consts, type Pointed, Provider } from "./client/store";

export function Playground({
  initial,
  consts,
  fields,
  groups,
  searchable,
  pointing,
  relations,
  head,
  adds,
  counted,
}: {
  initial: QueryState;
  consts: Consts;
  fields: FieldInfo[];
  groups: { label: string; fields: FieldInfo[] }[];
  /** Whether IGDB searches the table by words. */
  searchable: boolean;
  /** The tables that link to this one, which has no field for them, each with its page. */
  pointing: Pointed[];
  relations: React.ReactNode;
  /** The page's title block, in the left column so the code and its answer start at the top. */
  head: React.ReactNode;
  /** What igdb-kit adds to the table: under the form on a wide screen, under the answer on a phone. */
  adds?: React.ReactNode;
  /** The day IGDB's rows were counted. */
  counted: string;
}) {
  return (
    <Provider initial={initial} consts={consts} fields={fields} searchable={searchable} pointing={pointing}>
      <div className="cols">
        <div className="ca">
          {head}
          <QueryCard />
        </div>
        <div className="cr">
          <CodePanel />
          <ResponsePanel />
        </div>
        <div className="cb">
          {adds}
          <FieldsCard groups={groups} total={fields.length} counted={counted} />
          {relations}
        </div>
      </div>
    </Provider>
  );
}
