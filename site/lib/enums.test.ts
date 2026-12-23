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
