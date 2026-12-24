// What stands under releaseDate() and the like: the code gives what the page
// says, and the words beside it are true of the rows kept.
import { expect, test } from "bun:test";
import { DateFormat, ImageType, Platform } from "../../packages/igdb-kit/src/index";
import kept from "../data/both-ways.json";
import { clientOn, kitScope, pretend, run } from "../scripts/hand-run.ts";
import { BOTH_WAYS } from "./both-ways";
import { functionTopic } from "./md";
import { allTopics } from "./topics";

const { dota, eldenRing, nier, robotronX, witcher3 } = kept;

test("each code gives what is shown, the field something else than the call", async () => {
  for (const { row, field, call } of Object.values(BOTH_WAYS)) {
    const scope = { ...kitScope(clientOn(pretend().fetch)), franchise: undefined, ...row, game: row };
    for (const { code, value } of [field, call])
      expect([code, (await run(code, scope)).value]).toEqual([code, value]);
    expect(call.gives).not.toBe(field.gives);
  }
  // IGDB leaves an empty field out. Any other one shown as empty is gone from its row.
  const empty = Object.entries(BOTH_WAYS).filter(([, b]) =>
    [b.field, b.call].some((r) => r.gives === "empty"),
  );
  expect(empty.map(([name]) => name)).toEqual(["franchisesOf"]);
});

test("the words beside them are true of the rows, else: change them with the row", () => {
  expect(dota.release_dates.map((r) => r.date_format)).toEqual([DateFormat.YYYY]);
  const onPS4 = nier.release_dates
    .filter((r) => r.platform === Platform.PlayStation4)
    .map((r) => r.release_region);
  expect(new Set(onPS4).size).toBe(onPS4.length);
  const { developer, publisher } = witcher3.involved_companies[0] ?? {};
  expect({ developer, publisher }).toEqual({ developer: false, publisher: true });
  const supports = Object.values(Object.groupBy(witcher3.language_supports, (l) => l.language));
  expect(Math.max(...supports.map((of) => of?.length ?? 0))).toBe(3);
  expect(witcher3.websites.map((w) => w.url).join(" ")).toMatch(/facebook[\s\S]*wikia/);
  expect(robotronX.total_rating_count).toBe(1);
  expect(eldenRing.artworks[0]?.image_type).toBe(ImageType.GameLogoBlack);
});

test("each stands under the example of its function, once", async () => {
  const pages = await Promise.all(allTopics.map((t) => functionTopic(t.slug)));
  const found = pages.flatMap((html) =>
    html
      .split(/(?=<h2 id=")/)
      .flatMap((part) =>
        [...part.matchAll(/<div class="both">/g)].map(() => /^<h2 id="(\w+)"/.exec(part)?.[1]),
      ),
  );
  expect(found.toSorted()).toEqual(Object.keys(BOTH_WAYS).toSorted());
});
