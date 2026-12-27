// What rows of a table are called: the ids of an answer, or the names that
// hold a text being typed. Kept apart from the runs of Try it, so that
// reading an answer never uses up the visitor's own runs.

import { sizeIn } from "@/lib/images";
import { inTime, refuse, runClient } from "@/lib/kit-client";
import { kitQuery } from "@/lib/kit-run";
import { mainField, mainFields } from "@/lib/links";
import { closest, inSlugs, MOST_NAMES, type Named } from "@/lib/names";
import { allEndpoints, fieldOf, NAMED_TABLES } from "@/lib/schema";
import { and, or, type StringFilter } from "../../../../packages/igdb-kit/src/index.ts";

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
  return inTime(async () => {
    try {
      if (!like) return Response.json(await byId(), { headers: KEEP });
      const slugs = inSlugs(like);
      /** The rows whose name starts with the text, or holds it, with its accents or without. */
      const find = (op: "startsWith" | "contains", rated = false) => {
        const has = (r: { name: StringFilter; slug: StringFilter }) =>
          or(r.name[op](like), ...slugs.map((slug) => r.slug[op](slug)));
        if (!rated) return igdb[endpoint as "companies"].select("name", "slug").where(has).limit(READ);
        // Of the 351 titles that hold "zelda", the ones people rate come first.
        return igdb.games
          .select("name", "slug")
          .where((g) => and(has(g), g.total_rating_count.notNull()))
          .sort("total_rating_count", "desc")
          .limit(READ);
      };
      const games = endpoint === "games";
      let rows: Partial<Named>[] = (
        await Promise.all([find("startsWith", games), find("contains", games)])
      ).flat();
      if (!rows.length && games) rows = await find("contains");
      const once = new Map(rows.map((r) => [r.id, r]));
      const named = [...once.values()].filter((r): r is Named => Boolean(r.name));
      return Response.json(closest(named, like).slice(0, MOST_NAMES), { headers: KEEP });
    } catch {
      return refuse(502, "Not read", "IGDB did not answer.");
    }
  });
}
