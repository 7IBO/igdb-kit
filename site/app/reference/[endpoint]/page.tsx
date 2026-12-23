import Link from "next/link";
import { Fragment } from "react";
import { Breaks } from "@/components/breaks";
import type { EnumOf, Opening } from "@/components/client/store";
import { PageTop } from "@/components/page-top";
import { Playground } from "@/components/playground";
import { Sidebar } from "@/components/sidebar";
import { Trail } from "@/components/trail";
import { addsOf } from "@/lib/adds";
import { enumOf } from "@/lib/enums";
import { guides } from "@/lib/guides";
import { rowsHref } from "@/lib/links";
import { opening } from "@/lib/opens";
import type { QueryState } from "@/lib/query";
import {
  allEndpoints,
  COUNTED,
  fieldOf,
  fields,
  groupsOf,
  relations,
  searchable,
  sideGroups,
  title,
} from "@/lib/schema";
import { endpointDescription, endpointTitle, leadOf } from "@/lib/seo";
import { pageMeta } from "@/lib/site";

export const dynamicParams = false;
export function generateStaticParams() {
  return allEndpoints.map((endpoint) => ({ endpoint }));
}
export async function generateMetadata({ params }: { params: Promise<{ endpoint: string }> }) {
  const { endpoint } = await params;
  return pageMeta(`/reference/${endpoint}`, endpointTitle(endpoint), endpointDescription(endpoint));
}

/** The guides that start from one table, or the part of one that does. */
const GUIDES: Record<string, string[]> = {
  games: ["display", "finding-games", "queries"],
  search: ["finding-games"],
  external_games: ["finding-games#ids-from-a-store", "playstation"],
  external_game_sources: ["finding-games#ids-from-a-store", "playstation"],
  release_dates: ["releases"],
  popularity_primitives: ["popularity"],
};

const guideHref = (g: string) => {
  const [slug, hash] = g.split("#");
  return `/guides/${slug}${hash ? `#${hash}` : ""}`;
};

/** The tables that link to one that has no field for them, each asked for the rows of a value. */
async function pointingTo(endpoint: string) {
  const sample = (await enumOf(endpoint))?.picked;
  return [...new Map(relations(endpoint).oneWay.map((p) => [p.table, p])).values()].map((p) => ({
    table: p.table,
    href: sample ? rowsHref(p, sample.id) : `/reference/${p.table}#field-${p.field}`,
  }));
}

/** A query, and what its form needs to know of its table. */
async function openingOf(query: QueryState): Promise<Opening> {
  const e = query.endpoint;
  // A condition through a link is told apart from the start, without the whole schema.
  const far = query.where.flatMap((c) => {
    const f = c.field.includes(".") && fieldOf(e, c.field);
    return f ? [[c.field, f] as const] : [];
  });
  return {
    query,
    fields: fields(e),
    ...(far.length ? { far: Object.fromEntries(far) } : {}),
    searchable: searchable(e),
    pointing: await pointingTo(e),
  };
}

export default async function Page({ params }: { params: Promise<{ endpoint: string }> }) {
  const { endpoint } = await params;
  const list = fields(endpoint);
  const found = await enumOf(endpoint);
  const sample = found?.picked;
  const of: EnumOf | undefined = found && {
    name: found.name,
    table: found.table,
    values: found.values,
    by: found.by,
    first: found.first,
    translated: found.translated,
    uses: found.uses.map(({ query: _query, ...use }) => use),
  };
  const own = await openingOf(opening(endpoint));
  const [first, ...rest] = await Promise.all((found?.uses ?? []).map((u) => openingOf(u.query)));
  const adds = addsOf(endpoint, Boolean(found));
  const rel = relations(endpoint);
  const group = sideGroups.find((g) => g.endpoints.includes(endpoint))?.label ?? "All endpoints";
  const all = await guides();
  const read = (GUIDES[endpoint] ?? []).map((address) => {
    const guide = all.find((x) => x.slug === address.split("#")[0]);
    if (!guide) throw new Error(`/reference/${endpoint} names the guide ${address}, which does not exist`);
    return { href: guideHref(address), title: guide.title };
  });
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
      <Sidebar kind="reference" active={`ep:${endpoint}`} guides={all} />
      <main className="main" id="main">
        <Playground
          endpoint={endpoint}
          openings={first ? [first, ...rest, own] : [own]}
          of={of}
          fields={list}
          groups={groupsOf(endpoint, list)}
          pointing={own.pointing}
          counted={COUNTED}
          relations={relationsCard}
          adds={
            adds.length > 0 && (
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
            )
          }
          head={
            <div className="pagehead">
              <PageTop path={`/reference/${endpoint}`}>
                <Link href="/reference">API reference</Link> / {group}
              </PageTop>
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
                {read.length > 0 && (
                  <span className="soft">
                    Guides:{" "}
                    {read.map((x, i) => (
                      <span key={x.href}>
                        {i ? ", " : ""}
                        <Link href={x.href}>{x.title}</Link>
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
