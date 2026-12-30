// What rows of a table are called: the ids of an answer, or the names that
// hold a text being typed. Kept apart from the runs of Try it, so that
// reading an answer never uses up the visitor's own runs.

import { report } from "@/lib/console-errors";
import { sizeIn } from "@/lib/images";
import { inTime, ownKey, refuse, runClient } from "@/lib/kit-client";
import { kitQuery } from "@/lib/kit-run";
import { mainField, mainFields } from "@/lib/links";
import { closest, inSlugs, MOST_NAMES, type Named, SEARCHED, typedFirst } from "@/lib/names";
import { allEndpoints, fieldOf, NAMED_TABLES } from "@/lib/schema";
import { or, QueryError } from "../../../../packages/igdb-kit/src/index.ts";

/** As many as the card of an id shows. */
const MOST_IDS = 30;
/** IGDB fails on a number past 32 bits, which is the id of no row. */
const isId = (x: string) => /^\d+$/.test(x) && Number(x) < 2 ** 31;
/** Read of IGDB, then ranked here: it sends the 48 companies that hold "nintendo" in no order. */
const READ = 500;
/** Names hardly change: one visitor's answer serves the next ones for a day, with no request to IGDB. */
const KEEP = { "cache-control": "public, max-age=3600, s-maxage=86400" };

/** No name is read with a text that IGDB's firewall takes for an attack, such as "<svg>". */
const none = (e: unknown) => {
  if (e instanceof QueryError && e.status === 403) return [];
  throw e;
};

const at = (row: unknown, path: string): unknown =>
  path.split(".").reduce<unknown>((v, k) => (v as Record<string, unknown> | undefined)?.[k], row);

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const endpoint = q.get("endpoint") ?? "";
  const like = q.get("like")?.trim() ?? "";
  const ids = (q.get("ids") ?? "").split(",").filter(isId);
  // The field that names them can depend on the relation they were met through.
  const main = q.get("field") ?? mainField(endpoint);
  if (
    !allEndpoints.includes(endpoint) ||
    endpoint === "search" ||
    !mainFields(endpoint).includes(main) ||
    !fieldOf(endpoint, main)
  )
    return refuse(400, "Unknown endpoint", "The rows of this endpoint have no name to read.");
  if (like ? !NAMED_TABLES.has(endpoint) || like.length > 80 : !ids.length || ids.length > MOST_IDS)
    return refuse(400, "Nothing to read", `Give 1 to ${MOST_IDS} ids, or a part of a name.`);

  const isImage = main === "image_id";
  const igdb = runClient(request, {}, "names");
  if (igdb instanceof Response) return igdb;
  const byId = async () => {
    const rows = await kitQuery(
      igdb,
      {
        endpoint,
        select: [main, ...(isImage ? ["width", "height"] : [])],
        where: [{ id: 0, field: "id", op: "in", values: ids }],
        sort: null,
        limit: ids.length,
        offset: 0,
        returns: "list",
      },
      (n) => fieldOf(endpoint, n),
    );
    // A row with no name is still sent: one left out is one IGDB deleted.
    return (rows as { id: number }[]).map((r) => ({
      id: r.id,
      name: String(at(r, main) ?? ""),
      ...(isImage ? { size: sizeIn(r) } : {}),
    }));
  };
  const named = (rows: { id: number; name?: string }[]) => rows.filter((r): r is Named => Boolean(r.name));
  /** The games or the series that answer the text, then those that hold it inside a word: "vania". */
  const searched = async (kind: "game" | "collection") => {
    const all = { gameTypes: "all", includeEditions: true } as const;
    const hits = await igdb.searchAll(like, { kinds: [kind], limit: MOST_NAMES, ...all });
    const holding = () =>
      kind === "collection"
        ? igdb.collections
            .select("name")
            .where((c) => c.name.contains(like))
            .limit(READ)
        : // Minecraft before the hundreds of games named after it.
          igdb.games
            .select("name")
            .where((g) => g.name.contains(like))
            .sort("total_rating_count", "desc")
            .limit(READ);
    const others = hits.length < MOST_NAMES ? await holding().catch(none) : [];
    const rows = new Map(
      [...hits, ...closest(named(others), like)].map(({ id, name }) => [id, { id, name }]),
    );
    return typedFirst([...rows.values()], like).slice(0, MOST_NAMES);
  };
  /** The rows whose name holds the text, or their address, which has no accent. */
  const held = async () => {
    const slug = inSlugs(like);
    const find = (op: "startsWith" | "contains") =>
      igdb[endpoint as "companies"]
        .select("name", "slug")
        .where((r) => or(r.name[op](like), ...(slug ? [r.slug[op](slug)] : [])))
        .limit(READ);
    // Those that start with it are few, and come whole.
    const rows = (await Promise.all([find("startsWith"), find("contains")]).catch(none)).flat();
    const once = new Map(rows.map((r) => [r.id, r]));
    return closest(named([...once.values()]), like).slice(0, MOST_NAMES);
  };
  return inTime(async () => {
    try {
      const kind = SEARCHED.get(endpoint);
      const rows = await (!like ? byId() : kind ? searched(kind) : held());
      return Response.json(rows, { headers: KEEP });
    } catch (e) {
      const failed = { ours: true, ownKey: Boolean(ownKey(request)) };
      await report(e, { route: "/api/names", method: "GET" }, failed);
      return refuse(502, "Not read", "IGDB did not answer.");
    }
  });
}
