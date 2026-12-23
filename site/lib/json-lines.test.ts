import { expect, test } from "bun:test";
import { above, findIn, foldLarge, foldRows, indexOf, LARGE, linesOf } from "./json-lines";

const table = (ep: string | undefined, f: string) =>
  ep === "games" && f === "engines"
    ? "engines"
    : ep === "engines" && f === "companies"
      ? "companies"
      : undefined;
const text = (data: unknown, shut = new Set<string>()) =>
  linesOf(data, (p) => shut.has(p), "games", table)
    .map((l) => {
      const list = Array.isArray(l.value);
      const [a, b] = list ? ["[", "]"] : ["{", "}"];
      const v = { open: a, close: b, empty: a + b, shut: `${a}…${b}`, value: JSON.stringify(l.value) }[
        l.kind
      ];
      const key = l.key !== null && l.kind !== "close" ? `${JSON.stringify(l.key)}: ` : "";
      return "  ".repeat(l.depth) + key + v + (l.last || l.kind === "open" ? "" : ",");
    })
    .join("\n");

test("the lines are the answer's JSON, character for character", () => {
  const data = { data: [{ id: 1, list: [1, 2], none: [], o: {}, a: null, b: "x\n" }, 3], total: 2 };
  expect(text(data)).toBe(JSON.stringify(data, null, 2));
});

// Ten engines' companies with every game each made, as in the answer that froze the page.
const heavy = Array.from({ length: 10 }, (_, id) => ({
  id,
  engines: [
    {
      id,
      companies: [{ id, developed: Array.from({ length: 200 }, (_, g) => ({ id: g, cover: { id: g } })) }],
    },
  ],
}));

test("opening one fold of a large answer opens one level", () => {
  const shut = foldLarge(heavy);
  expect(linesOf(heavy, (p) => shut.has(p), "games", table)).toHaveLength(2 + 10 * 4);
  shut.delete("$.0.engines");
  expect(text(heavy, shut)).toContain('"companies": […]');
  expect(linesOf(heavy, (p) => shut.has(p), "games", table).length).toBeLessThan(50);
});

test("a small answer opens whole, and the same rows fold the same in withCount()", () => {
  expect(foldLarge([{ id: 1, o: { a: 1 } }]).size).toBe(0);
  expect(foldLarge({ data: heavy, total: 1 }).size).toBe(foldLarge(heavy).size);
  expect(foldLarge({ data: heavy, total: 1 }).has("$.data.0.engines")).toBe(true);
  expect(foldLarge(Array.from({ length: LARGE + 1 }, (_, i) => i)).size).toBe(0);
  expect(foldRows([{ id: 1 }, {}]).size).toBe(1);
});

test("each key knows its table, and the ids of a list are their list's", () => {
  const l = linesOf([{ engines: [{ companies: [7] }] }], () => false, "games", table);
  expect(l.find((x) => x.value === 7)?.field).toEqual({ key: "companies", endpoint: "engines" });
});

test("find counts every place, folded or not", () => {
  const index = indexOf(heavy);
  expect(findIn(index, "DEVELOPED")).toHaveLength(10);
  expect(findIn(index, "")).toHaveLength(0);
  expect(above("$.0.cover.id")).toEqual(["$", "$.0", "$.0.cover"]);
});
