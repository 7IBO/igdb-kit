// The enums igdb-kit makes from IGDB's reference tables, with the value that
// shows how each is written.
import * as kit from "../../src/index";
import { endpointSchema } from "../../src/schema/index";

/** The value to show of an enum, where the first by its id says little or is on few rows. */
export const PICKED: Record<string, string> = {
  age_rating_categories: "PEGI_18",
  age_rating_content_descriptions_v2: "ESRB_Violence",
  company_sizes: "Employees5000Plus",
  game_statuses: "EarlyAccess",
  genres: "Shooter",
  languages: "French",
  platforms: "PlayStation5",
  popularity_types: "SteamGlobalTopSellers",
  regions: "Japan",
  release_date_statuses: "FullRelease",
};

/** Each enum by its name, with the table it is made from. */
export const enums = () =>
  [...kit.REFERENCE_ENDPOINTS]
    .flatMap((table) => {
      const name = endpointSchema(table).entity;
      const values = (kit as Record<string, unknown>)[name];
      if (!values || typeof values !== "object") return [];
      const [first = ""] =
        Object.entries(values as Record<string, number>).sort(([, a], [, b]) => a - b)[0] ?? [];
      return [{ name, table, value: PICKED[table] ?? first }];
    })
    .sort((a, b) => (a.name < b.name ? -1 : 1));
