import { Breaks } from "@/components/breaks";
import { PageLink } from "@/components/client/page-link";
import type { EnumOf, Opening } from "@/components/client/store";
import { LinkedFrom } from "@/components/linked-from";
import { PageTop } from "@/components/page-top";
import { Playground } from "@/components/playground";
import { Trail } from "@/components/trail";
import { addsOf, guideHref, guidesFrom } from "@/lib/adds";
import { enumOf, heldIn } from "@/lib/enums";
import { rowsHref } from "@/lib/links";
import { opening } from "@/lib/opens";
import { groupsOf, ordered } from "@/lib/order";
import type { QueryState } from "@/lib/query";
import { allEndpoints, COUNTED, fieldOf, relations, searchable, sideGroups, title } from "@/lib/schema";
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

const day = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" });
/** The tables that link to one that has no field for them, games first, each asked for the rows of a value. */
async function pointingTo(endpoint: string) {
  const sample = (await enumOf(endpoint))?.picked;
  const first = new Map(
    relations(endpoint)
      .oneWay.toReversed()
      .map((p) => [p.table, p]),
  );
  return [...first.values()]
    .toReversed()
    .toSorted((a, b) => Number(b.table === "games") - Number(a.table === "games"))
    .map((p) => ({
      table: p.table,
      field: p.field,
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
    fields: ordered(e),
    ...(far.length ? { far: Object.fromEntries(far) } : {}),
    searchable: searchable(e),
    pointing: await pointingTo(e),
  };
}

export default async function Page({ params }: { params: Promise<{ endpoint: string }> }) {
  const { endpoint } = await params;
  const groups = groupsOf(endpoint);
  const found = await enumOf(endpoint);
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
  const adds = addsOf(endpoint);
  const group = sideGroups.find((g) => g.endpoints.includes(endpoint))?.label ?? "All endpoints";
  const read = await guidesFrom(endpoint);
  return (
    <>
      <Trail
        of={[
          ["API reference", "/reference"],
          [title(endpoint), `/reference/${endpoint}`],
        ]}
      />
      <main className="main" id="main">
        <Playground
          endpoint={endpoint}
          openings={first ? [first, ...rest, own] : [own]}
          of={of}
          fields={{ ...groups, held: await heldIn(endpoint) }}
          counted={day.format(new Date(COUNTED))}
          linked={<LinkedFrom endpoint={endpoint} pointing={own.pointing} />}
          adds={
            adds.length > 0 && (
              <section className="adds" aria-label="What igdb-kit adds">
                <h2 className="adds-h">What igdb-kit adds to {endpoint}</h2>
                <ul>
                  {adds.slice(0, 4).map((a) => (
                    <li key={a.code}>
                      <PageLink href={a.href ?? guideHref(a.guide)}>
                        <code className="mono">{a.code}</code>
                      </PageLink>{" "}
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
                        <PageLink href={a.href ?? guideHref(a.guide)} title={a.text}>
                          <code className="mono">{a.code}</code>
                        </PageLink>
                      </span>
                    ))}
                    .
                  </p>
                )}
                <PageLink className="adds-all" href="/guides/compared">
                  igdb-kit and the raw API, side by side
                </PageLink>
              </section>
            )
          }
          head={
            <div className="pagehead">
              <PageTop path={`/reference/${endpoint}`}>
                <PageLink href="/reference">API reference</PageLink>
                <span className="crumb-in"> / {group}</span>
              </PageTop>
              <h1>{title(endpoint)}</h1>
              <p className="lead">
                {leadOf(endpoint)} <a href="#fields">{`${ordered(endpoint).length}\u00a0fields`}</a>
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
                        <PageLink href={x.href}>{x.title}</PageLink>
                      </span>
                    ))}
                  </span>
                )}
              </div>
            </div>
          }
        />
      </main>
    </>
  );
}
