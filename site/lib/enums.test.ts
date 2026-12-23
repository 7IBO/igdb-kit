import { expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { createLabels } from "../../packages/igdb-kit/src/i18n/index.ts";
import * as kit from "../../packages/igdb-kit/src/index.ts";
import { enums, LONG, translated, valuesOf } from "./enums";
import { LANGUAGES } from "./names-in";
import { az, type RefRow } from "./tables";

const read = (file: string) => Bun.file(`${import.meta.dir}/../public/${file}`).json();
const consts = (await read("consts.json")) as Record<string, { name: string; keys: Record<string, string> }>;
const rows = (await read("ref.json")) as Record<string, RefRow[]>;

test("the enums page holds every enum of igdb-kit once, with the ids the package exports", async () => {
  const all = await enums();
  expect(all.map((e) => e.table).toSorted()).toEqual(Object.keys(consts).toSorted());
  for (const e of all) {
    const exported = (kit as unknown as Record<string, Record<string, number>>)[e.name];
    expect(Object.fromEntries(e.values.map((v) => [v.key, v.id]))).toEqual({ ...exported });
    expect(e.about).not.toBe("");
    expect(e.used.length).toBeGreaterThan(0);
  }
});

test("the enums read from A to Z, and the values of each by id", async () => {
  const all = await enums();
  const names = all.map((e) => e.name);
  expect(names).toEqual(names.toSorted(az.compare));
  for (const e of all)
    expect(e.values.map((v) => v.id)).toEqual(Object.keys(consts[e.table].keys).map(Number));
  const values = (name: string) => all.find((e) => e.name === name);
  expect(values("ReleaseDateRegion")?.values.find((v) => v.key === "Worldwide")?.label).toBe("Worldwide");
  expect(values("Platform")?.top.map((v) => v.key)).toContain("PlayStation5");
  expect(values("Genre")?.top).toEqual([]);
});

test("a table's page lists its constants by id, and a long one from A to Z", () => {
  for (const [table, { keys }] of Object.entries(consts)) {
    const { values, by } = valuesOf(rows[table] ?? [], keys);
    expect(by).toBe(Object.keys(keys).length > LONG ? "key" : "id");
    expect(values).toEqual(values.toSorted((a, b) => (by === "id" ? a.id - b.id : az.compare(a.key, b.key))));
  }
});

test("the names come in every language of igdb-kit, as label() gives them", async () => {
  const files = readdirSync(`${import.meta.dir}/../../packages/igdb-kit/src/i18n`);
  const locales = files.map((f) => f.replace(".ts", "")).filter((f) => !["index", "types"].includes(f));
  expect(LANGUAGES.map((l) => l.locale).toSorted()).toEqual(locales.toSorted());
  const all = (await enums()).filter((e) => translated(e.table));
  for (const { locale, read } of LANGUAGES) {
    const dictionary = await read?.();
    if (dictionary) expect(dictionary.locale as string).toBe(locale);
    const { label } = createLabels(dictionary ? [dictionary] : []);
    const texts = dictionary?.labels as Record<string, Record<number, string>> | undefined;
    for (const e of all)
      for (const v of e.values)
        expect(texts?.[e.table]?.[v.id] ?? v.label).toBe(
          label(e.table as "genres", v.id as 5, locale as "fr"),
        );
  }
});
