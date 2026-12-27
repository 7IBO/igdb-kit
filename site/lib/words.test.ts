import { expect, test } from "bun:test";
import { guideOrder, guideText, packageFile, slugOf } from "./guides";
import { allEndpoints, leads } from "./schema";
import { endpointDescription } from "./seo";
import { LANGUAGE, TOKEN } from "./way";
import { exported } from "./written";

/** One word for one thing, IGDB's or the code's: these are the others. */
const REFUSED: [RegExp, use: string][] = [
  [
    /\breference tables?\b|\bIGDB's (short |fixed )?tables?\b|\b(\d+|two|three|four|five|six) tables\b/i,
    "endpoint, or fixed values",
  ],
  [/\bentit(y|ies)\b(?! types?\b)/i, "row"],
  [
    /\b(two|one|another|the same) links?\b(?! for\b)|\blinks? (away|to (games|another (table|endpoint)))\b/i,
    "relation",
  ],
  [/\bnamed filters?\b/i, "filters made for games"],
];

/** The comments of a function, of its options and of what it gives, in one text. */
const docs = (x: unknown): string[] =>
  Array.isArray(x)
    ? x.flatMap(docs)
    : x && typeof x === "object"
      ? Object.entries(x).flatMap(([k, v]) => (k === "doc" && typeof v === "string" ? [v] : docs(v)))
      : [];

test("a thing of IGDB has the same name in the guides, the functions and the reference", async () => {
  const texts: [string, string][] = [
    ...(await Promise.all(guideOrder.map(async (s): Promise<[string, string]> => [s, await guideText(s)]))),
    ["llms.txt", await packageFile("llms.txt")],
    ...(await exported()).map((e): [string, string] => [e.name, docs(e).join("\n")]),
    ...Object.entries(leads),
    ...allEndpoints.map((e): [string, string] => [e, endpointDescription(e)]),
  ];
  const wrong = texts.flatMap(([where, text]) =>
    text
      .replace(/```[\s\S]*?```/g, "")
      .split("\n")
      .flatMap((line) =>
        REFUSED.flatMap(([word, use]) => {
          const found = word.exec(line);
          return found ? [`${where}: "${found[0]}" is ${use}`] : [];
        }),
      ),
  );
  expect(wrong).toEqual([]);
});

test("the question over a code leads to the part that answers it", async () => {
  const part = async ({ href }: { href: string }) => {
    const [page = "", id] = href.replace("/guides/", "").split("#");
    const text = await guideText(page);
    const at = (s: string) => slugOf(s.split("\n")[0] ?? "") === id;
    return id ? (text.split("\n## ").find(at) ?? "") : text;
  };
  expect(await part(LANGUAGE)).toStartWith("# Apicalypse");
  expect(await part(TOKEN)).toContain("IGDB_TOKEN");
});

test("the text of a link leads to one place, whatever the guide", async () => {
  // "Displaying a game" once opened thirty-two parts: a text that opens a part names it.
  const places = new Map<string, Set<string>>();
  for (const guide of guideOrder)
    for (const [, text, to] of (await guideText(guide)).matchAll(/\[([^\]`]+)\]\(([^)\s]+)\)/g)) {
      const place = to.startsWith("#") ? `${guide}.md${to}` : to;
      places.set(text, (places.get(text) ?? new Set()).add(place));
    }
  expect(places.size).toBeGreaterThan(50);
  expect(
    [...places].flatMap(([text, to]) => (to.size > 1 ? [`${text}: ${[...to].join(", ")}`] : [])),
  ).toEqual([]);
});
