import { readFile } from "node:fs/promises";
import path from "node:path";
import Link from "next/link";
import { Fragment } from "react";
import { Breaks } from "@/components/breaks";
import { Values } from "@/components/client/values";
import { Playground } from "@/components/playground";
import { Sidebar } from "@/components/sidebar";
import { Trail } from "@/components/trail";
import { addsOf } from "@/lib/adds";
import { translated, valuesOf } from "@/lib/enums";
import { rowsHref } from "@/lib/links";
import { guides } from "@/lib/md";
import { opensOn } from "@/lib/opens";
import type { QueryState } from "@/lib/query";
import {
  allEndpoints,
  COUNTED,
  fields,
  groupsOf,
  relations,
  searchable,
  sideGroups,
  title,
} from "@/lib/schema";
import { endpointDescription, endpointTitle, leadOf } from "@/lib/seo";
import { pageMeta } from "@/lib/site";
import type { RefRow } from "@/lib/tables";

export const dynamicParams = false;
export function generateStaticParams() {
  return allEndpoints.map((endpoint) => ({ endpoint }));
}
export async function generateMetadata({ params }: { params: Promise<{ endpoint: string }> }) {
  const { endpoint } = await params;
  return pageMeta(`/reference/${endpoint}`, endpointTitle(endpoint), endpointDescription(endpoint));
}

const GUIDES: Record<string, [string, string][]> = {
  games: [
    ["queries", "Queries"],
    ["linked-data", "Linked data"],
    ["languages", "Languages"],
  ],
  search: [["finding-games", "Finding games"]],
  release_dates: [["releases", "Release calendar"]],
  popularity_primitives: [["popularity", "Popularity"]],
};

// Every page opens on the plainest query: a few of the endpoint's own fields
// (lib/opens), no filter, in id order. Filters and options are one click
// away, never in the way of reading the data. Search alone opens with its
// words: without them IGDB answers with rows of any kind, people first.
const initial = (endpoint: string): QueryState => ({
  endpoint,
  ...(endpoint === "search" ? { search: "zelda" } : {}),
  select: opensOn(endpoint),
  where: [],
  sort: { field: "id", dir: "asc" },
  limit: 10,
  offset: 0,
  returns: "list",
});

// igdb-kit's constants for the reference tables this endpoint's fields hold.
async function constsOf(list: { name: string; endpoint?: string }[]) {
  const all = JSON.parse(await readFile(path.join(process.cwd(), "public", "consts.json"), "utf8"));
  return Object.fromEntries(
    list.filter((f) => f.endpoint && all[f.endpoint]).map((f) => [f.name, all[f.endpoint as string]]),
  );
}

const guideHref = (g: string) => {
  const [slug, hash] = g.split("#");
  return `/guides/${slug}${hash ? `#${hash}` : ""}`;
};

// A reference table's rows, each with the constant igdb-kit generates for
// it: what to write in code instead of its id.
async function constantsOf(endpoint: string) {
  const read = (f: string) => readFile(path.join(process.cwd(), "public", f), "utf8").then(JSON.parse);
  const consts = (await read("consts.json"))[endpoint] as
    | { name: string; keys: Record<string, string> }
    | undefined;
  if (!consts) return null;
  const rows = ((await read("ref.json"))[endpoint] ?? []) as RefRow[];
  const { values, by } = valuesOf(rows, consts.keys);
  const top = rows.find((r) => r.top === 1)?.id;
  const sample = values.find((v) => v.id === top) ?? values[0];
  const card = (
    <section className="card consts" aria-labelledby="c-h">
      <h2 id="c-h">Constants</h2>
      <p className="sub">
        Write{" "}
        <code className="mono name">
          <Breaks>{`${consts.name}.${sample?.key}`}</Breaks>
        </code>{" "}
        in place of its id: typed, and with no request. A click on a constant copies it. The other tables'
        values are in <Link href="/reference/enums">Enums</Link>.
      </p>
      <Values
        of={consts.name}
        table={endpoint}
        rows={values}
        by={by}
        translated={translated(endpoint)}
        anchors
      />
    </section>
  );
  return { sample, card };
}

