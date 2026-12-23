import { expect, test } from "bun:test";
import * as kit from "../../packages/igdb-kit/src/index.ts";
import { enums } from "./enums";

const consts = (await Bun.file(`${import.meta.dir}/../public/consts.json`).json()) as Record<
  string,
  { name: string; keys: Record<string, string> }
>;

test("the enums page holds every enum of igdb-kit once, with the ids the package exports", async () => {
  const all = (await enums()).flatMap((g) => g.enums);
  expect(all.map((e) => e.table).toSorted()).toEqual(Object.keys(consts).toSorted());
  for (const e of all) {
    const exported = (kit as unknown as Record<string, Record<string, number>>)[e.name];
    expect(Object.fromEntries(e.values.map((v) => [v.key, v.id]))).toEqual({ ...exported });
    expect(e.about).not.toBe("");
    expect(e.used.length).toBeGreaterThan(0);
  }
});

test("the values of an enum read from A to Z, under the names of igdb-kit's labels", async () => {
  const all = (await enums()).flatMap((g) => g.enums);
  const az = new Intl.Collator("en", { numeric: true, ignorePunctuation: true });
  for (const e of all) {
    const keys = e.values.map((v) => v.key);
    expect(keys).toEqual(keys.toSorted(az.compare));
  }
  const values = (name: string) => all.find((e) => e.name === name);
  expect(values("ReleaseDateRegion")?.values.find((v) => v.key === "Worldwide")?.label).toBe("Worldwide");
  expect(values("Genre")?.values.map((v) => v.label)).toContain("Role-playing (RPG)");
  expect(values("Platform")?.top.map((v) => v.key)).toContain("PlayStation5");
  expect(values("Genre")?.top).toEqual([]);
});
