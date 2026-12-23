// What one Try it brings back to the page.
import type { Exchange } from "./exchanges";

/** One call igdb-kit made, or that its cache answered. */
export type Trace = { name: string; detail: string; ms: number; size: string; cached: boolean };
export type Result = {
  data: unknown;
  trace: Trace[];
  count: number;
  total: number | null;
  /** The requests igdb-kit sent to IGDB, with IGDB's answers. */
  sent: Exchange[];
  /** What igdb-kit threw before sending anything; `sent` then holds the query sent as written. */
  kitError?: KitError;
};

export type KitError = {
  name: string;
  message: string;
  status?: number;
  /** igdb-kit sent nothing to IGDB. */
  before: boolean;
  /** The query's fault (QueryError, NotFoundError), not IGDB's or the network's. */
  query: boolean;
  suggestions?: string[];
};