export default async function Page({ params }: { params: Promise<{ endpoint: string }> }) {
  const { endpoint } = await params;
  const list = fields(endpoint);
  const consts = JSON.parse(await readFile(path.join(process.cwd(), "public", "consts.json"), "utf8"));
  const adds = addsOf(endpoint, consts[endpoint]?.name);
  const rel = relations(endpoint);
  const { sample, card } = (await constantsOf(endpoint)) ?? {};
  const pointing = [...new Map(rel.oneWay.map((p) => [p.table, p])).values()].map((p) => ({
    table: p.table,
    href: sample ? rowsHref(p, sample.id) : `/reference/${p.table}#field-${p.field}`,
  }));
  const group = sideGroups.find((g) => g.endpoints.includes(endpoint))?.label ?? "All endpoints";
  const g = GUIDES[endpoint];
  const relationsCard = (
    <section className="card" aria-labelledby="r-h">
      <h2 id="r-h">Relations</h2>
      {rel.renamed.length > 0 && <div className="small-h">Links to, under another name</div>}
      {rel.renamed.map(([t, names]) => (
        <div className="rel" key={t}>
          <Link href={`/reference/${t}`}>
            <Breaks>{t}</Breaks>
          </Link>
          <span>
            {names.map((n, i) => (
              <Fragment key={n}>
                {i > 0 && " "}
                <span className="name">
                  <Breaks>{i < names.length - 1 ? `${n},` : n}</Breaks>
                </span>
              </Fragment>
            ))}
          </span>
        </div>
      ))}
      {rel.same.length > 0 && <div className="small-h">Links to</div>}
      <div className="links">
        {rel.same.map((t) => (
          <Link key={t} href={`/reference/${t}`}>
            <Breaks>{t}</Breaks>
          </Link>
        ))}
      </div>
      {rel.from.length > 0 && <div className="small-h">Linked from</div>}
      {rel.from.map((p) => (
        <div className="rel" key={`${p.table}.${p.field}`}>
          <Link href={`/reference/${p.table}#field-${p.field}`}>
            <Breaks>{`${p.table}.${p.field}`}</Breaks>
          </Link>
          {sample && p.table !== "search" && (
            <Link className="sans" href={rowsHref(p, sample.id)}>
              Try it with {sample.label}
            </Link>
          )}
        </div>
      ))}
      {!rel.renamed.length && !rel.same.length && !rel.from.length && (
        <div className="empty">No table links to or from {endpoint}.</div>
      )}
    </section>
  );
  return (
    <div className="lay">
      <Trail
        of={[
          ["API reference", "/reference"],
          [title(endpoint), `/reference/${endpoint}`],
        ]}
      />
      <Sidebar kind="reference" active={`ep:${endpoint}`} guides={await guides()} />
      <main className="main" id="main">
        <Playground
          initial={initial(endpoint)}
          consts={await constsOf(list)}
          fields={list}
          groups={groupsOf(endpoint, list)}
          searchable={searchable(endpoint)}
          pointing={pointing}
          counted={COUNTED}
          relations={
            <>
              {card}
              {relationsCard}
            </>
          }
          adds={
            <section className="adds" aria-label="What igdb-kit adds">
              <h2 className="adds-h">What igdb-kit adds to {endpoint}</h2>
              <ul>
                {adds.slice(0, 4).map((a) => (
                  <li key={a.code}>
                    <Link href={a.href ?? guideHref(a.guide)}>
                      <code className="mono">{a.code}</code>
                    </Link>{" "}
                    {a.text}
                  </li>
                ))}
              </ul>
              {adds.length > 4 && (
                // The rest by name only, so the form stays near the top.
                <p className="adds-more">
                  Also{" "}
                  {adds.slice(4).map((a, i) => (
                    <span key={a.code}>
                      {i ? ", " : ""}
                      <Link href={a.href ?? guideHref(a.guide)} title={a.text}>
                        <code className="mono">{a.code}</code>
                      </Link>
                    </span>
                  ))}
                  .
                </p>
              )}
              <Link className="adds-all" href="/guides/compared">
                igdb-kit and the raw API, side by side
              </Link>
            </section>
          }
          head={
            <div className="pagehead">
              <div className="crumbs">
                <Link href="/reference">API reference</Link> / {group}
              </div>
              <h1>{title(endpoint)}</h1>
              <p className="lead">
                {leadOf(endpoint)} {`${list.length}\u00a0fields.`}
              </p>
              <div className="meta">
                <code className="mono">
                  <Breaks>{`igdb.${endpoint}`}</Breaks>
                </code>
                <span className="soft">
                  sends POST <Breaks>{`api.igdb.com/v4/${endpoint}`}</Breaks>
                </span>
                {g && (
                  <span className="soft">
                    Guides:{" "}
                    {g.map(([s, l], i) => (
                      <span key={s}>
                        {i ? ", " : ""}
                        <Link href={`/guides/${s}`}>{l}</Link>
                      </span>
                    ))}
                  </span>
                )}
              </div>
            </div>
          }
        />
      </main>
    </div>
  );
}
