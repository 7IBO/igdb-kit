// The figures of the page "igdb-kit, fetch and the other clients", drawn with
// the covers that each code of data/compared.json received.
import { existsSync } from "node:fs";
import path from "node:path";
import record from "../data/compared.json";
import { escaped } from "./details";

const { twenty, needs } = record;
type Step = { typed: string; name?: string; cover?: string };
/** The first game that each way lists while a name is typed. */
const steps = Object.entries(needs["A search as you type"].runs).map(
  ([way, { drawn }]) => [way, drawn as Step[]] as const,
);
/** The covers that both figures draw, by the ids of their pictures. */
export const PICTURES = [
  ...new Set([...twenty, ...steps.flatMap(([, drawn]) => drawn.flatMap(({ cover }) => cover ?? []))]),
];

const kept = (id: string) => existsSync(path.join(process.cwd(), "public", "covers", `${id}.jpg`));

/** A build that could not have a picture draws the frame of its cover full and plain. */
const cover = (id: string, has: boolean, alt = "") =>
  has
    ? `<span><img src="/covers/${id}.jpg" alt="${alt}" width="90" height="120" loading="lazy" decoding="async"></span>`
    : `<span class="plain">${alt && `<span class="sr">${alt}</span>`}</span>`;

/** The twenty covers of a page, as each code had them in one of its runs. */
function covers(has: typeof kept) {
  const shelves = Object.entries(needs["Twenty covers at once"].runs).map(([way, { missing }]) => {
    const none = new Set<string>(missing);
    const all = twenty.map((id) => (none.has(id) ? '<span class="none"></span>' : cover(id, has(id))));
    return `<p><b>${way}</b> ${twenty.length - none.size} of ${twenty.length} covers</p><div class="shelf" aria-hidden="true">${all.join("")}</div>`;
  });
  return `<figure class="covers">${shelves.join("")}<figcaption>One run of each code. igdb-kit put the twenty queries in one request. fetch and igdb-api-node each sent twenty at once. IGDB allows four a second and refuses some past that: the dashed frames. Covers from IGDB.com.</figcaption></figure>`;
}

const named = new Intl.ListFormat("en-GB");
/** What each way lists first at each step of a typing. Ways that list the same share a line. */
function typing(has: typeof kept) {
  const lines = new Map<string, string[]>();
  for (const [way, drawn] of steps) {
    const key = JSON.stringify(drawn);
    lines.set(key, [...(lines.get(key) ?? []), way]);
  }
  const lists = [...lines].map(([key, ways]) => {
    const drawn: Step[] = JSON.parse(key);
    const typed = drawn.map((step) => `<th scope="col">${step.typed}</th>`);
    const first = drawn.map(({ name = "nothing", cover: id }) => {
      const said = escaped(name).replace(/"/g, "&quot;");
      return id ? cover(id, has(id), said) : `<span class="none">${said}</span>`;
    });
    return `<table class="typed"><caption><b>${named.format(ways)}</b></caption><thead><tr>${typed.join("")}</tr></thead><tbody><tr>${first.map((game) => `<td>${game}</td>`).join("")}</tr></tbody></table>`;
  });
  return `<figure class="covers typing">${lists.join("")}<figcaption>The first game of the list, from the third letter on. Covers from IGDB.com.</figcaption></figure>`;
}

/** Where a guide keeps the place of each. The Markdown shows nothing there: its reader has the table above. */
const FIGURES: Record<string, (has: typeof kept) => string> = {
  "<!-- covers -->": covers,
  "<!-- typing -->": typing,
};
export const figure = (place: string, has = kept) => FIGURES[place]?.(has);
