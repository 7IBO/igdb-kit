import { expect, test } from "bun:test";
import { closest, MOST_NAMES, type Named, within } from "./names";

const mario: Named[] = [
  { id: 845, name: "Mario" },
  { id: 24, name: "Mario Bros." },
  { id: 2685, name: "Mario Kart" },
  { id: 7056, name: "Super Mario Bros." },
];

test("the exact name comes first, then those that start with the text", () => {
  expect(closest([...mario].reverse(), "mario").map((r) => r.id)).toEqual([845, 2685, 24, 7056]);
});

test("a longer text is read in an answer that held every name", () => {
  const answers = new Map([["franchises:mario", mario]]);
  expect(within("franchises", "mario k", answers)?.map((r) => r.id)).toEqual([2685]);
  expect(within("franchises", "mario party", answers)).toEqual([]);
});

test("it is asked again when the answer may have left names out", () => {
  const full = Array.from({ length: MOST_NAMES }, (_, id) => ({ id, name: `Mario ${id}` }));
  expect(within("franchises", "mario k", new Map([["franchises:mario", full]]))).toBeUndefined();
  expect(within("games", "mario k", new Map([["games:mario", mario]]))).toBeUndefined();
  expect(within("companies", "mario k", new Map([["franchises:mario", mario]]))).toBeUndefined();
});
