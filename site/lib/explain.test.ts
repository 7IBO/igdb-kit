import { expect, test } from "bun:test";
import { addsOf } from "./adds";
import { explain } from "./explain";
import { IMAGES } from "./images";
import { allEndpoints, fields } from "./schema";

test("a value nobody reads as it is says what it stands for", () => {
  expect(explain("companies", "country", 724)?.title).toBe("Spain");
  expect(explain("game_time_to_beats", "normally", 28800)?.title).toBe("8 hr");
  expect(explain("release_dates", "m", 3)?.title).toBe("March");
  const url = "//images.igdb.com/igdb/image/upload/t_thumb/co1.jpg";
  expect(explain("covers", "url", url)?.code).toBe('imageUrl(cover.url, "cover_big")');
  expect(explain("company_logos", "url", url)?.code).toBe(
    'imageUrl(logo.url, "logo_med", { format: "webp" })',
  );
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
