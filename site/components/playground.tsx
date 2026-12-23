"use client";
import type { Result } from "@/lib/engine";
import type { FieldInfo, QueryState } from "@/lib/query";
import { QueryCard } from "./client/builder";
import { FieldsCard } from "./client/fields";
import { CodePanel, ResponsePanel } from "./client/panels";
import { type Consts, Provider } from "./client/store";

export function Playground({
  initial,
  first,
  consts,
  fields,
  groups,
  base,
  relations,
  head,
  adds,
}: {
  initial: QueryState;
  first: Result;
  consts: Consts;
  fields: FieldInfo[];
  groups: { label: string; fields: FieldInfo[] }[];
  base: string;
  relations: React.ReactNode;
  /** The page's title block, in the left column so the code and its answer start at the top. */
  head: React.ReactNode;
  /** What igdb-kit adds to the table: under the form on a wide screen, under the answer on a phone. */
  adds?: React.ReactNode;
}) {
  return (
    <Provider initial={initial} first={first} consts={consts} fields={fields}>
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
          <FieldsCard groups={groups} base={`${base}`} total={fields.length} />
          {relations}
        </div>
      </div>
    </Provider>
  );
}
