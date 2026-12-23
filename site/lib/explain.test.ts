import { expect, test } from "bun:test";
import { explain } from "./explain";

test("a value nobody reads as it is says what it stands for", () => {
  expect(explain("companies", "country", 724)?.title).toBe("Spain");
  expect(explain("game_time_to_beats", "normally", 28800)?.title).toBe("8 hr");
  expect(explain("release_dates", "m", 3)?.title).toBe("March");
  expect(explain("covers", "url", "//images.igdb.com/igdb/image/upload/t_thumb/co1.jpg")?.code).toContain(
    'imageUrl(cover.image_id, "cover_big")',
  );
});

test("a value that says it all has no bubble", () => {
  expect(explain("companies", "country", 0)).toBeNull();
  expect(explain("release_dates", "m", 0)).toBeNull();
  expect(explain("websites", "url", "https://example.com")).toBeNull();
  expect(explain("games", "rating", 80)).toBeNull();
});
