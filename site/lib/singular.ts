// The words a table's name gives.

/** One row's name from its endpoint: game_statuses, game status; species, species. */
export function singular(endpoint: string) {
  if (/(ies)$/.test(endpoint)) return endpoint.replace(/ies$/, "y");
  if (/(statuses|aliases)$/.test(endpoint)) return endpoint.replace(/es$/, "");
  if (/(species|series)$/.test(endpoint)) return endpoint;
  return endpoint.replace(/s$/, "");
}

/** A field as an app writes it: game.first_release_date, or row.date where the table's name is long. */
export const inCode = (endpoint: string | undefined, field: string) =>
  `${endpoint && !endpoint.includes("_") ? singular(endpoint) : "row"}.${field}`;

/** "a" or "an" before a word. */
export const article = (w: string) => (/^[aeiou]/i.test(w) ? "an" : "a");
