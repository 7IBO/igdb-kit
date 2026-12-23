// What rows of a table are called: the ids of an answer, or the names that
// hold a text being typed. Kept apart from the runs of Try it, so that
// reading an answer never uses up the visitor's own runs.

import { sizeIn } from "../../../lib/images";
import { inTime, refuse, runClient } from "../../../lib/kit-client";
import { kitQuery } from "../../../lib/kit-run";
import { mainField, mainFields } from "../../../lib/links";
import { closest, MOST_NAMES } from "../../../lib/names";
import type { Cond, QueryState } from "../../../lib/query";
import { allEndpoints, fieldOf, NAMED_TABLES } from "../../../lib/schema";

/** As many as the card of an id shows. */
const MOST_IDS = 30;
/** Read of IGDB, then ranked here: it sends the 48 companies that hold "nintendo" in no order. */
const READ = 500;
/** Names hardly change: one visitor's answer serves the next ones for a day, with no request to IGDB. */
const KEEP = { "cache-control": "public, max-age=3600, s-maxage=86400" };

const at = (row: unknown, path: string): unknown =>
  path.split(".").reduce<unknown>((v, k) => (v as Record<string, unknown> | undefined)?.[k], row);

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const endpoint = q.get("endpoint") ?? "";
  const like = q.get("like")?.trim() ?? "";
  const ids = (q.get("ids") ?? "").split(",").filter((x) => /^\d+$/.test(x));
  // The field that names them can depend on the link they were met through.
  const main = q.get("field") ?? mainField(endpoint);
  if (
    !allEndpoints.includes(endpoint) ||
    endpoint === "search" ||
    !mainFields(endpoint).includes(main) ||
    !fieldOf(endpoint, main)
  )
    return refuse(400, "Unknown table", "This table's rows have no name to read.");
  if (like ? !NAMED_TABLES.has(endpoint) || like.length > 80 : !ids.length || ids.length > MOST_IDS)
    return refuse(400, "Nothing to read", `Give 1 to ${MOST_IDS} ids, or a part of a name.`);

  const isImage = main === "image_id";
  const igdb = runClient(request, [], [], "names");
  if (igdb instanceof Response) return igdb;
  const run = async (where: Omit<Cond, "id">[], limit: number, sort: QueryState["sort"] = null) => {
    const state: QueryState = {
      endpoint,
      select: [main, ...(isImage ? ["width", "height"] : [])],
      where: where.map((c, id) => ({ ...c, id })),
      sort,
      limit,
      offset: 0,
      returns: "list",
    };
    const rows = await kitQuery(igdb, state, (n) => fieldOf(endpoint, n));
    // A row with no name is still sent: one left out is one IGDB deleted.
    return (rows as { id: number }[]).map((r) => ({
      id: r.id,
      name: String(at(r, main) ?? ""),
      ...(isImage ? { size: sizeIn(r) } : {}),
    }));
  };
  return inTime(async () => {
    try {
      if (!like)
        return Response.json(await run([{ field: "id", op: "in", values: ids }], ids.length), {
          headers: KEEP,
        });
      const holds = { field: "name", op: "contains" as const, values: [like] };
      const starts = { field: "name", op: "startsWith" as const, values: [like] };
      // Of the 351 titles that hold "zelda", the ones people rate come first.
      const [begin, hold] = await Promise.all(
        [starts, holds].map((c) =>
          endpoint === "games"
            ? run([c, { field: "total_rating_count", op: "notNull", values: [] }], READ, {
                field: "total_rating_count",
                dir: "desc",
              })
            : run([c], READ),
        ),
      );
      let rows = [...(begin ?? []), ...(hold ?? [])];
      if (!rows.length && endpoint === "games") rows = await run([holds], READ);
      const once = [...new Map(rows.map((r) => [r.id, r])).values()];
      return Response.json(closest(once, like).slice(0, MOST_NAMES), { headers: KEEP });
    } catch {
      return refuse(502, "Not read", "IGDB did not answer.");
    }
  });
}
