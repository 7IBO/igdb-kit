// The twenty covers of the page "igdb-kit, fetch and the other clients", as
// each code of data/compared.json received them in one of its runs.
import { existsSync } from "node:fs";
import path from "node:path";
import record from "../data/compared.json";

/** Where a guide keeps the place of the figure. Its table says the same to a reader of the Markdown. */
export const COVERS = "<!-- covers -->";

/** A build that could not have a picture draws its cover full, without it. */
const picture = (id: string) =>
  existsSync(path.join(process.cwd(), "public", "covers", `${id}.jpg`))
    ? `<img src="/covers/${id}.jpg" alt="" width="90" height="120" loading="lazy" decoding="async">`
    : "";

export function covers() {
  const { twenty, needs } = record;
  const shelves = Object.entries(needs["Twenty covers at once"].runs).map(([way, { missing }]) => {
    const none = new Set<string>(missing);
    const all = twenty.map((id) =>
      none.has(id) ? '<span class="none"></span>' : `<span>${picture(id)}</span>`,
    );
    return `<p><b>${way}</b> ${twenty.length - none.size} covers</p><div class="shelf" aria-hidden="true">${all.join("")}</div>`;
  });
  return `<figure class="covers">${shelves.join("")}<figcaption>What a visitor sees in one of these runs. An empty frame is a cover that IGDB refused.</figcaption></figure>`;
}
