// The twenty covers of the page "igdb-kit, fetch and the other clients", as
// each code of data/compared.json received them in one of its runs.
import { existsSync } from "node:fs";
import path from "node:path";
import record from "../data/compared.json";

/** Where a guide keeps the place of the figure. A reader of the Markdown has the table over it alone. */
export const COVERS = "<!-- covers -->";

/** A build that could not have a picture draws the frame of its cover full and plain. */
const cover = (id: string) =>
  existsSync(path.join(process.cwd(), "public", "covers", `${id}.jpg`))
    ? `<span><img src="/covers/${id}.jpg" alt="" width="90" height="120" loading="lazy" decoding="async"></span>`
    : '<span class="plain"></span>';

export function covers() {
  const { twenty, needs } = record;
  const shelves = Object.entries(needs["Twenty covers at once"].runs).map(([way, { missing }]) => {
    const none = new Set<string>(missing);
    const all = twenty.map((id) => (none.has(id) ? '<span class="none"></span>' : cover(id)));
    return `<p><b>${way}</b> ${twenty.length - none.size} of ${twenty.length} covers</p><div class="shelf" aria-hidden="true">${all.join("")}</div>`;
  });
  return `<figure class="covers">${shelves.join("")}<figcaption>One run of each code, the middle one of its three. A dashed frame is a request that IGDB refused: the next time, it refuses others. Covers from IGDB.com.</figcaption></figure>`;
}
