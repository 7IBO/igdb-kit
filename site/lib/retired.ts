// The versions whose docs are no longer kept (CONTRIBUTING.md, Keeping a
// version's docs). next.config.ts reads it: it imports nothing.

/** By their number: 0.13. */
export const RETIRED: string[] = [];

/**
 * Where the addresses of one lead: to the same page of the latest docs. Its
 * first page has its own two rules: the last one's would leave an address
 * without a path, which a browser takes for the page it is on.
 */
export const leadsOn = (minor: string) => [
  { source: `/v${minor}`, destination: "/", permanent: true },
  { source: `/v${minor}.md`, destination: "/index.md", permanent: true },
  { source: `/v${minor}/:page+`, destination: "/:page+", permanent: true },
];
