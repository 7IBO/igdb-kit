"use client";
import type { FieldInfo } from "@/lib/query";
import { QueryCard } from "./client/builder";
import { CodePanel } from "./client/code";
import { EnumCard } from "./client/enum-card";
import { FieldsCard } from "./client/fields";
import { ResponsePanel } from "./client/response";
import { type EnumOf, type Opening, type Pointed, Provider, useQ } from "./client/store";

type Page = {
  /** The page's table, whichever one its query asks. */
  endpoint: string;
  fields: FieldInfo[];
  groups: { label: string; fields: FieldInfo[] }[];
  /** The tables that link to this one, which has no field for them, each with its page. */
  pointing: Pointed[];
  relations: React.ReactNode;
  /** The page's title block, in the left column so the code and its answer start at the top. */
  head: React.ReactNode;
  /** What igdb-kit adds to the table: under the form on a wide screen, under the answer on a phone. */
  adds?: React.ReactNode;
  /** The day IGDB's rows were counted. */
  counted: string;
};

export function Playground({
  openings,
  of,
  ...page
}: Page & {
  /** The queries of the page. It opens on the first; the last is its own table's. */
  openings: [Opening, ...Opening[]];
  /** The enum made from its table. */
  of?: EnumOf;
}) {
  return (
    <Provider openings={openings} of={of}>
      <Columns {...page} />
    </Provider>
  );
}

function Columns({ endpoint, fields, groups, pointing, relations, head, adds, counted }: Page) {
  // Another table starts a form and an answer of its own.
  const { s } = useQ();
  return (
    <div className="cols">
      <div className="ca">
        {head}
        <EnumCard />
        <QueryCard key={s.endpoint} />
      </div>
      <div className="cr">
        <CodePanel />
        <ResponsePanel key={s.endpoint} />
      </div>
      <div className="cb">
        {adds}
        <FieldsCard
          endpoint={endpoint}
          groups={groups}
          total={fields.length}
          counted={counted}
          pointing={pointing}
        />
        {relations}
      </div>
    </div>
  );
}
