/** What `searchAll()` finds. For a company, filter `companies` by name. */
export type SearchKind = "game" | "character" | "collection" | "platform" | "theme";

/** The kinds `searchAll()` can return. */
export const SEARCH_KINDS: readonly SearchKind[] = ["game", "character", "collection", "platform", "theme"];
