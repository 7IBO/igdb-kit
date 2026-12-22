import { readFile } from "node:fs/promises";
import path from "node:path";
import Link from "next/link";
import { Playground } from "@/components/playground";
import { Sidebar } from "@/components/sidebar";
import { BASE, IX } from "@/lib/base";
import { type Result, run, setLoader } from "@/lib/engine";
import { guides } from "@/lib/md";
import type { QueryState } from "@/lib/query";
import {
  allEndpoints,
  fields,
  groupsOf,
  leads,
  mostUsed,
  relations,
  rowName,
  sideGroups,
  title,
} from "@/lib/schema";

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
  // fields, no filter, in id order (so the example matches Try it). Filters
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
  ].slice(0, 4);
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

setLoader((p) =>
  readFile(path.join(process.cwd(), "public", p), "utf8")
    .then(JSON.parse)
    .catch(() => null),
);

// Each page opens with its first query already answered, as the board draws
// it: the answer is computed here, at build, from the same sample.
const first = (q: QueryState): Promise<Result> => run(q, false);

// igdb-kit's constants for the reference tables this endpoint's fields hold.
async function constsOf(list: { name: string; endpoint?: string }[]) {
  const all = JSON.parse(await readFile(path.join(process.cwd(), "public", "consts.json"), "utf8"));
  return Object.fromEntries(
    list.filter((f) => f.endpoint && all[f.endpoint]).map((f) => [f.name, all[f.endpoint as string]]),
  );
}

// A table IGDB does not describe gets one sentence built from what links to
// it, so that no page opens on its own endpoint name.
function lead(endpoint: string, from: string[]) {
  const owners = [...new Set(from.map((p) => p.split(".")[0]))].slice(0, 3);
  const row = rowName(endpoint).toLowerCase();
  return owners.length ? `One row per ${row}, read through ${owners.join(", ")}.` : `One row per ${row}.`;
}

export default async function Page({ params }: { params: Promise<{ endpoint: string }> }) {
  const { endpoint } = await params;
  const list = fields(endpoint);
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
          <Link href={`${BASE}/reference/${t}${IX}`}>{t}</Link>
          <span>{names.join(", ")}</span>
        </div>
      ))}
      {rel.same.length > 0 && <div className="small-h">Points to, through a field of the same name</div>}
      <div className="links">
        {rel.same.map((t) => (
          <Link key={t} href={`${BASE}/reference/${t}${IX}`}>
            {t}
          </Link>
        ))}
      </div>
      {rel.from.length > 0 && <div className="small-h">Pointed from</div>}
      <div className="links">
        {rel.from.map((p) => (
          <Link key={p} href={`${BASE}/reference/${p.split(".")[0]}${IX}#field-${p.split(".")[1]}`}>
            {p}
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
      <main className="main">
        <Playground
          initial={initial(endpoint)}
          first={await first(initial(endpoint))}
          consts={await constsOf(list)}
          fields={list}
          groups={groupsOf(endpoint, list)}
          base={BASE}
          relations={relationsCard}
          head={
            <div className="pagehead">
              <div className="crumbs">API reference / {group}</div>
              <h1>{title(endpoint)}</h1>
              <p className="lead">
                {leads[endpoint] ?? lead(endpoint, rel.from)} {list.length} fields.
              </p>
              <div className="meta">
                <span className="verb">POST</span>
                <span>api.igdb.com/v4/{endpoint}</span>
                <span className="soft">igdb.{endpoint} in igdb-kit</span>
                {g && (
                  <span className="soft">
                    Guides:{" "}
                    {g.map(([s, l], i) => (
                      <span key={s}>
                        {i ? ", " : ""}
                        <Link href={`${BASE}/guides/${s}${IX}`}>{l}</Link>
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
