// The order a reader needs the fields of a table in, wherever they are
// listed. IGDB's own is from A to Z, then what it added since: companies
// opened on change_date, set on 2% of them, and gave their name in ninth
// place. Nearly half of all rows were the same six fields, on every table.
import { RARE } from "./advice";
import { gameGroups } from "./groups";
import { IMAGES } from "./images";
import { mainField } from "./links";
import { filledOn, opensOn } from "./opens";
import { type Field, fields } from "./schema";

const SHARED = ["id", "slug", "url", "created_at", "updated_at", "checksum"];

/**
 * Whether a field is one of those nearly every table has. A url is the page
 * of the row on igdb.com, except where the address is what the row is about:
 * a site, an image, a store page.
 */
export const shared = (endpoint: string, field: string) =>
  SHARED.includes(field) &&
  !(field === "url" && (IMAGES[endpoint] || mainField(endpoint) === "url" || endpoint === "external_games"));

const grouped = new Map(gameGroups.flatMap(([, names]) => names).map((name, i) => [name, i]));
const read = new Map<string, Field[]>();
/**
 * The fields of a table: the ones its page opens on, the rest from A to Z,
 * then what few rows hold, what none does, and last the ones every table
 * has. The fields of a game stand by what they are for.
 */
export function ordered(endpoint: string): Field[] {
  const known = read.get(endpoint);
  if (known) return known;
  const all = fields(endpoint);
  const opens = opensOn(endpoint).map((path) => path.split(".")[0]);
  const place = (f: Field): number => {
    if (shared(endpoint, f.name)) return 4000 + SHARED.indexOf(f.name);
    if (f.empty) return 3000;
    if (endpoint === "games") return grouped.get(f.name) ?? 1000;
    // start_date_format says how precise start_date is: it stands after it.
    const of = all.find((x) => `${x.name}_format` === f.name) ?? f;
    const at = opens.indexOf(of.name);
    if (at >= 0) return at;
    return of.deprecated || filledOn(of) < RARE ? 2000 : 1000;
  };
  const list = all.toSorted((a, b) => place(a) - place(b) || a.name.localeCompare(b.name));
  read.set(endpoint, list);
  return list;
}

export type Groups = { own: { label: string; fields: Field[] }[]; shared: Field[] };
/** The same, in groups: by what they are for on games, the table's own then the shared ones elsewhere. */
export function groupsOf(endpoint: string): Groups {
  const all = ordered(endpoint);
  const own = all.filter((f) => !shared(endpoint, f.name));
  return {
    own:
      endpoint === "games"
        ? gameGroups.map(([label, names]) => ({ label, fields: own.filter((f) => names.includes(f.name)) }))
        : [{ label: "", fields: own }],
    shared: all.filter((f) => shared(endpoint, f.name)),
  };
}
