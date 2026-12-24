import { expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { PICKED } from "../../packages/igdb-kit/scripts/functions/enums.ts";
import { exampleErrors } from "../../packages/igdb-kit/scripts/functions/examples.ts";
import { createLabels } from "../../packages/igdb-kit/src/i18n/index.ts";
import * as kit from "../../packages/igdb-kit/src/index.ts";
import { constsOf, kitCode } from "./code";
import { enumOf, enums, LONG, MEANT } from "./enums";
import { LANGUAGES } from "./names-in";
import { fieldOf } from "./schema";
import { az, type RefRow, rowLabel, rowsOf } from "./tables";

const read = (file: string) => Bun.file(`${import.meta.dir}/../public/${file}`).json();
const consts = (await read("consts.json")) as Record<string, { name: string; keys: Record<string, string> }>;

test("every enum of igdb-kit has its list, with the ids the package exports", async () => {
  const all = await enums();
  expect(all.map((e) => e.table).toSorted()).toEqual(Object.keys(consts).toSorted());
  for (const e of all) {
    const exported = (kit as unknown as Record<string, Record<string, number>>)[e.name];
    expect(Object.fromEntries(e.values.map((v) => [v.key, v.id]))).toEqual({ ...exported });
    expect(e.about).not.toBe("");
    expect(e.used.length).toBeGreaterThan(0);
  }
});

test("the enums read from A to Z, their values by id, and those of a long one from A to Z", async () => {
  const all = await enums();
  expect(all.map((e) => e.name)).toEqual(all.map((e) => e.name).toSorted(az.compare));
  for (const e of all) {
    expect([e.name, e.by]).toEqual([e.name, e.values.length > LONG ? "key" : "id"]);
    expect(e.values).toEqual(
      e.values.toSorted((a, b) => (e.by === "id" ? a.id - b.id : az.compare(a.key, b.key))),
    );
  }
  const platforms = await enumOf("platforms");
  expect(platforms?.first).toContain(kit.Platform.PlayStation5);
  expect((await enumOf("genres"))?.first).toEqual([]);
});

test("the form of its page has its rows from the start, named and ordered as in the file read later", async () => {
  const rows = (await read("ref.json")) as Record<string, RefRow[]>;
  const told = (r: RefRow) => [r.id, rowLabel(r), r.abbreviation || undefined, r.by, r.top];
  for (const e of await enums()) {
    const named = rows[e.table]?.filter((r) => e.values.some((v) => v.id === r.id)) ?? [];
    expect([e.name, rowsOf(e).map(told)]).toEqual([e.name, named.map(told)]);
  }
});

test("each opens on a query that compiles and asks for a value it has", async () => {
  const all = await enums();
  const examples = all.flatMap((e) =>
    e.uses.map(({ query, endpoint, field, only }) => {
      const at = (path: string) => fieldOf(endpoint, path);
      expect([e.name, at(field)?.endpoint]).toEqual([e.name, e.table]);
      expect([e.name, query.where[0]?.values]).toEqual([e.name, [String(only?.[0] ?? e.picked.id)]]);
      const code = kitCode(query, at, constsOf(consts, at));
      expect(code).toContain(`${e.name}.`);
      return { key: e.name, doc: `@example\n\`\`\`ts\n${code}\n\`\`\`` };
    }),
  );
  expect(exampleErrors(examples)).toEqual([]);
});

test("what is chosen by hand is still in IGDB's lists", async () => {
  for (const [table, key] of Object.entries(PICKED))
    expect([table, (await enumOf(table))?.picked.key]).toEqual([table, key]);
  for (const [table, uses] of Object.entries(MEANT)) {
    const keys = (await enumOf(table))?.values.map((v) => v.key);
    for (const key of uses.flatMap((u) => u.only ?? [])) expect(keys).toContain(key);
  }
});

test("the names come in every language of igdb-kit, as label() gives them", async () => {
  const files = readdirSync(`${import.meta.dir}/../../packages/igdb-kit/src/i18n`);
  const locales = files.map((f) => f.replace(".ts", "")).filter((f) => !["index", "types"].includes(f));
  expect(LANGUAGES.map((l) => l.locale).toSorted()).toEqual(locales.toSorted());
  const all = (await enums()).filter((e) => e.translated);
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
