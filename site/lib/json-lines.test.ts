import { expect, test } from "bun:test";
import {
  above,
  fieldPath,
  findIn,
  foldLarge,
  foldRows,
  indexOf,
  isShortList,
  keepFolds,
  LARGE,
  linesOf,
  rowId,
  sameRows,
} from "./json-lines";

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
      const v = {
        open: a,
        close: b,
        empty: a + b,
        shut: `${a}…${b}`,
        value: JSON.stringify(l.value),
        list: `[${list ? (l.value as number[]).join(", ") : ""}]`,
      }[l.kind];
      const key = l.key !== null && l.kind !== "close" ? `${JSON.stringify(l.key)}: ` : "";
      return "  ".repeat(l.depth) + key + v + (l.last || l.kind === "open" ? "" : ",");
    })
    .join("\n");

test("the lines are the answer's JSON, character for character", () => {
  const data = { data: [{ id: 1, list: ["a"], none: [], o: {}, a: null, b: "x\n" }, 3], total: 2 };
  expect(text(data)).toBe(JSON.stringify(data, null, 2));
});

test("a short list of numbers is on one line, and the text stays the answer's JSON", () => {
  const long = Array.from({ length: 21 }, (_, i) => i);
  const data = [{ id: 1, platforms: [6, 48, 167], long, deep: { ids: [1] } }];
  expect(text(data)).toContain('"platforms": [6, 48, 167],');
  expect(text(data)).toContain('"long": [\n');
  expect(JSON.parse(text(data))).toEqual(data);
  expect(isShortList([])).toBe(false);
  expect(isShortList([1, "a"])).toBe(false);
  expect(isShortList(Array.from({ length: 8 }, () => 1234567))).toBe(false);
});

test("a place in the answer gives its field and its row", () => {
  expect(fieldPath("$.0.cover.image_type")).toBe("cover.image_type");
  expect(fieldPath("$.data.2.platforms.1")).toBe("platforms");
  expect(fieldPath("$.0.engines.0.companies.3.data")).toBe("engines.companies.data");
  expect(rowId([{ id: 5 }, { id: 9, cover: { game: 9 } }], "$.1.cover.game")).toBe(9);
  expect(rowId({ data: [{ id: 5 }], total: 1 }, "$.data.0.cover")).toBe(5);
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

test("only what fills more than a screen is folded in a large answer", () => {
  const shut = foldLarge(heavy);
  // The engine and its company are open; only its 200 games are one line.
  expect([...shut].filter((p) => p.startsWith("$.0."))).toEqual(["$.0.engines.0.companies.0.developed"]);
  expect(text(heavy, shut)).toContain('"developed": […]');
  expect(linesOf(heavy, (p) => shut.has(p), "games", table).length).toBeLessThan(150);
});

test("the same rows with one more field keep what was opened and closed", () => {
  const shut = foldLarge(heavy);
  shut.delete("$.0.engines.0.companies.0.developed");
  shut.add("$.1.engines");
  const more = heavy.map((r) => ({ ...r, name: "x" }));
  expect(sameRows(heavy, more)).toBe(true);
  expect(sameRows(heavy, heavy.slice(1))).toBe(false);
  const kept = keepFolds(heavy, shut, more);
  expect(kept.has("$.0.engines.0.companies.0.developed")).toBe(false);
  expect(kept.has("$.1.engines")).toBe(true);
  expect(kept.has("$.2.engines.0.companies.0.developed")).toBe(true);
});

test("a small answer opens whole, and the same rows fold the same in withCount()", () => {
  expect(foldLarge([{ id: 1, o: { a: 1 } }]).size).toBe(0);
  expect(foldLarge({ data: heavy, total: 1 }).size).toBe(foldLarge(heavy).size);
  expect(foldLarge({ data: heavy, total: 1 }).has("$.data.0.engines.0.companies.0.developed")).toBe(true);
  expect(foldLarge(Array.from({ length: LARGE + 1 }, (_, i) => i)).size).toBe(0);
  expect(foldRows([{ id: 1 }, {}]).size).toBe(1);
});

test("each key knows its table, and the ids of a list are their list's", () => {
  const of = (companies: unknown[]) =>
    linesOf([{ engines: [{ companies }] }], () => false, "games", table).map((l) => l.field);
  const field = { key: "companies", endpoint: "engines" };
  expect(of([7])).toContainEqual(field);
  expect(of([7, null])).toContainEqual(field);
});

test("find counts every place, folded or not", () => {
  const index = indexOf(heavy);
  expect(findIn(index, "DEVELOPED")).toHaveLength(10);
  expect(findIn(index, "")).toHaveLength(0);
  expect(above("$.0.cover.id")).toEqual(["$", "$.0", "$.0.cover"]);
});
