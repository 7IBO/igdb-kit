import { expect, test } from "bun:test";
import * as game from "../../packages/igdb-kit/src/game/index.ts";
import * as kit from "../../packages/igdb-kit/src/index.ts";
import { addsOf } from "./adds";
import { explain } from "./explain";
import { IMAGES } from "./images";
import { allEndpoints, fields } from "./schema";

test("a value nobody reads as it is says what it stands for", () => {
  expect(explain("companies", "country", 724)?.title).toBe("Spain");
  expect(explain("game_time_to_beats", "normally", 28800)?.title).toBe("8 hr");
  expect(explain("release_dates", "m", 3)?.title).toBe("March");
  const url = "//images.igdb.com/igdb/image/upload/t_thumb/co1.jpg";
  expect(explain("covers", "url", url)?.code).toEqual(["igdb-kit", 'imageUrl(cover.url, "cover_big")']);
  expect(explain("company_logos", "url", url)?.code).toEqual([
    "igdb-kit",
    'imageUrl(logo.url, "logo_med", { format: "webp" })',
  ]);
});

test("a bubble's call is one its entry of igdb-kit exports", () => {
  const url = "//images.igdb.com/igdb/image/upload/t_thumb/co1.jpg";
  const notes = [
    explain("companies", "country", 724),
    explain("game_time_to_beats", "normally", 28800),
    explain("game_videos", "video_id", "EtEEa4PU7ok"),
    explain("covers", "url", url),
  ];
  const entries: Record<string, object> = { "igdb-kit": kit, "igdb-kit/game": game };
  for (const n of notes) {
    const [from, code] = n?.code ?? ["", ""];
    expect(Object.keys(entries[from] ?? {})).toContain(code.split("(")[0] as string);
  }
  expect(explain("game_time_to_beats", "normally", 28800)?.code?.[1]).toBe("formatPlaytime(row.normally)");
});

test("a value that says it all has no bubble", () => {
  expect(explain("companies", "country", 0)).toBeNull();
  expect(explain("release_dates", "m", 0)).toBeNull();
  expect(explain("websites", "url", "https://example.com")).toBeNull();
  expect(explain("games", "rating", 80)).toBeNull();
});

test("every table that holds or links to an image says how to write its address", () => {
  const missing = allEndpoints.filter((e) => {
    const own = fields(e).some((f) => f.name === "image_id") ? Boolean(IMAGES[e]) : true;
    const image = fields(e).some((f) => f.endpoint && IMAGES[f.endpoint] && !f.deprecated && !f.array);
    return !own || (image && !addsOf(e).some((a) => a.code === "imageUrl()"));
  });
  expect(missing).toEqual([]);
});
