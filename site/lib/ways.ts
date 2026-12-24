// The ways to write one request, set as tabs over an example: igdb-kit's, fetch and Apicalypse.
import record from "../data/by-hand.json";
import { BY_HAND } from "./by-hand";
import { fetchCode, sentCode } from "./code";

/** What scripts/by-hand.ts keeps of an example, once run on IGDB with igdb-kit and without it. */
export type Kept = {
  /** The example it was run for: lib/by-hand.test.ts asks for another run when its code changes. */
  key: string;
  /** What igdb-kit gives, when it is the answer to one request: its rows, the first of them, or a count. */
  gives?: "list" | "first" | "count";
  /** The requests of the code without igdb-kit. */
  sent: { path: string; body: string }[];
  /** igdb-kit sends others: Try it then runs this code too, for the answer under its tabs. */
  apart?: true;
};
export const KEPT = record as Record<string, Kept>;

export type Way = {
  id: "fetch" | "apicalypse";
  name: string;
  code: string;
  /** Said under the code. */
  note?: string;
  /** Where the request goes, over its body. */
  to?: string;
};

/** The same answer without igdb-kit. None where a few lines cannot give it. */
export function waysOf(demo = ""): Way[] {
  const kept = KEPT[demo];
  const [first, second] = kept?.sent ?? [];
  if (!kept || !first) return [];
  const { code, note, only } = BY_HAND[demo] ?? {};
  const endpoint = first.path.replace(/\/count$/, "");
  const ways: Way[] = [
    {
      id: "fetch",
      name: "fetch",
      code: code ?? fetchCode({ endpoint, returns: kept.gives ?? "list" }, first.body),
      note,
    },
    second
      ? { id: "apicalypse", name: "Apicalypse", code: sentCode("apicalypse", kept.sent), note }
      : { id: "apicalypse", name: "Apicalypse", code: first.body, note, to: `POST /${first.path}` },
  ];
  return ways.filter((w) => !only || w.id === only);
}

/**
 * What a cache is for: the same call again, and two at once. Its proof is not
 * IGDB's answer, the same each time. Held to the two codes by a test.
 */
export const TWICE = {
  kit: ["1 request", "no request, under 1 ms", "1 request, shared by both"],
  fetch: ["1 request", "no request, under 1 ms", "2 requests, one each"],
};
