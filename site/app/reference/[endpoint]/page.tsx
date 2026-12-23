import { readFile } from "node:fs/promises";
import path from "node:path";
import Link from "next/link";
import { Fragment } from "react";
import { Breaks } from "@/components/breaks";
import { Playground } from "@/components/playground";
import { Sidebar } from "@/components/sidebar";
import { addsOf } from "@/lib/adds";
import { mainField } from "@/lib/links";
import { guides } from "@/lib/md";
import type { QueryState } from "@/lib/query";
import {
  allEndpoints,
  COUNTED,
  fields,
  groupsOf,
  leads,
  mostUsed,
  relations,
  rowName,
  searchable,
  sideGroups,
  title,
} from "@/lib/schema";
import { type RefRow, rowLabel } from "@/lib/tables";

export const dynamicParams = false;
export function generateStaticParams() {
  return allEndpoints.map((endpoint) => ({ endpoint }));
}
export async function generateMetadata({ params }: { params: Promise<{ endpoint: string }> }) {
  const { endpoint } = await params;
  return {
    title: `${endpoint}, API reference`,
    description: `${title(endpoint)}: every field of IGDB's ${endpoint} endpoint, with a query builder.`,
  };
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

function initial(endpoint: string): QueryState {
  // Every page opens on the plainest query: a few of the endpoint's own
  // fields, no filter, in id order. Filters
  // and options are one click away, never in the way of reading the data.
  if (endpoint === "games") {
    return {
      endpoint,
      select: ["name", "first_release_date", "rating"],
      where: [],
      sort: { field: "id", dir: "asc" },
      limit: 10,
      offset: 0,
      returns: "list",
    };
  }
  const f = fields(endpoint).filter((x) => !x.deprecated);
  // The fields that show what a row is: its name or title first, then what
  // an image or a link needs; technical ones (checksum, dates) only to fill.
  const show = [
    "name",
    "title",
    "slug",
    "game",
    "image_id",
    "width",
    "height",
    "url",
    "category",
    "type",
    "date",
    "human",
    "platform",
    "region",
    "value",
    "description",
  ];
  const pick = [
    ...show.filter((n) => f.some((x) => x.name === n)),
    ...f
      .map((x) => x.name)
      .filter((n) => !["id", "checksum", "created_at", "updated_at"].includes(n) && !show.includes(n)),
  ]
    .slice(0, 4)
    // A linked field shows what it points to, not its number (lib/links).
    .map((n) => {
      const link = f.find((x) => x.name === n)?.endpoint;
      return link ? `${n}.${mainField(link)}` : n;
    });
  return {
    endpoint,
    select: pick,
    where: [],
    sort: { field: "id", dir: "asc" },
    limit: 10,
    offset: 0,
    returns: "list",
  };
}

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

// A table IGDB does not describe gets one sentence built from what links to
// it, so that no page opens on its own endpoint name.
function lead(endpoint: string, from: string[]) {
  const owners = [...new Set(from.map((p) => p.split(".")[0]))].slice(0, 3);
  const row = rowName(endpoint).toLowerCase();
  return owners.length ? `One row per ${row}, read through ${owners.join(", ")}.` : `One row per ${row}.`;
}

// A reference table's rows, each with the constant igdb-kit generates for
// it: what to write in code instead of its id.
async function constantsCard(endpoint: string) {
  const read = (f: string) => readFile(path.join(process.cwd(), "public", f), "utf8").then(JSON.parse);
  const consts = (await read("consts.json"))[endpoint] as
    | { name: string; keys: Record<string, string> }
    | undefined;
  if (!consts) return null;
  const rows = ((await read("ref.json"))[endpoint] ?? []) as RefRow[];
  const label = new Map(rows.map((r) => [String(r.id), rowLabel(r)]));
  const ids = Object.keys(consts.keys).sort((a, b) => Number(a) - Number(b));
  return (
    <section className="card consts" aria-labelledby="c-h">
      <h2 id="c-h">Constants</h2>
      <p className="sub">
        igdb-kit names every row of {endpoint}: write{" "}
        <code className="mono name">
          <Breaks>{`${consts.name}.${consts.keys[ids[0] as string]}`}</Breaks>
        </code>{" "}
        rather than its id. TypeScript checks it and completes it, and no request looks it up.
      </p>
      <table>
        <thead>
          <tr>
            {/* Said once: written on every row, it took the column's width twice over on a phone. */}
            <th>
              <code className="mono">{consts.name}</code>
            </th>
            <th>Id</th>
            <th>IGDB name</th>
          </tr>
        </thead>
        <tbody>
          {ids.map((id) => (
            <tr key={id} id={`const-${consts.keys[id]}`}>
              <td>
                <code className="mono">
                  <Breaks>{`.${consts.keys[id]}`}</Breaks>
                </code>
              </td>
              <td className="mono">{id}</td>
              <td>{label.get(id) ?? ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export default async function Page({ params }: { params: Promise<{ endpoint: string }> }) {
  const { endpoint } = await params;
  const list = fields(endpoint);
  const consts = JSON.parse(await readFile(path.join(process.cwd(), "public", "consts.json"), "utf8"));
  const adds = addsOf(endpoint, consts[endpoint]?.name);
  const rel = relations(endpoint);
  const group = mostUsed.includes(endpoint)
    ? "Most used"
    : (sideGroups.find((g) => g.endpoints.includes(endpoint))?.label ?? "All endpoints");
  const g = GUIDES[endpoint];
  const relationsCard = (
    <section className="card" aria-labelledby="r-h">
      <h2 id="r-h">Relations</h2>
      <p className="sub">What {endpoint} links to, and which tables link back. Each name opens its page.</p>
      {rel.renamed.length > 0 && <div className="small-h">Points to, through a field with another name</div>}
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
      {rel.same.length > 0 && <div className="small-h">Points to, through a field of the same name</div>}
      <div className="links">
        {rel.same.map((t) => (
          <Link key={t} href={`/reference/${t}`}>
            <Breaks>{t}</Breaks>
          </Link>
        ))}
      </div>
      {rel.from.length > 0 && <div className="small-h">Pointed from</div>}
      <div className="links">
        {rel.from.map((p) => (
          <Link key={p} href={`/reference/${p.split(".")[0]}#field-${p.split(".")[1]}`}>
            <Breaks>{p}</Breaks>
          </Link>
        ))}
      </div>
      {!rel.renamed.length && !rel.same.length && !rel.from.length && (
        <div className="empty">No table links to or from {endpoint}.</div>
      )}
    </section>
  );
  return (
    <div className="lay">
      <Sidebar kind="reference" active={`ep:${endpoint}`} guides={await guides()} />
      <main className="main" id="main">
        <Playground
          initial={initial(endpoint)}
          consts={await constsOf(list)}
          fields={list}
          groups={groupsOf(endpoint, list)}
          searchable={searchable(endpoint)}
          counted={COUNTED}
          relations={
            <>
              {await constantsCard(endpoint)}
              {relationsCard}
            </>
          }
          adds={
            <section className="adds" aria-label="What igdb-kit adds">
              <h2 className="adds-h">What igdb-kit adds to {endpoint}</h2>
              <ul>
                {adds.slice(0, 4).map((a) => (
                  <li key={a.code}>
                    <Link href={guideHref(a.guide)}>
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
                      <Link href={guideHref(a.guide)} title={a.text}>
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
                {leads[endpoint] ?? lead(endpoint, rel.from)} {`${list.length}\u00a0fields.`}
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
