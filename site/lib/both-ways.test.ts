// What stands under releaseDate() and the like: the code gives what the page
// says, and the words beside it are true of the rows kept.
import { expect, test } from "bun:test";
import { DateFormat, Platform } from "../../packages/igdb-kit/src/index";
import kept from "../data/both-ways.json";
import { clientOn, kitScope, pretend, run } from "../scripts/hand-run.ts";
import { BOTH_WAYS } from "./both-ways";
import { topicText } from "./function-text";
import { functionTopic } from "./md";
import { allTopics } from "./topics";

const { dota, lastOfUs, nier, robotronX, witcher3 } = kept;

test("each code gives what is shown, the field something else than the call", async () => {
  for (const { row, field, call } of Object.values(BOTH_WAYS)) {
    const scope = { ...kitScope(clientOn(pretend().fetch)), franchise: undefined, ...row, game: row };
    for (const { code, value } of [field, call])
      expect([code, (await run(code, scope)).value]).toEqual([code, value]);
    expect(call.gives).not.toBe(field.gives);
  }
  // IGDB leaves an empty field out. Any other one shown as empty is gone from its row.
  const empty = Object.entries(BOTH_WAYS).filter(([, b]) =>
    [b.field, b.call].some((r) => /empty|undefined/.test(r.gives)),
  );
  expect(empty.map(([name]) => name)).toEqual(["franchisesOf"]);
});

/** What the words of a pair say, where no code computes it. */
const HOLDS: Record<string, () => boolean> = {
  releaseDate: () => dota.release_dates.every((r) => r.date_format === DateFormat.YYYY),
  releasesByPlatform: () => {
    const on = nier.release_dates.filter((r) => r.platform === Platform.PlayStation4);
    return new Set(on.map((r) => r.release_region)).size === on.length;
  },
  // The picture that was looked at.
  bestImage: () => lastOfUs.artworks[0]?.image_id === "ar3m4a",
  languages: () => {
    const of = Object.values(Object.groupBy(witcher3.language_supports, (l) => l.language));
    return Math.max(...of.map((rows) => rows?.length ?? 0)) === 3;
  },
  companies: () => {
    const first = witcher3.involved_companies[0];
    return Boolean(first?.publisher && !first.developer);
  },
  storeLinks: () => /facebook[\s\S]*wikia/.test(witcher3.websites.map((w) => w.url).join(" ")),
  ratingOf: () => robotronX.total_rating_count === 1 && robotronX.aggregated_rating_count === 1,
};
test("the words beside them hold of the rows: correct those of the pairs it names", () => {
  expect(Object.keys(HOLDS).filter((name) => !HOLDS[name]?.())).toEqual([]);
});

test("each stands under the example of its function, once, and in the Markdown", async () => {
  const found = async (page: (slug: string) => Promise<string>, head: RegExp, pair: RegExp) =>
    (await Promise.all(allTopics.map((t) => page(t.slug))))
      .flatMap((text) => text.split(head))
      .flatMap((part) => [...part.matchAll(pair)].map(() => /^(\w+)/.exec(part)?.[1]))
      .toSorted();
  const names = Object.keys(BOTH_WAYS).toSorted();
  expect(await found(functionTopic, /<h2 id="/, /<div class="both">/g)).toEqual(names);
  expect(await found((slug) => topicText(slug, false), /^## /m, /```\n\n\| .+ \| Gives \| \|\n/g)).toEqual(
    names,
  );
});
