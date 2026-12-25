// The twenty covers of the page "igdb-kit, fetch and the other clients", as
// each code of data/compared.json received them in one of its runs.
import { existsSync } from "node:fs";
import path from "node:path";
import record from "../data/compared.json";

/** Where a guide keeps the place of the figure. The Markdown shows nothing there: its reader has the table above. */
export const COVERS = "<!-- covers -->";

const kept = (id: string) => existsSync(path.join(process.cwd(), "public", "covers", `${id}.jpg`));

/** A build that could not have a picture draws the frame of its cover full and plain. */
const cover = (id: string, has: boolean) =>
  has
    ? `<span><img src="/covers/${id}.jpg" alt="" width="90" height="120" loading="lazy" decoding="async"></span>`
    : '<span class="plain"></span>';

export function covers(has = kept) {
  const { twenty, needs } = record;
  const shelves = Object.entries(needs["Twenty covers at once"].runs).map(([way, { missing }]) => {
    const none = new Set<string>(missing);
    const all = twenty.map((id) => (none.has(id) ? '<span class="none"></span>' : cover(id, has(id))));
    return `<p><b>${way}</b> ${twenty.length - none.size} of ${twenty.length} covers</p><div class="shelf" aria-hidden="true">${all.join("")}</div>`;
  });
  return `<figure class="covers">${shelves.join("")}<figcaption>One run of each code. igdb-kit sent two requests. The other two each sent twenty at once, and IGDB allows four a second: a dashed frame is a request that it refused. Their number and their place change from one run to the next. Covers from IGDB.com.</figcaption></figure>`;
}
